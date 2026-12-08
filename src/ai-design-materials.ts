import {extractDocument} from './document-extract';
import {IMPORT_LIMITS} from './document-plan';
import {readDesignSources, type DesignSource} from './ai-design-plan';

export type MaterialInput = {
  id:string; kind:'file'|'link'; name:string; use:boolean; insert:boolean;
  file?:File; url?:string; excerpt?:string;
};
export type PageResource = {id:string;name:string;href:string;filename?:string};
export type PreparedMaterials = {sources:DesignSource[]; resources:PageResource[]};
export const fileTypes:Record<string,string> = {
  docx:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  md:'text/markdown',markdown:'text/markdown',txt:'text/plain',csv:'text/csv',
};
export function resourceURL(value:string) {
  try {const url=new URL(value);if(url.protocol==='https:'&&!url.username&&!url.password&&url.href.length<=4096)return url.href;} catch {}
  throw new Error('Escribe un enlace HTTPS completo.');
}
export function webText(mime:string,content:string) {
  if(!mime.includes('html'))return content.trim();
  // Template contents are inert. Never attach the remote nodes to the page.
  const template=document.createElement('template');
  template.innerHTML=content;
  template.content.querySelectorAll('script,style,noscript,template,nav,footer,form,iframe,svg,head,[hidden],[aria-hidden="true"]').forEach(el=>el.remove());
  const main=template.content.querySelector('main,article') || template.content;
  main.querySelectorAll('p,li,div,section,article,td,th,h1,h2,h3,h4,h5,h6,br').forEach(el=>el.after('\n'));
  return (main.textContent||'').replace(/[^\S\n]+/g,' ').replace(/\s*\n\s*/g,'\n').trim();
}
function downloadable(file:File,type:string):Promise<string> {
  return new Promise((resolve,reject)=>{
    const reader=new FileReader();
    reader.onload=()=>resolve(String(reader.result));
    reader.onerror=()=>reject(new Error('No se pudo adjuntar «'+file.name+'».'));
    reader.readAsDataURL(new Blob([file],{type}));
  });
}
export async function prepareMaterials(items:MaterialInput[],readLink:(url:string)=>Promise<{mime:string;content:string}>,signal:AbortSignal):Promise<PreparedMaterials> {
  const sources:DesignSource[]=[],resources:PageResource[]=[];
  for(const item of items) {
    signal.throwIfAborted();
    let text:string|undefined,name=item.name.trim();
    try {
      if(item.kind==='file') {
        const file=item.file!;
        const mime=fileTypes[file.name.split('.').pop()!.toLowerCase()];
        if(typeof mime!=='string'||!file.size||file.size>IMPORT_LIMITS.fileBytes)throw new Error('Usa un DOCX, Markdown, TXT o CSV de hasta 5 MB.');
        if(item.use){
          const doc=await extractDocument(file,sources.length);
          text=doc.blocks.map(b=>{
            if(b.kind!=='table')return b.text;
            const element=document.createElement('template');element.innerHTML=b.html;
            return Array.from(element.content.querySelectorAll('tr'),r=>Array.from(r.cells,c=>c.textContent).join(' | ')).join('\n');
          }).join('\n\n');
        }
        if(item.insert)resources.push({id:item.id,name:item.name,href:await downloadable(file,mime),filename:file.name});
      } else {
        const url=resourceURL(item.url!);
        const address=new URL(url);name||=(address.hostname+address.pathname).slice(0,240);
        if(item.use) {
          text=item.excerpt?.trim();
          if(!text){
            const video=address.hostname==='youtu.be' ||
              (/(^|\.)youtube(?:-nocookie)?\.com$/.test(address.hostname) && /^\/(watch|embed|shorts|live)(\/|$)/.test(address.pathname)) ||
              (/(^|\.)vimeo\.com$/.test(address.hostname) && /\/\d+/.test(address.pathname));
            if(video)throw new Error('Pega la transcripción o un fragmento del video para consultarlo, o elige solo insertar su enlace.');
            const page=await readLink(url);text=webText(page.mime,page.content);
          }
          if(!text)throw new Error('Falta contenido legible. Pega un fragmento o elige solo insertarlo.');
        }
        if(item.insert)resources.push({id:item.id,name,href:url});
      }
    } catch(error){signal.throwIfAborted();throw new Error((name||'Enlace')+' — '+(error as Error).message);}
    signal.throwIfAborted();
    sources.push({id:item.id,kind:item.kind,name,use:item.use,insert:item.insert,...(item.use?{text}:{})});
  }
  return {sources:readDesignSources(sources),resources};
}

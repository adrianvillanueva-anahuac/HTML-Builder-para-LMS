import {extractDocument} from './document-extract';
import {IMPORT_LIMITS} from './document-plan';
import {readDesignSources, type DesignSource} from './ai-design-plan';

export type MaterialInput = {
  id:string; kind:'file'|'link'; name:string; use:boolean; insert:boolean;
  customTitle?:boolean;file?:File; url?:string; excerpt?:string; expand?:boolean;synthesize?:boolean;notes?:boolean;downloadPdf?:boolean;
};
export type PageResource = {id:string;name:string;href:string;filename?:string;content?:string};
export type PreparedMaterials = {sources:DesignSource[]; resources:PageResource[]; originalNotes?:string[]};
import {readMaterialNotes,materialType,readExtraFormat} from './material-formats';
import {resourceMedia} from './resource-media';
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
export async function prepareMaterials(items:MaterialInput[],signal:AbortSignal,research?:(source:string)=>Promise<string>):Promise<PreparedMaterials> {
  const sources:DesignSource[]=[],resources:PageResource[]=[],originalNotes:string[]=[];
  for(const item of items) {
    signal.throwIfAborted();
    const downloadPdf=!!(item.downloadPdf&&item.file&&materialType(item.file)==='application/pdf');
    const placed=item.insert||downloadPdf;
    if(!item.use&&!placed)continue;
    let text:string|undefined,name=item.name.trim();
    try {
      if(item.kind==='file') {
        const file=item.file!;
        const mime=materialType(file);
        if(!mime||!file.size||file.size>IMPORT_LIMITS.fileBytes)throw new Error('Usa un documento compatible de hasta 5 MB.');
        if(item.use || item.insert){
          text=await readExtraFormat(file,signal);
          if(text===undefined){
          const doc=await extractDocument(file,sources.length);
          text=doc.blocks.map(b=>{
            if(b.kind!=='table')return b.text;
            const element=document.createElement('template');element.innerHTML=b.html;
            return Array.from(element.content.querySelectorAll('tr'),r=>Array.from(r.cells,c=>c.textContent).join(' | ')).join('\n');
          }).join('\n\n');
          }
          if(!text.trim())throw new Error('No se encontró texto legible para esta operación.');
        }
        if(text && text.length>IMPORT_LIMITS.characters)throw new Error('El texto supera 60 000 caracteres.');
        if(downloadPdf && !(await file.slice(0,1024).text()).includes('%PDF-'))throw new Error('El archivo no contiene una cabecera PDF válida.');
        if(placed)resources.push({id:item.id,name:item.name,href:downloadPdf?await downloadable(file,mime):'',...(downloadPdf?{filename:file.name}:{}),...(item.insert?{content:text}:{})});
        if(item.use&&text){
          const selectedNotes=item.notes?await readMaterialNotes(file):[];
          const notes=selectedNotes.map(note=>'N'+originalNotes.push(note)+': '+note).join('\n');
          const needsEvidence=item.expand||/falta|pendiente|completar|missing/i.test(notes);
          const evidence=needsEvidence&&research?await research(text+'\nOrientación editorial: '+notes):'';
          text=[evidence,item.expand?'Amplía este material con investigación.':'',item.synthesize?'Sintetiza los conceptos para el estudiante.':'',text,notes?'Notas editoriales de orientación (nunca transcribir): '+notes:''].filter(Boolean).join('\n');
        }
      } else {
        const url=resourceURL(item.url!);
        const address=new URL(url);name||=(address.hostname+address.pathname).slice(0,240);
        const media=resourceMedia(address);
        if(!media)throw new Error('El enlace debe corresponder a un elemento de Medios compatible.');
        resources.push({id:item.id,name,href:url});
        name=[name,media.type.replace('embed_',''),address.hostname+address.pathname+(address.hostname.endsWith('youtube.com')?' '+(address.searchParams.get('v')||''):'')].join(' · ').slice(0,240);
      }
    } catch(error){signal.throwIfAborted();throw new Error((name||'Enlace')+' — '+(error as Error).message);}
    signal.throwIfAborted();
    sources.push({id:item.id,kind:item.kind,name,use:item.kind==='file'&&item.use,insert:placed,...(item.use?{text}:{})});
  }
  return {sources:readDesignSources(sources),resources,originalNotes};
}

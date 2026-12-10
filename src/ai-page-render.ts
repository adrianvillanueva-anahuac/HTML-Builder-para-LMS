import type {AIPage, AISection} from './ai-control-model';
import type {PageResource} from './ai-design-materials';
import {renderDocumentPlan} from './document-render';
import {escapeHtml} from './html-sanitize';
import {emptyWorkspace, type Workspace} from './project-model';
import {resourceMedia, type ResourceMedia} from './resource-media';

import {getCuadroNaranjaHTML, getEmbedHTML, getImagenSueltaHTML, getPaginaBasicaHTML, getParrafoBasicoHTML, getTituloBasicoHTML} from './templates';
import type {SourceBlock} from './document-plan';

export type PageIllustration = {url:string;alt:string};
export type PageProposal = AIPage & {originalNotes?:string[];image?:PageIllustration; resources?:PageResource[]};

export function publicIllustration(value:string) {
  try {
    const url=new URL(value);
    if(url.protocol==='https:' && !url.username && !url.password && !['localhost','127.0.0.1','[::1]'].includes(url.hostname))return url.href;
  } catch { /* An unfinished URL is not ready to insert. */ }
  throw new Error('Escribe una dirección HTTPS permanente que puedan abrir tus alumnos.');
}

function sectionBody(section:AISection) {
  if(section.table) {
    const rows=section.table.map((row,i)=>'<tr>'+row.map(cell=>i?'<td>'+escapeHtml(cell)+'</td>':'<th scope="col">'+escapeHtml(cell)+'</th>').join('')+'</tr>');
    return '<table><caption class="editable-text">'+escapeHtml(section.text)+'</caption><thead>'+rows[0]+'</thead><tbody>'+rows.slice(1).join('')+'</tbody></table>';
  }
  const lines=section.text.split(/\n+/).filter(Boolean).map(escapeHtml);
  return section.format==='steps'?'<ol style="list-style:decimal;padding-left:1.5em">'+lines.map(s=>'<li>'+s+'</li>').join('')+'</ol>':lines.map(s=>'<p>'+s+'</p>').join('');
}

function nativeBlock(html:string) {
  const template=document.createElement('template');
  template.innerHTML=html;
  return template.content.firstElementChild as HTMLElement;
}

function imageBlock(src:string,alt:string) {
  const block=nativeBlock(getImagenSueltaHTML());
  block.querySelector<HTMLElement>('.image-placeholder')!.style.display='none';
  block.querySelector<HTMLElement>('.image-wrapper')!.style.display='block';
  const image=block.querySelector('img')!;
  image.src=src;
  image.alt=alt;
  return block;
}

function mediaBlock(media:ResourceMedia,name:string) {
  if(media.type==='imagen_suelta')return imageBlock(media.src,name);
  const block=nativeBlock(getEmbedHTML(media.type));
  const frame=document.createElement('iframe');
  frame.title=name;
  frame.src=media.src;
  frame.loading='lazy';
  frame.referrerPolicy='strict-origin-when-cross-origin';
  frame.allowFullscreen=true;
  frame.allow=media.type==='embed_youtube'||media.type==='embed_vimeo'
    ? 'fullscreen; encrypted-media; picture-in-picture' : 'fullscreen';
  frame.style.cssText='display:block;width:100%;height:auto;aspect-ratio:16 / 9;border:0';
  const result=block.querySelector<HTMLElement>('.embed-result')!;
  result.classList.remove('hidden','pt-6','bg-black');
  result.replaceChildren(frame);
  block.querySelector('.embed-placeholder')!.classList.add('hidden');
  // The native editor accepts embed code, preserving timestamps and private video hashes on re-edit.
  block.querySelector('.embed-input')!.setAttribute('value',frame.outerHTML);
  return block;
}

function resourceLink(resource:PageResource) {
  if(!resource.href&&resource.content){const title=document.createElement('strong');title.textContent=resource.name;return title;}
  const link=document.createElement('a');
  if(resource.filename){
    const mime=/^data:([^;,]+);base64,/i.exec(resource.href)?.[1];
    if(mime!=='application/pdf'||!resource.filename.toLowerCase().endsWith('.pdf'))throw new Error('El archivo adjunto no es compatible.');
    link.download=resource.filename;link.href=resource.href;link.textContent='Descargar '+resource.name;
  }else{
    const url=new URL(resource.href);if(url.protocol!=='https:'||url.username||url.password)throw new Error('El recurso requiere un enlace HTTPS.');
    link.href=url.href;link.target='_blank';link.rel='noopener noreferrer';link.textContent=resource.name;
  }
  link.style.textDecoration='underline';
  return link;
}

function resourceBlock(links:{link:HTMLElement;resource:PageResource}[]) {
  const block=nativeBlock(getParrafoBasicoHTML());block.dataset.type='parrafo_basico';
  const field=block.querySelector('.editable-text')!;
  const title=document.createElement('h3');title.textContent='Materiales de esta página';
  const list=document.createElement('ul');field.replaceChildren(title,list);
  for(const {link,resource} of links){
    const li=document.createElement('li');li.append(link);list.append(li);
    if(resource.content){
      const body=document.createElement('div');
      body.style.whiteSpace='pre-wrap';
      body.textContent=resource.content;
      li.append(body);
    }
  }
  return block;
}

function insertMaterials(root:HTMLElement,resources:PageResource[],sections:AISection[]) {
  const items=resources.map(resource=>({
    resource,link:resourceLink(resource),media:resource.filename||!resource.href?null:resourceMedia(new URL(resource.href)),
  }));
  const slots=35-root.querySelectorAll('.lms-element').length;
  let mediaSlots=slots-Number(items.some(item=>!item.media) || items.length>slots);
  const footer=root.querySelector('.lms-footer-wrapper')!;
  const links:{link:HTMLElement;resource:PageResource}[]=[];
  const ends=new Map<number,Element>();
  for(const {resource,link,media} of items){
    if(!media || mediaSlots<=0){links.push({link,resource});continue;}
    const block=mediaBlock(media,resource.name);
    const caption=document.createElement('p');
    caption.className='editable-text';
    caption.append(link);
    block.append(caption);
    const index=sections.findIndex(section=>section.mediaIds?.includes(resource.id));
    const anchor=ends.get(index)??root.querySelector('[data-document-block="s'+index+'p"]');
    if(anchor){anchor.after(block);ends.set(index,block);}else footer.before(block);
    mediaSlots--;
  }
  if(links.length)footer.before(resourceBlock(links));
}

export function renderAIPage(page:PageProposal) {
  const title=document.createElement('div');
  title.innerHTML=getTituloBasicoHTML();
  title.firstElementChild!.setAttribute('data-type','titulo_basico');
  title.querySelector('.editable-text')!.textContent=page.title;
  const blocks:SourceBlock[]=[],groups:string[][]=[];
  for(const [index,section] of page.sections.entries()) {
    const head='s'+index+'h',body='s'+index+'p';
    blocks.push({id:head,source:page.title,kind:'heading',text:section.heading,html:escapeHtml(section.heading)},
      {id:body,source:page.title,kind:section.table?'table':'text',text:section.text,html:sectionBody(section)});
    groups.push([head,body]);
  }
  const content=renderDocumentPlan({layout:page.layout,groups},blocks);
  page.sections.forEach((section,i)=>{
    if(section.format!=='callout'||section.table)return;
    const old=content.querySelector('[data-document-block="s'+i+'p"]');
    if(!old)return;
    const template=document.createElement('template');template.innerHTML=getCuadroNaranjaHTML();
    const box=template.content.firstElementChild!;box.querySelector('.editable-text')!.innerHTML=sectionBody(section);box.setAttribute('data-document-block','s'+i+'p');old.replaceWith(box);
  });
  let missing=0;
  for(const field of content.querySelectorAll('.editable-text')){
    const walker=document.createTreeWalker(field,NodeFilter.SHOW_TEXT);
    const texts:Text[]=[];while(walker.nextNode())texts.push(walker.currentNode as Text);
    for(const node of texts){
      if(!node.data.includes('[[FALTANTE'))continue;
      const parts=node.data.split(/(\[\[FALTANTE(?::N\d+)?\]\])/),fragment=document.createDocumentFragment();
      parts.forEach((part,i)=>{if(i%2){const marker=document.createElement('span');
        marker.dataset.aiMissing=String(++missing);marker.style.color='#005eb8';marker.tabIndex=-1;
        marker.textContent='Faltante '+String(missing).padStart(2,'0');fragment.append(marker);
        const id=/N(\d+)/.exec(part)?.[1];
        const note=id&&page.originalNotes?.[Number(id)-1];
        if(note)fragment.append(document.createTextNode(' ('+note+')'));
      }else fragment.append(part);});node.replaceWith(fragment);
    }
  }
  if(page.image)content.prepend(imageBlock(publicIllustration(page.image.url),page.image.alt));
  const root=document.createElement('div');
  root.innerHTML=getPaginaBasicaHTML(false,title.innerHTML+content.innerHTML);
  root.firstElementChild!.setAttribute('data-type','pagina_basica');
  if(page.resources?.length)insertMaterials(root,page.resources,page.sections);
  if(root.querySelectorAll('.lms-element').length>35)throw new Error('La propuesta supera los 35 elementos permitidos por página.');
  return root;
}

export function workspaceForProposal(page:PageProposal):Workspace {
  const workspace=emptyWorkspace(),root=document.createElement('div');
  root.innerHTML=workspace.html;
  root.querySelector('#canvas')!.replaceChildren(...Array.from(renderAIPage(page).children));
  return {...workspace,id:crypto.randomUUID(),name:page.title,checklist:Array.from(root.querySelectorAll("[data-ai-missing]"),n=>({text:n.textContent!,done:false})),html:root.innerHTML};
}


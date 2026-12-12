import {normalizeTextLinkURL} from './html-sanitize';
import {pastedLinkColor} from './text-link-controls';
import {getTituloBasicoHTML,getParrafoBasicoHTML} from './templates';

export function pasteBuilderText(event:ClipboardEvent,editor:HTMLElement){
  const selection=window.getSelection(), data=event.clipboardData;
  if(!selection?.rangeCount||!data)return;
  const range=selection.getRangeAt(0);
  if(!editor.contains(range.commonAncestorContainer))return;
  const html=data.getData('text/html'), plain=data.getData('text/plain');
  if(!html&&!plain)return;
  event.preventDefault();
  const color=pastedLinkColor(editor);
  const lines:{heading:boolean;span:HTMLElement}[]=[];
  let current:HTMLElement|undefined;
  function line(heading:boolean){
    current=document.createElement('span');
    current.style.fontFamily=heading?'"Zilla Slab", serif':'Lato, sans-serif';
    if(heading)current.style.color='#ff5900';
    lines.push({heading,span:current});
    return current;
  }
  function visit(node:Node,heading=false,bold=false,italic=false,href:string|null=null){
    if(node.nodeType===Node.TEXT_NODE){
      if(!node.textContent||(!current&&!node.textContent.trim()))return;
      let dest=current||line(heading);
      if(href){
        const anchor=document.createElement('a');anchor.href=href;anchor.target='_blank';anchor.rel='noopener noreferrer';
        anchor.style.color=color;anchor.style.textDecoration='underline';
        if(color==='#ffffff')anchor.style.fontWeight='700';
        dest.append(anchor);dest=anchor;
      }
      for(const tag of [bold?'strong':'',italic?'em':''].filter(Boolean)){
        const child=document.createElement(tag);dest.append(child);dest=child;
      }
      dest.append(document.createTextNode(node.textContent));return;
    }
    if(!(node instanceof HTMLElement)||node.matches('style,script,template,head,iframe,object'))return;
    const title=node.matches('h1,h2,h3,h4,h5,h6,[role=heading]')||/^Mso(?:Heading\d+|Title)$/i.test(node.className);
    const block=title||node.matches('div,p,li,section,article,blockquote,tr');
    if(block)current=undefined;
    if(node.tagName==='BR'){(current||line(heading)).append(document.createElement('br'));return;}
    for(const child of node.childNodes)visit(child,heading||title,node.style.fontWeight?/^(bold|[6-9]00)$/.test(node.style.fontWeight):bold||node.matches('strong,b'),node.style.fontStyle?node.style.fontStyle==='italic':italic||node.matches('i,em'),node.tagName==='A'?normalizeTextLinkURL(node.getAttribute('href')||''):href);
    if(block)current=undefined;
  }
  if(html){
    const template=document.createElement('template');template.innerHTML=html;
    for(const child of template.content.childNodes)visit(child);
  }
  if(!lines.length&&plain)for(const text of plain.replace(/\r\n?/g,'\n').split('\n')){
    const match=/^#{1,6}\s+(.+)$/.exec(text);
    line(!!match).textContent=match?.[1]??text;
  }
  if(!lines.length)return;
  window.saveHistoryState(true);
  const block=editor.closest<HTMLElement>('.lms-element');
  const structural=block?.matches('[data-type=parrafo_basico],[data-type=titulo_basico]')&&block.parentElement?.matches('.lms-dropzone')&&lines.some(l=>l.heading)&&block.querySelectorAll('.editable-text').length===1;
  range.deleteContents();
  const tail=document.createRange();tail.selectNodeContents(editor);tail.setStart(range.startContainer,range.startOffset);
  const suffix=structural?tail.extractContents():null;
  let last=block!,field=editor,previousHeading=false;
  function addBlock(heading:boolean){
    const t=document.createElement('template');t.innerHTML=heading?getTituloBasicoHTML():getParrafoBasicoHTML();
    const next=t.content.firstElementChild as HTMLElement;next.dataset.type=heading?'titulo_basico':'parrafo_basico';
    last.after(next);last=next;field=next.querySelector('.editable-text')!;field.replaceChildren();
    range.selectNodeContents(field);range.collapse(false);
  }
  for(const [i,part] of lines.entries()){
    if(structural&&(part.heading||previousHeading))addBlock(part.heading);
    else if(i){const br=document.createElement('br');range.insertNode(br);range.setStartAfter(br);}
    range.insertNode(part.span);range.setStartAfter(part.span);range.collapse(true);
    previousHeading=part.heading;
  }
  if(structural&&previousHeading)addBlock(false);
  if(suffix){field.append(suffix);if(field!==editor&&!editor.textContent?.trim())block?.remove();}
  if(field!==editor){field.contentEditable='true';field.focus({preventScroll:true});}
  selection.removeAllRanges();selection.addRange(range);
  field.dispatchEvent(new Event('input',{bubbles:true}));window.saveHistoryState(true);
}

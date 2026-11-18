/** Coalesce invalidations and discard detached scopes before doing editor work. */
export function createFrameBatch<T>(flush:(items:T[])=>void,request:(cb:FrameRequestCallback)=>number=requestAnimationFrame,cancel:(id:number)=>void=cancelAnimationFrame){
 const pending=new Set<T>();let frame=0;
 return {add(item:T){pending.add(item);if(!frame)frame=request(()=>{frame=0;const items=[...pending];pending.clear();flush(items);});},cancel(){if(frame)cancel(frame);frame=0;pending.clear();}};
}
export function scopedElements<T extends Element=HTMLElement>(root:ParentNode,selector:string):T[]{
 return [...(root instanceof Element&&root.matches(selector)?[root as T]:[]),...root.querySelectorAll<T>(selector)];
}
/** Cache sanitized blocks; mutations invalidate only their ancestor chain.
 * Read pending records synchronously so immediate Save never gets stale HTML. */
export function createSnapshotCache(root:HTMLElement,clean:(node:HTMLElement)=>void){
 const cache=new WeakMap<Node,string>();
 const invalidate=(records:MutationRecord[])=>{for(const record of records){let node:Node|null=record.target;while(node){cache.delete(node);if(node===root)break;node=node.parentNode;}}};
 const observer=new MutationObserver(invalidate);observer.observe(root,{subtree:true,childList:true,characterData:true,attributes:true});
 const serialize=(node:Node):string=>{
  const cached=cache.get(node);if(cached!==undefined)return cached;
  let html:string;
  if(node instanceof Element){
   // A content block is the smallest independently sanitized unit. Page shells
   // remain incremental so editing one block does not clone its siblings.
   const boundary=node.matches('.lms-element')&&!node.querySelector(':scope > .lms-dropzone.bg-white');
   const clone=node.cloneNode(boundary) as HTMLElement;clean(clone);
   if(clone.matches('.sortable-ghost,.layout-intent-indicator,#empty-state,.lms-drag-origin,.modular-table[data-mod-pending]'))html='';
   else if(boundary)html=clone.outerHTML;
   else{const shell=clone.outerHTML;const end=shell.lastIndexOf('</');html=end<0?shell:shell.slice(0,end)+Array.from(node.childNodes,serialize).join('')+shell.slice(end);}
  }else if(node.nodeType===Node.TEXT_NODE&&node.parentElement?.matches('script,style')){html=node.textContent||'';}else{const holder=document.createElement('div');holder.append(node.cloneNode(true));html=holder.innerHTML;}
  cache.set(node,html);return html;
 };
 return {html(){invalidate(observer.takeRecords());return Array.from(root.childNodes,serialize).join('');},destroy(){observer.disconnect();}};
}

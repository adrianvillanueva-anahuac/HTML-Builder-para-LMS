const suspendedAttribute='data-builder-suspended-src';
export function authoredFrameSource(frame: Element) {
 const live = frame.getAttribute('src');
 return live === 'about:blank' ? frame.getAttribute(suspendedAttribute) ?? live : live;
}
export function restoreSuspendedMedia(root:ParentNode){
 const nodes=[...(root instanceof Element&&root.matches(`iframe[${suspendedAttribute}]`)?[root]:[]),...root.querySelectorAll(`iframe[${suspendedAttribute}]`)];
 for (const node of nodes) {
  const src = authoredFrameSource(node);
  if (src !== null && src !== node.getAttribute('src')) node.setAttribute('src',src);
  node.removeAttribute(suspendedAttribute);
 }
}
export function isHeavyMediaURL(src:string){try{const url=new URL(src);return /^https?:$/.test(url.protocol)&&['www.youtube.com','www.youtube-nocookie.com','player.vimeo.com','sketchfab.com','www.sketchfab.com'].includes(url.hostname);}catch{return false;}}
/** Editor only: export/snapshot cleanup restores original sources. */
export function setupMediaVisibility(){
 const root=document.getElementById('canvas-container-outer');if(!root||!('IntersectionObserver' in window))return()=>{};
 const tracked=new Set<HTMLIFrameElement|HTMLVideoElement>();const timers=new Map<Element,ReturnType<typeof setTimeout>>();
 const release=(node:HTMLIFrameElement|HTMLVideoElement)=>{clearTimeout(timers.get(node));timers.delete(node);if(node instanceof HTMLIFrameElement)restoreSuspendedMedia(node);};
 const visibility=new IntersectionObserver(entries=>{for(const entry of entries){const node=entry.target as HTMLIFrameElement|HTMLVideoElement;
  if(entry.isIntersecting){release(node);continue;}
  clearTimeout(timers.get(node));timers.set(node,setTimeout(()=>{
   timers.delete(node);if(!node.isConnected||document.fullscreenElement?.contains(node)||node===document.activeElement||window.isLmsDragging||window.lmsWorkspaceDragActive)return;
   if(node instanceof HTMLVideoElement){node.pause();return;}
   if(node.hasAttribute('srcdoc')||node.hasAttribute(suspendedAttribute))return;
   const src=node.getAttribute('src');if(!src||!isHeavyMediaURL(src))return;
   node.setAttribute(suspendedAttribute,src);node.setAttribute('src','about:blank');
  },800));
 }},{root:document.getElementById('scroll-container'),rootMargin:'300px'});
 const discover=(scope:Element)=>{
  const nodes=[...(scope.matches('iframe,video')?[scope]:[]),...scope.querySelectorAll('iframe,video')];
  for(const element of nodes){const node=element as HTMLIFrameElement|HTMLVideoElement;if(tracked.has(node)||!root.contains(node))continue;tracked.add(node);visibility.observe(node);}
 };
 const added=new Set<Element>();let removed=false;
 let frame=0;const changes=new MutationObserver(records=>{
  for(const record of records){if(record.type==='attributes'&&record.target instanceof HTMLIFrameElement){const node=record.target;if(node.hasAttribute(suspendedAttribute)&&node.getAttribute('src')!=='about:blank')node.removeAttribute(suspendedAttribute);}}
  for(const record of records)if(record.type==='childList'){
   record.addedNodes.forEach(node=>{if(node instanceof Element)added.add(node);});
   if([...record.removedNodes].some(node=>node instanceof Element))removed=true;
  }
  if((added.size||removed)&&!frame)frame=requestAnimationFrame(()=>{frame=0;
   if(removed)for(const node of tracked)if(!root.contains(node)){visibility.unobserve(node);clearTimeout(timers.get(node));timers.delete(node);tracked.delete(node);}
   removed=false;added.forEach(discover);added.clear();
  });
 });
 changes.observe(root,{childList:true,subtree:true,attributes:true,attributeFilter:['src']});discover(root);
 return()=>{changes.disconnect();visibility.disconnect();cancelAnimationFrame(frame);tracked.forEach(release);tracked.clear();};
}

import {createFrameBatch} from './editor-update';
import {readPinSettings,pinColors,pinGlowColors} from './menu-pin-settings';
// Selection lives outside the authored DOM: no classes/attributes enter history,
// project snapshots or the published page.
export function setupToolbarSelection() {
  const canvas = document.getElementById('canvas-container-outer');
  if (!canvas) return () => {};
  const style = document.createElement('style');
  const dismissedStyle = document.createElement('style');
  document.head.append(style,dismissedStyle);
  let selected: HTMLElement | null = null;
  let pinTimer:ReturnType<typeof setTimeout>|undefined;
  const glowStyle=document.createElement('style');document.head.append(glowStyle);
  let expired:HTMLElement|null=null;
  const timedStyle=document.createElement('style');document.head.append(timedStyle);
  const resetTimer=()=>{clearTimeout(pinTimer);glowStyle.textContent='';};
  const settingsChanged=()=>{resetTimer();clear();expired=null;timedStyle.textContent='';};
  window.addEventListener('builder-menu-timing',settingsChanged);
  let selectedTools=':scope > .block-toolbar';
  let hoveredTools:HTMLElement|null=null;
  let dismissedFlow:HTMLElement|null=null;
  let ignoreClickUntil = 0;
  const clear = () => { resetTimer();selected = null; selectedTools=':scope > .block-toolbar';hoveredTools=null;style.textContent = ''; };
  // A click pins the level it belongs to, not the enclosing element's menu.
  // Keep a selector instead of a node: modular renders replace their toolbars.
  const contextFor=(target:Element,block:HTMLElement)=>{
    const cell=target.closest<HTMLElement>('.mod-cell');
    if(cell&&block.contains(cell)){
      const key=CSS.escape(cell.dataset.cell||'');
      const local=target.closest('.mod-row-tools,.mod-column-tools');
      return `.mod-cell[data-cell="${key}"] > ${local?.matches('.mod-row-tools')?'.mod-row-tools':local?'.mod-column-tools':'.mod-cell-tools'}`;
    }
    const center=target.closest<HTMLElement>('.mod-center');
    if(center&&block.contains(center))return `.mod-center[data-center="${CSS.escape(center.dataset.center||'')}"] .mod-center-tools`;
    const local=target.closest('.finish-tools');
    if(local&&block.contains(local))return '.finish-tools';
    return ':scope > .block-toolbar';
  };
  const pathFor=(element:HTMLElement)=>{const parts:string[]=[];let node:Element=element;while(node!==canvas){const parent=node.parentElement;if(!parent)return '';parts.unshift(`:nth-child(${Array.from(parent.children).indexOf(node)+1})`);node=parent;}return '#canvas-container-outer > '+parts.join(' > ');};
  const renderDismissed=()=>{
    if(!dismissedFlow||!canvas.contains(dismissedFlow)){dismissedFlow=null;dismissedStyle.textContent='';return;}
    const path=pathFor(dismissedFlow);dismissedStyle.textContent=`${path} > .block-toolbar{opacity:0!important;pointer-events:none!important}${path} > .block-toolbar *{pointer-events:none!important}`;
  };
  // The diagram toolbar is a rollover, not a permanently pinned selection.
  // Dismiss before bubbling/stopPropagation, and release stale button focus too.
  const pointerDown=(event:PointerEvent)=>{
    if(!(event.target instanceof Element)||event.target.closest('.flow-block > .block-toolbar,.flow-block-popover'))return;
    if(selected?.matches('.flow-block'))clear();
    const focused=document.activeElement;if(focused instanceof HTMLElement&&focused.closest('.flow-block > .block-toolbar'))focused.blur();
    const block=event.target.closest<HTMLElement>('.flow-block');if(block&&canvas.contains(block)){dismissedFlow=block;renderDismissed();}
  };
  const pointerOver=(event:PointerEvent)=>{
    if(!(event.target instanceof Element))return;
    const target=event.target;
    if(expired&&expired.contains(target)&&!(event.relatedTarget instanceof Node&&expired.contains(event.relatedTarget))){expired=null;timedStyle.textContent='';}
    if(dismissedFlow&&dismissedFlow.contains(target)&&!(event.relatedTarget instanceof Node&&dismissedFlow.contains(event.relatedTarget))){dismissedFlow=null;renderDismissed();}
    if(!selected||selectedTools!==':scope > .block-toolbar')return;
    let next:HTMLElement|null=null;
    if(selected.contains(target)){
      const block=target.closest<HTMLElement>('.lms-element');
      if(block){const context=contextFor(target,block);if(block!==selected||context!==':scope > .block-toolbar')next=block.querySelector<HTMLElement>(context);}
    }
    if(next!==hoveredTools){hoveredTools=next;renders.add(true);}
  };
  const dragging = () => document.body.classList.contains('is-dragging') || window.isLmsDragging;
  const render = () => {
    if (!selected) return;
    if (!canvas.contains(selected) || dragging()) { clear(); return; }
    const tools=hoveredTools?.isConnected?hoveredTools:selected.querySelector<HTMLElement>(selectedTools);
    if(!tools){clear();return;}
    const parts: string[] = [];
    const layers: string[] = [];
    let node: Element = selected;
    while (node !== canvas) {
      const parent = node.parentElement!;
      parts.unshift(`:nth-child(${Array.from(parent.children).indexOf(node) + 1})`);
      node = parent;
    }
    const path = pathFor(tools);
    // Lift only the selected branch, never change geometry or drop targets.
    node = selected;
    for (let count = parts.length; count > 0; count--, node = node.parentElement!) {
      if (node.matches('.lms-element')) layers.push('#canvas-container-outer > ' + parts.slice(0, count).join(' > '));
    }
    const nextStyle = `
      body:not(.is-dragging) #canvas-container-outer :is(.block-toolbar,.mod-cell-tools,.mod-row-tools,.mod-column-tools,.mod-center-tools,.finish-tools) {
        opacity:0!important; pointer-events:none!important;
      }
      body:not(.is-dragging) #canvas-container-outer :is(.block-toolbar,.mod-cell-tools,.mod-row-tools,.mod-column-tools,.mod-center-tools,.finish-tools) * {pointer-events:none!important}
      body:not(.is-dragging) ${path} {display:flex!important;opacity:1!important;visibility:visible!important;pointer-events:auto!important;scale:none}
      body:not(.is-dragging) ${path} * {pointer-events:auto!important}
      body:not(.is-dragging) ${path} details:not([open]) > :not(summary) {pointer-events:none!important}
      ${layers.map(s => `body:not(.is-dragging) ${s}`).join(',')} {z-index:60}
    `;
    if(style.textContent!==nextStyle)style.textContent=nextStyle;
  };
  const click = (event: MouseEvent) => {
    if (!(event.target instanceof Element) || dragging() || performance.now() < ignoreClickUntil) return;
    const target = event.target;
    // Controls keep their native click behaviour; no preventDefault/stopPropagation.
    if (target.closest('dialog,[role="dialog"],[id$="-modal"],#rtf-toolbar,#text-link-tools,#image-toolbar,#inline-icon-toolbar,#table-style-popover,.exercise-editor-overlay,.mod-connector-popover')) return;
    if (!canvas.contains(target)) { clear(); return; }
    if (target.closest('[contenteditable="true"]')) { clear(); return; }
    const block = target.closest<HTMLElement>('.lms-element');
    if (!block || !block.querySelector(':scope > .block-toolbar')) { clear(); return; }
    if(block.matches('.flow-block')){clear();return;}
    // Master-page containers are hover-only, including clicks on their own
    // toolbar. Child blocks still use the normal pinned selection behaviour.
    if (block.querySelector(':scope > .lms-dropzone.bg-white')) { clear(); return; }
    const toolbar = target.closest('.block-toolbar');
    // Empty page/drop-zone space releases the selection; it must not silently
    // pin an enclosing page and suppress all of its children's hover menus.
    if (!toolbar && (target.matches('.lms-dropzone') ||
        (selected && block !== selected && block.contains(selected)))) {
      clear(); return;
    }
    resetTimer();expired=null;timedStyle.textContent='';
    selected = block;selectedTools=contextFor(target,block);hoveredTools=null;
    render();
    // Run after native summary handlers so the selected submenu is fully open.
    queueMicrotask(()=>{
      const settings=readPinSettings();if(!settings.enabled||selected!==block)return;
      const tools=block.querySelector<HTMLElement>(selectedTools);if(!tools)return;
      const submenu=target.closest<HTMLDetailsElement>('details');
      const secondary=submenu&&tools.contains(submenu)?submenu:null;
      const surface=secondary?.querySelector<HTMLElement>(':scope > :not(summary)')||tools.querySelector<HTMLElement>(':scope > div')||tools;
      const config=secondary?settings.secondary:settings.primary;
      const original=getComputedStyle(surface);
      const glow=pinGlowColors[pinColors.indexOf(config.color)]||pinGlowColors[1];
      const surfacePath=pathFor(surface);
      // A separate composited layer keeps blur/shadow static; only opacity animates.
      // Rules live in the document head, never inside saved/exported content.
      glowStyle.textContent=`
        @keyframes builder-pin-fade {from{opacity:1}to{opacity:0}}
        ${surfacePath}{${original.position==='static'?'position:relative!important;':''}}
        ${surfacePath}::after{content:"";position:absolute;inset:0;border-radius:inherit;
          pointer-events:none!important;background:${config.color}88;
          box-shadow:0 0 0 2px ${glow}99,0 0 22px 6px ${glow}aa;
          animation:builder-pin-fade ${config.duration}ms linear forwards;will-change:opacity;}
      `;
      pinTimer=setTimeout(()=>{
        if(selected!==block)return;
        const owner=secondary||block;
        const path=pathFor(secondary||tools);
        clear();expired=owner;
        block.querySelectorAll<HTMLDetailsElement>('details[open]').forEach(menu=>{menu.open=false;delete menu.dataset.menuPinned;delete menu.dataset.pinned;});
        block.querySelectorAll<HTMLElement>('[data-pinned],.mod-cell-selected').forEach(node=>{delete node.dataset.pinned;node.classList.remove('mod-cell-selected');});
        delete block.dataset.pinnedCell;
        const focus=document.activeElement;if(focus instanceof HTMLElement&&tools.contains(focus))focus.blur();
        const hide=secondary?`${path} > :not(summary)`:path;
        timedStyle.textContent=`${hide},${hide} *{opacity:0!important;visibility:hidden!important;pointer-events:none!important}`;
      },config.duration);
    });
  };
  const doubleClick = (event: MouseEvent) => {
    if (event.target instanceof Element && canvas.contains(event.target) && event.target.closest('.editable-text,.exercise-name,.editable-icon,.mod-overflow-info > summary')) clear();
  };
  const key = (event: KeyboardEvent) => { if (event.key === 'Escape') {clear();const focused=document.activeElement;if(focused instanceof HTMLElement&&focused.closest('.flow-block > .block-toolbar')){dismissedFlow=focused.closest<HTMLElement>('.flow-block');focused.blur();renderDismissed();}} };
  const dragStart = () => { ignoreClickUntil = Infinity; clear(); };
  const dragEnd = () => { ignoreClickUntil = performance.now() + 150; };
  const renders=createFrameBatch<boolean>(()=>{render();renderDismissed();});
  const observer = new MutationObserver(records=>{
    if((window as any).lmsSwitchingWorkspace||(!selected&&!dismissedFlow))return;
    // Text changes in unrelated blocks cannot move the selected DOM path.
    const relevant=records.some(r=>[selected,dismissedFlow].some(node=>node&&
      (node.contains(r.target)||r.target.contains(node)||!node.isConnected)));
    if(relevant)renders.add(true);
  });
  observer.observe(canvas, {childList:true,subtree:true});
  const bodyObserver = new MutationObserver(() => {
    if (dragging()) dragStart();
    else if (ignoreClickUntil === Infinity) dragEnd();
  });
  bodyObserver.observe(document.body, {attributes:true,attributeFilter:['class']});
  document.addEventListener('click', click, true);
  document.addEventListener('pointerdown',pointerDown,true);
  document.addEventListener('pointerover',pointerOver,true);
  document.addEventListener('dblclick', doubleClick, true);
  document.addEventListener('keydown', key, true);
  document.addEventListener('dragstart', dragStart, true);
  document.addEventListener('dragend', dragEnd, true);
  return () => {
    renders.cancel();resetTimer();glowStyle.remove();timedStyle.remove();window.removeEventListener('builder-menu-timing',settingsChanged);observer.disconnect(); bodyObserver.disconnect(); style.remove();dismissedStyle.remove();
    document.removeEventListener('click', click, true);
    document.removeEventListener('pointerdown',pointerDown,true);
    document.removeEventListener('pointerover',pointerOver,true);
    document.removeEventListener('dblclick', doubleClick, true);
    document.removeEventListener('keydown', key, true);
    document.removeEventListener('dragstart', dragStart, true);
    document.removeEventListener('dragend', dragEnd, true);
  };
}

import {builderTextToolTarget} from './builder-text-tools';
import './builder-text-session.css';

const textBox=(text:HTMLElement)=>text.closest('.mod-text-box-frame,.mod-overflow-text-frame,.fde-rich-box')||text;
export function builderTextSessionTarget(target:EventTarget|null,text=window.currentEditableText){return !!text&&target instanceof Node&&(textBox(text).contains(target)||builderTextToolTarget(target));}
export function finishBuilderTextSession(){
 const text=window.currentEditableText;if(!text)return;
 text.contentEditable='false';window.currentEditableText=null;window.lastKnownRange=null;
 document.getSelection()?.removeAllRanges();
 for(const id of ['rtf-toolbar','image-toolbar','icon-modal'])document.getElementById(id)?.classList.add('hidden');
 const inline=document.getElementById('inline-icon-toolbar');if(inline){inline.style.opacity='0';inline.style.pointerEvents='none';}
 const links=document.getElementById('text-link-tools');if(links)links.hidden=true;
 window.selectedEditorialImage=null;window.currentInlineIcon=null;window.currentIconTarget=null;
 document.body.classList.remove('builder-text-editing');
 document.dispatchEvent(new CustomEvent('builder-text-editing-ended',{detail:text}));
}
export const BUILDER_LINE_HEIGHTS = {
 tight: '1.1',
 normal: '1.45',
 loose: '1.85',
} as const;
export type BuilderLineHeightPreset = keyof typeof BUILDER_LINE_HEIGHTS;

const LEADING_CLASSES = ['leading-none','leading-tight','leading-snug','leading-normal','leading-relaxed','leading-loose'];

export function resolveBuilderLineHeightPreset(raw: string | null | undefined): BuilderLineHeightPreset {
 const trimmed = (raw || '').trim();
 if (trimmed === 'tight') return 'tight';
 if (trimmed === 'loose') return 'loose';
 if (trimmed === 'normal') return 'normal';
 const num = parseFloat(trimmed);
 if (Number.isFinite(num)) {
  if (num <= 1.2) return 'tight';
  if (num >= 1.65) return 'loose';
 }
 return 'normal';
}

export function syncBuilderLineHeightMenu(text: HTMLElement | null = typeof window !== 'undefined' ? window.currentEditableText : null) {
 if (typeof document === 'undefined') return;
 const preset = resolveBuilderLineHeightPreset(text?.dataset?.lineHeight || text?.style?.getPropertyValue?.('line-height'));
 document.querySelectorAll<HTMLButtonElement>('#rtf-toolbar [data-line-height-option]').forEach(btn => {
  const active = btn.dataset.lineHeightOption === preset;
  btn.dataset.active = String(active);
  btn.setAttribute('aria-pressed', String(active));
 });
}

export function applyBuilderVerticalAlignment(value:'start'|'center'|'end'){
 const text=window.currentEditableText;if(!text?.isContentEditable)return;
 window.saveHistoryState?.(true);text.style.setProperty('align-content',value);text.dispatchEvent(new Event('input',{bubbles:true}));window.saveHistoryState?.(true);
 document.querySelector<HTMLDetailsElement>('#rtf-toolbar .rtf-vertical-menu:not(.rtf-line-height-menu)')?.removeAttribute('open');
}

export function applyBuilderLineHeight(preset: BuilderLineHeightPreset) {
 const text = window.currentEditableText as HTMLElement | null;
 if (!text?.isContentEditable) return;
 const validPreset: BuilderLineHeightPreset = preset in BUILDER_LINE_HEIGHTS ? preset : 'normal';
 const value = BUILDER_LINE_HEIGHTS[validPreset];
 window.saveHistoryState?.(true);
 text.classList?.remove(...LEADING_CLASSES);
 if (text.dataset) text.dataset.lineHeight = validPreset;
 text.style.setProperty('line-height', value);
 text.querySelectorAll<HTMLElement>('*:not(.material-symbols-outlined):not(.editable-icon)').forEach(el => {
  el.classList?.remove(...LEADING_CLASSES);
  el.style?.removeProperty?.('line-height');
 });
 text.dispatchEvent?.(new Event('input', {bubbles: true}));
 window.saveHistoryState?.(true);
 syncBuilderLineHeightMenu(text);
 document.querySelector<HTMLDetailsElement>('#rtf-toolbar .rtf-line-height-menu')?.removeAttribute('open');
}
let installed=false;
export function setupBuilderTextSessions(){
 if(installed)return;installed=true;
 document.body.classList.add('builder-selection-guard');
 if(!window.currentEditableText?.isContentEditable)document.getSelection()?.removeAllRanges();
 document.addEventListener('selectstart',event=>{const target=event.target instanceof Element?event.target:event.target instanceof Node?event.target.parentElement:null;if(!target?.closest('[contenteditable=true],input,textarea,.ai-selectable'))event.preventDefault();},true);
 let previousEditor: HTMLElement | null = null;
 let previousHeight: string | undefined;
 const sync = () => {
  const text = window.currentEditableText;
  const editor = text?.isConnected && text.isContentEditable ? text : null;
  const editing = !!editor;
  if (document.body.classList.contains('builder-text-editing') !== editing) {
   document.body.classList.toggle('builder-text-editing', editing);
   if (!editing) document.getSelection()?.removeAllRanges();
  }
  const height = editor?.dataset.lineHeight || editor?.style.lineHeight;
  if (editor && (previousEditor !== editor || previousHeight !== height)) syncBuilderLineHeightMenu(editor);
  previousEditor = editor;
  previousHeight = height;
 };
 const observer=new MutationObserver(sync);observer.observe(document.body,{subtree:true,attributes:true,attributeFilter:['class','contenteditable'],childList:true});
 window.addEventListener('pointerdown',event=>{const text=window.currentEditableText;if(text?.isContentEditable&&!builderTextSessionTarget(event.target,text))finishBuilderTextSession();},true);
 window.addEventListener('pointerover',event=>{const text=window.currentEditableText;if(text?.isContentEditable&&!builderTextSessionTarget(event.target,text))event.stopImmediatePropagation();},true);
 let down={x:0,y:0};
 window.addEventListener('pointerdown',event=>{down={x:event.clientX,y:event.clientY};},true);
 window.addEventListener('click',event=>{
  if(event.button!==0||event.shiftKey||event.ctrlKey||event.metaKey||event.altKey||window.isLmsDragging||(event.isTrusted&&Math.hypot(event.clientX-down.x,event.clientY-down.y)>5))return;
  const target=event.target as Element,text=target.closest<HTMLElement>('.editable-text');
  if(!text||text.isContentEditable||target.closest('.editable-icon,.mod-text-geometry'))return;
  // Observe selection before the tab's inline click handler changes it.
  // An inactive label navigates first; a later click edits the active label.
  const tab=text.closest('.tab-buttons-container > button');
  if(tab&&!tab.classList.contains('border-anahuac-orange'))return;
  text.dispatchEvent(new MouseEvent('dblclick',{bubbles:true,clientX:event.clientX,clientY:event.clientY}));
 },true);
 window.addEventListener('dblclick',()=>requestAnimationFrame(sync),true);
 sync();
}

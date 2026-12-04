import {normalizeFlowTextLayout,type FlowTextLayout} from './flow-model';

export function overflowInk(fill:string) {
 return ['#5d428c','#ff5900'].includes(fill.toLowerCase()) ? '#ffffff' : '#202124';
}
export type ModularOverflowPanel={x:number;y:number;width:number;height:number;radius:number;fill:string;opacity:number;blur:number;dim:number;style:'normal'|'dialogue'|'thought'|'hologram'};
type OverflowAppearance={button:{x:number;y:number};panel:ModularOverflowPanel};
export type ModularOverflow=OverflowAppearance & {enabled:boolean;boxIds:string[];byBox?:Record<string,OverflowAppearance>;textLayouts?:Record<string,FlowTextLayout>};
const object=(v:unknown):Record<string,unknown>=>v&&typeof v==='object'&&!Array.isArray(v)?v as Record<string,unknown>:{};
const number=(v:unknown,fallback:number,min:number,max:number)=>typeof v==='number'&&Number.isFinite(v)?Math.max(min,Math.min(max,v)):fallback;
export function defaultOverflowPanel():ModularOverflowPanel{return{x:.5,y:.35,width:380,height:260,radius:16,fill:'#ffffff',opacity:1,blur:0,dim:0,style:'normal'};}
function normalizeAppearance(raw:unknown, defaultButton:{x:number;y:number}):OverflowAppearance {
 const value=object(raw),button=object(value.button),p=object(value.panel),d=defaultOverflowPanel();
 return {button:{x:number(button.x,defaultButton.x,0,1),y:number(button.y,defaultButton.y,0,1)},panel:{x:number(p.x,d.x,0,1),y:number(p.y,d.y,0,1),width:number(p.width,d.width,200,960),height:number(p.height,d.height,120,1200),radius:number(p.radius,d.radius,0,100),fill:typeof p.fill==='string'&&/^#[a-f\d]{6}$/i.test(p.fill)?p.fill:d.fill,opacity:number(p.opacity,d.opacity,0,1),blur:number(p.blur,d.blur,0,24),dim:number(p.dim,d.dim,0,.85),style:['normal','dialogue','thought','hologram'].includes(String(p.style))?p.style as ModularOverflowPanel['style']:d.style}};
}
export function normalizeModularOverflow(raw:unknown,ids:string[]=['primary']):ModularOverflow{
 const value=object(raw),base=normalizeAppearance(value,{x:.5,y:.5});
 const boxIds=[...new Set((Array.isArray(value.boxIds)?value.boxIds:ids).filter((id):id is string=>typeof id==='string'&&ids.includes(id)))];
 const textLayouts=Object.fromEntries(Object.entries(object(value.textLayouts)).filter(([id])=>ids.includes(id)).map(([id,layout])=>[id,normalizeFlowTextLayout(layout)]));
 const saved=object(value.byBox);
 const byBox:Record<string,OverflowAppearance>=Object.create(null);
 const occupied=[...(boxIds.includes('primary')?[base.button]:[])];
 for(const id of ids){
  if(id==='primary'||!Object.prototype.hasOwnProperty.call(saved,id))continue;
  byBox[id]=normalizeAppearance(saved[id],base.button);
  occupied.push(byBox[id].button);
 }
 for(const id of boxIds){
  if(id==='primary'||byBox[id])continue;
  // Keep the legacy position for a lone box. Spread additional buttons across the card.
  const slots=[base.button,...Array.from({length:20},(_,i)=>({x:(i%5+.5)/5,y:(Math.floor(i/5)+.5)/4}))];
  const button=slots.find(slot=>occupied.every(p=>Math.abs(p.x-slot.x)>=.18||Math.abs(p.y-slot.y)>=.16))||slots[slots.length-1];
  byBox[id]={button:{...button},panel:{...base.panel}};
  occupied.push(button);
 }
 return {...base,enabled:value.enabled===true,boxIds,...(Object.keys(byBox).length?{byBox}:{}),...(Object.keys(textLayouts).length?{textLayouts}:{})};
}
export function overflowAppearance(config:ModularOverflow,id:string):OverflowAppearance{
 return config.byBox?.[id]??config;
}
/** Button center stays in its own rectangle, including at the four corners. */
export function moveOverflowButton(x:number,y:number,width:number,height:number,buttonWidth:number,buttonHeight:number){
 const bx=Math.min(.5,buttonWidth/Math.max(1,width)/2),by=Math.min(.5,buttonHeight/Math.max(1,height)/2);
 return{x:Math.max(bx,Math.min(1-bx,x)),y:Math.max(by,Math.min(1-by,y))};
}

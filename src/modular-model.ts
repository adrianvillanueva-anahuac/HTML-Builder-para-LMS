import type {PerimeterBadge} from './modular-badges-model';
import type {FlowTextLayout} from './flow-model';
import type {ModularTextBox,ModularTextStyle} from './modular-text-model';
import type {ModularOverflow} from './modular-overflow-model';
export type ModularCell = { html: string; color: string; strokeColor?:string; radius: number; padding: number; verticalAlign?: 'start'|'center'|'end'; student?:boolean; studentPromptEnabled?:boolean; studentPromptHtml?:string; studentPlaceholder?:string; studentPlaceholderHtml?:string; studentPlaceholderStyle?:string; studentPromptAlign?:string; studentPromptPosition?:'top'|'bottom'|'left'|'right'|'top-left'|'top-center'|'top-right'|'bottom-left'|'bottom-center'|'bottom-right'|'none'; studentPromptWidth?:number; badge?:PerimeterBadge; textLayout?:FlowTextLayout;textStyle?:ModularTextStyle;textBoxes?:ModularTextBox[];textOverflow?:ModularOverflow };
export type ModularConnection = { id?:string;from: string; to: string; direction: 'forward'|'backward'|'both'|'none'; fill: string; stroke: string; dotted: boolean; strokeWidth?:number;scale?:number;offset?:number;radius?:number };
export function createModularConnection(from:string,to:string):ModularConnection {
  return {from,to,direction:'forward',fill:'#5d428c',stroke:'none',dotted:false};
}
export type CenterShape = {strokeWidth?:number;strokeColor?:string;shape:'triangle'|'circle'|'square'|'diamond'|'hexagon';color:string;size:number;front:boolean;text:string;html?:string;textStyle?:string};
export type ModularModel = { version: 1; rows: number[]; columns: number[]; gap: number; margin: number; overflow: boolean; stroke?: {width:number;color:string}; defaultRadius?:number; defaultColor?:string; cells: Record<string, ModularCell>; connections: ModularConnection[]; centers?:Record<string,CenterShape> };
export function centerGroups(model:ModularModel):string[] {
  const groups:string[]=[];
  for(let r=0;r<model.rows.length-1;r++)for(let c=0;c<model.columns.length-1;c++){
    if([`${r}:${c}`,`${r}:${c+1}`,`${r+1}:${c}`,`${r+1}:${c+1}`].every(k=>!!model.cells[k]))groups.push(`${r}:${c}`);
  }
  return groups;
}
export function removeLastTrack(model:ModularModel,axis:'row'|'column') {
  const tracks=axis==='row'?model.rows:model.columns;
  if(tracks.length<=1)return;
  const index=tracks.length-1;
  Object.keys(model.cells).forEach(key=>{if(Number(key.split(':')[axis==='row'?0:1])===index)removeCell(model,key);});
  tracks.pop();
}
export const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, Number.isFinite(n) ? n : min));
export const modularPalette = [
  {name:'Naranja',value:'#ff5900',text:'#ffffff'},
  {name:'Morado',value:'#5d428c',text:'#ffffff'},
  {name:'Gris oscuro',value:'#646464',text:'#ffffff'},
  {name:'Gris claro',value:'#cdd5dc',text:'#ff5900'},
  {name:'Blanco',value:'#ffffff',text:'#ff5900'},
  {name:'Naranja claro',value:'#fff0e7',text:'#333333'},
  {name:'Morado claro',value:'#f3eef9',text:'#333333'},
  {name:'Gris suave',value:'#f2f3f5',text:'#333333'},
];
export function modularTextColor(color:string) {
  return modularPalette.find(entry=>entry.value===color.toLowerCase())?.text || '#333333';
}
export function setAllCellColors(model:ModularModel,color:string) {
  model.defaultColor=color;
  Object.values(model.cells).forEach(cell=>cell.color=color);
}
export function createModularCell(model:ModularModel):ModularCell {
  return {html:'',color:model.defaultColor??'#f3eef9',radius:model.defaultRadius??6,padding:12,verticalAlign:'center'};
}
export function activateAllCells(model:ModularModel) {
  model.rows.forEach((_,r)=>model.columns.forEach((_,c)=>{
    const key=`${r}:${c}`;
    if(!model.cells[key])model.cells[key]=createModularCell(model);
  }));
}
export function clearAllCells(model:ModularModel) {
  model.cells={};
  model.connections=[];
  model.centers={};
}
// Clockwise: top, right, bottom, left. A shared edge is drawn only by its
// right/bottom neighbor, avoiding doubled strokes and fractional-pixel borders.
export function sharedStrokeFactors(model:ModularModel,key:string):number[] {
  const [r,c]=key.split(':').map(Number);
  return [1,model.cells[`${r}:${c+1}`]?0:1,model.cells[`${r+1}:${c}`]?0:1,1];
}
// Clockwise: top-left, top-right, bottom-right, bottom-left.
export function exposedCorners(model:ModularModel,key:string):boolean[] {
  const [r,c]=key.split(':').map(Number);
  const top=!!model.cells[`${r-1}:${c}`],bottom=!!model.cells[`${r+1}:${c}`];
  const left=!!model.cells[`${r}:${c-1}`],right=!!model.cells[`${r}:${c+1}`];
  return [!top&&!left,!top&&!right,!bottom&&!right,!bottom&&!left];
}
export function createModular(rows: number, columns: number): ModularModel {
  return {version:1, rows:Array(Math.round(clamp(rows,1,10))).fill(120), columns:Array(Math.round(clamp(columns,1,10))).fill(1), gap:20, margin:0, overflow:false, cells:{}, connections:[]};
}
export function neighbors(model: ModularModel): [string,string][] {
  const result: [string,string][]=[];
  model.rows.forEach((_,r)=>model.columns.forEach((_,c)=>{
    const key=`${r}:${c}`;
    if(!model.cells[key]) return;
    for(const next of [`${r}:${c+1}`,`${r+1}:${c}`]) if(model.cells[next]) result.push([key,next]);
  }));
  return result;
}
export function removeCell(model: ModularModel, key: string) {
  delete model.cells[key];
  model.connections=model.connections.filter(edge=>edge.from!==key && edge.to!==key);
  const valid=new Set(centerGroups(model));
  Object.keys(model.centers||{}).forEach(k=>{if(!valid.has(k))delete model.centers![k];});
}
export function resizeColumns(columns: number[], index: number, delta: number, available: number) {
  if(index<0 || index>=columns.length-1 || available<=0) return [...columns];
  const total=columns.reduce((a,b)=>a+b,0);
  const pair=columns[index]+columns[index+1];
  const min=Math.min(pair/3,40/available*total);
  const left=clamp(columns[index]+delta/available*total,min,pair-min);
  return columns.map((v,i)=>i===index?left:i===index+1?pair-left:v);
}

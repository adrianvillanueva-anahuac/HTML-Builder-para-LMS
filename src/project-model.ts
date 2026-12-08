import {validRouting, type AIRouting} from './ai-control-model';
export interface ChecklistItem {text:string;done:boolean;buttonId?:string;mediaId?:string}
export interface Workspace { id: string; name: string; html: string; bg: string; style: string; bgColor?:string; bgMargin?:string; footerConfig?:FooterConfig; tabColor?:string; notes?:string[]; checklist?:ChecklistItem[]; dismissedAutomaticTasks?:string[] }
export function workspacePendingTasks(space:Workspace|undefined):string[] {
  return (space?.checklist||[]).filter(item=>!item.done&&item.text.trim()).map(item=>item.text.trim());
}
export function workspaceChecklistState(space:Pick<Workspace,'checklist'>|undefined):'pending'|'complete'|null {
  const tasks=space?.checklist?.filter(item=>item.text.trim());
  return tasks?.length?tasks.some(item=>!item.done)?'pending':'complete':null;
}
export function workspaceTooltip(space:Workspace) {
  const state=workspaceChecklistState(space);
  return [...(state?[state==='complete'?'Checklist completo':'Checklist con pendientes']:[]),...(space.notes||[]).map(note=>'• '+note),...(space.checklist||[]).map(item=>`${item.done?'☑ Completado':'☐ Pendiente'}: ${item.text}`),'Doble clic para editar nombre, color, notas y checklist; arrastra para reordenar'].join('\n');
}
export const tabPalette = [['Naranja','#ff5900'],['Morado','#5d428c'],['Gris oscuro','#646464'],['Gris claro','#cdd5dc']].map(([name,color])=>({name,colors:[color,...[.2,.35,.5,.65,.8].map(amount=>'#'+[1,3,5].map(i=>Math.round(parseInt(color.slice(i,i+2),16)*(1-amount)+255*amount).toString(16).padStart(2,'0')).join(''))]}));
export function tabInk(color:string) {
  const channels=[1,3,5].map(i=>{const n=parseInt(color.slice(i,i+2),16)/255;return n<=.04045?n/12.92:((n+.055)/1.055)**2.4;});
  return channels[0]*.2126+channels[1]*.7152+channels[2]*.0722>.179?'#20242b':'#ffffff';
}
export const projectNameFromFile = (filename: string) => filename.replace(/\.(lmsproject|json)$/i, '');
// Never derive a new page from the live canvas: it may already contain a project.
export function emptyWorkspace(): Workspace {
  return {id:'',name:'',bg:'blanco',style:'width:100%;max-width:850px;min-height:80vh;',html:
    '<div class="absolute inset-0 overflow-hidden pointer-events-none parallax-bg-wrapper" style="border-radius:inherit;z-index:-1"><div class="parallax-layer bg-layer" style="background-color:#f3f4f6"></div><div class="parallax-layer layer-1" data-speed="0.05"></div><div class="parallax-layer layer-2" data-speed="0.10"></div><div class="parallax-layer layer-3" data-speed="0.15"></div></div><div id="canvas" class="lms-dropzone relative w-full flex-1 min-h-[60vh] border-2 border-dashed border-[#cdd5dc] bg-transparent rounded-lg p-2 pb-2 z-10"><div class="text-center mt-12 pointer-events-none" id="empty-state" aria-hidden="true"><h3>Arrastra plantillas o elementos aquí</h3></div></div><div id="canvas-placeholder" class="absolute inset-0 flex items-center justify-center pointer-events-none z-20 transition-opacity duration-300"><div class="bg-white/80 backdrop-blur-sm rounded-2xl p-10 text-center flex flex-col items-center justify-center m-4 max-w-md w-full mx-auto shadow-md"><div class="w-16 h-16 bg-[#f7f7f7] rounded-full flex items-center justify-center mb-4 text-[#cdd5dc] shadow-inner"><span class="material-symbols-outlined text-4xl">add_to_queue</span></div><p class="text-[#646464] font-bold text-xl font-serif mb-2">Usa Google Chrome</p><p class="text-[#646464]/70 text-[15px] font-sans">Arrastra una plantilla desde el menú lateral para comenzar a diseñar tu página.</p></div></div>'};
}
export interface FooterConfig {type:string;logoColor:string;blockColor:string;logoId:number}
const validFooter=(f:FooterConfig)=>f&&['lineas','solido'].includes(f.type)&&typeof f.logoColor==='string'&&typeof f.blockColor==='string'&&Number.isInteger(f.logoId)&&f.logoId>=1&&f.logoId<=6;
export interface Project { format: 'lms-builder-project'; version: 1; name: string; activeId: string; spaces: Workspace[]; footerConfig?:FooterConfig; autoChecklist?:boolean; aiRoles?:AIRouting }
export function parseProject(text: string): Project {
  const p = JSON.parse(text);
  if (p?.format !== 'lms-builder-project' || p.version !== 1 || typeof p.name !== 'string' || !Array.isArray(p.spaces) || !p.spaces.length)
    throw new Error('El archivo no es un proyecto compatible del Builder.');
  const ids = new Set<string>();
  if(p.aiRoles!==undefined&&!validRouting(p.aiRoles))throw new Error('Las preferencias de AI control no son válidas.');
  if(p.autoChecklist!==undefined&&typeof p.autoChecklist!=='boolean')throw new Error('Configuración de pendientes automáticos inválida.');
  if(p.footerConfig!==undefined&&!validFooter(p.footerConfig))throw new Error('Configuración global de footer inválida.');
  for (const s of p.spaces) {
    if (!s || ['id','name','html','bg','style'].some(k => typeof s[k] !== 'string') || !s.id || !s.name.trim() || ids.has(s.id))
      throw new Error('El proyecto contiene espacios inválidos o duplicados.');
    ids.add(s.id);
    if(s.footerConfig!==undefined&&!validFooter(s.footerConfig))throw new Error('Configuración de footer de página inválida.');
    if(['bgColor','bgMargin'].some(k=>s[k]!==undefined&&typeof s[k]!=='string'))throw new Error('Configuración de fondo de página inválida.');
    if(s.tabColor!==undefined&&(typeof s.tabColor!=='string'||!/^#[0-9a-f]{6}$/i.test(s.tabColor)))throw new Error('Color de pestaña inválido.');
    if(s.notes!==undefined&&(!Array.isArray(s.notes)||s.notes.some((note:unknown)=>typeof note!=='string')))throw new Error('Notas de pestaña inválidas.');
    if(s.dismissedAutomaticTasks!==undefined&&(!Array.isArray(s.dismissedAutomaticTasks)||s.dismissedAutomaticTasks.some((id:unknown)=>typeof id!=='string'||!id.trim())))throw new Error('Pendientes descartados inválidos.');
    if(s.checklist!==undefined&&(!Array.isArray(s.checklist)||s.checklist.some((item:any)=>!item||typeof item.text!=='string'||typeof item.done!=='boolean'||['buttonId','mediaId'].some(key=>item[key]!==undefined&&(typeof item[key]!=='string'||!item[key].trim()))||(item.buttonId!==undefined&&item.mediaId!==undefined))))throw new Error('Checklist de pestaña inválida.');
  }
  if (!ids.has(p.activeId)) throw new Error('El espacio activo del proyecto no existe.');
  return p;
}
// Navigating between spaces does not alter authored content.
export const projectContent = (p: Project) => JSON.stringify({format:p.format,version:p.version,name:p.name,spaces:p.spaces,footerConfig:p.footerConfig,autoChecklist:p.autoChecklist,aiRoles:p.aiRoles});

// Page HTML is already serialized. Keep its immutable strings for comparison so
// checking the saved indicator never escapes every page into a second JSON file.
function projectMetadata(project: Project) {
  return projectContent({...project, spaces: project.spaces.map(space => ({...space, html: ''}))});
}
export function savedProjectState(project: Project) {
  return {metadata: projectMetadata(project), pages: project.spaces.map(space => space.html)};
}
export function matchesSavedProject(project: Project, saved: ReturnType<typeof savedProjectState> | null) {
  return saved !== null && project.spaces.length === saved.pages.length &&
    project.spaces.every((space, index) => space.html === saved.pages[index]) &&
    projectMetadata(project) === saved.metadata;
}

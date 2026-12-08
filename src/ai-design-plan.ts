import {maxDesignPages} from './ai-control-model';
import {IMPORT_LIMITS} from './document-plan';

export const designBatchSize = 2;
export const maxDesignSources = 25;
export type DesignSource = {
  id:string; kind:'file'|'link'; name:string; use:boolean; insert:boolean; text?:string;
};
export type DesignStep = {title:string; goal:string; practice:string; materials:string[]};
export type DesignOutline = {reason:string; pages:DesignStep[]};

export function designPageCount(value:unknown):number|null {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 1 || value > maxDesignPages)
    throw new Error('Escribe un número entero entre 1 y 20 o deja el campo vacío para que la IA sugiera la cantidad.');
  return value;
}

function field(value:unknown, max:number) {
  if (typeof value !== 'string' || !value.trim() || value.length > max) throw new Error('El plan contiene texto vacío o demasiado largo.');
  return value.trim();
}

// Only the checked text and descriptive metadata cross the provider boundary.
export function readDesignSources(value:unknown = []):DesignSource[] {
  if (!Array.isArray(value) || value.length > maxDesignSources) throw new Error('Puedes combinar hasta 25 materiales.');
  const ids = new Set<string>();
  let characters = 0, files = 0;
  return value.map(s => {
    if (!s || typeof s.id !== 'string' || !/^[a-zA-Z0-9_-]{1,64}$/.test(s.id) || ids.has(s.id) ||
        !['file','link'].includes(s.kind) || typeof s.use !== 'boolean' || typeof s.insert !== 'boolean' || !(s.use || s.insert))
      throw new Error('Revisa los materiales y elige cómo usar cada uno.');
    ids.add(s.id);
    if (s.kind === 'file' && ++files > IMPORT_LIMITS.files) throw new Error('Puedes seleccionar hasta cinco archivos.');
    const name = field(s.name,240);
    if (!s.use) return {id:s.id,kind:s.kind,name,use:false,insert:true};
    if (typeof s.text !== 'string' || !s.text.trim()) throw new Error('Falta texto para consultar «'+name+'».');
    characters += s.text.length;
    if (characters > IMPORT_LIMITS.characters) throw new Error('Los materiales de consulta superan 60 000 caracteres. Elige un fragmento o menos materiales.');
    return {id:s.id,kind:s.kind,name,use:true,insert:s.insert,text:s.text.trim()};
  });
}

export function readOutline(value:unknown, count:number|null, sources:DesignSource[]):DesignOutline {
  const input = value as Partial<DesignOutline>;
  const pages = input?.pages;
  if (!Array.isArray(pages) || !pages.length || pages.length > maxDesignPages || (count !== null && pages.length !== count))
    throw new Error('La cantidad de páginas del plan no coincide con la solicitada.');
  const insertable = new Set(sources.filter(s => s.insert).map(s => s.id));
  const placed = new Set<string>();
  const steps = pages.map(s => {
    if (!s || !Array.isArray(s.materials) || s.materials.some(id => typeof id !== 'string' || !insertable.has(id)))
      throw new Error('El plan hace referencia a materiales que no se eligieron para insertar.');
    const materials:string[]=[];
    for(const id of s.materials) {
      if(placed.has(id))continue;
      materials.push(id);placed.add(id);
    }
    return {title:field(s.title,100),goal:field(s.goal,350),practice:field(s.practice,500),materials};
  });
  // Keep every requested attachment even if the model misses a placement.
  for (const id of insertable) if (!placed.has(id)) steps[steps.length-1].materials.push(id);
  return {reason:field(input.reason,500),pages:steps};
}

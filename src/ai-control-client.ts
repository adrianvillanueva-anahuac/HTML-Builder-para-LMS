import {selectRole, type AIConnection, type AIProvider, type AIRouting, type RoleChoice, type AIRole, type AIModel} from './ai-control-model';

type PersonalConnection = AIConnection & {token?:string};
const storageKey='builder.personal-ai.session.v1';
function serviceBase() {
  const configured=import.meta.env.VITE_AI_CONTROL_URL?.trim();
  if(configured) {
    const url=new URL(configured);
    if(url.protocol!=='https:' || url.username || url.password || url.search || url.hash)throw new Error('La dirección del servicio personal debe usar HTTPS.');
    return url.href.replace(/\/$/,'');
  }
  if(!['localhost','127.0.0.1','[::1]'].includes(location.hostname))
    throw new Error('Falta conectar esta publicación al servicio de IA. Quien administra el Builder debe configurar VITE_AI_CONTROL_URL con la dirección HTTPS del servicio y volver a publicar. Mientras tanto puedes conectar tu API en el Builder local.');
  return new URL(import.meta.env.BASE_URL+'__ai-control',location.href).href.replace(/\/$/,'');
}
export function serviceSetupMessage() {
  try {serviceBase();return '';} catch(error) {return (error as Error).message;}
}

let connections:PersonalConnection[]=[];
try {
  const saved=JSON.parse(sessionStorage.getItem(storageKey) || '[]');
  if(Array.isArray(saved))connections=saved.filter(c=>c && typeof c.id==='string' && typeof c.name==='string' && ['openai','gemini'].includes(c.provider) && Array.isArray(c.models));
} catch { /* A private tab can still keep connections in memory. */ }
const listeners=new Set<()=>void>();
let currentRoles:()=>AIRouting=()=>({});
export function exposeProjectRoles(get:()=>AIRouting) {
  currentRoles=get;
  return ()=>{if(currentRoles===get)currentRoles=()=>({});};
}
export const projectRoles=()=>currentRoles();
export const getConnections=()=>connections;
export const subscribeConnections=(listener:()=>void)=>{listeners.add(listener);return ()=>{listeners.delete(listener);};};
function update(next:PersonalConnection[]) {
  connections=next;
  try {sessionStorage.setItem(storageKey,JSON.stringify(next));} catch { /* Keep the tab usable without storage. */ }
  listeners.forEach(listener=>listener());
}

async function post(action:string,body:unknown,token?:string,signal?:AbortSignal) {
  let response:Response;
  const url=serviceBase()+'/'+action;
  try {
    response=await fetch(url,{method:'POST',credentials:'omit',redirect:'error',cache:'no-store',signal,
      headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(body)});
  } catch (error) {
    if(signal?.aborted)throw error;
    throw new Error('No se pudo contactar al servicio de claves propias. Revisa la conexión.');
  }
  if(!response.headers.get('content-type')?.includes('application/json'))throw new Error('El servicio de claves propias no está disponible en esta dirección.');
  const data=await response.json();
  if(response.status===410 && token)update(connections.map(c=>c.token===token?{...c,token:undefined}:c));
  if(!response.ok)throw new Error(data.error || 'El servicio de IA no pudo completar la operación.');
  return data;
}
export async function connectPersonal(provider:AIProvider,name:string,key:string,id=crypto.randomUUID() as string,signal?:AbortSignal) {
  const {models,token}=await post('connect',{provider,key},undefined,signal) as {models:AIModel[];token:string};
  const connection={id,provider,name:name.trim(),models,token};
  const previous=connections.find(c=>c.id===id);
  update([...connections.filter(c=>c.id!==id),connection]);
  if(previous?.token)void post('disconnect',{},previous.token).catch(()=>{});
  return connection;
}
export async function verifyPersonal(id:string) {
  const c=connections.find(c=>c.id===id);
  if(c?.token)await post('status',{},c.token);
}
export async function disconnectPersonal(id:string) {
  const c=connections.find(c=>c.id===id);
  if(c?.token) {
    try {await post('disconnect',{},c.token);} catch(error) {
      if(connections.some(item=>item.token===c.token))throw error;
    }
  }
  update(connections.filter(item=>item.id!==id));
}
export function runRole(choice:RoleChoice,role:AIRole,request:Record<string,unknown>,signal?:AbortSignal) {
  const c=connections.find(item=>item.id===choice.connectionId && item.provider===choice.provider);
  if(!c?.token)throw new Error('Vuelve a conectar «'+choice.name+'» en AI control.');
  selectRole(c,role,choice.model,choice.level);
  return post('generate',{...request,model:choice.model,level:choice.level,role,consent:true},c.token,signal);
}


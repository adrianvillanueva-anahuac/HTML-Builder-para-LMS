import {Fragment, useEffect, useRef, useState, useSyncExternalStore, type FormEvent} from 'react';
import {createPortal} from 'react-dom';
import {connectPersonal, disconnectPersonal, getConnections, serviceSetupMessage, subscribeConnections, verifyPersonal} from './ai-control-client';
import {levelNames, modelsForRole, providerNames, roleNames, roles, selectRole, type AIConnection, type AILevel, type AIProvider, type AIRole, type AIRouting} from './ai-control-model';
import {AIPageDesigner} from './AIPageDesigner';
import type {PageProposal} from './ai-page-render';
import './ai-control.css';

type Props={view:string;open:(view:string)=>void;routing:AIRouting;onRouting:(routing:AIRouting)=>void;onInsert:(pages:PageProposal[])=>void;enabled:boolean};
type Profile=ReturnType<typeof getConnections>[number];
const roleReview:Record<AIRole,string>={
  pedagogy:'Revisa si la secuencia y la actividad permiten demostrar el objetivo en esta disciplina.',
  editorial:'Contrasta el borrador con las fuentes y revisa si la estructura ayuda al estudiante a usar el contenido.',
  images:'Revisa el primer dibujo y corrige su legibilidad y las relaciones que debe mostrar.',
};

function ConnectionForm({profile,onDone}:{profile?:AIConnection;onDone:(id:string)=>void}) {
  const [provider,setProvider]=useState<AIProvider>(profile?.provider || 'openai'),[name,setName]=useState(profile?.name || '');
  const [busy,setBusy]=useState(false),[error,setError]=useState('');
  const setup=serviceSetupMessage();
  const secret=useRef<HTMLInputElement>(null),work=useRef<AbortController|null>(null);
  useEffect(()=>()=>work.current?.abort(),[]);
  async function connect(event:FormEvent) {
    event.preventDefault();if(work.current || !secret.current || setup)return;
    const label=name.trim() || providerNames[provider];
    if(!profile && getConnections().some(c=>c.name.toLocaleLowerCase()===label.toLocaleLowerCase())){
      setError('Ya hay una conexión con ese nombre. Elige otro para distinguirlas.');return;
    }
    const job=new AbortController();work.current=job;setBusy(true);setError('');
    try {
      const result=await connectPersonal(provider,label,secret.current.value,profile?.id,job.signal);
      if(!job.signal.aborted){secret.current.value='';onDone(result.id);}
    }catch(e){if(!job.signal.aborted)setError((e as Error).message);}
    finally {work.current=null;if(!job.signal.aborted)setBusy(false);}
  }
  if(setup)return <div className="ai-connect-form"><h3>Conexiones de IA no disponibles</h3><p id="ai-service-notice" role="status">{setup}</p>
    <a href="https://github.com/adrianvillanueva-anahuac/HTML-Builder-para-LMS/blob/main/docs/ai-control.md#versión-publicada" target="_blank" rel="noopener noreferrer">Configurar el servicio para esta publicación</a></div>;
  return <form className="ai-connect-form" onSubmit={e=>void connect(e)}>
    <h3>{profile?'Reconectar '+profile.name:'Conectar una API personal'}</h3>
    <div className="ai-fields"><label>Proveedor<select value={provider} disabled={busy||!!profile} onChange={e=>setProvider(e.target.value as AIProvider)}>{Object.entries(providerNames).map(([id,name])=><option key={id} value={id}>{name}</option>)}</select></label>
      <label>Nombre de la conexión<input value={name} disabled={busy||!!profile} maxLength={48} placeholder={providerNames[provider]} onChange={e=>setName(e.target.value)}/></label></div>
    <label>Clave de API personal<input type="password" ref={secret} required disabled={busy} autoComplete="off" spellCheck={false} maxLength={2048}/></label>
    <small>La prueba consulta los modelos de tu cuenta. La clave permanece en memoria en el servicio durante la sesión y se excluye del proyecto.</small>
    <div className="ai-action-row"><button type="submit" className="ai-primary" disabled={busy}>{busy?'Probando conexión…':'Probar y conectar'}</button>
      <a href={provider==='openai'?'https://platform.openai.com/api-keys':'https://aistudio.google.com/apikey'} target="_blank" rel="noopener noreferrer">Obtener mi clave</a></div>
    {error&&<p role="alert">{error}</p>}
  </form>;
}

function RoleSettings({profile,routing,onRouting}:{profile:Profile;routing:AIRouting;onRouting:Props['onRouting']}) {
  const [move,setMove]=useState<AIRole[]>([]);
  function assign(requested:AIRole[],confirmed=false) {
    if(!confirmed && requested.some(role=>routing[role] && routing[role]!.connectionId!==profile.id)){setMove(requested);return;}
    const next={...routing};
    for(const role of requested) {
      const models=modelsForRole(profile,role);
      if(!models.length || next[role]?.connectionId===profile.id)continue;
      next[role]=selectRole(profile,role,models[0].id,'auto');
    }
    setMove([]);onRouting(next);
  }
  function unassign(role:AIRole) {const next={...routing};delete next[role];setMove([]);onRouting(next);}
  const supported=roles.filter(role=>modelsForRole(profile,role).length);
  return <div className="ai-role-settings">
    <div className="ai-section-heading"><h3>Funciones en este proyecto</h3>
      <button type="button" disabled={!supported.some(role=>routing[role]?.connectionId!==profile.id)} onClick={()=>assign(supported)}>Asignar todas las compatibles</button></div>
    {roles.map(role=>{
      const options=modelsForRole(profile,role),choice=routing[role],mine=choice?.connectionId===profile.id;
      const model=mine?options.find(item=>item.id===choice.model):undefined;
      return <div className="ai-role" key={role}>
        <label className="ai-checkbox"><input type="checkbox" checked={mine} disabled={!options.length&&!mine} onChange={e=>e.target.checked?assign([role]):unassign(role)}/>{roleNames[role]}</label>
        {mine&&<small>{roleReview[role]}</small>}
        {!options.length&&<small>Este catálogo no ofrece un modelo compatible.</small>}
        {!mine&&choice&&<small>Asignado a {choice.name}</small>}
        {mine&&<div className="ai-fields"><label>Modelo de {roleNames[role]}<select value={model?.id || ''} onChange={e=>{
          const selected=options.find(item=>item.id===e.target.value)!;
          onRouting({...routing,[role]:selectRole(profile,role,selected.id,selected.levels.includes(choice.level)?choice.level:'auto')});
        }}>{!model&&<option value="" disabled>Elige un modelo disponible</option>}{options.map(item=><option key={item.id}>{item.id}</option>)}</select></label>
        <label>{role==='images'?(model?.levels.includes('1K')?'Resolución':'Calidad de imagen'):'Nivel de razonamiento'}<select aria-label={'Ajuste de '+roleNames[role]} disabled={!model || (model.levels.length<2 && model.levels.includes(choice.level))} value={model?.levels.includes(choice.level)?choice.level:''} onChange={e=>onRouting({...routing,[role]:selectRole(profile,role,model!.id,e.target.value as AILevel)})}>
          {model&&!model.levels.includes(choice.level)&&<option value="" disabled>Elige un ajuste</option>}
          {(model?.levels || ['auto'] as AILevel[]).map(level=><option value={level} key={level}>{levelNames[level]}</option>)}</select></label></div>}
      </div>;
    })}
    {move.length>0&&<div className="ai-transfer" role="group" aria-label="Confirmar cambio de responsable">
      <p>Mover a {profile.name} {move.filter(role=>routing[role]&&routing[role]!.connectionId!==profile.id).map(role=>roleNames[role]+' (de '+routing[role]!.name+')').join(', ')}.</p>
      <div className="ai-action-row"><button type="button" className="ai-primary" onClick={()=>assign(move,true)}>Mover funciones</button><button type="button" onClick={()=>setMove([])}>Cancelar</button></div></div>}
  </div>;
}

function Panel({view,open,routing,onRouting,onInsert,profiles}:{profiles:Profile[]}&Omit<Props,'enabled'>) {
  const dialog=useRef<HTMLDialogElement>(null);
  const drag=useRef<{id:number;x:number;y:number}|null>(null);


  const [selected,setSelected]=useState(view==='manage'?(profiles[0]?.id || Object.values(routing)[0]?.connectionId || 'new'):view);
  const [error,setError]=useState(''),[working,setWorking]=useState(false),[confirmRemove,setConfirmRemove]=useState(false);
  const [reconnect,setReconnect]=useState(false);
  const choices=[...profiles];
  for(const role of roles){
    const saved=routing[role];
    if(saved&&!choices.some(c=>c.id===saved.connectionId))choices.push({id:saved.connectionId,name:saved.name,provider:saved.provider,models:[]});
  }
  const profile=choices.find(c=>c.id===selected);
  const quick=view!=='manage'&&view!=='design';
  useEffect(()=>{
    const el=dialog.current!,previous=document.activeElement as HTMLElement|null;
    if(quick&&previous){
      const rect=previous.getBoundingClientRect();
      el.style.setProperty('--ai-left',Math.max(8,Math.min(rect.left,window.innerWidth-452))+'px');
      el.style.setProperty('--ai-top',Math.min(rect.bottom+6,window.innerHeight/3)+'px');
    }
    el.showModal();return ()=>{el.close();if(previous?.isConnected)previous.focus();};
  },[quick]);
  useEffect(()=>{
    if(!profile?.token)return;
    let alive=true;
    void verifyPersonal(profile.id).catch(e=>{if(alive)setError((e as Error).message);});
    return ()=>{alive=false;};
  },[profile?.id,profile?.token]);
  function select(id:string){setSelected(id);setError('');setConfirmRemove(false);setReconnect(false);}
  async function remove(){
    if(!profile || working)return;
    setWorking(true);
    try{
      await disconnectPersonal(profile.id);
      const next={...routing};
      for(const role of roles)if(next[role]?.connectionId===profile.id)delete next[role];
      onRouting(next);if(quick)open('manage');else select('new');
    }catch(e){setError((e as Error).message);}
    finally{setWorking(false);}
  }
  return createPortal(<dialog ref={dialog} className={'ai-control-dialog'+(quick?' ai-quick':'')} aria-labelledby="ai-control-title" onCancel={e=>{e.preventDefault();open('');}}>
    <div className="ai-control-body"><header onPointerDown={e=>{
      if(view!=='design'||e.button!==0||!e.isPrimary||(e.target as Element).closest('button'))return;
      const el=dialog.current!,r=el.getBoundingClientRect();
      Object.assign(el.style,{inset:'auto',left:r.left+'px',top:r.top+'px',margin:'0'});
      drag.current={id:e.pointerId,x:e.clientX-r.left,y:e.clientY-r.top};
      e.currentTarget.setPointerCapture(e.pointerId);
    }} onPointerMove={e=>{
      const pos=drag.current,el=dialog.current;
      if(!el||pos?.id!==e.pointerId)return;
      el.style.left=Math.max(0,Math.min(window.innerWidth-el.offsetWidth,e.clientX-pos.x))+'px';
      el.style.top=Math.max(0,Math.min(window.innerHeight-el.offsetHeight,e.clientY-pos.y))+'px';
    }} onLostPointerCapture={()=>{drag.current=null;}}><h2 id="ai-control-title">{view==='design'?'Diseñar con IA':quick?profile?.name || 'Ajustes de conexión':'AI control'}</h2>
      <button type="button" title="Cerrar" aria-label="Cerrar AI control" onClick={()=>open('')}><span aria-hidden="true" className="material-symbols-outlined">close</span></button></header>
    {view==='design'?<AIPageDesigner routing={routing} onInsert={onInsert}/>:<>
      {!quick&&<div className="ai-profile-list" aria-label="Conexiones personales">{choices.map(c=><button type="button" key={c.id} aria-pressed={c.id===selected} onClick={()=>select(c.id)}>{c.name}{!c.token?' · reconectar':''}</button>)}
        <button type="button" disabled={!!serviceSetupMessage()} aria-pressed={selected==='new'} onClick={()=>select('new')}>+ Agregar conexión</button></div>}
      <Fragment key={profile?.id || 'new'}>{profile?.token&&!reconnect?<><div className="ai-connected"><span/>{providerNames[profile.provider]} · {profile.models.length} modelos disponibles</div>
        <RoleSettings profile={profile} routing={routing} onRouting={onRouting}/></>:
        <ConnectionForm profile={profile} onDone={select}/>}</Fragment>
      {profile&&<footer>{confirmRemove?<><span>Se liberarán sus funciones en este proyecto.</span><button type="button" disabled={working} onClick={()=>void remove()}>Confirmar desconexión</button><button type="button" onClick={()=>setConfirmRemove(false)}>Cancelar</button></>:<>
        {profile.token&&<button type="button" onClick={()=>setReconnect(!reconnect)}>{reconnect?'Volver a los ajustes':'Actualizar clave y catálogo'}</button>}
        <button type="button" onClick={()=>setConfirmRemove(true)}>Desconectar</button></>}</footer>}
      {roles.some(role=>routing[role])&&<button type="button" className="ai-primary" onClick={()=>open('design')}>Diseñar con IA</button>}
    </>}
    {error&&<p role="alert">{error}</p>}</div></dialog>,document.body);
}

export function AIControl(props:Props) {
  const profiles=useSyncExternalStore(subscribeConnections,getConnections);
  return <><div className="ai-connection-buttons">{props.enabled&&profiles.filter(p=>p.token).map(p=><button type="button" title={'Modelo y ajustes de '+p.name} aria-label={'Ajustes de '+p.name} aria-haspopup="dialog" aria-expanded={props.view===p.id} key={p.id} onClick={()=>props.open(p.id)}>{p.name}</button>)}</div>
    {props.enabled&&props.view&&<Fragment key={props.view}><Panel {...props} profiles={profiles}/></Fragment>}</>;
}


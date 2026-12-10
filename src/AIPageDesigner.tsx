import {useEffect, useMemo, useRef, useState} from 'react';
import {maxBriefLength, maxDesignPages, type AIRouting, type RoleChoice} from './ai-control-model';
import {runRole} from './ai-control-client';
import {publicIllustration, renderAIPage, type PageIllustration, type PageProposal} from './ai-page-render';
import {DesignMaterials} from './AIDesignMaterials';
import {prepareMaterials, type MaterialInput, type PageResource, type PreparedMaterials} from './ai-design-materials';
import {readOutline,designBatchSize,designPageCount, type DesignOutline} from './ai-design-plan';
import {planStudyPages, writeStudyPages} from './ai-design-workflow';

function PagePreview({page}:{page:PageProposal}) {
  const markup=useMemo(()=>{
    const root=renderAIPage(page);
    root.querySelectorAll('.block-toolbar,.image-placeholder,input,button:not(.tab-buttons-container button)').forEach(el=>el.remove());
    root.querySelectorAll('.editable-text').forEach(el=>el.classList.remove('editable-text'));
    return root.innerHTML;
  },[page]);
  return <div className="ai-page-preview" aria-label={'Vista previa de '+page.title} dangerouslySetInnerHTML={{__html:markup}}/>;
}

function Illustration({choice,initial,context,prepare,onWorking,onChange}:{choice:RoleChoice;initial:string;context?:string;
  prepare?:(signal:AbortSignal)=>Promise<PreparedMaterials>;onWorking?:(busy:boolean)=>void;
  onChange:(image?:PageIllustration,pending?:boolean,resources?:PageResource[])=>void}) {
  const [prompt,setPrompt]=useState(initial),[result,setResult]=useState(''),[url,setUrl]=useState(''),[alt,setAlt]=useState('');
  const [busy,setBusy]=useState(false),[error,setError]=useState('');
  const controller=useRef<AbortController|null>(null);
  const resources=useRef<PageResource[]>([]);
  useEffect(()=>()=>controller.current?.abort(),[]);
  async function generate() {
    if(!prompt.trim()||controller.current)return;
    const job=new AbortController();controller.current=job;setBusy(true);onWorking?.(true);setError('');onChange(undefined,true);
    try {
      const material=await prepare?.(job.signal);
      job.signal.throwIfAborted();
      const data=await runRole(choice,'images',{task:'image',brief:[prompt.trim(),context].filter(Boolean).join('\n\n'),materials:material?.sources},job.signal);
      if(job.signal.aborted)return;
      resources.current=material?.resources||[];
      setResult('data:'+data.mime+';base64,'+data.bytes);setUrl('');setAlt('');
    } catch(e) {if(!job.signal.aborted){setError((e as Error).message);onChange(undefined,!!result);}}
    finally {controller.current=null;if(!job.signal.aborted){setBusy(false);onWorking?.(false);}}
  }
  function attach() {
    try {const src=publicIllustration(url);onChange({url:src,alt:alt.trim()},false,resources.current);setError('');}
    catch(e){setError((e as Error).message);}
  }
  return <div className="ai-image-form">
    <label>Describe la ilustración<textarea value={prompt} maxLength={1500} onChange={e=>setPrompt(e.target.value)} rows={2}/></label>
    <button type="button" disabled={busy||!prompt.trim()} onClick={()=>void generate()}>{busy?'Generando imagen…':result?'Regenerar ilustración':'Generar una ilustración'}</button>
    <small>{choice.name} generará un borrador y revisará la imagen en una segunda solicitud. Ambas usan el saldo de esa cuenta.</small>
    {result&&<><img className="ai-generated-art" alt={alt} src={result}/>
      <a href={result} download={'ilustracion.'+(result.startsWith('data:image/jpeg')?'jpg':result.startsWith('data:image/webp')?'webp':'png')}>Descargar ilustración</a>
      <label>Dirección HTTPS para Brightspace<input type="url" placeholder="https://…" value={url} onChange={e=>{setUrl(e.target.value);onChange(undefined,true);}}/></label>
      <small>Sube la descarga a los archivos de tu curso o a tu alojamiento de medios. Pega una dirección accesible para tus alumnos.</small>
      <label>Texto alternativo<input value={alt} maxLength={300} placeholder="Describe qué muestra la imagen y qué ayuda a entender." onChange={e=>{setAlt(e.target.value);onChange(undefined,true);}}/></label>
      <div className="ai-action-row"><button type="button" disabled={!url.trim()||!alt.trim()||busy} onClick={attach}>Vincular a la página</button>
      <button type="button" disabled={busy} onClick={()=>{setResult('');setUrl('');setError('');onChange();}}>Descartar ilustración</button></div></>}
    {error&&<p role="alert">{error}</p>}
  </div>;
}

export function AIPageDesigner({routing,onInsert}:{routing:AIRouting;onInsert:(pages:PageProposal[])=>void}) {
  const [brief,setBrief]=useState(''),[quantity,setQuantity]=useState(''),[invalidNumber,setInvalidNumber]=useState(false);
  const [items,setItems]=useState<MaterialInput[]>([]),[pages,setPages]=useState<PageProposal[]>([]);
  const [tab,setTab]=useState(0),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false),[batch,setBatch]=useState(0);
  const [reason,setReason]=useState(''),[reviews,setReviews]=useState<string[]>([]),[error,setError]=useState('');
  const [suggestion,setSuggestion]=useState<{outline:DesignOutline;material:PreparedMaterials}|null>(null);
  const [pending,setPending]=useState<Record<number,boolean>>({}),[imageBusy,setImageBusy]=useState(false);
  const work=useRef<AbortController|null>(null);
  useEffect(()=>()=>{work.current?.abort();work.current=null;},[]);
  const textChoice=routing.pedagogy||routing.editorial;
  const reader=textChoice||routing.images;
  const readerRole=routing.pedagogy?'pedagogy':routing.editorial?'editorial':'images';
  const countError=invalidNumber || (!!quantity && (!Number.isInteger(Number(quantity))||Number(quantity)<1||Number(quantity)>maxDesignPages));
  const [comment,setComment]=useState(''),[fragment,setFragment]=useState('');
  const scope=useRef<number[]>([]);
  async function revise(){
    if(!suggestion||!textChoice||work.current||!comment.trim())return;
    const job=new AbortController();work.current=job;setBusy(true);setError('');
    try{
      const reply=await runRole(textChoice,readerRole,{task:'outline',phase:'review',brief:brief.trim()||'Revisa la propuesta pedagógica.',count:fragment?suggestion.outline.pages.length:null,materials:suggestion.material.sources,draft:suggestion.outline,feedback:comment,fragment},job.signal);
      job.signal.throwIfAborted();
      const outline=readOutline(reply,fragment?suggestion.outline.pages.length:null,suggestion.material.sources);
      if(fragment){
        if(!scope.current.includes(-1))outline.reason=suggestion.outline.reason;
        outline.pages=outline.pages.map((step,i)=>scope.current.includes(i)?{...step,materials:suggestion.outline.pages[i].materials}:suggestion.outline.pages[i]);
      }
      setSuggestion({...suggestion,outline});setComment('');setFragment('');setNotice('Propuesta actualizada.');
    }catch(e){if(!job.signal.aborted)setError((e as Error).message);}finally{work.current=null;setBusy(false);}
  }
  function clearPreview(){setComment('');setFragment('');
    setPages([]);setSuggestion(null);setPending({});setReason('');setReviews([]);setTab(0);setBatch(n=>n+1);setNotice('');setError('');
  }
  function prepare(signal:AbortSignal){
    return prepareMaterials(items,signal,textChoice?async source=>{const reply=await runRole(textChoice,readerRole,{task:'research',brief:brief||'Diseño pedagógico',source},signal);return reply.evidence;}:undefined);
  }
  async function generate(){
    if(work.current||countError||(!brief.trim()&&!items.length))return;
    const job=new AbortController();work.current=job;if(!suggestion)clearPreview();setError('');setBusy(true);
    try {
      const count=designPageCount(quantity===''?null:Number(quantity));
      setNotice('Preparando los materiales seleccionados…');
      const material=suggestion?.material||await prepare(job.signal);
      job.signal.throwIfAborted();
      const instruction=brief.trim()||'Diseña una secuencia para estudiar los materiales seleccionados.';
      const outline=suggestion?.outline||await planStudyPages(routing,instruction,count,material,job.signal,setNotice);
      job.signal.throwIfAborted();
      if(count===null&&!suggestion){setSuggestion({outline,material});setNotice('Revisa la cantidad sugerida antes de desarrollar las páginas.');return;}
      const result=await writeStudyPages(routing,instruction,outline,material,job.signal,setNotice);
      job.signal.throwIfAborted();setSuggestion(null);setPages(result.pages);setReason(result.reason);setReviews(result.reviews);
      const total=result.pages.length;
      setNotice((count===null?'Sugerencia de la IA · ':'Vista previa · ')+total+(total===1?' página':' páginas'));
    }catch(e){
      if(work.current===job){setNotice(job.signal.aborted?'Generación cancelada.':'');if(!job.signal.aborted)setError((e as Error).message);}
    }finally{if(work.current===job){work.current=null;setBusy(false);}}
  }
  function updateImage(index:number,image?:PageIllustration,waiting=false) {
    setPending(previous=>({...previous,[index]:waiting}));setPages(previous=>previous.map((p,i)=>i===index?{...p,image}:p));
  }
  if(!reader)return <p>Asigna una función a una conexión en AI control para comenzar.</p>;
  const recipients=[...new Set([routing.pedagogy?.name,routing.editorial?.name].filter(Boolean))].join(' y ');
  return <div className="ai-designer">
    {textChoice&&<><label>¿Qué quieres enseñar?<textarea value={brief} disabled={busy} onChange={e=>{clearPreview();setBrief(e.target.value);}} maxLength={maxBriefLength} rows={3} placeholder="Compara dos fuentes históricas con estudiantes de primer semestre."/></label>
      <div className="ai-count-row"><label className="ai-page-count">Páginas nuevas<input type="number" inputMode="numeric" min={1} max={maxDesignPages} step={1} disabled={busy} value={quantity} placeholder="Automático" aria-invalid={countError} aria-describedby="ai-count-help" onChange={e=>{
        clearPreview();setQuantity(e.target.value);setInvalidNumber(e.target.validity.badInput);
      }}/></label>
      <small id="ai-count-help">{countError?'Escribe un número entero entre 1 y 20.':'Deja el campo vacío para que la IA sugiera cuántas páginas necesita el contenido (máximo 20).'}</small></div></>}
    <DesignMaterials processed={!!suggestion||pages.length>0} items={items} disabled={busy||imageBusy} onChange={next=>{clearPreview();setItems(next);}}/>
    {textChoice?<><small>Al generar, se envían a {recipients} la indicación, el texto de consulta y los nombres de los recursos para insertar. El plan y las páginas pasan por un borrador y una revisión. La ampliación y la revisión de notas con faltantes pueden usar búsqueda web del proveedor. Cada solicitud usa el saldo de la conexión asignada.</small>
      {suggestion&&<section className="ai-suggested-plan"><div className="ai-selectable" onPointerUp={e=>{const s=window.getSelection();if(s?.rangeCount&&e.currentTarget.contains(s.getRangeAt(0).commonAncestorContainer)){const range=s.getRangeAt(0);scope.current=Array.from((e.currentTarget as HTMLElement).querySelectorAll('[data-scope]')).filter(n=>range.intersectsNode(n)).map(n=>Number(n.getAttribute('data-scope')));setFragment(s.toString().trim());}}}><h3>Propuesta de {suggestion.outline.pages.length} {suggestion.outline.pages.length===1?'página':'páginas'}</h3><p data-scope={-1}>{suggestion.outline.reason}</p>
        <ol>{suggestion.outline.pages.map((s,i)=><li key={i} data-scope={i}><strong>{s.title}</strong> · {s.goal}</li>)}</ol></div>
        <label>Comentario sobre {fragment?'el fragmento seleccionado':'toda la propuesta'}{fragment&&<q>{fragment}</q>}<textarea value={comment} maxLength={2000} disabled={busy} onChange={e=>setComment(e.target.value)} placeholder="Selecciona un fragmento o comenta la secuencia completa."/></label>
        {fragment&&<button type="button" onClick={()=>setFragment('')}>Comentar toda la propuesta</button>}
        <button type="button" disabled={busy||!comment.trim()} onClick={()=>void revise()}>Aplicar comentario</button>
        <small>Desarrollar y revisar estas páginas usa {2*Math.ceil(suggestion.outline.pages.length/designBatchSize)} solicitudes adicionales.</small></section>}
      <div className="ai-action-row"><button type="button" className="ai-primary" disabled={busy||countError||(!brief.trim()&&!items.length)} onClick={()=>void generate()}>{busy?'Generando…':suggestion?'Desarrollar páginas propuestas':quantity===''?'Sugerir páginas':'Generar vista previa'}</button>
      {busy&&<button type="button" onClick={()=>work.current?.abort()}>Cancelar generación</button>}</div></>:
      <div key={batch}><Illustration choice={routing.images!} initial="" prepare={prepare} onWorking={setImageBusy}
        onChange={(image,_pending,resources)=>setPages(image?[{title:'Ilustración',layout:'reading',sections:[],image,resources}]:[])}/></div>}
    <p role="status" aria-live="polite">{notice}</p>
    {error&&<p role="alert">{error}</p>}
    {!!pages.length&&<>{reason&&<p>{reason}</p>}
      <div className="ai-page-list" aria-label="Páginas propuestas">{pages.map((p,i)=><button type="button" key={i} aria-pressed={i===tab} onClick={()=>setTab(i)}>{p.title}</button>)}</div>
      <PagePreview page={pages[tab]}/>
      {reviews[tab]&&<details className="ai-review"><summary>Revisión del diseño</summary><p>{reviews[tab]}</p></details>}
      {routing.images&&textChoice&&pages.map((p,i)=><details className="ai-page-illustration" hidden={i!==tab} key={batch+'-'+i}><summary>Ilustración de esta página{p.image?' · vinculada':''}</summary><Illustration choice={routing.images!}
        initial={'Ilustración educativa sobre '+p.title} context={'Contenido de la página:\n'+p.sections.map(s=>s.heading+'\n'+s.text).join('\n').slice(0,7000)} onChange={(img,waiting)=>updateImage(i,img,waiting)}/></details>)}
      {Object.values(pending).some(Boolean)&&<small>Vincula o descarta las ilustraciones pendientes antes de insertar.</small>}
      <button type="button" className="ai-primary" disabled={busy||Object.values(pending).some(Boolean)} onClick={()=>{try{onInsert(pages);}catch(e){setError((e as Error).message);}}}>{pages.length===1?'Aceptar e insertar página':'Aceptar e insertar '+pages.length+' páginas'}</button></>}
  </div>;
}


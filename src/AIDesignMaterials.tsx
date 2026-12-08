import {useState} from 'react';
import {IMPORT_LIMITS} from './document-plan';
import {maxDesignSources} from './ai-design-plan';
import {fileTypes, type MaterialInput} from './ai-design-materials';

export function DesignMaterials({items,onChange,disabled}:{items:MaterialInput[];onChange:(items:MaterialInput[])=>void;disabled:boolean}){
  const [error,setError]=useState('');
  function change(id:string,patch:Partial<MaterialInput>) {
    onChange(items.map(item=>item.id===id?{...item,...patch}:item));setError('');
  }
  function addFiles(files:File[]) {
    const existing=items.flatMap(s=>s.file?[s.file]:[]);
    const fresh=files.filter(f=>!existing.some(e=>e.name===f.name&&e.size===f.size&&e.lastModified===f.lastModified));
    if(!fresh.length)return;
    if(fresh.some(f=>!Object.hasOwn(fileTypes,f.name.split('.').pop()!.toLowerCase())||!f.size||f.size>IMPORT_LIMITS.fileBytes)){
      setError('Elige archivos DOCX, Markdown, TXT o CSV de hasta 5 MB cada uno.');return;
    }
    if(existing.length+fresh.length>IMPORT_LIMITS.files || [...existing,...fresh].reduce((n,f)=>n+f.size,0)>IMPORT_LIMITS.totalBytes || items.length+fresh.length>maxDesignSources){
      setError('Puedes combinar hasta cinco archivos (12 MB en total) y 25 materiales en conjunto.');return;
    }
    onChange([...items,...fresh.map(file=>({id:crypto.randomUUID(),kind:'file' as const,name:file.name,file,use:true,insert:false}))]);setError('');
  }
  return <fieldset className="ai-materials" disabled={disabled}><legend>Archivos y enlaces</legend>
    <small>Consultar usa el material para diseñar. Al insertar, los enlaces compatibles se muestran como medios del Builder, los demás se abren como enlaces y los archivos se pueden descargar.</small>
    <div className="ai-material-actions"><label>Agregar archivos<input type="file" multiple accept=".docx,.md,.markdown,.txt,.csv" onChange={e=>{
      addFiles(Array.from(e.target.files||[]));e.target.value='';
    }}/></label><button type="button" disabled={items.length>=maxDesignSources} onClick={()=>{
      onChange([...items,{id:crypto.randomUUID(),kind:'link',name:'',url:'',use:true,insert:true}]);setError('');
    }}>Agregar enlace</button></div>
    {items.map((item,i)=><div className="ai-material" key={item.id}>
      <div className="ai-section-heading"><strong>{item.kind==='file'?item.name:'Enlace '+(i+1)}</strong><button type="button" aria-label={'Quitar '+(item.name||'enlace '+(i+1))} onClick={()=>onChange(items.filter(s=>s.id!==item.id))}>Quitar</button></div>
      {item.kind==='link'&&<><label>Dirección del enlace<input type="url" placeholder="https://…" value={item.url} onChange={e=>change(item.id,{url:e.target.value})}/></label>
        <label>Nombre para el estudiante (opcional)<input maxLength={240} value={item.name} onChange={e=>change(item.id,{name:e.target.value})}/></label></>}
      <label>Uso del material<select value={item.use?(item.insert?'both':'use'):'insert'} onChange={e=>change(item.id,{use:e.target.value!=='insert',insert:e.target.value!=='use'})}>
        <option value="use">Consultar para diseñar</option><option value="insert">Insertar en la página</option><option value="both">Consultar e insertar</option>
      </select></label>
      {item.kind==='link'&&item.use&&<details><summary>Usar un fragmento del enlace</summary><label>Texto para consultar<textarea rows={3} value={item.excerpt||''} onChange={e=>change(item.id,{excerpt:e.target.value})} placeholder="Útil para un PDF, un video o una página que pide acceso."/></label></details>}
    </div>)}
    {error&&<p role="alert">{error}</p>}
  </fieldset>;
}

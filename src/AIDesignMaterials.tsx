import {useEffect,useState} from 'react';
import {IMPORT_LIMITS} from './document-plan';
import {maxDesignSources} from './ai-design-plan';
import type {MaterialInput} from './ai-design-materials';
import {parseMediaInput,resourceMedia} from './resource-media';
import {fileTypes,materialType} from './material-formats';

function linkLabel(value:string){
  if(!value.trim())return null;
  let media;try{media=resourceMedia(new URL(value));}catch{}
  const labels={embed_youtube:['smart_display','YouTube'],embed_vimeo:['movie','Vimeo'],embed_genially:['interactive_space','Genially'],embed_canva:['slideshow','Canva'],embed_sketchfab:['view_in_ar','Sketchfab'],embed_gamma:['slideshow','Gamma'],imagen_suelta:['image','Imagen dinámica']};
  const [icon,label]=media?labels[media.type]:['link_off','Enlace incompatible. Pega la dirección de un medio que admita el Builder.'];
  return <><span className="material-symbols-outlined" aria-hidden="true">{icon}</span> {label}</>;

}
export function DesignMaterials({items,onChange,disabled,processed}:{items:MaterialInput[];onChange:(items:MaterialInput[])=>void;disabled:boolean;processed:boolean}){
  const [error,setError]=useState('');
  function change(id:string,patch:Partial<MaterialInput>) {
    onChange(items.map(item=>item.id===id?{...item,...patch}:item));setError('');
  }
  const [loading,setLoading]=useState(false);
  const [editingLink,setEditingLink]=useState('');
  useEffect(()=>{if(processed)setEditingLink('');},[processed]);
  const hasFiles=items.some(item=>item.file);
  async function addFiles(files:File[]) {
    const existing=items.flatMap(s=>s.file?[s.file]:[]);
    const fresh=files.filter(f=>!existing.some(e=>e.name===f.name&&e.size===f.size&&e.lastModified===f.lastModified));
    if(!fresh.length)return;
    if(fresh.some(f=>!materialType(f)||!f.size||f.size>IMPORT_LIMITS.fileBytes)){
      setError('Elige archivos compatibles de hasta 5 MB cada uno. Para Office antiguo, guarda una copia en DOCX, XLSX o PPTX.');return;
    }
    if(existing.length+fresh.length>IMPORT_LIMITS.files || [...existing,...fresh].reduce((n,f)=>n+f.size,0)>IMPORT_LIMITS.totalBytes || items.length+fresh.length>maxDesignSources){
      setError('Puedes combinar hasta cinco archivos (12 MB en total) y 25 materiales en conjunto.');return;
    }
    if(loading)return;
    setLoading(true);
    try{await Promise.all(fresh.map(file=>file.arrayBuffer()));}
    catch{setError('No se pudo leer el archivo. Vuelve a seleccionarlo.');return;}
    finally{setLoading(false);}
    onChange([...items,...fresh.map(file=>({id:crypto.randomUUID(),kind:'file' as const,name:file.name,file,use:true,synthesize:true,insert:false}))]);setError('');
  }
  const renderItem=(item:MaterialInput,i:number)=><div className="ai-material" key={item.id}>
      <div className="ai-section-heading"><strong>{item.file&&<span className="ai-format-tag" data-ext={item.file.name.split('.').pop()?.toLowerCase()}><span className="material-symbols-outlined" aria-hidden="true">{/\.(xlsx|ods|csv|tsv)$/i.test(item.name)?'table_chart':/\.(pptx|odp)$/i.test(item.name)?'slideshow':/\.pdf$/i.test(item.name)?'picture_as_pdf':'description'}</span>{item.file.name.split('.').pop()?.toUpperCase()}</span>}{item.kind==='file'?item.name:item.name||'Enlace '+(i+1)}</strong>{item.kind==='link'&&<button type="button" aria-expanded={editingLink===item.id} onClick={()=>setEditingLink(editingLink===item.id?'':item.id)}>{editingLink===item.id?'Contraer':'Editar'}</button>}<button type="button" aria-label={'Quitar '+(item.name||'enlace '+(i+1))} onClick={()=>onChange(items.filter(s=>s.id!==item.id))}>Quitar</button></div>
      {item.kind==='link'&&editingLink===item.id&&<><label>Enlace o código de inserción<input type="url" placeholder="https://…" value={item.url} onChange={e=>{
          const value=e.target.value,parsed=parseMediaInput(value);
          change(item.id,{url:parsed?.href??value,...(!item.customTitle?{name:parsed?.title||''}:{})});
        }}/></label>
        <label>Título o tema del medio (opcional)<input maxLength={240} value={item.name} onChange={e=>change(item.id,{name:e.target.value,customTitle:true})}/></label></>}
      {item.kind==='file'?<div className="ai-options">
      <label><input type="checkbox" checked={item.insert} onChange={e=>change(item.id,{insert:e.target.checked})}/>Insertar contenido en la página</label>
      <label><input type="checkbox" checked={!!item.expand} onChange={e=>change(item.id,{expand:e.target.checked,use:e.target.checked||!!item.synthesize})}/>Ampliar con investigación IA</label>
      <label><input type="checkbox" checked={item.synthesize??item.use} onChange={e=>change(item.id,{synthesize:e.target.checked,use:e.target.checked||!!item.expand})}/>Sintetizar con IA</label>
      <label><input type="checkbox" checked={!!item.notes} onChange={e=>change(item.id,{notes:e.target.checked})}/>Usar notas como orientación</label>
      </div>:null}
      {item.file&&materialType(item.file)==='application/pdf'&&<label className="ai-checkbox"><input type="checkbox" checked={!!item.downloadPdf} onChange={e=>change(item.id,{downloadPdf:e.target.checked})}/> Ofrecer PDF descargable</label>}
      {item.kind==='link'&&item.insert&&item.url&&<small role="status">{linkLabel(item.url)}</small>}
    </div>;
  return <fieldset className="ai-materials" disabled={disabled||loading}
    onDragOver={e=>{if(e.dataTransfer.types.includes('Files')){e.preventDefault();e.stopPropagation();e.dataTransfer.dropEffect=disabled?'none':'copy';}}}
    onDrop={e=>{if(e.dataTransfer.types.includes('Files')){e.preventDefault();e.stopPropagation();if(!disabled)addFiles(Array.from(e.dataTransfer.files));}}}><legend>Archivos y enlaces</legend>
    <div className="ai-source-columns"><section><h4>Documentos</h4><div className={"ai-material-actions"+(hasFiles?" ai-upload-compact":"")}><label className={"ai-drop-circle"+(loading?" loading":"")}>{hasFiles&&'Agregar archivos'}<span className="ai-drop-icons" aria-hidden="true">{['description','table_chart','slideshow','picture_as_pdf'].map(icon=><span key={icon} className="material-symbols-outlined">{icon}</span>)}</span><input aria-label="Agregar archivos" type="file" multiple accept={Object.keys(fileTypes).map(ext=>'.'+ext).join(',')+',text/*'} onChange={e=>{
      addFiles(Array.from(e.target.files||[]));e.target.value='';
    }}/></label><div className="ai-drop-copy"><strong aria-live="polite">{loading?"Leyendo archivos…":"Arrastra archivos o pulsa el círculo"}</strong><p>Office, OpenDocument, PDF, Markdown y texto. Exporta los documentos de Google a uno de estos formatos.</p></div></div>
    {items.filter(item=>item.kind==='file').map(renderItem)}</section>
    <section><h4>Enlaces de medios</h4><button type="button" disabled={items.length>=maxDesignSources} onClick={()=>{
      const id=crypto.randomUUID();setEditingLink(id);onChange([...items,{id,kind:'link',name:'',url:'',use:false,insert:true}]);setError('');
    }}>Agregar enlace</button>
    {items.filter(item=>item.kind==='link').map(renderItem)}</section></div>
    {error&&<p role="alert">{error}</p>}
  </fieldset>;
}

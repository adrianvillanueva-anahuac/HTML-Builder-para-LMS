import {useEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {tutorialVideos,loadTutorialPlaylist,tutorialPlaylistURL,type TutorialEntry} from './tutorial-catalog';
import './tutorial-video.css';
export function TutorialVideo({onClose,catalog=false}:{onClose:()=>void;catalog?:boolean}){
 const dialog=useRef<HTMLDialogElement>(null);
 const [videos,setVideos]=useState<readonly TutorialEntry[]>(tutorialVideos);
 const [catalogStatus,setCatalogStatus]=useState('Consultando la playlist…');
 useEffect(()=>{
  if(!catalog)return;
  const controller=new AbortController();
  loadTutorialPlaylist(controller.signal).then(entries=>{
   if(controller.signal.aborted)return;
   if(entries.length){setVideos(entries);setCatalogStatus('');}
   else setCatalogStatus('La playlist todavía no devuelve videos disponibles. Puedes ver el tutorial inicial.');
  }).catch(()=>{if(!controller.signal.aborted)setCatalogStatus('No pudimos actualizar la playlist. Puedes ver el tutorial inicial.');});
  return()=>controller.abort();
 },[catalog]);
 const [selected,setSelected]=useState<TutorialEntry|null>(()=>catalog?null:tutorialVideos[0]);
 const lastVideo=useRef<string|null>(null);
 const heading=useRef<HTMLHeadingElement>(null);
 useEffect(()=>{
  const previous=document.activeElement as HTMLElement|null;
  const modal=dialog.current;modal?.showModal();
  return()=>{modal?.close();if(previous?.isConnected)previous.focus();};
 },[]);
 const back=()=>{setSelected(null);};
 useEffect(()=>{
  if(selected){lastVideo.current=selected.id;heading.current?.focus();}
  else if(lastVideo.current)dialog.current?.querySelector<HTMLButtonElement>(`[data-video-id="${lastVideo.current}"]`)?.focus();
 },[selected]);
 return createPortal(<dialog ref={dialog} className="tutorial-video" aria-labelledby="tutorial-video-title" aria-describedby="tutorial-video-subtitle" onCancel={event=>{event.preventDefault();onClose();}} onClick={event=>{if(event.target===event.currentTarget){const r=event.currentTarget.getBoundingClientRect();if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)onClose();}}}>
  <button type="button" className="tutorial-video-close" aria-label="Cerrar tutorial" onClick={onClose} autoFocus><span className="material-symbols-outlined" aria-hidden="true">close</span></button>
  {catalog&&selected&&<button type="button" className="tutorial-catalog-back" onClick={back}><span className="material-symbols-outlined" aria-hidden="true">arrow_back</span>Todos los videos</button>}
  <header><h2 ref={heading} tabIndex={-1} id="tutorial-video-title">{selected?.title||'Tutoriales en video'}</h2><p id="tutorial-video-subtitle">{selected?.description||'Aprende a diseñar y publicar con el Builder'}</p></header>
  {catalog&&!selected&&<div className="tutorial-catalog-status"><p role="status">{catalogStatus}</p><a href={tutorialPlaylistURL} target="_blank" rel="noopener noreferrer">Ver playlist en YouTube ↗</a></div>}
  {selected?<div className="tutorial-video-player"><iframe key={selected.id} title={`${selected.title} — ${selected.description}`} src={`https://www.youtube.com/embed/${selected.id}?autoplay=1&rel=0&playsinline=1`} allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" referrerPolicy="strict-origin-when-cross-origin" allowFullScreen/></div>:<div className="tutorial-catalog-grid">{videos.map(video=><button type="button" key={video.id} data-video-id={video.id} className="tutorial-catalog-card" onClick={()=>setSelected(video)} aria-label={`Reproducir: ${video.title}. ${video.description}`}><div className="tutorial-catalog-thumbnail"><img src={`https://i.ytimg.com/vi/${video.id}/hqdefault.jpg`} alt="" loading="lazy"/><span className="material-symbols-outlined" aria-hidden="true">play_circle</span></div><strong>{video.title}</strong><span>{video.description}</span></button>)}</div>}
 </dialog>,document.body);
}

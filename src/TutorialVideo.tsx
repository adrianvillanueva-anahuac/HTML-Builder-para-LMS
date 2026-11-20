import {useEffect,useRef} from 'react';
import {createPortal} from 'react-dom';
import './tutorial-video.css';
export function TutorialVideo({onClose}:{onClose:()=>void}){
 const dialog=useRef<HTMLDialogElement>(null);
 useEffect(()=>{const previous=document.activeElement as HTMLElement|null;dialog.current?.showModal();return()=>{dialog.current?.close();previous?.focus();};},[]);
 return createPortal(<dialog ref={dialog} className="tutorial-video" aria-labelledby="tutorial-video-title" aria-describedby="tutorial-video-subtitle" onCancel={event=>{event.preventDefault();onClose();}} onClick={event=>{if(event.target===event.currentTarget){const r=event.currentTarget.getBoundingClientRect();if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)onClose();}}}>
  <button type="button" className="tutorial-video-close" aria-label="Cerrar tutorial" onClick={onClose} autoFocus><span className="material-symbols-outlined" aria-hidden="true">close</span></button>
  <header><h2 id="tutorial-video-title">Funciones básicas del Builder</h2><p id="tutorial-video-subtitle">Exporta a Brightspace</p></header>
  <div className="tutorial-video-player"><iframe title="Funciones básicas del Builder — Exporta a Brightspace" src="https://www.youtube.com/embed/L6_3H0Gaetc?autoplay=1&rel=0&playsinline=1" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" referrerPolicy="strict-origin-when-cross-origin" allowFullScreen/></div>
 </dialog>,document.body);
}

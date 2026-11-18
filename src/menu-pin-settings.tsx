import {useState} from 'react';
const legacyPinColors=['#f7e6da','#e9e2f2','#e3e7eb','#eeeeee'];
export const pinColors=['#ffc49b','#c9b2e4','#b4c1cf','#d1d1d1'];
export const pinGlowColors=['#ff5900','#8053b5','#64748b','#929292'];
export const pinDurationLabel=(duration:number)=>`${Number((duration/1000).toFixed(2))} s`;
export type PinSettings={enabled:boolean;primary:{color:string;duration:number};secondary:{color:string;duration:number}};
export const defaultPinSettings:PinSettings={enabled:false,primary:{color:pinColors[1],duration:1500},secondary:{color:pinColors[0],duration:1500}};
export function readPinSettings():PinSettings {
  try {const data=JSON.parse(localStorage.getItem('builder-menu-timing')||'null');return normalizePinSettings(data);}catch{return normalizePinSettings(null);}
}
export function normalizePinSettings(data:any):PinSettings {
  const group=(value:any,fallback:PinSettings['primary'])=>({color:pinColors.includes(value?.color)?value.color:pinColors[legacyPinColors.indexOf(value?.color)]||fallback.color,duration:typeof value?.duration==='number'&&Number.isFinite(value.duration)?Math.max(500,Math.min(5000,value.duration)):fallback.duration});
  return {enabled:data?.enabled===true,primary:group(data?.primary,defaultPinSettings.primary),secondary:group(data?.secondary,defaultPinSettings.secondary)};
}
export function MenuPinSettings(){
 const [settings,setSettings]=useState(readPinSettings);
 const update=(next:PinSettings)=>{setSettings(next);try{localStorage.setItem('builder-menu-timing',JSON.stringify(next));}catch{}window.dispatchEvent(new Event('builder-menu-timing'));};
 return <details className="menu-pin-settings"><summary>Menús fijados con temporizador</summary><label><input type="checkbox" checked={settings.enabled} onChange={e=>update({...settings,enabled:e.target.checked})}/> Activar temporizador</label><p>Preferencia de este navegador. Al terminar, vuelve el roll over.</p>{(['primary','secondary'] as const).map(key=><fieldset key={key} disabled={!settings.enabled}><legend>{key==='primary'?'Menús principales':'Menús secundarios'}</legend><label>Duración: {pinDurationLabel(settings[key].duration)}<input aria-label={`Duración de menús ${key==='primary'?'principales':'secundarios'}`} type="range" min="0.5" max="5" step="0.05" aria-valuetext={pinDurationLabel(settings[key].duration)} value={settings[key].duration/1000} onChange={e=>update({...settings,[key]:{...settings[key],duration:Math.round(Number(e.target.value)*1000)}})}/></label><div>{pinColors.map((color,i)=><button type="button" key={color} aria-label={`${['Naranja','Morado','Gris oscuro','Gris claro'][i]} para menús ${key==='primary'?'principales':'secundarios'}`} aria-pressed={settings[key].color===color} style={{background:color,width:28,height:28,border:settings[key].color===color?'2px solid #5d428c':'1px solid #bbb',borderRadius:20,marginRight:8}} onClick={()=>update({...settings,[key]:{...settings[key],color}})}/>)}</div></fieldset>)}</details>;
}

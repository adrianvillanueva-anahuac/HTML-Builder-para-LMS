export const tutorialPlaylistId='PLPTZdRYyVy-Q';
export const tutorialPlaylistURL=`https://www.youtube.com/playlist?list=${tutorialPlaylistId}`;
export type TutorialEntry={id:string;title:string;description:string};
export const tutorialVideos:readonly TutorialEntry[]=[{id:'L6_3H0Gaetc',title:'Funciones básicas del Builder',description:'Exporta a Brightspace'}];
export function playlistEntries(ids:unknown):TutorialEntry[]{
 if(!Array.isArray(ids))return [];
 return [...new Set(ids.filter((id):id is string=>typeof id==='string'&&/^[\w-]{11}$/.test(id)))].map((id,index)=>tutorialVideos.find(video=>video.id===id)||{id,title:`Tutorial ${index+1}`,description:'HTML Builder para LMS'});
}
type PlaylistPlayer={getPlaylist:()=>string[];cuePlaylist:(options:{list:string;listType:string})=>void;destroy:()=>void};
type YouTubeAPI={Player:new(element:HTMLElement,options:Record<string,unknown>)=>PlaylistPlayer};
let apiPromise:Promise<YouTubeAPI>|undefined;
function youtubeAPI():Promise<YouTubeAPI>{
 const host=window as typeof window&{YT?:YouTubeAPI;onYouTubeIframeAPIReady?:()=>void};
 if(host.YT?.Player)return Promise.resolve(host.YT);
 if(apiPromise)return apiPromise;
 apiPromise=new Promise((resolve,reject)=>{
  const script=document.createElement('script');const previous=host.onYouTubeIframeAPIReady;
  const finish=()=>{clearTimeout(timeout);if(host.onYouTubeIframeAPIReady===ready)host.onYouTubeIframeAPIReady=previous;};
  const fail=()=>{finish();script.remove();apiPromise=undefined;reject(new Error('No se pudo consultar YouTube.'));};
  const ready=()=>{finish();previous?.();if(host.YT?.Player)resolve(host.YT);else fail();};
  const timeout=setTimeout(fail,12000);host.onYouTubeIframeAPIReady=ready;
  script.src='https://www.youtube.com/iframe_api';script.onerror=fail;document.head.append(script);
 });return apiPromise;
}
/** Read the owner's current ordering through the official player API, without playing. */
export async function loadTutorialPlaylist(signal:AbortSignal):Promise<TutorialEntry[]>{
 const api=await youtubeAPI();if(signal.aborted)throw new DOMException('Cancelado','AbortError');
 return new Promise((resolve,reject)=>{
  const shell=document.createElement('div');shell.style.cssText='position:fixed;left:-1000px;top:0;width:200px;height:200px;pointer-events:none';shell.inert=true;shell.setAttribute('aria-hidden','true');
  const mount=document.createElement('div');shell.append(mount);document.body.append(shell);
  let player:PlaylistPlayer|undefined,done=false,interval:ReturnType<typeof setInterval>|undefined;
  const finish=(videos?:TutorialEntry[],error?:Error)=>{if(done)return;done=true;clearTimeout(timeout);clearInterval(interval);signal.removeEventListener('abort',abort);player?.destroy();shell.remove();if(error)reject(error);else resolve(videos||[]);};
  const abort=()=>finish(undefined,new DOMException('Cancelado','AbortError'));
  const read=()=>{const videos=playlistEntries(player?.getPlaylist());if(videos.length)finish(videos);};
  const timeout=setTimeout(()=>finish([]),10000);signal.addEventListener('abort',abort,{once:true});
  try{player=new api.Player(mount,{width:200,height:200,playerVars:{autoplay:0,origin:location.origin},events:{onReady:()=>{if(done)return;player?.cuePlaylist({list:tutorialPlaylistId,listType:'playlist'});interval=setInterval(read,250);},onStateChange:read,onError:()=>finish([])}});}catch(error){finish(undefined,error instanceof Error?error:new Error('No se pudo consultar la lista.'));}
 });
}

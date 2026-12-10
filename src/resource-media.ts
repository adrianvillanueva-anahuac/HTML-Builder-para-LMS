export type ResourceMedia = {
  type:'embed_youtube'|'embed_vimeo'|'embed_canva'|'embed_genially'|'embed_sketchfab'|'embed_gamma'|'imagen_suelta';
  src:string;
};

function youtube(url:URL):ResourceMedia|null {
  const path=url.pathname.replace(/\/$/,'');
  const id=url.hostname==='youtu.be' ? path.slice(1) :
    path==='/watch' ? url.searchParams.get('v') : /^\/(?:embed|shorts|live|v)\/([^/]+)$/.exec(path)?.[1];
  const list=url.searchParams.get('list');
  const video=!!id && id!=='videoseries' && /^[\w-]{11}$/.test(id);
  const playlist=!!list && /^[\w-]+$/.test(list);
  if(!video && !(playlist && ['/playlist','/embed/videoseries','/embed'].includes(path)))return null;
  const embed=new URL('https://www.youtube.com/embed/'+(video?id:'videoseries'));
  if(playlist)embed.searchParams.set('list',list);
  const time=url.searchParams.get('start') || url.searchParams.get('t') || new URLSearchParams(url.hash.slice(1)).get('t') || '';
  const parts=/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/.exec(time);
  if(parts){
    const seconds=Number(parts[1]||0)*3600+Number(parts[2]||0)*60+Number(parts[3]||0);
    if(seconds>0 && Number.isSafeInteger(seconds))embed.searchParams.set('start',String(seconds));
  }
  return {type:'embed_youtube',src:embed.href};
}

/** Only addresses for identifiable resources become players. Provider home and account pages stay links. */
export function resourceMedia(url:URL):ResourceMedia|null {
  if(url.protocol!=='https:' || url.username || url.password || url.port)return null;
  const host=url.hostname.replace(/^www\./,''),path=url.pathname.replace(/\/$/,'');
  switch(host){
    case 'youtu.be': case 'youtube.com': case 'm.youtube.com': case 'music.youtube.com': case 'youtube-nocookie.com':
      return youtube(url);
    case 'player.vimeo.com': case 'vimeo.com': {
      const match=host==='player.vimeo.com' ? /^\/video\/(\d+)$/.exec(path) :
        /^\/(?:channels\/[^/]+\/|groups\/[^/]+\/videos\/)?(\d+)(?:\/([a-z\d]+))?$/i.exec(path);
      if(!match)return null;
      const embed=new URL('https://player.vimeo.com/video/'+match[1]);
      const hash=match[2] || url.searchParams.get('h');
      if(hash && /^[a-z\d]+$/i.test(hash))embed.searchParams.set('h',hash);
      return {type:'embed_vimeo',src:embed.href};
    }
    case 'canva.com': {
      const match=/^(\/design\/[\w-]+(?:\/[\w-]+)?)\/(?:view|edit|watch)$/.exec(path);
      return match ? {type:'embed_canva',src:'https://www.canva.com'+match[1]+'/view?embed'} : null;
    }
    case 'view.genially.com': case 'view.genial.ly':
      return /^\/[a-f\d]{24}(?:\/[\w%-]+)*$/i.test(path) ? {type:'embed_genially',src:url.href} : null;
    case 'sketchfab.com': {
      const match=/^\/(?:3d-models\/(?:[^/]+-)?([a-f\d]{32})|models\/([a-f\d]{32})(?:\/embed)?)$/i.exec(path);
      return match ? {type:'embed_sketchfab',src:'https://sketchfab.com/models/'+(match[1]||match[2])+'/embed'} : null;
    }
    case 'gamma.app': {
      const match=/^\/(?:embed\/|docs\/(?:[^/]+-)?)([a-z\d]{10,24})$/i.exec(path);
      return match ? {type:'embed_gamma',src:'https://gamma.app/embed/'+match[1]} : null;
    }
    default:
      return /\.(?:png|jpe?g|gif|webp|avif|svg)$/i.test(url.pathname) ? {type:'imagen_suelta',src:url.href} : null;
  }
}

export function parseMediaInput(value:string){
  let href=value.trim(), title='';
  if(href.startsWith('<')){
    const fragment=document.createElement('template');
    fragment.innerHTML=href;
    const node=fragment.content.querySelector('iframe[src],img[src],a[href]');
    if(!node)return null;
    href=node.getAttribute('src')||node.getAttribute('href')||'';
    title=node.getAttribute('title')||node.getAttribute('alt')||fragment.content.querySelector('a[href]')?.textContent||'';
  }
  try{
    const url=new URL(href),media=resourceMedia(url);
    if(!media)return null;
    const slug=url.pathname.split('/').filter(Boolean).pop()||'';
    const pathTitle=media.type==='imagen_suelta'?slug.replace(/\.[^.]+$/,''):
      /\/(3d-models|docs)\//.test(url.pathname)?slug.replace(/-[a-z0-9]{10,32}$/i,''):
      media.type==='embed_genially'&&url.pathname.split('/').length>2?slug:'';
    title=title.trim()||url.searchParams.get('title')||decodeURIComponent(pathTitle).replace(/[-_]/g,' ');
    return {href:url.href,title:title.trim().slice(0,240)};
  }catch{return null;}
}

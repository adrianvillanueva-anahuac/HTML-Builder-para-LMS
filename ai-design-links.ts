import {lookup} from 'node:dns/promises';
import {get} from 'node:https';
import {isIP} from 'node:net';
import type {IncomingMessage} from 'node:http';
import ipaddr from 'ipaddr.js';
import {ProviderError} from './ai-control-providers';

const maxBytes=2*1024*1024;
const redirectCodes=new Set([301,302,303,307,308]);
const badLink=()=>new ProviderError(400,'Elige una dirección HTTPS pública que se pueda abrir sin iniciar sesión.');

export function isPublicDesignAddress(address:string) {
  if (!ipaddr.isValid(address)) return false;
  const ip=ipaddr.parse(address);
  return ip.range()==='unicast' && (ip.kind()==='ipv4' || (ip.toByteArray()[0] & 0xe0)===0x20);
}

function publicURL(value:string, base?:URL) {
  let url:URL;
  try {url=new URL(value,base);} catch {throw badLink();}
  const host=url.hostname.toLowerCase().replace(/\.$/,'');
  if(url.protocol!=='https:' || url.port || url.username || url.password || host==='localhost' || /\.(?:localhost|local|internal)$/.test(host))
    throw badLink();
  return url;
}

async function openPublicPage(url:URL,signal:AbortSignal):Promise<IncomingMessage> {
  const hostname=url.hostname.replace(/^\[|\]$/g,'');
  const addresses=isIP(hostname)?[{address:hostname,family:isIP(hostname)}]:await lookup(hostname,{all:true});
  if(!addresses.length || addresses.some(a=>!isPublicDesignAddress(a.address)))throw badLink();
  // Connect to the checked address. TLS and Host still identify the original site.
  const peer=addresses.find(a=>a.family===4) ?? addresses[0];
  signal.throwIfAborted();
  return new Promise((resolve,reject)=>{
    const req=get({hostname:peer.address,port:443,servername:isIP(hostname)?undefined:hostname,
      path:url.pathname+url.search,agent:false,signal,
      headers:{Host:url.host,Accept:'text/html, text/plain, text/markdown, text/csv','Accept-Encoding':'identity'}},resolve);
    req.once('error',reject);
  });
}

export async function readPublicDesignLink(value:unknown,parentSignal:AbortSignal) {
  if(typeof value!=='string' || value.length>4096)throw badLink();
  let url=publicURL(value);
  const signal=AbortSignal.any([parentSignal,AbortSignal.timeout(16_000)]);
  try {
    for(let hop=0;hop<=4;hop++){
      const response=await openPublicPage(url,signal);
      try {
        const status=response.statusCode || 0;
        if(redirectCodes.has(status) && response.headers.location){url=publicURL(response.headers.location,url);continue;}
        if(status!==200)throw new ProviderError(422,'El sitio no permitió leer esta página. Pega un fragmento del enlace o elige solo insertarlo.');
        const type=response.headers['content-type'] || '';
        const mime=type.split(';')[0].trim().toLowerCase();
        if(!['text/html','application/xhtml+xml','text/plain','text/markdown','text/csv'].includes(mime) ||
           (response.headers['content-encoding'] && response.headers['content-encoding']!=='identity'))
          throw new ProviderError(422,'El enlace no devolvió una página o un texto legible. Pega el fragmento que quieres usar o inserta el enlace como recurso.');
        let length=0;
        const chunks:Buffer[]=[];
        for await(const chunk of response) {
          length+=chunk.length;
          if(length>maxBytes)throw new ProviderError(413,'La página enlazada es demasiado grande. Pega un fragmento o elige solo insertarla.');
          chunks.push(chunk);
        }
        const charset=type.match(/charset\s*=\s*["']?([\w-]+)/i)?.[1] || 'utf-8';
        return {mime,content:new TextDecoder(charset).decode(Buffer.concat(chunks))};
      } finally {response.destroy();}
    }
    throw new ProviderError(422,'El enlace tiene demasiadas redirecciones. Pega la dirección final o un fragmento.');
  } catch(error) {
    if(error instanceof ProviderError || parentSignal.aborted) throw error;
    throw new ProviderError(422,'No se pudo leer el enlace. Pega un fragmento para consultarlo o elige solo insertarlo.');
  }
}

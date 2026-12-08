import {createServer} from 'node:http';
import {createAIControlService} from './ai-control-server';

// The hosted pilot runs behind TLS. Only this Builder origin may submit keys.
if (!process.env.AI_APP_ORIGIN) throw new Error('Define AI_APP_ORIGIN con el origen HTTPS del Builder.');
const service=createAIControlService(process.env.AI_APP_ORIGIN);
const server=createServer((req,res)=>{
  if(req.method==='GET' && req.url==='/health') {res.writeHead(200,{'Content-Type':'text/plain'});res.end('ok');return;}
  if (!req.url?.startsWith('/__ai-control/')) {res.writeHead(404);res.end();return;}
  req.url=req.url.slice('/__ai-control'.length);
  void service.handle(req,res);
});
server.once('close',service.close);
server.listen(Number(process.env.PORT || 3010), process.env.AI_BIND || '127.0.0.1');

import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Readable} from 'node:stream';
import {EventEmitter} from 'node:events';
import {createAIControlService} from '../ai-control-server';
import {describeModel} from '../ai-control-providers';
import {readPages, selectRole, validRouting} from './ai-control-model';
import {emptyWorkspace, parseProject, savedProjectState, matchesSavedProject, type Project} from './project-model';
import {designPageCount, readDesignSources, readOutline} from './ai-design-plan';
import {isPublicDesignAddress} from '../ai-design-links';

const page={title:'Óptica',layout:'tabs',sections:[{heading:'Observar',text:'Compara los prismas.'}]};
const id='11111111-0000-4000-8000-000000000001';

test('design respects automatic and exact counts and only sends selected source text',()=>{
  assert.equal(designPageCount(''),null);assert.equal(designPageCount(null),null);assert.equal(designPageCount(20),20);
  for(const value of [0,21,-1,1.5,'2'])assert.throws(()=>designPageCount(value));
  const sources=readDesignSources([{id:'a',kind:'link',name:'A',use:false,insert:true,text:'private bytes',url:'secret'},
    {id:'b',kind:'file',name:'B',use:true,insert:false,text:'Texto de consulta'}]);
  assert.ok(!JSON.stringify(sources).includes('private'));assert.ok(!JSON.stringify(sources).includes('secret'));
  const step={title:'Historia',goal:'Interpretar',practice:'Contrastar testimonios',materials:[]};
  const outline={reason:'La comparación necesita un contexto.',pages:Array.from({length:20},()=>({...step}))};
  assert.deepEqual(readOutline(outline,null,sources).pages[19].materials,['a']);
  assert.throws(()=>readOutline(outline,2,sources));
  assert.throws(()=>readOutline({...outline,pages:Array(21).fill(step)},null,sources));
  assert.throws(()=>readOutline({...outline,pages:[{...step,materials:['b']}]},1,sources));
  assert.throws(()=>readDesignSources([{...sources[1],text:'x'.repeat(60001)}]));
  assert.throws(()=>readPages({pages:[{...page,sections:[{...page.sections[0],table:[['A','B'],['C']]}]}]},1));
});

test('the reference reader is limited to public unicast addresses',()=>{
  for(const address of ['127.0.0.1','169.254.169.254','10.1.0.1','100.64.0.1','::1','::ffff:127.0.0.1','fc00::1','2001:db8::1','not an address'])
    assert.equal(isPublicDesignAddress(address),false);
  assert.equal(isPublicDesignAddress('8.8.8.8'),true);assert.equal(isPublicDesignAddress('2606:4700:4700::1111'),true);
});

test('personal roles select independent compatible models and survive a project round trip without credentials',()=>{
  const connection={id,name:'Mi cuenta',provider:'openai' as const,models:[describeModel('openai','gpt-5')!,describeModel('openai','gpt-image-1')!]};
  const editorial=selectRole(connection,'editorial','gpt-5','low');
  const pedagogy=selectRole(connection,'pedagogy','gpt-5','high');
  const images=selectRole(connection,'images','gpt-image-1','fine');
  assert.throws(()=>selectRole(connection,'images','gpt-5','low'));
  assert.throws(()=>selectRole(connection,'editorial','gpt-5','fine'));
  const p:Project={format:'lms-builder-project',version:1,name:'Proyecto',activeId:id,spaces:[{...emptyWorkspace(),id,name:'Inicio'}],aiRoles:{editorial,pedagogy,images}};
  assert.deepEqual(parseProject(JSON.stringify(p)).aiRoles,p.aiRoles);
  const baseline=savedProjectState(p);
  assert.equal(matchesSavedProject({...p,aiRoles:{editorial}},baseline),false);
  assert.equal(validRouting({images:{...images,token:'private'}}),false);
  assert.equal(validRouting({extra:images}),false);
  assert.equal(parseProject(JSON.stringify({...p,aiRoles:undefined})).aiRoles,undefined);
  assert.deepEqual(readPages({pages:[page]},1),[page]);
  assert.throws(()=>readPages({pages:[page]},2));
  assert.throws(()=>readPages({pages:[{...page,sections:Array(16).fill(page.sections[0])}]},1));
});

function harness(origin?:string){
  const service=createAIControlService(origin);
  return {close:service.close, async call(action:string,body:unknown,token='',caller='http://127.0.0.1:3003'){
    const req=Object.assign(Readable.from([JSON.stringify(body)]),{url:'/'+action,method:'POST',headers:{host:'127.0.0.1:3003',origin:caller,'content-type':'application/json',authorization:'Bearer '+token},socket:{remoteAddress:'127.0.0.1'}});
    const res=Object.assign(new EventEmitter(),{status:0,data:null as any,setHeader(){},writeHead(status:number){this.status=status;},end(value:string){this.data=JSON.parse(value);}});
    await service.handle(req as any,res as any);return {status:res.status,data:res.data};
  }};
}

test('two personal connections route each role, key and level to its own provider; disconnect revokes only one',async t=>{
  const calls:{url:string;headers:Record<string,string>;body:any}[]=[];
  const gModels=[{name:'models/gemini-2.5-flash',supportedGenerationMethods:['generateContent']},{name:'models/gemini-3-pro-image-preview',supportedGenerationMethods:['generateContent']}];
  t.mock.method(globalThis,'fetch',async(url:string,options:any)=>{
    const body=options.body instanceof FormData?Object.fromEntries(options.body):options.body?JSON.parse(options.body):null;
    calls.push({url,headers:options.headers,body});
    if(url.endsWith('/v1/models'))return Response.json({data:[{id:'gpt-5'},{id:'gpt-image-1'},{id:'text-embedding-3-small'}]});
    if(url.includes('pageSize='))return Response.json({models:gModels});
    if(url.endsWith('/responses'))return Response.json({output:[{content:[{type:'output_text',text:JSON.stringify({pages:[page]})}]}]});
    if(url.endsWith('/images/generations')||url.endsWith('/images/edits'))return Response.json({data:[{b64_json:'AAE='}]});
    if(url.includes('image-preview:'))return Response.json({candidates:[{content:{parts:[{inlineData:{mimeType:'image/png',data:'AAE='}}]}}]});
    return Response.json({candidates:[{content:{parts:[{text:JSON.stringify({pages:[page]})}]}}]});
  });
  const h=harness();t.after(h.close);
  const a=await h.call('connect',{provider:'openai',key:'test-A'}),b=await h.call('connect',{provider:'gemini',key:'test-B'});
  assert.equal(a.status,200);assert.equal(a.data.models.length,2);assert.equal(b.status,200);
  assert.notEqual(a.data.token,b.data.token);assert.ok(!JSON.stringify(a.data).includes('test-A'));
  const request={task:'pages',role:'pedagogy',model:'gemini-2.5-flash',level:'high',consent:true,brief:'Explica la óptica',count:1};
  assert.deepEqual((await h.call('generate',request,b.data.token)).data.pages,[page]);
  assert.equal(calls.at(-1)!.headers['x-goog-api-key'],'test-B');
  assert.equal(calls.at(-1)!.body.generationConfig.thinkingConfig.thinkingBudget,8192);
  assert.deepEqual((await h.call('generate',{...request,role:'editorial',model:'gpt-5',level:'low',draft:[page]},a.data.token)).data.pages,[page]);
  assert.equal(calls.at(-1)!.headers.Authorization,'Bearer test-A');
  assert.equal(calls.at(-1)!.body.reasoning.effort,'low');assert.deepEqual(JSON.parse(calls.at(-1)!.body.input).borrador,[page]);
  const image={...request,task:'image',role:'images',model:'gpt-image-1',level:'fine'};
  assert.equal((await h.call('generate',image,a.data.token)).data.mime,'image/png');
  assert.equal(calls.at(-1)!.body.quality,'high');
  assert.ok(calls.at(-1)!.url.endsWith('/images/edits'));
  assert.match(calls.at(-1)!.body.prompt,/Examina la imagen/);
  assert.deepEqual([...new Uint8Array(await calls.at(-1)!.body.image.arrayBuffer())],[0,1]);
  assert.equal((await h.call('generate',{...image,model:'gemini-3-pro-image-preview',level:'2K'},b.data.token)).status,200);
  assert.equal(calls.at(-1)!.body.generationConfig.imageConfig.imageSize,'2K');
  assert.equal(calls.at(-1)!.body.contents[0].parts[1].inlineData.data,'AAE=');
  const previous=calls.length;
  assert.equal((await h.call('generate',request,a.data.token)).status,400);
  assert.equal((await h.call('generate',{...request,consent:false},b.data.token)).status,400);
  assert.equal((await h.call('disconnect',{},a.data.token)).status,200);
  assert.equal((await h.call('status',{},a.data.token)).status,410);
  assert.equal((await h.call('status',{},b.data.token)).status,200);
  assert.equal(calls.length,previous);
});

test('the API sends original sources and the actual draft to each text review',async t=>{
  const h=harness();t.after(h.close);
  const sources=[{id:'ref',kind:'link',name:'Fuente histórica',use:true,insert:true,text:'Testimonio original.'}];
  const outline={reason:'Se contextualiza antes de comparar.',pages:[{title:'Fuentes',goal:'Contrastar dos testimonios',practice:'Justificar una interpretación',materials:['ref']}]};
  const revised={...page,sections:[{heading:'Contraste',text:'Distingue evidencia y opinión.'}]};
  let output:unknown=outline,input:any,instructions:string;
  t.mock.method(globalThis,'fetch',async(url:string,options:any)=>{
    if(url.endsWith('/models'))return Response.json({data:[{id:'gpt-5'}]});
    const body=JSON.parse(options.body);input=JSON.parse(body.input);instructions=body.instructions;
    return Response.json({output:[{content:[{type:'output_text',text:JSON.stringify(output)}]}]});
  });
  const token=(await h.call('connect',{provider:'openai',key:'fixture'})).data.token;
  const args={model:'gpt-5',level:'high',role:'pedagogy',consent:true,task:'outline',brief:'Historia',count:null,materials:sources};
  const generate=(params:Record<string,unknown>)=>h.call('generate',{...args,...params},token);
  assert.deepEqual((await generate({phase:'draft'})).data,outline);
  assert.deepEqual((await generate({phase:'review',draft:outline})).data,outline);
  assert.deepEqual(input.borrador,outline);assert.equal(input.materiales[0].text,sources[0].text);assert.match(instructions!,/Revisa tu propio plan/);
  assert.equal((await generate({count:21})).status,400);
  output={pages:[revised],review:'Se contrastaron las afirmaciones con la fuente.'};
  const result=await generate({task:'pages',role:'editorial',phase:'review',outline,start:0,count:1,draft:[page]});
  assert.equal(result.status,200);assert.equal(result.data.pages[0].sections[0].text,revised.sections[0].text);
  assert.deepEqual(input.borrador,[page]);assert.deepEqual(input.tramo,outline.pages);assert.match(instructions!,/mismo rol/);
  assert.equal((await generate({task:'pages',phase:'review',outline,start:0,count:1})).status,400);
  assert.equal((await generate({task:'read-link',url:'https://127.0.0.1/'})).status,400);
});

test('personal service only accepts configured origins, expires capabilities, and keeps provider errors free of secrets',async t=>{
  const h=harness('https://builder.example');t.after(h.close);
  let now=0;t.mock.method(Date,'now',()=>now);
  t.mock.method(globalThis,'fetch',async(_url:string,options:any)=>options.headers.Authorization==='Bearer invalid'
    ?new Response('sensitive-provider-error',{status:401}):Response.json({data:[{id:'gpt-5'}]}));
  assert.equal((await h.call('connect',{provider:'openai',key:'ok'})).status,403);
  const connect=(key:string)=>h.call('connect',{provider:'openai',key},'','https://builder.example');
  const invalid=await connect('invalid');assert.equal(invalid.status,401);assert.ok(!JSON.stringify(invalid).includes('sensitive-provider-error'));
  const active=await connect('ok');now+=2*60*60*1000+1;
  assert.equal((await h.call('status',{},active.data.token,'https://builder.example')).status,410);
});

test('a failed connection test distinguishes network access, provider rejection and a bad response',async t=>{
  const service=harness();
  t.after(service.close);
  const key='fixture-key-not-for-display';
  let upstream:Response|Error;
  const fetchMock=t.mock.method(globalThis,'fetch',async()=>{
    if(upstream instanceof Error)throw upstream;
    return upstream;
  });
  const connect=(provider='openai',credential=key)=>service.call('connect',{provider,key:credential});

  const pasted=await connect('openai','Bearer '+key);
  assert.equal(pasted.status,400);
  assert.match(pasted.data.error,/Pega solo la clave/);
  assert.equal(fetchMock.mock.callCount(),0);

  for(const [code,status,detail] of [
    ['EACCES',503,/bloqueada.*OpenAI.*api\.openai\.com/],
    ['ENOTFOUND',502,/DNS/],['UND_ERR_CONNECT_TIMEOUT',504,/tardó demasiado/],
    ['UNABLE_TO_VERIFY_LEAF_SIGNATURE',502,/certificados/],['ECONNRESET',502,/acceso HTTPS/],
  ] as const) {
    const cause=Object.assign(new Error(key),{code});
    upstream=new TypeError('fetch failed',{cause:new AggregateError([cause])});
    const failed=await connect();
    assert.equal(failed.status,status);
    assert.match(failed.data.error,detail);
    assert.ok(!JSON.stringify(failed.data).includes(key));
    assert.equal(failed.data.token,undefined);
  }
  upstream=new Response(key,{status:401});
  const rejected=await connect();
  assert.equal(rejected.status,401);
  assert.match(rejected.data.error,/OpenAI rechazó la clave/);
  assert.ok(!rejected.data.error.includes(key));

  upstream=new Response('<html>'+key+'</html>');
  const intercepted=await connect('gemini');
  assert.equal(intercepted.status,502);
  assert.match(intercepted.data.error,/Google Gemini.*formato/);
  assert.ok(!intercepted.data.error.includes(key));

  upstream=Response.json({data:[{id:'gpt-5'}]});
  const success=await connect('openai',' '+key+'\n');
  assert.equal(success.status,200);
  assert.equal(success.data.models[0].id,'gpt-5');
});


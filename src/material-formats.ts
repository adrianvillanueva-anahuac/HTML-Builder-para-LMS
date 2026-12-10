import {unzipSync,strFromU8} from 'fflate';

export const fileTypes:Record<string,string>={
  docx:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xlsx:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  pptx:'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  odt:'application/vnd.oasis.opendocument.text',ods:'application/vnd.oasis.opendocument.spreadsheet',
  odp:'application/vnd.oasis.opendocument.presentation',pdf:'application/pdf',
  md:'text/markdown',markdown:'text/markdown',txt:'text/plain',csv:'text/csv',tsv:'text/tab-separated-values',
  json:'application/json',log:'text/plain',yaml:'text/plain',yml:'text/plain',
};
export function materialType(file:File){
  const ext=file.name.split('.').pop()!.toLowerCase();
  return Object.hasOwn(fileTypes,ext)?fileTypes[ext]:file.type.startsWith('text/')?'text/plain':undefined;
}
export function googleTextURL(url:URL){
  if(url.hostname!=='docs.google.com')return url.href;
  const m=/^\/(document|spreadsheets|presentation)\/(?:u\/\d+\/)?d\/([\w-]+)(?:\/|$)/.exec(url.pathname);
  if(!m)return url.href;
  const base=url.origin+'/'+m[1]+'/d/'+m[2]+'/export';
  const gid=new URLSearchParams(url.hash.slice(1)).get('gid')||url.searchParams.get('gid');
  if(m[1]==='spreadsheets')return base+'?format=csv'+(gid&&/^\d+$/.test(gid)?'&gid='+gid:'');
  return m[1]==='presentation'?base+'/txt':base+'?format=txt';
}
export async function readExtraFormat(file:File,signal:AbortSignal):Promise<string|undefined>{
  const ext=file.name.split('.').pop()!.toLowerCase();
  if(['docx','txt','md','markdown','csv'].includes(ext))return undefined;
  if(ext==='pdf'){
    const pdf=await import('pdfjs-dist');
    pdf.GlobalWorkerOptions.workerSrc=new URL('pdfjs-dist/build/pdf.worker.min.mjs',import.meta.url).href;
    const task=pdf.getDocument({data:await file.arrayBuffer(),isEvalSupported:false,useSystemFonts:false});
    try{
      const doc=await task.promise;let text='';
      for(let i=1;i<=doc.numPages;i++){
        signal.throwIfAborted();
        const page=await doc.getPage(i),content=await page.getTextContent();
        text+=content.items.map(item=>'str' in item?item.str+(item.hasEOL?'\n':' '):'').join('')+'\n';
        page.cleanup();
        if(text.length>60000)throw new Error('El PDF supera 60 000 caracteres.');
      }
      if(!text.trim())throw new Error('El PDF necesita reconocimiento de texto (OCR) para consultarlo.');
      return text.trim();
    }finally{await task.destroy();}
  }
  if(!['xlsx','pptx','odt','ods','odp'].includes(ext)){
    const text=new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer());
    if(text.includes('\0'))throw new Error('El archivo contiene datos binarios.');
    return text;
  }
  let size=0,count=0;
  const entries=unzipSync(new Uint8Array(await file.arrayBuffer()),{filter(e){
    size+=e.originalSize;
    if(size>20*1024*1024||++count>1500)throw new Error('El documento supera el límite de descompresión.');
    return /^(content\.xml|xl\/sharedStrings\.xml|xl\/worksheets\/sheet\d+\.xml|ppt\/slides\/slide\d+\.xml)$/.test(e.name);
  }});
  function xml(path:string){
    const doc=new DOMParser().parseFromString(strFromU8(entries[path]),'application/xml');
    if(doc.querySelector('parsererror'))throw new Error('El documento contiene XML ilegible.');
    return doc;
  }
  const nodes=(root:Document|Element,name:string)=>Array.from(root.getElementsByTagNameNS('*',name));
  if(ext==='odt'||ext==='ods'||ext==='odp'){
    if(!entries['content.xml'])throw new Error('Falta el contenido OpenDocument.');
    const doc=xml('content.xml');
    for(const name of ['annotation','notes'])Array.from(doc.getElementsByTagNameNS('*',name)).forEach(n=>n.remove());
    if(ext==='ods')return nodes(doc,'table-row').map(row=>Array.from(row.children,c=>c.textContent?.trim()).join('\t')).join('\n');
    return [...doc.getElementsByTagNameNS('*','*')].filter(n=>['p','h'].includes(n.localName)).map(n=>n.textContent).join('\n');
  }
  const strings=entries['xl/sharedStrings.xml']?nodes(xml('xl/sharedStrings.xml'),'si').map(n=>n.textContent):[];
  const paths=Object.keys(entries).filter(p=>p.startsWith(ext==='xlsx'?'xl/worksheets/':'ppt/slides/')).sort((a,b)=>a.localeCompare(b,'en',{numeric:true}));
  return paths.map(path=>{
    const doc=xml(path);
    if(ext==='pptx')return nodes(doc,'p').map(p=>nodes(p,'t').map(n=>n.textContent).join('')).join('\n');
    return nodes(doc,'row').map(row=>nodes(row,'c').map(cell=>{
      const value=nodes(cell,'v')[0]?.textContent||'';
      const text=cell.getAttribute('t')==='s'?strings[Number(value)]:value||cell.textContent;
      return (cell.getAttribute('r')||'')+' '+(text||'');
    }).join('\t')).join('\n');
  }).join('\n\n');
}

export async function readMaterialNotes(file:File){
  const ext=file.name.split('.').pop()?.toLowerCase();
  if(ext==='pdf'){
    const pdf=await import('pdfjs-dist');
    pdf.GlobalWorkerOptions.workerSrc=new URL('pdfjs-dist/build/pdf.worker.min.mjs',import.meta.url).href;
    const task=pdf.getDocument({data:await file.arrayBuffer(),isEvalSupported:false});
    try{const doc=await task.promise;const notes:string[]=[];
      for(let i=1;i<=doc.numPages;i++){const page=await doc.getPage(i);
        for(const a of await page.getAnnotations())if(a.contentsObj?.str)notes.push(a.contentsObj.str);
        page.cleanup();}
      return notes;
    }finally{await task.destroy();}
  }
  if(!ext||!['docx','xlsx','pptx','odt','odp','ods'].includes(ext))return [];
  let total=0;
  const entries=unzipSync(new Uint8Array(await file.arrayBuffer()),{filter(e){
    total+=e.originalSize;if(total>20*1024*1024)throw new Error('Documento demasiado grande.');
    return /^(word\/comments\.xml|xl\/comments(?:\/comment)?\d+\.xml|ppt\/(notesSlides\/notesSlide|comments\/comment)\d+\.xml|content\.xml)$/.test(e.name);
  }});
  return Object.entries(entries).flatMap(([name,bytes])=>{
    const doc=new DOMParser().parseFromString(strFromU8(bytes),'application/xml');
    const nodes=Array.from(doc.getElementsByTagNameNS('*','*'));
    const groups=name.includes('notesSlides/')?[doc.documentElement]:
      nodes.filter(n=>['annotation','notes','comment','cm'].includes(n.localName));
    return groups.map(group=>{
      const paragraphs=Array.from(group.getElementsByTagNameNS('*','p'));
      if(paragraphs.length)return paragraphs.map(p=>p.textContent||'').join('\n');
      return Array.from(group.getElementsByTagNameNS('*','t')).map(n=>n.textContent).join('')||
        group.getElementsByTagNameNS('*','text')[0]?.textContent||'';
    }).filter(note=>note.trim());
  });
}

import {runRole} from './ai-control-client';
import {readPages, type AIRouting} from './ai-control-model';
import {designBatchSize, readOutline, type DesignOutline} from './ai-design-plan';
import type {PreparedMaterials} from './ai-design-materials';
import type {PageProposal} from './ai-page-render';

export async function planStudyPages(routing:AIRouting,brief:string,count:number|null,materials:PreparedMaterials,signal:AbortSignal,status:(s:string)=>void) {
  const planner=routing.pedagogy?'pedagogy':'editorial',planning=routing[planner];
  if(!planning)throw new Error('Asigna una función de texto en AI control.');
  const planRequest={brief,materials:materials.sources,task:'outline',count};
  status('Organizando objetivos y materiales con '+planning.name+'…');
  const draft=readOutline(await runRole(planning,planner,{...planRequest,phase:'draft'},signal),count,materials.sources);
  signal.throwIfAborted();
  status('Revisando la secuencia con '+planning.name+'…');
  return readOutline(await runRole(planning,planner,{...planRequest,phase:'review',draft},signal),count,materials.sources);
}

export async function writeStudyPages(routing:AIRouting,brief:string,outline:DesignOutline,materials:PreparedMaterials,signal:AbortSignal,status:(s:string)=>void) {
  const writer=routing.editorial?'editorial':'pedagogy',writing=routing[writer];
  if(!writing)throw new Error('Asigna una función de texto en AI control.');
  const pages:PageProposal[]=[];
  const reviews:string[]=[];
  for(let start=0;start<outline.pages.length;start+=designBatchSize){
    signal.throwIfAborted();
    const steps=outline.pages.slice(start,start+designBatchSize);
    const progress=(start+1)+(steps.length>1?'–'+(start+steps.length):'')+' de '+outline.pages.length;
    const request={brief,materials:materials.sources,task:'pages',count:steps.length,outline,start};
    status('Diseñando páginas '+progress+' con '+writing.name+'…');
    const initial=readPages(await runRole(writing,writer,{...request,phase:'draft'},signal),steps.length);
    signal.throwIfAborted();
    status('Revisando páginas '+progress+' con '+writing.name+'…');
    const revised=await runRole(writing,writer,{...request,phase:'review',draft:initial},signal);
    signal.throwIfAborted();
    if(typeof revised.review!=='string'||!revised.review.trim())throw new Error('El modelo no completó la revisión del tramo.');
    const checked=readPages(revised,steps.length);
    checked.forEach((page,i)=>{
      const step=steps[i];
      pages.push({...page,originalNotes:materials.originalNotes,title:step.title,resources:materials.resources.filter(s=>step.materials.includes(s.id))});
      reviews.push(revised.review);
    });
  }
  return {pages,reason:outline.reason,reviews};
}

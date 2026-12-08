import assert from 'node:assert/strict';
import test from 'node:test';
import {resourceMedia} from './resource-media';

const detect=(href:string)=>resourceMedia(new URL(href));
const video='L6_3H0Gaetc',list='PLPTZdRYyVy-Q',genially='626fab86649c6a0018addb22',model='a5ba7b2013b94f79b2398d80a6fc2fb3';

test('reconoce videos, listas y marcas de tiempo de YouTube',()=>{
  for(const url of ['https://youtu.be/'+video+'?t=1m30s','https://m.youtube.com/watch?v='+video+'&start=90','https://www.youtube-nocookie.com/embed/'+video+'#t=90']){
    assert.deepEqual(detect(url),{type:'embed_youtube',src:'https://www.youtube.com/embed/'+video+'?start=90'});
  }
  assert.equal(detect('https://youtube.com/shorts/'+video)?.type,'embed_youtube');
  for(const path of ['/playlist','/embed/videoseries']){
    assert.equal(detect('https://www.youtube.com'+path+'?list='+list)?.src,'https://www.youtube.com/embed/videoseries?list='+list);
  }
});

test('conserva el identificador de cada medio y el acceso a videos no listados',()=>{
  const cases=[
    ['https://vimeo.com/123456789/f1a2b3c456','embed_vimeo','https://player.vimeo.com/video/123456789?h=f1a2b3c456'],
    ['https://player.vimeo.com/video/123456789?h=f1a2b3c456','embed_vimeo','https://player.vimeo.com/video/123456789?h=f1a2b3c456'],
    ['https://www.canva.com/design/DAFa1_Test/token123/edit?utm_source=share','embed_canva','https://www.canva.com/design/DAFa1_Test/token123/view?embed'],
    ['https://view.genial.ly/'+genially+'/interactive-content-es','embed_genially','https://view.genial.ly/'+genially+'/interactive-content-es'],
    ['https://sketchfab.com/3d-models/un-prisma-'+model,'embed_sketchfab','https://sketchfab.com/models/'+model+'/embed'],
    ['https://gamma.app/docs/Temas-de-estudio-qx12gm28ak6dsjs4','embed_gamma','https://gamma.app/embed/qx12gm28ak6dsjs4'],
    ['https://cdn.example.edu/Prisma.WEBP?token=123','imagen_suelta','https://cdn.example.edu/Prisma.WEBP?token=123'],
  ];
  for(const [url,type,src] of cases)assert.deepEqual(detect(url),{type,src},url);
});

test('no interpreta como medio un perfil, un PDF ni un enlace que solo menciona la plataforma',()=>{
  for(const url of ['https://youtube.com/@tutoriales','https://youtube.com/watch?v=no','https://example.edu/tema.pdf',
    'https://example.edu/?img=prisma.jpg','https://www.canva.com/templates/','https://gamma.app/',
    'https://sketchfab.com/models','https://youtube.com.example.edu/watch?v='+video,'https://example.edu/?u=https://youtu.be/'+video,
    'http://youtu.be/'+video,'https://name@youtu.be/'+video,'https://www.youtube.com:8443/watch?v='+video]){
    assert.equal(detect(url),null,url);
  }
});

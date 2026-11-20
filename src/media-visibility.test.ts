import test from 'node:test';
import assert from 'node:assert/strict';
import {isHeavyMediaURL,restoreSuspendedMedia} from './media-visibility';
test('suspension is restricted to known external players',()=>{
 for(const url of ['https://www.youtube.com/embed/abcdefghijk','https://player.vimeo.com/video/123','https://sketchfab.com/models/123/embed'])assert.equal(isHeavyMediaURL(url),true);
 for(const url of ['https://www.youtube.com.evil.test/embed/abc','javascript:alert(1)','about:blank','https://example.com/exercise','data:text/html,test'])assert.equal(isHeavyMediaURL(url),false);
});
test('saved copies restore original frame URL and remove transient metadata',()=>{
 const previous=Object.getOwnPropertyDescriptor(globalThis,'Element');
 class FakeElement{
  attrs=new Map<string,string>();matches(){return this.attrs.has('data-builder-suspended-src');}querySelectorAll(){return [];}
  getAttribute(k:string){return this.attrs.get(k)??null;}setAttribute(k:string,v:string){this.attrs.set(k,v);}removeAttribute(k:string){this.attrs.delete(k);}
 }
 Object.defineProperty(globalThis,'Element',{value:FakeElement,configurable:true});
 try{const element=new FakeElement();element.attrs.set('src','about:blank');element.attrs.set('data-builder-suspended-src','https://sketchfab.com/models/abc/embed?camera=2');restoreSuspendedMedia(element as unknown as ParentNode);assert.equal(element.getAttribute('src'),'https://sketchfab.com/models/abc/embed?camera=2');assert.equal(element.getAttribute('data-builder-suspended-src'),null);element.attrs.set('data-builder-suspended-src','https://sketchfab.com/models/old/embed');element.attrs.set('src','https://sketchfab.com/models/new/embed');restoreSuspendedMedia(element as unknown as ParentNode);assert.equal(element.getAttribute('src'),'https://sketchfab.com/models/new/embed');assert.equal(element.getAttribute('data-builder-suspended-src'),null);}finally{if(previous)Object.defineProperty(globalThis,'Element',previous);else delete (globalThis as any).Element;}
});


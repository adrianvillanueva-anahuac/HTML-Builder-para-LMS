import test from 'node:test';
import assert from 'node:assert/strict';
import {createFrameBatch} from './editor-update';
test('editor updates coalesce duplicate scopes into a single animation frame',()=>{
 let callback:FrameRequestCallback|undefined,requests=0;const batches:string[][]=[];
 const batch=createFrameBatch<string>(items=>batches.push(items),cb=>{callback=cb;return ++requests;},()=>{});
 batch.add('first');batch.add('first');batch.add('second');assert.equal(requests,1);
 callback!(0);assert.deepEqual(batches,[['first','second']]);batch.add('first');assert.equal(requests,2);
});
test('cancel discards queued editor work and allows scheduling again',()=>{
 let cancelled=0,requests=0;const batch=createFrameBatch<string>(()=>assert.fail('cancelled work ran'),()=>++requests,id=>{cancelled=id;});
 batch.add('old');batch.cancel();assert.equal(cancelled,1);batch.add('new');assert.equal(requests,2);batch.cancel();
});

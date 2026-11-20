import test from 'node:test';
import assert from 'node:assert/strict';
import {playlistEntries} from './tutorial-catalog';
test('playlist preserves owner order, filters malformed IDs and removes duplicates',()=>{
 const entries=playlistEntries(['abcdefghijk','L6_3H0Gaetc','abcdefghijk','bad',null]);
 assert.deepEqual(entries.map(v=>v.id),['abcdefghijk','L6_3H0Gaetc']);
 assert.equal(entries[1].title,'Funciones básicas del Builder');
});
test('empty or unavailable playlist yields no invented entries',()=>{
 for(const input of [null,undefined,{},[],['bad']])assert.deepEqual(playlistEntries(input),[]);
});

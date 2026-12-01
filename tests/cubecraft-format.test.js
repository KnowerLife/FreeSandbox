import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeSave } from '../src/world/storage.js';

globalThis.window = globalThis;
globalThis.localStorage = { _m:new Map(), getItem(k){return this._m.has(k)?this._m.get(k):null;}, setItem(k,v){this._m.set(k,String(v));}, removeItem(k){this._m.delete(k);} };
globalThis.document = { createElement: () => ({ click(){} }), body: { appendChild(){} } };
globalThis.Blob = class Blob { constructor(parts){ this.parts=parts; } };
globalThis.URL = { createObjectURL:()=> 'blob:x', revokeObjectURL(){} };

test('normalizeSave migrates v3 array changes to schema v4', () => {
  const d = normalizeSave({ version:3, seed:1, changes:[['1,2,3',0]], inventory:{grass:1} });
  assert.equal(d.version, 4);
  assert.deepEqual(d.changes, [['1,2,3',0]]);
});

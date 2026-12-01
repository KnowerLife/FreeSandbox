import test from 'node:test';
import assert from 'node:assert/strict';
import { decodeChanges } from '../src/world/storage.js';

// Minimal browser globals used by storage.js
globalThis.window = globalThis;
globalThis.localStorage = {
  _m: new Map(),
  getItem(k) { return this._m.has(k) ? this._m.get(k) : null; },
  setItem(k, v) { this._m.set(k, String(v)); },
  removeItem(k) { this._m.delete(k); },
};
globalThis.Blob = class Blob { constructor(parts) { this.parts = parts; } };
globalThis.document = { createElement: () => ({ click(){} }), body: { appendChild(){} } };
globalThis.URL = { createObjectURL: () => 'blob:x', revokeObjectURL() {} };

test('decodeChanges handles array format', () => {
  const out = decodeChanges([['1,2,3', 0], ['1,2,4', 'stone']]);
  assert.deepEqual(out, { '1,2,3': null, '1,2,4': 'stone' });
});

test('decodeChanges handles legacy object format', () => {
  const out = decodeChanges({ '1,2,3': null, '1,2,4': 'stone' });
  assert.deepEqual(out, { '1,2,3': null, '1,2,4': 'stone' });
});

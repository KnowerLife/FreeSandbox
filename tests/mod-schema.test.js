import test from 'node:test';
import assert from 'node:assert/strict';
import { validateDataPack } from '../src/mod/schema.js';

test('validates data pack', () => {
  const ok = validateDataPack({ version:1, blocks:[{id:'x'}], recipes:[{id:'r',from:{x:1},to:{y:1}}] });
  assert.equal(ok.ok, true);
  const bad = validateDataPack({ blocks: 'nope' });
  assert.equal(bad.ok, false);
});

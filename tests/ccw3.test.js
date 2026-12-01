import test from 'node:test';
import assert from 'node:assert/strict';

test('CCW3 roundtrip header', async () => {
  const { encodeCCW3, decodeCCW3 } = await import('../src/world/saveFormat.js');
  const payload = new TextEncoder().encode(JSON.stringify({ok:true}));
  const bytes = encodeCCW3(payload, 0);
  const dec = decodeCCW3(bytes);
  assert.equal(dec.version, 3);
  assert.equal(dec.format, 'raw');
  assert.equal(new TextDecoder().decode(dec.payload), JSON.stringify({ok:true}));
});

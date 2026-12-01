import test from 'node:test';
import assert from 'node:assert/strict';
import { createFeatureRegistry, DEFAULT_FEATURE_FLAGS } from '../src/features/registry.js';
import { createFeatureContext } from '../src/features/context.js';

test('feature registry validates hooks and calls only enabled features', () => {
  const registry = createFeatureRegistry({ bosses: false });
  assert.equal(DEFAULT_FEATURE_FLAGS.underground, true);
  assert.equal(registry.isEnabled('bosses'), false);
  assert.throws(() => registry.register('bad', { update: 1 }), /update/);

  const calls = [];
  registry.register('alpha', { init: (ctx) => calls.push(`init:${ctx.seed}`), update: () => calls.push('update') });
  registry.register('beta', { init: () => calls.push('beta') });
  registry.setEnabled('beta', false);
  registry.init({ seed: 7 });
  registry.update({}, 0.016);
  assert.deepEqual(calls, ['init:7', 'update']);
  assert.deepEqual(registry.names(), ['alpha', 'beta']);
});

test('feature context exposes a narrow, solid-aware API', () => {
  const blocks = new Map([['0,-1,0', 'stone'], ['0,-4,0', 'lava'], ['0,0,0', 'water']]);
  const ctx = createFeatureContext({
    seed: 1337,
    getBlock: (x, y, z) => blocks.get(`${x},${y},${z}`) || null,
    terrainHeight: () => 6,
    biomeAt: () => 'plains',
    timeOfDay: () => 0.25,
    player: () => ({ x: 1, y: -2, z: 3 }),
  });
  assert.equal(ctx.seed, 1337);
  assert.equal(ctx.minY, -32);
  assert.equal(ctx.isSolid(0, -1, 0), true);
  assert.equal(ctx.isSolid(0, -4, 0), false);
  assert.equal(ctx.isAir(0, 0, 0), false);
  assert.deepEqual(ctx.player(), { x: 1, y: -2, z: 3 });
  assert.doesNotThrow(() => ctx.emit('noop', {}));
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { TYPES, RULES, createGrid, addNode, removeNode, recompute, createBeam, aimBeam, moveBeam, isLit, canSee, makePath, createBattle, spawn, stepBattle } from '../src/logic.js';

const grid = () => { const g = createGrid(); addNode(g, 'source', 0, 0); return g; };
const byId = (g, id) => g.nodes.find((n) => n.id === id);

test('a tower in the source range is connected and powered', () => {
  const g = grid(); const { node } = addNode(g, 'gun', 3, 0);
  assert.equal(node.connected, true); assert.equal(node.powered, true); assert.equal(g.spare, 8);
});

test('a tower out of range is not connected until a relay bridges it', () => {
  const g = grid(); const t = addNode(g, 'gun', 6, 0).node; assert.equal(t.connected, false);
  const r = addNode(g, 'relay', 3, 0); assert.equal(t.connected, true); assert.equal(t.powered, true); assert.deepEqual(r.gained, [t.id]);
  assert.equal(t.hops, 2);
});

test('relays chain; towers never pass power on', () => {
  const g = grid(); addNode(g, 'relay', 3, 0); addNode(g, 'relay', 6, 0); const far = addNode(g, 'gun', 9, 0).node;
  assert.equal(far.powered, true); assert.equal(far.hops, 3);
  const g2 = grid(); addNode(g2, 'gun', 3, 0); const behind = addNode(g2, 'gun', 5, 0).node;
  assert.equal(behind.connected, false, 'a tower is not a relay');
});

test('capacity: towers past the budget stay unpowered (priority, then hops, then age)', () => {
  const g = grid();
  const a = addNode(g, 'mortar', 1, 0).node, b = addNode(g, 'mortar', 0, 1).node, c = addNode(g, 'mortar', -1, 0).node;
  const d = addNode(g, 'mortar', 0, -1).node;
  assert.deepEqual([a, b, c, d].map((n) => n.powered), [true, true, true, false]); assert.equal(g.spare, 1);
  d.priority = 1; const r = recompute(g);
  assert.equal(d.powered, true); assert.deepEqual(r.lost, [c.id], 'the youngest unprioritised tower browns out');
});

test('build order beats distance: a new tower never browns out an older one', () => {
  const g = grid(); addNode(g, 'relay', 3, 0);
  const far = addNode(g, 'mortar', 5, 0).node;
  const near = [[1, 0], [0, 1], [-1, 0]].map(([x, y]) => addNode(g, 'mortar', x, y));
  assert.equal(far.powered, true, 'the older 2-hop tower keeps its power');
  assert.deepEqual(near.map((r) => r.lost.length), [0, 0, 0]); assert.equal(near[2].node.powered, false);
});

test('selling a relay cuts everything downstream and reports it', () => {
  const g = grid(); const r = addNode(g, 'relay', 3, 0).node; const t1 = addNode(g, 'gun', 5, 0).node; const t2 = addNode(g, 'frost', 5, 1).node;
  const res = removeNode(g, r.id);
  assert.deepEqual(res.lost.sort(), [t1.id, t2.id].sort()); assert.equal(res.refund, Math.floor(TYPES.relay.cost * RULES.sellRefund));
  assert.equal(t1.connected, false);
});

test('selling a tower frees capacity for a waiting tower', () => {
  const g = grid(); const ids = [[1, 0], [0, 1], [-1, 0], [0, -1]].map(([x, y]) => addNode(g, 'mortar', x, y).node.id);
  assert.equal(byId(g, ids[3]).powered, false);
  const res = removeNode(g, ids[0]); assert.deepEqual(res.gained, [ids[3]]);
});

test('the source cannot be sold, cells cannot be shared, one source only', () => {
  const g = grid(); assert.equal(removeNode(g, g.nodes[0].id), null);
  assert.throws(() => addNode(g, 'gun', 0, 0), /taken/); assert.throws(() => addNode(g, 'source', 5, 5), /one source/);
});

test('beam moves at a capped speed toward its target', () => {
  const b = createBeam(0, 0); aimBeam(b, 10, 0); moveBeam(b, 0.5);
  assert.ok(Math.abs(b.x - RULES.beam.speed * 0.5) < 1e-9); moveBeam(b, 10); assert.equal(b.x, 10);
});

test('night: towers see only 70% of their range unless the enemy is lit', () => {
  const g = grid(); const t = addNode(g, 'gun', 8, 8).node; // unpowered but canSee only checks sight
  const e = { x: 8 + 3, y: 8 };                            // 3 > 3.2*0.7 = 2.24
  assert.equal(canSee(g, null, t, e, false), true, 'day: full range');
  assert.equal(canSee(g, null, t, e, true), false, 'night, dark: too far');
  assert.equal(canSee(g, { x: 11, y: 8 }, t, e, true), true, 'night, in the beam');
  assert.equal(canSee(g, null, t, { x: 10, y: 8 }, true), true, 'night, inside 70%');
});

test('lamps: the source and powered relays light their surroundings', () => {
  const g = grid(); assert.equal(isLit(g, null, { x: 2, y: 0 }), true);
  const r = addNode(g, 'relay', 3, 0).node; assert.equal(isLit(g, null, { x: 4.4, y: 0 }), true);
  removeNode(g, r.id); const lone = addNode(g, 'relay', 9, 9).node; assert.equal(lone.powered, false);
  assert.equal(isLit(g, null, { x: 9.5, y: 9 }), false, 'an unpowered relay is dark');
});

test('beam: +25% damage and 15% slow on enemies inside it', () => {
  const g = grid(); addNode(g, 'gun', 3, 0); const path = makePath([[3, 2], [3, 30]]);
  const lit = createBattle(g, path), dark = createBattle(g, path);
  lit.beam = createBeam(3, 2); const e1 = spawn(lit, 1000, 0); const e2 = spawn(dark, 1000, 0);
  stepBattle(lit, 0.01); stepBattle(dark, 0.01);
  assert.ok(Math.abs((1000 - e1.hp) / (1000 - e2.hp) - RULES.beam.damageMul) < 1e-9);
  const m = createBattle(g, makePath([[20, 20], [40, 20]])); m.beam = createBeam(20, 20); const e = spawn(m, 100, 1);
  stepBattle(m, 1); assert.ok(Math.abs(e.s - (1 - RULES.beam.slow)) < 1e-9);
});

test('a powered defence holds a wave; the same layout without its relay leaks', () => {
  const build = () => { const g = grid(); const r = addNode(g, 'relay', 3, 0).node; for (const [x, y] of [[5, 1], [6, -1], [4, 2]]) addNode(g, 'gun', x, y); addNode(g, 'frost', 5, -1); return { g, r }; };
  const path = makePath([[5, -6], [5, 0], [5.5, 6]]);
  const run = (g) => { const b = createBattle(g, path, { lives: 10 }); for (let i = 0; i < 12; i++) { const e = spawn(b, 60, 1.4); e.s = -i * 1.2; } for (let t = 0; t < 20; t += 0.05) stepBattle(b, 0.05); return b; };
  const ok = build(); const good = run(ok.g);
  const cut = build(); removeNode(cut.g, cut.r.id); const bad = run(cut.g);
  assert.equal(good.lives, 10, `lives ${good.lives}`); assert.ok(bad.lives < 5, `lives ${bad.lives}`);
});

test('at night the beam rescues a defence that cannot see far enough', () => {
  const setup = () => { const g = grid(); addNode(g, 'relay', 3, 0); addNode(g, 'mortar', 5, 2); addNode(g, 'gun', 6, 0); return g; };
  const path = makePath([[8.4, -4], [8.4, 10]]);   // 2.4-3.4 cells from the towers: dark at night, out of every lamp
  const run = (beamOn) => {
    const b = createBattle(setup(), path, { night: true, lives: 10 });
    for (let i = 0; i < 8; i++) { const e = spawn(b, 70, 1.0); e.s = -i * 1.4; }
    if (beamOn) b.beam = createBeam(8.4, 1);
    for (let t = 0; t < 30; t += 0.05) stepBattle(b, 0.05);
    return b;
  };
  const dark = run(false), lit = run(true);
  assert.ok(lit.lives > dark.lives, `lit ${lit.lives} vs dark ${dark.lives}`); assert.ok(dark.shots < lit.shots);
});

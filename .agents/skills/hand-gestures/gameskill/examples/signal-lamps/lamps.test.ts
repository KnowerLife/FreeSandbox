// GameSkill example test: Signal Lamps played by synthetic hands through the real hand-gesture-kit engine.
import { describe, expect, it } from 'vitest';
import { GestureEngine, syntheticHand, SYNTHETIC_POSES as P, type GestureEvent, type HandPose } from '../src/hand-gesture-kit';
import { aim, lampAt, newLamps, onGesture, type Lamps } from '../src/lamps';

type Step = { ms: number; x: number; y?: number; pose: HandPose; x1?: number };
/** Play a script of hand holds (each `ms` long, 30 fps, optional move from x to x1) through engine and game */
function play(steps: Step[], s: Lamps) {
  const e = new GestureEngine();
  const events: GestureEvent[] = [];
  let t = 0;
  for (const st of steps) {
    const n = Math.round(st.ms / (1000 / 30));
    for (let i = 0; i < n; i++, t += 1000 / 30) {
      const k = n > 1 ? i / (n - 1) : 1, x = st.x1 === undefined ? st.x : st.x + (st.x1 - st.x) * k;
      const f = e.update([syntheticHand(x, st.y ?? 0.5, st.pose)], t);
      const h = f.hands[0];
      s = aim(s, h && h.pose === 'point' ? x : null);
      for (const ev of f.events) { events.push(ev); s = onGesture(s, ev); }
    }
  }
  return { s, events };
}
const TARGET = [true, false, true, false, false];

describe('Signal Lamps with synthetic hands', () => {
  it('lamp under each fifth of the screen', () => {
    expect([0.05, 0.3, 0.5, 0.7, 0.99].map(lampAt)).toEqual([0, 1, 2, 3, 4]);
  });

  it('point to aim, fist to toggle, thumbs-up to signal: the right pattern wins', () => {
    const { s, events } = play([
      { ms: 400, x: 0.1, pose: P.point }, { ms: 400, x: 0.1, pose: P.fist }, { ms: 400, x: 0.1, pose: P.open },
      { ms: 400, x: 0.5, pose: P.point }, { ms: 400, x: 0.5, pose: P.fist }, { ms: 400, x: 0.5, pose: P.open },
      { ms: 500, x: 0.5, pose: P['thumbs-up'] },
    ], newLamps(TARGET));
    const poses = events.filter((e) => e.kind === 'pose' && e.phase === 'start').map((e) => e.name);
    expect(poses).toEqual(expect.arrayContaining(['point', 'fist', 'thumbs-up']));
    expect(s.lit).toEqual(TARGET);
    expect(s.log).toEqual(['toggle 0', 'toggle 2', 'signal: match']);
    expect(s.won).toBe(true);
  });

  it('a wrong pattern is refused, a swipe left puts every lamp out', () => {
    let { s } = play([
      { ms: 400, x: 0.7, pose: P.point }, { ms: 400, x: 0.7, pose: P.fist }, { ms: 400, x: 0.7, pose: P.open },
      { ms: 500, x: 0.7, pose: P['thumbs-up'] }, { ms: 400, x: 0.7, pose: P.open },
    ], newLamps(TARGET));
    expect(s.lit).toEqual([false, false, false, true, false]);
    expect(s.won).toBe(false);
    expect(s.log.at(-1)).toBe('signal: wrong');
    ({ s } = play([{ ms: 200, x: 0.8, pose: P.open }, { ms: 260, x: 0.8, x1: 0.2, pose: P.open }, { ms: 400, x: 0.2, pose: P.open }], s));
    expect(s.lit.every((v) => !v)).toBe(true);
    expect(s.log.at(-1)).toBe('clear');
  });

  it('a fist without aiming does nothing, and an open hand drifting slowly fires no swipe', () => {
    const { s, events } = play([{ ms: 400, x: 0.5, pose: P.fist }, { ms: 3000, x: 0.3, x1: 0.7, pose: P.open }], newLamps(TARGET));
    expect(s.log).toEqual([]);
    expect(events.filter((e) => e.kind === 'motion' && e.name.startsWith('swipe'))).toEqual([]);
  });
});

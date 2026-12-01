/**
 * Signal Lamps: GameSkill's own tiny hand-gesture puzzle (MIT) for testing hand-gesture-kit.
 * Five harbour lamps hang in a row; light the ones the night's pattern asks for.
 *   point (index finger)  aim at a lamp: the hand's x picks it
 *   fist (start)          toggle the lamp you aim at
 *   swipe-left            put every lamp out
 *   thumbs-up (start)     signal: you win if the lamps match the pattern
 * The rules are a pure reducer, so tests drive it from the real GestureEngine with synthetic hands.
 */
import type { GestureEvent } from './hand-gesture-kit';

export const LAMPS = 5;
export interface Lamps { lit: boolean[]; aim: number; target: boolean[]; signals: number; won: boolean; log: string[] }

export function newLamps(target: boolean[]): Lamps {
  if (target.length !== LAMPS) throw new Error(`target needs ${LAMPS} lamps`);
  return { lit: Array(LAMPS).fill(false), aim: -1, target: [...target], signals: 0, won: false, log: [] };
}

/** Which lamp an x (0..1 screen fraction) points at */
export const lampAt = (x: number) => Math.max(0, Math.min(LAMPS - 1, Math.floor(x * LAMPS)));

/** Aim follows a pointing hand (call every frame with the hand's index-tip x, or null when not pointing) */
export function aim(s: Lamps, x: number | null): Lamps {
  return x === null || s.won ? s : { ...s, aim: lampAt(x) };
}

export function onGesture(s: Lamps, e: GestureEvent): Lamps {
  if (s.won) return s;
  const log = (m: string) => [...s.log, m];
  if (e.kind === 'pose' && e.phase === 'start' && e.name === 'fist' && s.aim >= 0) {
    const lit = s.lit.map((v, i) => (i === s.aim ? !v : v));
    return { ...s, lit, log: log(`toggle ${s.aim}`) };
  }
  if (e.kind === 'motion' && e.name === 'swipe-left') return { ...s, lit: s.lit.map(() => false), log: log('clear') };
  if (e.kind === 'pose' && e.phase === 'start' && e.name === 'thumbs-up') {
    const won = s.lit.every((v, i) => v === s.target[i]);
    return { ...s, signals: s.signals + 1, won, log: log(won ? 'signal: match' : 'signal: wrong') };
  }
  return s;
}

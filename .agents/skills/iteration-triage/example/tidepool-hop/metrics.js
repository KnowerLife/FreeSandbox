// Measurements of Tidepool Hop for tools/triage.mjs (GameSkill, MIT). Each metric runs the pure sim
// with a tune and returns a number or boolean; `good` says what a healthy value is, so a change that
// turns a good metric bad is reported as a regression even when no playtest item named it.
import { DT, GROUND, CRAB, newState, step, gaps, runBot, hudState, clone } from './sim.js';

export { TUNE_V1 as base } from './sim.js';

/** Which tune keys each class of change may touch */
export const AREAS = { feel: ['feel.'], gameplay: ['level.'], ui: ['hud.'], bug: [] };

const flat = (tune) => { const t = clone(tune); t.level.rocks = [{ x: 0, w: 4000 }]; t.level.goal = 1e9; return t; };

/** Seconds from pressing jump to the top of the arc, standing still */
function apexTime(tune) {
  const t = flat(tune); let s = newState(t);
  s = step(s, { jumpPressed: true }, t);
  let n = 1; while (s.vy < 0 && n < 600) { s = step(s, {}, t); n++; }
  return +(n * DT).toFixed(3);
}

/** Run off a ledge at full speed and press jump `late` frames after the feet leave it: does it jump? */
function edgeJump(tune, late = 4) {
  const t = clone(tune); t.level.rocks = [{ x: 0, w: 200 }]; t.level.goal = 1e9; t.level.start = 120;
  let s = newState(t), off = -1;
  for (let i = 0; i < 240 && !s.dead; i++) {
    if (off < 0 && !s.onGround) off = i;
    s = step(s, { right: true, jumpPressed: off >= 0 && i === off + late }, t);
    if (s.jumps) return true;
  }
  return false;
}

/** Press jump `early` frames before landing: does the crab jump again on touching down? */
function landBuffer(tune, early = 4) {
  const t = flat(tune);
  let s = step(newState(t), { jumpPressed: true }, t);
  const air = []; let probe = s;                     // find the landing frame first (pure sim, so replay is exact)
  while (!probe.onGround && air.length < 600) { probe = step(probe, {}, t); air.push(probe); }
  const pressAt = air.length - early;
  for (let i = 0; i < air.length + 2; i++) s = step(s, { jumpPressed: i === pressAt }, t);
  return s.jumps === 2;
}

/** Widest gap (px) the run-and-jump-at-the-edge bot clears with this feel */
function widestClearable(tune) {
  const clears = (g) => {
    const t = clone(tune); t.level.rocks = [{ x: 0, w: 220 }, { x: 220 + g, w: 400 }]; t.level.goal = 220 + g + 60;
    return runBot(t, 10).won;
  };
  let lo = 0, hi = 400;
  while (lo < hi) { const m = Math.ceil((lo + hi) / 2); if (clears(m)) lo = m; else hi = m - 1; }
  return lo;
}

export const METRICS = {
  'feel.apexTime': { class: 'feel', unit: 's', run: apexTime, good: (v) => v >= 0.28 && v <= 0.4, about: 'press jump to top of the arc' },
  'feel.edgeJump': { class: 'feel', unit: '', run: (t) => edgeJump(t), good: (v) => v === true, about: 'jump pressed 4 frames (67 ms) after leaving a ledge still jumps' },
  'feel.landBuffer': { class: 'feel', unit: '', run: (t) => landBuffer(t), good: (v) => v === true, about: 'jump pressed 4 frames before landing jumps on touchdown' },
  'gameplay.gapMargin': { class: 'gameplay', unit: 'px', run: (t) => widestClearable(t) - Math.max(...gaps(t)), good: (v) => v >= 8, about: 'widest clearable gap minus the widest gap in the level' },
  'gameplay.botClears': { class: 'gameplay', unit: '', run: (t) => runBot(t).won, good: (v) => v === true, about: 'run-and-jump bot reaches the shell' },
  'ui.goalGuided': { class: 'ui', unit: '', run: (t) => { const h = hudState(newState(t), t); return h.goalOnScreen || !!h.arrow; }, good: (v) => v === true, about: 'at the start the goal is on screen or an arrow points to it' },
};
export { GROUND, CRAB };

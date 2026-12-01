// Tidepool Hop: an original one-level platformer (GameSkill, MIT). A crab hops from rock to rock to
// reach a shell. Pure fixed-step logic, no DOM: game.js draws it, metrics.js measures it.
// Every number a playtest can change lives in a tune object, grouped by area:
//   feel.*  how the controls answer (gravity, jump, run, coyote, buffer)
//   level.* what the player must do (the rocks and gaps)
//   hud.*   what the screen tells the player
export const DT = 1 / 60;
export const VIEW = { w: 320, h: 180 };
export const GROUND = 140;            // top of every rock
export const CRAB = { w: 12, h: 8 };

export const TUNE_V1 = {
  feel: { gravity: 600, jumpVel: 300, runSpeed: 120, accel: 900, decel: 1200, coyote: 0, buffer: 0 },
  level: { start: 16, rocks: [{ x: 0, w: 220 }, { x: 276, w: 120 }, { x: 468, w: 140 }, { x: 712, w: 260 }], goal: 930 },
  hud: { goalArrow: false, arrowMargin: 10 },
};

export const clone = (o) => JSON.parse(JSON.stringify(o));

/** The gaps between rocks, in px, left to right */
export function gaps(tune) {
  const r = tune.level.rocks;
  return r.slice(1).map((b, i) => b.x - (r[i].x + r[i].w));
}

export function newState(tune) {
  return { t: 0, x: tune.level.start, y: GROUND - CRAB.h, vx: 0, vy: 0, onGround: true, coyoteT: 0, bufT: 0, jumps: 0, dead: false, won: false, frames: 0 };
}

const overRock = (tune, x) => tune.level.rocks.some((r) => x + CRAB.w > r.x && x < r.x + r.w);

/** One 1/60 s step. input: { left, right, jumpPressed } (jumpPressed only on the frame the key goes down) */
export function step(s0, input, tune) {
  const s = { ...s0 }, f = tune.feel;
  if (s.dead || s.won) return s;
  const dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  const target = dir * f.runSpeed, rate = dir ? f.accel : f.decel;
  s.vx = s.vx < target ? Math.min(target, s.vx + rate * DT) : Math.max(target, s.vx - rate * DT);
  s.coyoteT = s.onGround ? f.coyote : s.coyoteT - DT;
  s.bufT = input.jumpPressed ? Math.max(f.buffer, DT / 2) : s.bufT - DT;
  if (s.bufT > 0 && (s.onGround || s.coyoteT > 0)) {
    s.vy = -f.jumpVel; s.onGround = false; s.coyoteT = 0; s.bufT = 0; s.jumps++;
  }
  const prevBottom = s.y + CRAB.h;
  if (!s.onGround) s.vy += f.gravity * DT;
  s.x += s.vx * DT; s.y += s.vy * DT;
  const bottom = s.y + CRAB.h;
  if (s.onGround) {
    if (!overRock(tune, s.x)) s.onGround = false;              // walked off the edge
  } else if (s.vy >= 0 && prevBottom <= GROUND + 1e-9 && bottom >= GROUND && overRock(tune, s.x)) {
    s.y = GROUND - CRAB.h; s.vy = 0; s.onGround = true;
  }
  if (s.y > VIEW.h + 20) s.dead = true;                          // splash
  if (s.x + CRAB.w >= tune.level.goal) s.won = true;
  s.t += DT; s.frames++;
  return s;
}

/** Camera x: keeps the crab a third in from the left, clamped to the level */
export function cameraX(s, tune) {
  const end = Math.max(...tune.level.rocks.map((r) => r.x + r.w));
  return Math.max(0, Math.min(end - VIEW.w, s.x - 110));
}

/** What the HUD shows: an arrow at the screen edge toward the goal when it is off screen (if enabled) */
export function hudState(s, tune) {
  const cam = cameraX(s, tune), goalOnScreen = tune.level.goal >= cam && tune.level.goal <= cam + VIEW.w;
  const arrow = !goalOnScreen && tune.hud.goalArrow ? { x: VIEW.w - tune.hud.arrowMargin, y: GROUND - 40, dir: tune.level.goal > cam ? 1 : -1 } : null;
  return { cam, goalOnScreen, arrow };
}

/** A simple player: run right, press jump on the last pixels of each rock */
export function botInput(s, tune) {
  const rock = tune.level.rocks.find((r) => s.x + CRAB.w > r.x && s.x < r.x + r.w);
  const atEdge = s.onGround && rock && s.x + CRAB.w >= rock.x + rock.w - 1 && rock !== tune.level.rocks.at(-1);
  return { right: true, left: false, jumpPressed: !!atEdge };
}

/** Run the bot through the level. Returns { won, dead, t, jumps } */
export function runBot(tune, maxSeconds = 30) {
  let s = newState(tune);
  while (!s.dead && !s.won && s.t < maxSeconds) s = step(s, botInput(s, tune), tune);
  return { won: s.won, dead: s.dead, t: +s.t.toFixed(3), jumps: s.jumps };
}

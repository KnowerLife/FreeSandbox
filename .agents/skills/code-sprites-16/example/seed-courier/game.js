import sprites, { fontChars } from './sprites.data.js';
import { createSpriteSet } from '../../sprites.js';

const W = 320, H = 180;
const TILE = 8;
const WORLD_COLS = 80;
const WORLD_ROWS = 22;
const GRAVITY = 600;
const RUN_SPEED = 80;
const JUMP_VEL = -220;   // apex about 40 px: enough for a platform 4 tiles up
const MAX_CARRY = 3;
const MAX_HEARTS = 3;
const DT = 1 / 60;

const canvas = document.getElementById('game');
canvas.width = W;
canvas.height = H;
const ctx = canvas.getContext('2d');
ctx.imageSmoothingEnabled = false;

const set = createSpriteSet(sprites, 1);
const P = sprites.palette;

// ---- Build level ----
function buildLevel() {
  const rows = [];
  for (let r = 0; r < WORLD_ROWS; r++) {
    let row = '';
    for (let c = 0; c < WORLD_COLS; c++) {
      if (r >= WORLD_ROWS - 2) row += '=';
      else if (r === WORLD_ROWS - 3) row += '#';
      else row += '.';
    }
    rows.push(row.split(''));
  }
  // hills / platforms
  const platforms = [
    [12, 15, 5], [22, 14, 6], [34, 15, 4], [44, 13, 7],
    [56, 15, 5], [66, 14, 6], [74, 15, 4]
  ];
  for (const [c0, r, len] of platforms) {
    for (let i = 0; i < len; i++) {
      const c = c0 + i;
      if (c >= 0 && c < WORLD_COLS && r >= 0 && r < WORLD_ROWS) {
        rows[r][c] = '#';
        if (r + 1 < WORLD_ROWS) rows[r + 1][c] = '=';
      }
    }
  }
  // player start
  rows[WORLD_ROWS - 4][2] = 'P';
  // burrow
  rows[WORLD_ROWS - 4][6] = 'B';
  // seeds
  const seedSpots = [[9, 18], [14, 14], [24, 13], [26, 13], [36, 14], [46, 12], [48, 12], [58, 14], [68, 13], [76, 14]];
  for (const [c, r] of seedSpots) {
    if (c >= 0 && c < WORLD_COLS && r >= 0 && r < WORLD_ROWS && rows[r][c] === '.') rows[r][c] = 'S';
  }
  // wasps
  const waspSpots = [[18, 12], [30, 11], [40, 10], [52, 12], [62, 11], [72, 12]];
  for (const [c, r] of waspSpots) {
    if (c >= 0 && c < WORLD_COLS && r >= 0 && r < WORLD_ROWS && rows[r][c] === '.') rows[r][c] = 'W';
  }
  return rows.map(r => r.join(''));
}

const level = buildLevel();
const solid = (ch) => ch === '#' || ch === '=';

function tileAt(col, row) {
  if (col < 0 || col >= WORLD_COLS || row < 0 || row >= WORLD_ROWS) return '.';
  return level[row][col];
}

// ---- Entities ----
let player, seeds, wasps, burrow, state, keys, jumpPressed, invuln, camX, time, mode;

function reset() {
  player = { x: 0, y: 0, vx: 0, vy: 0, grounded: false, facing: 1, frame: 0, animT: 0 };
  seeds = [];
  wasps = [];
  burrow = { x: 0, y: 0 };
  for (let r = 0; r < WORLD_ROWS; r++) {
    for (let c = 0; c < WORLD_COLS; c++) {
      const ch = level[r][c];
      if (ch === 'P') { player.x = c * TILE + 2; player.y = r * TILE + 2; }
      else if (ch === 'S') seeds.push({ x: c * TILE + 1, y: r * TILE + 1, taken: false, bob: seeds.length * 1.7 });
      else if (ch === 'W') wasps.push({ x: c * TILE, y: r * TILE, ox: c * TILE, oy: r * TILE, t: wasps.length * 2.3, dir: 1 });
      else if (ch === 'B') burrow = { x: c * TILE, y: (r + 1) * TILE - 12 };   // its bottom row sits on the grass below
    }
  }
  state = { x: player.x, y: player.y, vx: 0, vy: 0, grounded: false, hearts: MAX_HEARTS, carried: 0, banked: 0, mode: 'play', frame: 0 };
  keys = new Set();
  jumpPressed = false;
  invuln = 0;
  camX = 0;
  time = 0;
  mode = 'play';
}

reset();

// ---- Input ----
window.addEventListener('keydown', (e) => {
  if (['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Space','KeyA','KeyD','KeyW','Enter'].includes(e.code)) e.preventDefault();
  if (e.code === 'Enter' && mode === 'over') { reset(); return; }
  if (!keys.has(e.code)) {
    if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') jumpPressed = true;
  }
  keys.add(e.code);
});
window.addEventListener('keyup', (e) => { keys.delete(e.code); });
window.addEventListener('blur', () => { keys.clear(); });

// ---- Physics ----
function collideX() {
  const w = 8, h = 8;
  const left = player.x, right = player.x + w;
  const top = player.y, bottom = player.y + h;
  const c0 = Math.floor(left / TILE), c1 = Math.floor((right - 0.001) / TILE);
  const r0 = Math.floor(top / TILE), r1 = Math.floor((bottom - 0.001) / TILE);
  for (let r = r0; r <= r1; r++) {
    for (let c = c0; c <= c1; c++) {
      if (solid(tileAt(c, r))) {
        if (player.vx > 0) { player.x = c * TILE - w; player.vx = 0; }
        else if (player.vx < 0) { player.x = (c + 1) * TILE; player.vx = 0; }
        return;
      }
    }
  }
}

function collideY() {
  const w = 8, h = 8;
  const left = player.x, right = player.x + w;
  const top = player.y, bottom = player.y + h;
  const c0 = Math.floor(left / TILE), c1 = Math.floor((right - 0.001) / TILE);
  const r0 = Math.floor(top / TILE), r1 = Math.floor((bottom - 0.001) / TILE);
  player.grounded = false;
  for (let r = r0; r <= r1; r++) {
    for (let c = c0; c <= c1; c++) {
      if (solid(tileAt(c, r))) {
        if (player.vy > 0) { player.y = r * TILE - h; player.vy = 0; player.grounded = true; }
        else if (player.vy < 0) { player.y = (r + 1) * TILE; player.vy = 0; }
        return;
      }
    }
  }
}

function step() {
  time += DT;
  if (mode === 'over') {
    state.mode = 'over';
    return;
  }

  // horizontal input
  let dir = 0;
  if (keys.has('ArrowLeft') || keys.has('KeyA')) dir -= 1;
  if (keys.has('ArrowRight') || keys.has('KeyD')) dir += 1;
  player.vx = dir * RUN_SPEED;
  if (dir !== 0) player.facing = dir;

  // jump
  if (jumpPressed && player.grounded) {
    player.vy = JUMP_VEL;
    player.grounded = false;
  }
  jumpPressed = false;

  // gravity
  player.vy += GRAVITY * DT;
  if (player.vy > 400) player.vy = 400;

  // move X
  player.x += player.vx * DT;
  collideX();
  // move Y
  player.y += player.vy * DT;
  collideY();

  // clamp world
  if (player.x < 0) player.x = 0;
  if (player.x > WORLD_COLS * TILE - 8) player.x = WORLD_COLS * TILE - 8;

  // animation
  if (player.grounded && Math.abs(player.vx) > 1) {
    player.animT += DT;
    player.frame = Math.floor(player.animT * 8) % 2;
  } else {
    player.frame = 0;
    player.animT = 0;
  }

  // seeds pickup
  for (const s of seeds) {
    if (s.taken) continue;
    if (player.x < s.x + 6 && player.x + 8 > s.x && player.y < s.y + 6 && player.y + 8 > s.y) {
      if (state.carried < MAX_CARRY) {
        s.taken = true;
        state.carried++;
      }
    }
  }

  // burrow deposit
  if (player.x < burrow.x + 16 && player.x + 8 > burrow.x && player.y < burrow.y + 12 && player.y + 8 > burrow.y) {
    if (state.carried > 0) {
      state.banked += state.carried;
      state.carried = 0;
    }
  }

  // wasps
  for (const w of wasps) {
    w.t += DT;
    w.x = w.ox + Math.sin(w.t * 1.5) * 40;
    w.y = w.oy + Math.sin(w.t * 3) * 4;
    if (invuln <= 0) {
      if (player.x < w.x + 10 && player.x + 8 > w.x && player.y < w.y + 8 && player.y + 8 > w.y) {
        state.hearts--;
        invuln = 1;
        const kdir = player.x < w.x ? -1 : 1;
        player.vx = kdir * 120;
        player.vy = -120;
        player.x += kdir * 6;
        if (state.hearts <= 0) {
          state.hearts = 0;
          mode = 'over';
          state.mode = 'over';
        }
      }
    }
  }
  if (invuln > 0) invuln -= DT;

  // camera
  const target = player.x + 4 - W / 2;
  camX = Math.max(0, Math.min(target, WORLD_COLS * TILE - W));

  // sync state
  state.x = player.x;
  state.y = player.y;
  state.vx = player.vx;
  state.vy = player.vy;
  state.grounded = player.grounded;
  state.carried = state.carried;
  state.frame = player.frame;
  state.mode = mode;
}

// ---- Draw ----
// Every sprite goes through the baked sprite set (sprites.js): one bake at start, integer positions, no smoothing.
// All sprites except the beetle use origin [0, 0], so x, y is the top-left pixel.
function drawSprite(name, frame, x, y, flip) {
  set.draw(ctx, name, frame, x, y, { flip });
}
// Text uses the 3x5 pixel font sprite, never fillText, so only palette colours reach the screen.
function drawText(str, x, y) {
  let cx = Math.round(x);
  for (const ch of String(str).toUpperCase()) {
    const i = fontChars.indexOf(ch);
    if (i >= 0) drawSprite('font', i, cx, y, false);
    cx += 4;
  }
}
const textWidth = (str) => String(str).length * 4 - 1;

function draw() {
  // sky
  ctx.fillStyle = P[10];
  ctx.fillRect(0, 0, W, H);

  // clouds parallax
  const cloudOff = (time * 8) % (W + 40);
  drawSprite('cloud', 0, Math.round(20 - cloudOff * 0.3 + 0), 20, false);
  drawSprite('cloud', 0, Math.round(180 - cloudOff * 0.3 + 0), 40, false);
  drawSprite('cloud', 0, Math.round(20 - cloudOff * 0.3 + W + 40), 20, false);
  drawSprite('cloud', 0, Math.round(180 - cloudOff * 0.3 + W + 40), 40, false);

  // tiles
  const c0 = Math.floor(camX / TILE);
  const c1 = Math.min(WORLD_COLS - 1, c0 + Math.ceil(W / TILE) + 1);
  for (let r = 0; r < WORLD_ROWS; r++) {
    for (let c = c0; c <= c1; c++) {
      const ch = level[r][c];
      const sx = Math.round(c * TILE - camX);
      const sy = r * TILE;
      if (ch === '#') drawSprite('grass', 0, sx, sy, false);
      else if (ch === '=') drawSprite('dirt', 0, sx, sy, false);
    }
  }

  // the world is 176 px tall; the last 4 px of the 180 px canvas are solid dirt
  ctx.fillStyle = P[1];
  ctx.fillRect(0, WORLD_ROWS * TILE, W, H - WORLD_ROWS * TILE);

  // burrow
  drawSprite('burrow', 0, Math.round(burrow.x - camX), burrow.y, false);

  // seeds
  for (const s of seeds) {
    if (s.taken) continue;
    const bob = Math.round(Math.sin(time * 3 + s.bob) * 1);
    drawSprite('seed', 0, Math.round(s.x - camX), Math.round(s.y + bob), false);
  }

  // wasps
  for (const w of wasps) {
    const f = Math.floor(time * 10) % 2;
    drawSprite('wasp', f, Math.round(w.x - camX), Math.round(w.y), false);
  }

  // player
  const blink = invuln > 0 && Math.floor(invuln * 10) % 2 === 0;
  if (!blink) {
    const name = player.grounded ? 'beetle' : 'beetle_jump';
    const f = player.grounded ? player.frame : 0;
    // beetle origin is its bottom-centre pixel [6, 9]: centre of the 8 px hitbox, on its bottom row
    drawSprite(name, f, Math.round(player.x - camX) + 4, Math.round(player.y) + 7, player.facing < 0);
  }

  // HUD
  for (let i = 0; i < MAX_HEARTS; i++) {
    if (i < state.hearts) drawSprite('heart', 0, 4 + i * 9, 4, false);
  }
  drawSprite('seed', 0, 4, 14, false);
  drawText(`${state.banked}/${state.carried}`, 13, 15);

  if (mode === 'over') {
    ctx.fillStyle = P[0];
    ctx.fillRect(W / 2 - 34, H / 2 - 14, 68, 26);
    drawText('GAME OVER', Math.round(W / 2 - textWidth('GAME OVER') / 2), H / 2 - 9);
    drawText('PRESS ENTER', Math.round(W / 2 - textWidth('PRESS ENTER') / 2), H / 2 + 2);
  }
}

// ---- Loop ----
let acc = 0;
let last = performance.now();
function loop(now) {
  let dt = (now - last) / 1000;
  last = now;
  if (dt > 0.1) dt = 0.1;
  acc += dt;
  while (acc >= DT) {
    step();
    acc -= DT;
  }
  draw();
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);

// ---- Test hook ----
window.__game = {
  get state() { return state; },
  ready: true,
  step(n) {
    for (let i = 0; i < n; i++) step();
    draw();
  },
  // test helpers: move the beetle, and read where things are
  teleport(x, y) { player.x = x; player.y = y; player.vy = 0; },
  get seeds() { return seeds.map((s) => ({ x: s.x, y: s.y, taken: s.taken })); },
  get wasps() { return wasps.map((w) => ({ x: w.x, y: w.y })); },
  get burrow() { return { ...burrow }; },
  get invulnerable() { return invuln > 0; },
};

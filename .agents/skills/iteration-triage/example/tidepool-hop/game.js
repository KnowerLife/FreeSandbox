// Tidepool Hop renderer and input (GameSkill, MIT). Draws only from the sim state and the tune.
// ?round=../round-1.json applies a playtest round's changes; ?bot lets the bot play.
import { DT, VIEW, GROUND, CRAB, TUNE_V1, clone, newState, step, cameraX, hudState, botInput } from './sim.js';
import { applyChanges } from '../../triage.js';

const canvas = document.getElementById('stage');
canvas.width = VIEW.w;
canvas.height = VIEW.h;
const ctx = canvas.getContext('2d');
ctx.imageSmoothingEnabled = false;

function fit() {
  const w = window.innerWidth, h = window.innerHeight;
  const scale = Math.min(w / VIEW.w, h / VIEW.h);
  canvas.style.width = Math.floor(VIEW.w * scale) + 'px';
  canvas.style.height = Math.floor(VIEW.h * scale) + 'px';
  canvas.style.imageRendering = 'pixelated';
  canvas.style.display = 'block';
  canvas.style.margin = 'auto';
}
window.addEventListener('resize', fit);
fit();

const params = new URLSearchParams(location.search);
const roundFile = params.get('round');
const isBot = params.has('bot');

let tune = clone(TUNE_V1);
let state = null;
let ready = false;
let paused = false;

const keys = { left: false, right: false };
let jumpPressed = false;
let jumpQueued = false;

function restart() {
  state = newState(tune);
  jumpPressed = false;
  jumpQueued = false;
}

function draw(s) {
  ctx.imageSmoothingEnabled = false;
  // sky
  const g = ctx.createLinearGradient(0, 0, 0, VIEW.h);
  g.addColorStop(0, '#12355b');
  g.addColorStop(1, '#3a7ca5');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);

  // water
  ctx.fillStyle = '#1d4e89';
  ctx.fillRect(0, 150, VIEW.w, 30);
  ctx.fillStyle = '#2f6fb0';
  for (let x = 0; x < VIEW.w; x += 4) {
    const y = 150 + Math.round(Math.sin(x / 12 + s.t * 2) * 1.5);
    ctx.fillRect(x, y, 4, 1);
  }

  const cam = Math.round(cameraX(s, tune));

  // rocks
  for (const rock of tune.level.rocks) {
    const rx = Math.round(rock.x - cam);
    const rw = Math.round(rock.w);
    ctx.fillStyle = '#6b5b4b';
    ctx.fillRect(rx, GROUND, rw, 180 - GROUND);
    ctx.fillStyle = '#8a7763';
    ctx.fillRect(rx, GROUND, rw, 4);
  }

  // goal shell
  const gx = Math.round(tune.level.goal - cam);
  const gy = GROUND - 10;
  ctx.fillStyle = '#f2c6a0';
  ctx.strokeStyle = '#c98b62';
  ctx.lineWidth = 1;
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.arc(gx, gy + 10, 5 - i, Math.PI, 2 * Math.PI);
    ctx.fill();
    ctx.stroke();
  }

  // crab
  const cx = Math.round(s.x - cam);
  const cy = Math.round(s.y);
  ctx.fillStyle = '#e4572e';
  ctx.fillRect(cx, cy, CRAB.w, CRAB.h);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(cx + 2, cy - 2, 2, 2);
  ctx.fillRect(cx + CRAB.w - 4, cy - 2, 2, 2);
  ctx.strokeStyle = '#b23a1d';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(cx + 2, cy + CRAB.h);
  ctx.lineTo(cx + 2, cy + CRAB.h + 2);
  ctx.moveTo(cx + CRAB.w - 2, cy + CRAB.h);
  ctx.lineTo(cx + CRAB.w - 2, cy + CRAB.h + 2);
  ctx.stroke();

  // HUD
  const hud = hudState(s, tune);
  if (hud.arrow) {
    const ax = Math.round(hud.arrow.x);
    const ay = Math.round(hud.arrow.y);
    ctx.fillStyle = '#ffd166';
    ctx.strokeStyle = '#1b1b1b';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(ax, ay - 4);
    ctx.lineTo(ax + 8, ay);
    ctx.lineTo(ax, ay + 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffd166';
    ctx.font = '8px monospace';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'top';
    ctx.fillText('shell', ax + 8, ay + 6);
  }

  ctx.fillStyle = '#ffffff';
  ctx.font = '8px monospace';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(`jumps ${s.jumps}`, 4, 4);

  if (s.won) {
    ctx.textAlign = 'center';
    ctx.fillText('you reached the shell', VIEW.w / 2, VIEW.h / 2);
  } else if (s.dead) {
    ctx.textAlign = 'center';
    ctx.fillText('splash! R to retry', VIEW.w / 2, VIEW.h / 2);
  }
}

function currentInput() {
  const input = {
    left: keys.left,
    right: keys.right,
    jumpPressed: jumpQueued,
  };
  jumpQueued = false;
  return input;
}

let last = 0;
let acc = 0;
let deadTimer = 0;
let stopped = false;

function frame(now) {
  if (stopped) return;
  requestAnimationFrame(frame);
  if (!ready || paused) { last = now; return; }
  if (!last) last = now;
  let dt = (now - last) / 1000;
  last = now;
  if (dt > 0.25) dt = 0.25;
  acc += dt;

  let steps = 0;
  while (acc >= DT && steps < 5) {
    acc -= DT;
    steps++;
    if (state.dead || state.won) {
      if (isBot) { stopped = true; draw(state); return; }
      deadTimer += DT;
      if (deadTimer >= 1.5) { restart(); deadTimer = 0; }
      continue;
    }
    const input = isBot ? botInput(state, tune) : currentInput();
    state = step(state, input, tune);
  }
  draw(state);
}

window.addEventListener('keydown', (e) => {
  const k = e.key;
  if (k === 'ArrowLeft' || k === 'a' || k === 'A') { keys.left = true; e.preventDefault(); }
  else if (k === 'ArrowRight' || k === 'd' || k === 'D') { keys.right = true; e.preventDefault(); }
  else if (k === ' ' || k === 'ArrowUp' || k === 'w' || k === 'W') {
    if (!e.repeat) jumpQueued = true;
    e.preventDefault();
  } else if (k === 'r' || k === 'R') {
    restart();
    e.preventDefault();
  }
});
window.addEventListener('keyup', (e) => {
  const k = e.key;
  if (k === 'ArrowLeft' || k === 'a' || k === 'A') keys.left = false;
  else if (k === 'ArrowRight' || k === 'd' || k === 'D') keys.right = false;
});

async function init() {
  if (roundFile) {
    try {
      const res = await fetch(roundFile);
      const round = await res.json();
      tune = applyChanges(TUNE_V1, round.items);
    } catch (err) {
      console.error(`could not load ${roundFile}: ${err.message}`);
      tune = clone(TUNE_V1);
    }
  } else {
    tune = clone(TUNE_V1);
  }
  restart();
  ready = true;
  window.__game.ready = true;
  window.__game.tune = tune;
  requestAnimationFrame(frame);
}

window.__game = {
  ready: false,
  tune,
  get state() { return state; },
  draw,
  newState: () => newState(tune),
  step: (s, input) => step(s, input, tune),
  hud: (s) => hudState(s, tune),
  runBotFrames(n) {
    let s = newState(tune);
    for (let i = 0; i < n; i++) {
      if (s.dead || s.won) break;
      s = step(s, botInput(s, tune), tune);
    }
    state = s;
    draw(s);
    return { x: s.x, won: s.won, dead: s.dead, jumps: s.jumps };
  },
  pause() { paused = true; },
};

init();

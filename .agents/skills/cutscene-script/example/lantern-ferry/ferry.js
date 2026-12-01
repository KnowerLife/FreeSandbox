import script from './ferry.cutscene.js';
import { createPlayer, stateAt, duration, schedule } from '../../cutscene.js';

const canvas = document.getElementById('stage');
const ctx = canvas.getContext('2d');
ctx.imageSmoothingEnabled = false;

const W = 320;
const H = 180;

// The bell ring is drawn from the schedule, so any t (seek, skip, test render) gives the same pixels.
function findCueTime(name) {
  const beat = schedule(script).find((b) => b.do === 'cue' && b.name === name);
  return beat ? beat.start : null;
}
const BELL_TIME = findCueTime('bell');


function drawFigure(x, y, bodyColor, headColor, pack) {
  // body
  ctx.fillStyle = bodyColor;
  ctx.fillRect(Math.round(x) - 3, Math.round(y) - 8, 6, 12);
  // head
  ctx.fillStyle = headColor;
  ctx.beginPath();
  ctx.arc(Math.round(x), Math.round(y) - 12, 3, 0, Math.PI * 2);
  ctx.fill();
  if (pack) {
    ctx.fillStyle = '#6b4a2b';
    ctx.fillRect(Math.round(x) + 3, Math.round(y) - 7, 4, 7);
  }
}

function draw(state) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, W, H);

  // Camera transform around stage centre.
  const cam = state.camera || { x: 0, y: 0, zoom: 1 };
  ctx.save();
  ctx.translate(W / 2, H / 2);
  ctx.scale(cam.zoom, cam.zoom);
  ctx.translate(-Math.round(cam.x), -Math.round(cam.y));
  ctx.translate(-W / 2, -H / 2);

  // Sky: flat bands of 3 dark blues.
  ctx.fillStyle = '#0a0f1e';
  ctx.fillRect(0, 0, W, 60);
  ctx.fillStyle = '#101a30';
  ctx.fillRect(0, 60, W, 40);
  ctx.fillStyle = '#16233d';
  ctx.fillRect(0, 100, W, 32);

  // Moon.
  ctx.fillStyle = '#e8e6c8';
  ctx.beginPath();
  ctx.arc(60, 40, 12, 0, Math.PI * 2);
  ctx.fill();

  // Water band.
  ctx.fillStyle = '#0b1a2a';
  ctx.fillRect(0, 132, W, H - 132);

  // Ripple lines, offset by state.t.
  const t = state.t || 0;
  ctx.fillStyle = '#1d3a55';
  for (let i = 0; i < 3; i++) {
    const y = 140 + i * 12;
    const off = ((t * (12 + i * 6)) % 40);
    for (let x = -40 + off; x < W; x += 40) {
      ctx.fillRect(Math.round(x), y, 24, 1);
    }
  }

  // Dock planks.
  ctx.fillStyle = '#5a3a22';
  ctx.fillRect(190, 124, W - 190, 8);
  ctx.fillStyle = '#3d2716';
  for (let x = 190; x < W; x += 10) {
    ctx.fillRect(x, 124, 1, 8);
  }
  // Posts.
  ctx.fillStyle = '#3d2716';
  ctx.fillRect(196, 132, 3, 12);
  ctx.fillRect(240, 132, 3, 12);
  ctx.fillRect(290, 132, 3, 12);

  // Keeper.
  const keeper = state.actors.keeper;
  drawFigure(keeper.x, keeper.y, '#2f4a6b', '#d9b48a', false);
  if (keeper.pose === 'lamp') {
    const lx = Math.round(keeper.x) + 6;
    const ly = Math.round(keeper.y) - 6;
    ctx.fillStyle = '#ffe066';
    ctx.beginPath();
    ctx.arc(lx, ly, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff6b0';
    ctx.beginPath();
    ctx.arc(lx, ly, 2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Traveller.
  const traveller = state.actors.traveller;
  drawFigure(traveller.x, traveller.y, '#4a3a5a', '#d9b48a', true);

  // Ferry.
  const ferry = state.actors.ferry;
  const fx = Math.round(ferry.x);
  const fy = Math.round(ferry.y);
  ctx.fillStyle = '#3a2a1a';
  ctx.beginPath();
  ctx.moveTo(fx - 22, fy - 4);
  ctx.lineTo(fx + 22, fy - 4);
  ctx.lineTo(fx + 16, fy + 6);
  ctx.lineTo(fx - 16, fy + 6);
  ctx.closePath();
  ctx.fill();
  // Mast.
  ctx.fillStyle = '#2a1e12';
  ctx.fillRect(fx - 1, fy - 30, 2, 26);
  // Lantern.
  ctx.fillStyle = '#ffe066';
  ctx.beginPath();
  ctx.arc(fx, fy - 32, 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fff6b0';
  ctx.beginPath();
  ctx.arc(fx, fy - 32, 1.5, 0, Math.PI * 2);
  ctx.fill();

  // Bell ring effect near dock.
  if (BELL_TIME != null && state.cues && state.cues.includes('bell')) {
    const dt = t - BELL_TIME;
    if (dt >= 0 && dt <= 0.6) {
      const p = dt / 0.6;
      ctx.strokeStyle = '#ffe066';
      ctx.lineWidth = 1;
      for (let i = 0; i < 3; i++) {
        const r = 4 + i * 4 + p * 8;
        ctx.globalAlpha = 1 - p;
        ctx.beginPath();
        ctx.arc(236, 110, r, -Math.PI * 0.8, -Math.PI * 0.2);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }
  }

  ctx.restore();

  // Letterbox bars.
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, W, 16);
  ctx.fillRect(0, H - 16, W, 16);

  // Dialogue box (screen space).
  if (state.line) {
    const line = state.line;
    const bx = 8, by = 140, bw = 304, bh = 36;
    ctx.fillStyle = 'rgba(8, 12, 20, 0.92)';
    ctx.fillRect(bx, by, bw, bh);
    ctx.strokeStyle = '#8fa8c8';
    ctx.lineWidth = 1;
    ctx.strokeRect(bx + 0.5, by + 0.5, bw - 1, bh - 1);

    ctx.font = '8px monospace';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#ffe066';
    const who = line.actor || '';
    ctx.fillText(who.charAt(0).toUpperCase() + who.slice(1), bx + 4, by + 3);

    const progress = line.progress != null ? line.progress : 1;
    const full = line.text || '';
    const shown = Math.ceil(full.length * Math.min(1, progress * 2.5));
    const visible = full.slice(0, shown);

    ctx.fillStyle = '#e8eef8';
    // Word-wrap the whole line at 46 characters first, so typed text never jumps between rows.
    const rows = [];
    let cur = '';
    for (const word of full.split(' ')) {
      if (cur && (cur + ' ' + word).length > 46) { rows.push(cur); cur = word; } else cur = cur ? cur + ' ' + word : word;
    }
    if (cur) rows.push(cur);
    const lines = [];
    let left = shown;
    for (const row of rows) { if (left <= 0) break; lines.push(row.slice(0, left)); left -= row.length + 1; }
    for (let i = 0; i < lines.length && i < 3; i++) {
      ctx.fillText(lines[i], bx + 4, by + 14 + i * 9);
    }
  }

  // Hint.
  if (!state.done) {
    ctx.font = '8px monospace';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#888';
    ctx.fillText('Esc: skip', W - 52, 4);
  }

  // Fade.
  if (state.fade > 0) {
    ctx.fillStyle = `rgba(0,0,0,${state.fade})`;
    ctx.fillRect(0, 0, W, H);
  }
}

const player = createPlayer(script, { onCue: (name) => window.__cut.cues.push(name) });

window.__cut = {
  script,
  player,
  cues: [],
  duration: duration(script),
  seek(t) {
    player.seek(t);
    draw(player.state);
  },
  render(t) {
    draw(stateAt(script, t));
  },
  ready: true
};



let last = performance.now();
function loop(now) {
  let dt = (now - last) / 1000;
  last = now;
  if (dt > 0.1) dt = 0.1;
  player.update(dt);
  draw(player.state);
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);

window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    player.skip();
  }
});

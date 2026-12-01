// GameSkill example · Launch intro for an original game, LANTERN RUN (16:9, 8 s = 16 beats at 120 BPM).
// Brief: "Make an 8-second 16:9 Pixel Blocks launch intro for my game Lantern Run: the title lands
// block by block, the hero collects coins that fill a bar, flash on the drop, end on PRESS START."
//
//   beat 0      grid boots row by row, INSERT COIN blinks (frame 0 is never empty)
//   beats 1–6   LANTERN RUN lands one letter per eighth, each built from falling blocks
//   beats 7–11  the lantern hop-walks in and collects 8 coins on the eighths, each fills a bar cell
//   beat 12     full bar → flash, the title waves, the lantern jumps
//   beats 13–16 PRESS START blinks, then stays lit for the last beat

import { ARCADE, C, SPRITES, beats, blink, drawHero, fall, hop, pad, random, step, textCells, textWidth } from '../../scripts/pixel.mjs';

const W = 320;
const H = 180;
const b = beats(120);
const EIGHTH = b(0.5);

// ── title: one letter per eighth from beat 1, bottom row first inside a letter ──
export const TITLE = { text: 'LANTERN RUN', y: 30, start: b(1), scale: 4 };
const titleLeft = Math.round((W - textWidth(TITLE.text, TITLE.scale)) / 2);
const letters = [...TITLE.text].map((char, index) => ({ char, index })).filter((l) => l.char !== ' ');
const titleBlocks = [];
letters.forEach((letter, order) => {
  const cells = textCells(TITLE.text, TITLE.scale).filter((c) => c.index === letter.index).sort((a, c) => c.row - a.row || a.column - c.column);
  const windowStart = TITLE.start + order * EIGHTH;
  cells.forEach((cell, n) => titleBlocks.push({
    x: titleLeft + cell.x, y: TITLE.y + cell.y,
    land: windowStart + (EIGHTH * (n + 1)) / cells.length,
    color: ARCADE[order % ARCADE.length], order,
  }));
});
export const letterLanded = (order) => TITLE.start + (order + 1) * EIGHTH;

// ── coins, bar, hero ──
export const COINS = 8;
const coinX = (n) => 52 + n * 30;
export const coinAt = (n) => b(7) + n * EIGHTH; // 3.5 s … 7 eighths later
const HERO_SPEED = 30 / EIGHTH;
const heroX = (t) => Math.min(coinX(0) + (t - coinAt(0)) * HERO_SPEED, coinX(COINS - 1));
const BAR = { x: 110, y: 96, cell: 10, gap: 2 };
BAR.w = 3 + COINS * (BAR.cell + BAR.gap) - BAR.gap + 3;
const FLOOR_Y = 166;
const COIN_Y = 138;
export const FLASH = b(12);
export const END = b(13);

const stars = (() => {
  const next = random(11);
  return Array.from({ length: 18 }, () => ({ x: Math.floor(next() * W), y: 16 + Math.floor(next() * 70), phase: Math.floor(next() * 8) }));
})();

function draw(frame, t) {
  const s = step(t);
  const pose = Math.round(s * 12);
  const collected = Array.from({ length: COINS }, (_, n) => s >= coinAt(n)).filter(Boolean).length;

  frame.grid(10, C.grid, s < b(1) ? pose * 3 + 1 : Infinity);
  if (s >= b(1)) stars.forEach((star) => { if ((pose + star.phase) % 8 < 2) frame.rect(star.x, star.y, 1, 1, C.white); });
  for (let row = 0; row * 7 + FLOOR_Y < H; row++) {
    for (let x = row % 2 === 0 ? 0 : -5; x < W; x += 10) frame.block(x, FLOOR_Y + row * 7, 10, 7, C.dim);
  }
  if (s < b(1) && blink(s, 4)) frame.text('INSERT COIN', W / 2, 84, { align: 'center', color: C.lemon, scale: 2 });
  if (pose >= 3) {
    frame.text('SCORE', 8, 6);
    frame.text(pad(collected * 125, 6), 40, 6, { color: C.lemon });
    frame.text('STAGE 1', W - 8, 6, { align: 'right' });
  }

  for (const block of titleBlocks) {
    const height = fall(s, block.land, block.y + 12, 0.35);
    if (height === null) continue;
    const wave = hop(s, FLASH + (block.order + 2) / 12, 0.25, 5);
    frame.block(block.x, block.y - height - wave, TITLE.scale, TITLE.scale, block.color);
  }

  if (s >= b(6.5) && s < END) {
    frame.frame(BAR.x, BAR.y, BAR.w, 16, C.white);
    for (let n = 0; n < COINS; n++) {
      const cellX = BAR.x + 3 + n * (BAR.cell + BAR.gap);
      if (n < collected) frame.block(cellX, BAR.y + 3, BAR.cell, BAR.cell, C.lime);
      else frame.rect(cellX, BAR.y + 3, BAR.cell, BAR.cell, C.grid);
    }
    frame.text(`${Math.round((collected / COINS) * 100)}%`, BAR.x + BAR.w + 6, BAR.y + 5, { color: C.lemon });
  }
  for (let n = 0; n < COINS; n++) {
    if (s < b(6.5) + Math.floor(n / 2) / 12) continue;
    if (s < coinAt(n)) frame.sprite(SPRITES.coin[(pose + n) % 4], coinX(n) - 8, COIN_Y, { scale: 2 });
    else if (s < coinAt(n) + 2 / 12) frame.sprite(SPRITES.sparkle, coinX(n) - 5, COIN_Y - 2 - Math.round((s - coinAt(n)) * 72), { scale: 2 });
  }

  // the lantern: hop-walks on the coin grid, jumps on the flash, hops on beat 14
  if (s >= b(6.5)) {
    const walking = s < coinAt(COINS - 1) + EIGHTH;
    const bob = walking && pose % 2 ? 3 : 0;
    const x = s < coinAt(0) ? coinX(0) - 30 + Math.round((s - b(6.5)) * 60) : Math.round(heroX(s));
    drawHero(frame, x, FLOOR_Y, bob + hop(s, FLASH, b(1), 22) + hop(s, b(14), b(0.5), 8));
  }

  if (s >= END && (blink(s - END, 2) || s >= b(15))) frame.text('PRESS START', W / 2, 100, { align: 'center', scale: 2 });
  if (s >= FLASH && s < FLASH + 2 / 12) frame.invert();
}

function cues() {
  const list = [{ t: 0, sound: 'select' }];
  letters.forEach((_, order) => list.push({ t: letterLanded(order), sound: 'tick', pitch: order * 2 }));
  for (let n = 0; n < COINS; n++) list.push({ t: coinAt(n), sound: 'coin' });
  list.push({ t: FLASH, sound: 'flash' }, { t: FLASH, sound: 'powerup' }, { t: FLASH, sound: 'jump' });
  list.push({ t: END, sound: 'select' }, { t: b(14), sound: 'jump' });
  return list;
}

export default {
  width: W,
  height: H,
  duration: b(16),
  draw,
  cues,
  music: { file: '../assets/lantern-chiptune-120bpm.mp3', from: 0 },
};

// Playtest scenario for record_play.mjs (from the skill's templates/play.mjs): play Lantern Glide like a good
// player, keyboard only. Reads window.__game.state, steers onto the next vent, never writes into the game.
//   node record_play.mjs "http://127.0.0.1:8000/?seed=7" play.mjs -o take.mp4 --seconds 14
// With V2G_LOG=path it also saves what it saw (one sample every ~100 ms) for the GameSkill test.
import fs from 'node:fs';

export async function play(page, { seconds, t0 }) {
  const k = page.keyboard;
  const state = () => page.evaluate(() => window.__game?.state);
  const end = t0 + seconds * 1000 - 150;
  const log = [];
  let s = await state();
  if (s?.phase === 'title') await k.press('Enter');
  let held = null, lastLog = 0;
  while (Date.now() < end) {
    s = await state();
    if (!s) break;
    if (Date.now() - lastLog > 100) { log.push({ ms: Date.now() - t0, ...s, layout: undefined }); lastLog = Date.now(); }
    if (s.phase !== 'play') { if (held) await k.up(held); held = null; await page.waitForTimeout(100); continue; }
    // steer toward the vent ahead; hold the key only while it is more than half a metre off
    const dx = s.nextVent.x - s.x;
    const want = dx > 0.5 ? 'ArrowRight' : dx < -0.5 ? 'ArrowLeft' : null;
    if (want !== held) { if (held) await k.up(held); if (want) await k.down(want); held = want; }
    await page.waitForTimeout(30);
  }
  if (held) await k.up(held);
  if (process.env.V2G_LOG) fs.writeFileSync(process.env.V2G_LOG, JSON.stringify({ final: await state(), log }));
}

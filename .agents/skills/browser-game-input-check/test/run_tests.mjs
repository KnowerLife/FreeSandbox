// browser-game-input-check self-test (GameSkill, MIT). PASS/FAIL lines, exit 0 when all pass.
// usage: node test/run_tests.mjs   (Node 22+, Chrome or Chromium; set CHROME if it is not on PATH)
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync, copyFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const OUT = path.join(ROOT, 'out', 'test');
rmSync(OUT, { recursive: true, force: true }); mkdirSync(OUT, { recursive: true });
const results = [];
const ok = (c, name, detail = '') => { results.push(!!c); console.log(`${c ? 'PASS' : 'FAIL'} ${name}${detail ? ' - ' + detail : ''}`); };
const check = (...args) => {
  const r = spawnSync(process.execPath, [path.join(ROOT, 'tools', 'input_check.mjs'), ...args], { encoding: 'utf8', timeout: 240000 });
  return { code: r.status, out: (r.stdout || '') + (r.stderr || '') };
};
const fails = (out) => out.split('\n').filter((l) => l.startsWith('FAIL ')).map((l) => l.slice(5).split(' - ')[0]);

// 1. input.js unit tests in Node (fake window/document)
globalThis.window = new EventTarget();
globalThis.document = Object.assign(new EventTarget(), { hidden: false });
const { createInput } = await import(path.join(ROOT, 'input.js'));
const input = createInput(window);
const key = (type, code, { target, ...extra } = {}) => {
  const e = new Event(type, { cancelable: true });
  Object.assign(e, { code, key: '?', repeat: false, ctrlKey: false, metaKey: false }, extra);
  if (target) Object.defineProperty(e, 'target', { value: target });   // pretend it came from a form field
  window.dispatchEvent(e); return e;
};
let e = key('keydown', 'ArrowLeft'); input.update();
ok(input.pressed('left') && input.held('left') && e.defaultPrevented, 'input.js: ArrowLeft press is pressed + held, default prevented');
input.update(); ok(!input.pressed('left') && input.held('left'), 'input.js: pressed lasts one update, held stays');
key('keydown', 'ArrowLeft', { repeat: true }); input.update(); ok(!input.pressed('left') && input.debug().ignoredRepeats === 1, 'input.js: OS repeat does not press again');
key('keyup', 'ArrowLeft'); input.update(); ok(input.released('left') && !input.held('left'), 'input.js: keyup gives released, not held');
key('keydown', 'Space'); key('keyup', 'Space'); input.update(); ok(input.pressed('action') && !input.held('action'), 'input.js: a tap inside one frame is still pressed once');
key('keydown', 'ArrowRight'); key('keydown', 'KeyD'); input.update(); key('keyup', 'ArrowRight'); input.update();
ok(input.held('right'), 'input.js: two keys on one action, one released -> still held');
key('keyup', 'KeyD'); input.update(); ok(!input.held('right'), 'input.js: both released -> not held');
e = key('keydown', 'F5'); ok(!e.defaultPrevented, 'input.js: unbound F5 is not blocked');
e = key('keydown', 'KeyW', { ctrlKey: true }); input.update(); ok(!e.defaultPrevented && !input.held('up'), 'input.js: Ctrl+W is left to the browser');
key('keydown', 'KeyW'); input.update(); window.dispatchEvent(new Event('blur')); input.update();
ok(!input.held('up') && input.debug().resets === 1, 'input.js: window blur releases everything');
key('keydown', 'KeyS', { target: { tagName: 'INPUT' } }); input.update(); ok(!input.held('down'), 'input.js: keys typed in an <input> are ignored');
console.log(`node ${process.version}`);

// 2. the checker on the example game
const GAME = path.join(ROOT, 'example', 'lantern-moth');
const COUNT = 'window.__game.state().flares';
const good = check(path.join(GAME, 'index.html'), '--count', COUNT, '--json', path.join(OUT, 'good.json'));
const goodJson = JSON.parse(readFileSync(path.join(OUT, 'good.json'), 'utf8'));
ok(good.code === 0 && goodJson.passed === 15 && goodJson.total === 15, 'Lantern Moth with input.js: checker 15/15, exit 0', `exit ${good.code}, ${goodJson.passed}/${goodJson.total}`);

const bad = check(path.join(GAME, 'broken.html'), '--count', COUNT);
const want = ['WASD uses physical keys', 'two keys bound to one action', 'window blur (alt-tab)', '3 quick taps (down and up inside one frame)', '3 quick taps make the game act', 'one press during a 70 ms hitch', 'typing "wasd j"', 'arrow keys and Space do not scroll'];
const got = fails(bad.out);
const matched = want.every((w) => got.some((g) => g.startsWith(w)));
ok(bad.code === 1 && matched && got.length === want.length, `broken copy (naive-input.js, update once per display frame): exactly the ${want.length} expected FAILs`, `exit ${bad.code}, ${got.length} FAIL`);
ok(bad.out.split('\n').filter((l) => l.trim().startsWith('fix:')).length === got.length, 'every FAIL comes with a fix line');

// 3. pages without the probe, with an error, missing
writeFileSync(path.join(OUT, 'plain.html'), `<!doctype html><canvas width=200 height=100 tabindex=0></canvas><div style="height:2000px"></div>
<script>addEventListener('keydown', e => { if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault(); });</script>`);
const plain = check(path.join(OUT, 'plain.html'));
const plainFails = fails(plain.out);
ok(plainFails.length === 1 && plainFails[0].startsWith('game exposes') && /arrow keys and Space do not scroll the page/.test(plain.out.split('\n').find((l) => l.startsWith('PASS arrow')) || ''),
  'a game without the probe: page checks still run (no scroll PASS), only the probe FAILs', plainFails.join('; '));
writeFileSync(path.join(OUT, 'oops.html'), `<!doctype html><canvas tabindex=0></canvas><script>window.__gameInput = { debug: () => ({ held: [], presses: {} }) }; setTimeout(() => undefinedThing(), 50);</script>`);
const oops = check(path.join(OUT, 'oops.html'));
ok(oops.code === 1 && fails(oops.out).includes('no JavaScript errors on the page'), 'a page that throws fails "no JavaScript errors"');
const missing = check(path.join(OUT, 'nope.html'));
ok(missing.code === 2, 'a missing file exits 2', `exit ${missing.code}`);

// 4. screenshot of the example
const shot = process.argv.includes('--shot') ? process.argv[process.argv.indexOf('--shot') + 1] : null;
if (shot) {
  const s = check(path.join(GAME, 'index.html'), '--shot', path.resolve(shot));
  ok(s.code === 0, 'screenshot run passes too', shot);
}
console.log(`${results.filter(Boolean).length}/${results.length} passed`);
process.exit(results.every(Boolean) ? 0 : 1);

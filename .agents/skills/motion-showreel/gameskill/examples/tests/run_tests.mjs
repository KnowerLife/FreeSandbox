// GameSkill test for motion-showreel: install the tools from the (patched) lockfile off the public npm registry,
// run the author's own 105 tool tests, then scaffold a project, drop in our Lantern Moth title sting and build it
// with the skill's build.sh (determinism check, render, text check, technical QA); planted wrong spec must FAIL.
// Prints PASS/FAIL lines. usage: node tests/run_tests.mjs [shot.png]   (needs Node 18+, ffmpeg, Chrome; CHROME_PATH optional)
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const EX = resolve(HERE, '..');
// repo layout: onsite/<slug>/upstream/SKILL.md; installed ZIP: <slug>/SKILL.md beside gameskill/
const SRC = [resolve(EX, '../../upstream'), resolve(EX, '../..')].find((d) => existsSync(join(d, 'SKILL.md')));
const SHOT = process.argv[2] && resolve(process.argv[2]);
const chrome = process.env.CHROME_PATH || ['/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium'].find(existsSync);
const env = { ...process.env, PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD: '1', ...(chrome ? { CHROME_PATH: chrome } : {}) };
let failed = 0;
const check = (ok, name, detail = '') => { if (!ok) failed++; console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? `: ${detail}` : ''}`); };
const sh = (cmd, args, cwd, timeout = 900000) => { const r = spawnSync(cmd, args, { cwd, env, encoding: 'utf8', timeout, maxBuffer: 1 << 26 }); return { code: r.status, out: `${r.stdout ?? ''}${r.stderr ?? ''}` }; };
const tail = (s, n = 2) => s.trim().split('\n').slice(-n).join(' | ');

const tmp = mkdtempSync(join(tmpdir(), 'msr-'));
const SKILL = join(tmp, 'motion-showreel');
cpSync(SRC, SKILL, { recursive: true, filter: (f) => !f.includes('/gameskill') && !f.includes('/node_modules') });

// 1. tools install from the lockfile, off the public registry only
const lock = readFileSync(join(SKILL, 'scripts/package-lock.json'), 'utf8');
const hosts = [...new Set([...lock.matchAll(/"resolved": "https:\/\/([^/]+)\//g)].map((m) => m[1]))];
check(hosts.length === 1 && hosts[0] === 'registry.npmjs.org', 'the lockfile resolves every package from registry.npmjs.org', hosts.join(', '));
const ci = sh('npm', ['ci', '--no-audit', '--no-fund', '--loglevel=error'], join(SKILL, 'scripts'));
check(ci.code === 0 && existsSync(join(SKILL, 'scripts/node_modules/playwright')) && existsSync(join(SKILL, 'scripts/node_modules/tone')), 'npm ci installs Playwright and Tone.js from the lockfile', tail(ci.out));
const envc = sh('node', [join(SKILL, 'scripts/check-env.mjs')], tmp);
check(envc.code === 0, 'check-env.mjs finds Node, ffmpeg, Playwright and a browser', tail(envc.out));

// 2. the author's own tests
const t = sh('npm', ['test'], join(SKILL, 'scripts'));
const pass = +(/# pass (\d+)/.exec(t.out) || [])[1], fail = +(/# fail (\d+)/.exec(t.out) || [])[1];
check(t.code === 0 && pass >= 105 && fail === 0, "the skill's own tool tests pass", `${pass} passed, ${fail} failed`);

// 3. scaffold, our sting, one-command build with the skill's acceptance
const proj = join(tmp, 'lantern-moth-sting');
const sc = sh('sh', [join(SKILL, 'scripts/scaffold.sh'), proj, '--audio', 'synth'], tmp);
check(sc.code === 0 && ['index.html', 'timeline.js', 'score.mjs', 'build.sh', 'motion.js'].every((f) => existsSync(join(proj, f))), 'scaffold.sh creates a project (render(t) page, timeline, synth score, build.sh)');
for (const f of ['index.html', 'timeline.js', 'score.mjs']) cpSync(join(EX, 'lantern-moth-sting', f), join(proj, f));
const build = sh('sh', ['build.sh'], proj);
const qaLines = build.out.split('\n').filter((l) => /^\s*(✓|✗|PASS|FAIL)/.test(l));
check(build.code === 0 && existsSync(join(proj, 'out/final.mp4')), 'build.sh passes: determinism, render, text check and technical QA of our Lantern Moth title sting', tail(build.out, 3));
check(/determinis/i.test(build.out) && !/✗/.test(build.out), 'the determinism check ran and nothing failed', `${qaLines.length} check lines`);
const probe = JSON.parse(sh('ffprobe', ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', join(proj, 'out/final.mp4')], proj).out || '{}');
const v = probe.streams?.find((s) => s.codec_type === 'video'), a = probe.streams?.find((s) => s.codec_type === 'audio');
check(v && v.width === 1920 && v.height === 1080 && v.r_frame_rate === '30/1' && Math.abs(+probe.format.duration - 6) < 0.1 && a, 'out/final.mp4 is 1920x1080, 30 fps, 6 s, with an audio track', v ? `${v.width}x${v.height} ${v.r_frame_rate} ${(+probe.format.duration).toFixed(2)} s, audio ${a ? a.codec_name : 'none'}` : 'no video');
const vol = sh('ffmpeg', ['-hide_banner', '-nostats', '-i', join(proj, 'out/final.mp4'), '-af', 'volumedetect', '-f', 'null', '-'], proj).out;
const mean = +(/mean_volume: (-?[\d.]+) dB/.exec(vol) || [])[1];
check(mean > -40, 'the score is not silent', `mean volume ${mean} dB`);
const frame = (s) => sh('sh', ['-c', `ffmpeg -v error -ss ${s} -i out/final.mp4 -frames:v 1 -vf scale=64:36,format=gray -f rawvideo - | od -An -tu1 -v | tr -s ' ' '\\n' | awk 'NF{s+=$1;n++} END{print s/n}'`], proj).out.trim();
const before = +frame(2.5), flare = +frame(3.1), after = +frame(5.5);
check(flare > before + 3 && after > 5, 'the lantern flares on the hit at 3 s and the end is not black', `mean luma ${before} -> ${flare}, end ${after}`);

// 4. a wrong spec must fail the skill's QA
const bad = sh('node', [join(SKILL, 'scripts/inspect.mjs'), 'qa', 'out/final.mp4', '--out', 'qa/bad', '--expect-duration', '8', '--expect-fps', '60', '--audio', 'none'], proj);
check(bad.code === 1 && /FAIL/.test(bad.out), 'inspect.mjs qa FAILS a file against the wrong length, fps and audio expectation', bad.out.split('\n').filter((l) => /FAIL/.test(l)).length + ' FAIL lines');

if (SHOT) {
  const p = sh('node', [join(SKILL, 'scripts/render.mjs'), proj, '--poster', '5.6', '--out', SHOT, '--size', '1920x1080'], proj);
  check(p.code === 0 && existsSync(SHOT) && statSync(SHOT).size > 10000, 'poster frame written (title and tagline over the circling moth)', SHOT);
}
rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
console.log(failed ? `${failed} check(s) failed` : 'all checks passed');
process.exit(failed ? 1 : 0);

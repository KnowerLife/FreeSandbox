// Builds shots/sheet.png: an agent session over MCP on a copy of Firefly Jar (scene built with
// create_scene / add_node / load_sprite, game run with run_project / get_debug_output), then
// Godot renders the built scene next to the call log and the debug lines the agent got back.
//   GODOT=/path/to/godot xvfb-run -a node test/screenshot.mjs
import { spawnSync } from 'node:child_process';
import { copyFileSync, cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { connect } from './client.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const GODOT = process.env.GODOT ?? process.env.GODOT_PATH ?? 'godot';
const work = mkdtempSync(path.join(tmpdir(), 'godot-mcp-shot-'));
const P = path.join(work, 'firefly-jar');
cpSync(path.join(ROOT, 'example', 'firefly-jar'), P, { recursive: true });
spawnSync(GODOT, ['--headless', '--path', P, '--import'], { stdio: 'ignore' });

const c = await connect(GODOT);
const log = [];
const call = async (name, args, note) => {
  const r = await c.call(name, args);
  if (r.isError) throw new Error(`${name}: ${r.text}`);
  log.push(`${name}${note ? `  ${note}` : ''}  -> ok`);
  return r;
};
const at = { projectPath: P, scenePath: 'scenes/jar.tscn' };
await call('create_scene', { ...at, rootNodeType: 'Node2D' }, 'scenes/jar.tscn');
await call('add_node', { ...at, parentNodePath: 'root', nodeType: 'Sprite2D', nodeName: 'Firefly', properties: { rotation: 0.3 } }, 'Sprite2D');
await call('add_node', { ...at, parentNodePath: 'root', nodeType: 'Label', nodeName: 'Count', properties: { text: 'Fireflies: 3' } }, 'Label');
await call('load_sprite', { ...at, nodePath: 'root/Firefly', texturePath: 'firefly.png' }, 'firefly.png');
await call('run_project', { projectPath: P });
await new Promise((r) => setTimeout(r, 3000));
const dbg = JSON.parse((await call('get_debug_output', {})).text);
await call('stop_project', {});
c.proc.kill();
const lines = [...dbg.output, ...dbg.errors].filter((l) => /FIREFLY|jar lid/.test(l)).map((l) => l.trim());

writeFileSync(path.join(P, 'shot_data.json'), JSON.stringify({ log, lines }));
copyFileSync(path.join(ROOT, 'test', 'shoot.gd'), path.join(P, 'shoot.gd'));
const out = path.join(P, 'sheet.png');
const r = spawnSync(GODOT, ['--path', P, '--rendering-driver', 'opengl3', '--resolution', '960x400', '--script', 'res://shoot.gd', '--', out], { encoding: 'utf8' });
if (r.status !== 0) throw new Error(r.stdout + r.stderr);
mkdirSync(path.join(ROOT, 'shots'), { recursive: true });
copyFileSync(out, path.join(ROOT, 'shots', 'sheet.png'));
rmSync(work, { recursive: true, force: true });
console.log(`shots/sheet.png: ${log.length} MCP calls, ${lines.length} debug lines`);

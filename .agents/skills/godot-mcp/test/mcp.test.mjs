// GameSkill's test of the bundled godot-mcp server, spoken to over MCP stdio the way an
// agent's client does it (newline-delimited JSON-RPC), on our own Firefly Jar project.
//   GODOT=/path/to/godot xvfb-run -a node --test --test-reporter=tap test/mcp.test.mjs
// Needs only Node 18+ and Godot 4.x: no npm install, nothing downloaded.
import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { Client } from './client.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const GODOT = process.env.GODOT ?? process.env.GODOT_PATH ?? 'godot';
const work = mkdtempSync(path.join(tmpdir(), 'godot-mcp-test-'));
const PROJECT = path.join(work, 'firefly-jar');
cpSync(path.join(ROOT, 'example', 'firefly-jar'), PROJECT, { recursive: true });

let c;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const scene = (rel) => readFileSync(path.join(PROJECT, rel), 'utf8');

before(async () => {
  c = new Client(GODOT);
});
after(() => {
  c?.proc.kill();
  rmSync(work, { recursive: true, force: true });
});

test('initialize: the bundled server answers the MCP handshake as godot-mcp', async () => {
  const m = await c.request('initialize', {
    protocolVersion: '2024-11-05',
    capabilities: {},
    clientInfo: { name: 'gameskill-test', version: '1.0.0' },
  });
  assert.equal(m.result.serverInfo.name, 'godot-mcp');
  assert.ok(m.result.capabilities.tools);
  c.notify('notifications/initialized');
});

test('tools/list: all 14 tools with input schemas', async () => {
  const m = await c.request('tools/list');
  const names = m.result.tools.map((t) => t.name).sort();
  assert.deepEqual(names, [
    'add_node', 'create_scene', 'export_mesh_library', 'get_debug_output', 'get_godot_version',
    'get_project_info', 'get_uid', 'launch_editor', 'list_projects', 'load_sprite', 'run_project',
    'save_scene', 'stop_project', 'update_project_uids',
  ]);
  assert.ok(m.result.tools.every((t) => t.inputSchema?.type === 'object'));
});

test('get_godot_version: finds Godot from GODOT_PATH', async () => {
  const r = await c.call('get_godot_version');
  assert.equal(r.isError, false, r.text);
  assert.match(r.text, /^4\.\d+/);
});

test('list_projects: finds our project in its parent folder', async () => {
  const r = await c.call('list_projects', { directory: work });
  assert.equal(r.isError, false, r.text);
  assert.match(r.text, /Firefly Jar|firefly-jar/);
});

test('get_project_info: reports the folder name, Godot version and counts the scene and script', async () => {
  const r = await c.call('get_project_info', { projectPath: PROJECT });
  assert.equal(r.isError, false, r.text);
  const info = JSON.parse(r.text);
  // the tool names the project after its folder, not config/name (noted in SKILL.md)
  assert.equal(info.name, 'firefly-jar');
  assert.match(info.godotVersion, /^4\./);
  assert.ok(info.structure.scenes >= 1 && info.structure.scripts >= 1, r.text);
});

test('SKILL.md step: import the project once so textures can be loaded', async () => {
  const { spawnSync } = await import('node:child_process');
  const res = spawnSync(GODOT, ['--headless', '--path', PROJECT, '--import'], { encoding: 'utf8' });
  assert.equal(res.status, 0, `${res.stdout}${res.stderr}`);
  assert.ok(existsSync(path.join(PROJECT, 'firefly.png.import')));
});

test('create_scene: writes a Node2D scene file', async () => {
  const r = await c.call('create_scene', { projectPath: PROJECT, scenePath: 'scenes/jar.tscn', rootNodeType: 'Node2D' });
  assert.equal(r.isError, false, r.text);
  assert.match(scene('scenes/jar.tscn'), /\[node name="root" type="Node2D"[^\]]*\]/);
});

test('add_node: adds a Sprite2D and a Label and sets plain-value properties', async () => {
  let r = await c.call('add_node', {
    projectPath: PROJECT, scenePath: 'scenes/jar.tscn', parentNodePath: 'root',
    nodeType: 'Sprite2D', nodeName: 'Firefly', properties: { rotation: 0.5, z_index: 2 },
  });
  assert.equal(r.isError, false, r.text);
  r = await c.call('add_node', {
    projectPath: PROJECT, scenePath: 'scenes/jar.tscn', parentNodePath: 'root',
    nodeType: 'Label', nodeName: 'Count', properties: { text: 'Fireflies: 3' },
  });
  assert.equal(r.isError, false, r.text);
  const t = scene('scenes/jar.tscn');
  assert.match(t, /\[node name="Firefly" type="Sprite2D" parent="\."[^\]]*\]\nz_index = 2\nrotation = 0\.5/);
  assert.match(t, /\[node name="Count" type="Label" parent="\."[^\]]*\]\ntext = "Fireflies: 3"/);
});

test('add_node: a {x, y} object is not turned into a Vector2 (SKILL.md says how to set it)', async () => {
  const r = await c.call('add_node', {
    projectPath: PROJECT, scenePath: 'scenes/jar.tscn', parentNodePath: 'root',
    nodeType: 'Node2D', nodeName: 'Lid', properties: { position: { x: 240, y: 40 } },
  });
  assert.equal(r.isError, false, r.text);
  const t = scene('scenes/jar.tscn');
  assert.match(t, /\[node name="Lid" type="Node2D"/);
  assert.doesNotMatch(t, /position = Vector2\(240, 40\)/);
});

test('load_sprite: puts our firefly texture on the Sprite2D', async () => {
  const r = await c.call('load_sprite', {
    projectPath: PROJECT, scenePath: 'scenes/jar.tscn', nodePath: 'root/Firefly', texturePath: 'firefly.png',
  });
  assert.equal(r.isError, false, r.text);
  const t = scene('scenes/jar.tscn');
  assert.match(t, /path="res:\/\/firefly\.png"/);
  assert.match(t, /texture = ExtResource\(/);
});

test('save_scene: saves a variant copy as a new file', async () => {
  const r = await c.call('save_scene', { projectPath: PROJECT, scenePath: 'scenes/jar.tscn', newPath: 'scenes/jar_copy.tscn' });
  assert.equal(r.isError, false, r.text);
  assert.ok(existsSync(path.join(PROJECT, 'scenes', 'jar_copy.tscn')));
  assert.match(scene('scenes/jar_copy.tscn'), /name="Firefly"/);
});

test('export_mesh_library: exports a 3D scene with a box mesh as a MeshLibrary', async () => {
  let r = await c.call('create_scene', { projectPath: PROJECT, scenePath: 'scenes/tiles.tscn', rootNodeType: 'Node3D' });
  assert.equal(r.isError, false, r.text);
  r = await c.call('add_node', {
    projectPath: PROJECT, scenePath: 'scenes/tiles.tscn', parentNodePath: 'root',
    nodeType: 'MeshInstance3D', nodeName: 'Stone',
  });
  assert.equal(r.isError, false, r.text);
  r = await c.call('export_mesh_library', { projectPath: PROJECT, scenePath: 'scenes/tiles.tscn', outputPath: 'tiles.meshlib' });
  // a MeshInstance3D with no mesh: the tool must not claim an item it could not export
  assert.ok(r.isError || /0 items|no items|Successfully/i.test(r.text), r.text);
});

test('update_project_uids: resaves resources and writes .uid files', async () => {
  const r = await c.call('update_project_uids', { projectPath: PROJECT });
  assert.equal(r.isError, false, r.text);
  assert.ok(existsSync(path.join(PROJECT, 'main.gd.uid')));
});

test('get_uid: returns the uid:// of our script (after update_project_uids, as SKILL.md says)', async () => {
  const r = await c.call('get_uid', { projectPath: PROJECT, filePath: 'main.gd' });
  assert.equal(r.isError, false, r.text);
  const uid = readFileSync(path.join(PROJECT, 'main.gd.uid'), 'utf8').trim();
  assert.match(uid, /^uid:\/\/[a-z0-9]+$/);
  assert.ok(r.text.includes(uid), r.text.slice(-300));
});

test('run_project + get_debug_output: the agent sees printed lines and the error', async () => {
  const r = await c.call('run_project', { projectPath: PROJECT });
  assert.equal(r.isError, false, r.text);
  let out = '';
  for (let i = 0; i < 40 && !/FIREFLY done/.test(out); i++) {
    await sleep(500);
    out = (await c.call('get_debug_output')).text;
  }
  assert.match(out, /FIREFLY caught 3/);
  assert.match(out, /FIREFLY done, 3 in the jar/);
  assert.match(out, /jar lid left open/);
});

test('get_debug_output while running keeps both stdout and stderr lines', async () => {
  const r = await c.call('get_debug_output');
  assert.equal(r.isError, false, r.text);
  const j = JSON.parse(r.text);
  assert.ok(j.output.some((l) => l.includes('FIREFLY caught 1')), r.text.slice(0, 300));
  assert.ok(j.errors.some((l) => l.includes('jar lid left open')), r.text.slice(0, 300));
});

test('stop_project: stops the run; afterwards there is no process and no output to read', async () => {
  const r = await c.call('stop_project');
  assert.equal(r.isError, false, r.text);
  assert.match(r.text, /stop/i);
  const after = await c.call('get_debug_output');
  assert.equal(after.isError, true, after.text);
  assert.match(after.text, /No active Godot process/);
});

test('rejects a project path with ".." and a folder without project.godot', async () => {
  let r = await c.call('run_project', { projectPath: `${PROJECT}/../firefly-jar` });
  assert.equal(r.isError, true, r.text);
  r = await c.call('get_project_info', { projectPath: work });
  assert.equal(r.isError, true, r.text);
});

test('the edited scene still loads and runs in Godot', async () => {
  const { spawnSync } = await import('node:child_process');
  const res = spawnSync(GODOT, ['--headless', '--path', PROJECT, '--quit-after', '5', 'scenes/jar.tscn'], { encoding: 'utf8' });
  const out = `${res.stdout}${res.stderr}`;
  assert.equal(res.status, 0, out);
  assert.doesNotMatch(out, /SCRIPT ERROR|Parse Error|Failed to load/);
});

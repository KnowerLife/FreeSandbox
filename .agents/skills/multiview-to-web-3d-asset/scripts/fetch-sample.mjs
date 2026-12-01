#!/usr/bin/env node
// Download the CC0 test assets from the Khronos glTF-Sample-Assets repo into samples/.
// WaterBottle (Microsoft, CC0-1.0) and Lantern (Microsoft/sbtron, CC0-1.0).
import fs from 'node:fs';
const BASE = 'https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Assets/main/Models';
fs.mkdirSync('samples', { recursive: true });
for (const name of ['WaterBottle', 'Lantern']) {
  const dest = `samples/${name}.glb`;
  if (fs.existsSync(dest)) { console.log('have', dest); continue; }
  const res = await fetch(`${BASE}/${name}/glTF-Binary/${name}.glb`);
  if (!res.ok) { console.error('download failed', name, res.status); process.exit(1); }
  fs.writeFileSync(dest, Buffer.from(await res.arrayBuffer()));
  console.log('saved', dest, fs.statSync(dest).size, 'bytes');
}

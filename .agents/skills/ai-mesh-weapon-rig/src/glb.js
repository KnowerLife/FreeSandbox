// GameSkill original (MIT). Dependency-free GLB reader and viewmodel-rig checks.

export function parseGlb(buf) {
  // copy into a plain Uint8Array: Node's Buffer.slice() is a view, not a copy, which breaks accessor reads
  const u8 = new Uint8Array(buf);
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  if (u8.byteLength < 20 || dv.getUint32(0, true) !== 0x46546c67) throw new Error('not a GLB (magic glTF missing)');
  if (dv.getUint32(4, true) !== 2) throw new Error('GLB version must be 2');
  const jsonLen = dv.getUint32(12, true);
  if (dv.getUint32(16, true) !== 0x4e4f534a) throw new Error('first chunk is not JSON');
  const gl = JSON.parse(new TextDecoder().decode(u8.subarray(20, 20 + jsonLen)));
  const binAt = 20 + jsonLen;
  const bin = binAt + 8 <= u8.byteLength ? u8.subarray(binAt + 8, binAt + 8 + dv.getUint32(binAt, true)) : new Uint8Array();
  return { gl, bin };
}

/** Column-major 4x4 from a glTF node (matrix or translation/rotation/scale). */
export function trs(n) {
  if (n.matrix) return n.matrix.slice();
  const [x, y, z, w] = n.rotation ?? [0, 0, 0, 1], [sx, sy, sz] = n.scale ?? [1, 1, 1], [tx, ty, tz] = n.translation ?? [0, 0, 0];
  return [
    (1 - 2 * (y * y + z * z)) * sx, 2 * (x * y + z * w) * sx, 2 * (x * z - y * w) * sx, 0,
    2 * (x * y - z * w) * sy, (1 - 2 * (x * x + z * z)) * sy, 2 * (y * z + x * w) * sy, 0,
    2 * (x * z + y * w) * sz, 2 * (y * z - x * w) * sz, (1 - 2 * (x * x + y * y)) * sz, 0,
    tx, ty, tz, 1,
  ];
}
export function mul(a, b) {
  const o = new Array(16).fill(0);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k];
  return o;
}

const COMP = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
const TYPES = { 5121: Uint8Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
export function accessor({ gl, bin }, i) {
  const a = gl.accessors[i], bv = gl.bufferViews[a.bufferView], T = TYPES[a.componentType];
  const n = COMP[a.type] * a.count, off = (bv.byteOffset || 0) + (a.byteOffset || 0);
  const stride = bv.byteStride;
  const copy = bin.slice(off, off + (stride ? stride * (a.count - 1) + COMP[a.type] * T.BYTES_PER_ELEMENT : n * T.BYTES_PER_ELEMENT));
  if (!stride || stride === COMP[a.type] * T.BYTES_PER_ELEMENT) return new T(copy.buffer, 0, n);
  const out = new T(n), view = new DataView(copy.buffer), get = { 1: 'getUint8', 2: 'getUint16', 4: T === Float32Array ? 'getFloat32' : 'getUint32' }[T.BYTES_PER_ELEMENT];
  for (let k = 0; k < a.count; k++) for (let c = 0; c < COMP[a.type]; c++) out[k * COMP[a.type] + c] = view[get](k * stride + c * T.BYTES_PER_ELEMENT, true);
  return out;
}

/** Summary of the rig: joints, rigid-skin stats, clips, sockets (world rest position, Y-up, metres). */
export function inspectRig(glb) {
  const { gl } = glb;
  const names = gl.nodes.map((n) => n.name);
  const skin = gl.skins?.[0];
  const joints = skin ? skin.joints.map((j) => names[j]) : [];
  let vertices = 0, multi = 0, unweighted = 0, triangles = 0;
  const perJoint = {};
  for (const m of gl.meshes ?? []) for (const p of m.primitives) {
    triangles += (p.indices !== undefined ? gl.accessors[p.indices].count : gl.accessors[p.attributes.POSITION].count) / 3;
    if (p.attributes.WEIGHTS_0 === undefined) { unweighted += gl.accessors[p.attributes.POSITION].count; continue; }
    const w = accessor(glb, p.attributes.WEIGHTS_0), j = accessor(glb, p.attributes.JOINTS_0);
    const scale = w instanceof Uint8Array ? 255 : w instanceof Uint16Array ? 65535 : 1;
    for (let v = 0; v < w.length / 4; v++) {
      vertices++; let nz = 0, best = 0;
      for (let k = 0; k < 4; k++) if (w[v * 4 + k] / scale > 0.001) { nz++; if (w[v * 4 + k] > w[v * 4 + best]) best = k; }
      if (nz > 1) multi++; if (nz === 0) unweighted++;
      const jn = joints[j[v * 4 + best]]; perJoint[jn] = (perJoint[jn] || 0) + 1;
    }
  }
  // world rest positions: compose each node's TRS (bones carry rest rotations) up to the scene root
  const parent = {}; gl.nodes.forEach((n, i) => (n.children ?? []).forEach((c) => (parent[c] = i)));
  const worldMatrix = (i) => { const m = trs(gl.nodes[i]); return parent[i] === undefined ? m : mul(worldMatrix(parent[i]), m); };
  const sockets = Object.fromEntries(gl.nodes.map((n, i) => [n.name, i]).filter(([n]) => n?.startsWith('socket_')).map(([n, i]) => { const m = worldMatrix(i); return [n, [m[12], m[13], m[14]].map((x) => +x.toFixed(4))]; }));
  const clips = (gl.animations ?? []).map((a) => {
    const t = accessor(glb, a.samplers[0].input);
    return { name: a.name, seconds: +t[t.length - 1].toFixed(3), channels: a.channels.length, targets: [...new Set(a.channels.map((c) => names[c.target.node]))] };
  });
  return { triangles, vertices, joints, verticesPerJoint: perJoint, multiInfluence: multi, unweighted, clips, sockets };
}

export const REQUIRED = {
  bones: ['root', 'slide', 'trigger', 'mag'],
  clips: { fire: [0.1, 0.6], reload: [0.8, 3], inspect: [1, 4] },
  sockets: ['socket_muzzle', 'socket_eject', 'socket_mag', 'socket_grip'],
};

/** Checks a viewmodel GLB against what the FPS hookup expects. Returns a list of problems (empty = pass). */
export function validateRig(info, { maxTriangles = 20000, req = REQUIRED } = {}) {
  const p = [];
  for (const b of req.bones) if (!info.joints.includes(b)) p.push(`missing bone ${b}`);
  for (const s of req.sockets) if (!info.sockets[s]) p.push(`missing socket ${s}`);
  for (const [c, [lo, hi]] of Object.entries(req.clips)) {
    const clip = info.clips.find((x) => x.name === c);
    if (!clip) p.push(`missing clip ${c}`);
    else if (clip.seconds < lo || clip.seconds > hi) p.push(`clip ${c} is ${clip.seconds}s, expected ${lo}-${hi}s`);
  }
  if (info.multiInfluence) p.push(`${info.multiInfluence} vertices have more than one bone influence (parts should be rigid)`);
  if (info.unweighted) p.push(`${info.unweighted} vertices have no bone weight`);
  for (const b of req.bones) if (b !== 'root' && !info.verticesPerJoint[b]) p.push(`bone ${b} moves no vertices`);
  if (info.triangles > maxTriangles) p.push(`${info.triangles} triangles is over the viewmodel budget of ${maxTriangles}`);
  // glTF is Y-up with -Z forward after export_yup: the muzzle must be the front-most socket
  const m = info.sockets.socket_muzzle;
  if (m && Object.values(info.sockets).some((s) => s[2] < m[2] - 1e-4)) p.push('socket_muzzle is not the front-most socket (-Z forward)');
  return p;
}

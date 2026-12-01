import * as THREE from 'three';

// Returns cube geometry (fast) or cube+studs geometry (LEGO look), both with groups [side,top,bottom].
export function makeLegoGeometry({ studs = false } = {}) {
  if (!studs) {
    const geo = new THREE.BoxGeometry(1, 1, 1);
    const g = geo.toNonIndexed();
    const pos = g.getAttribute('position');
    const norm = g.getAttribute('normal');
    const uv = g.getAttribute('uv');
    const positions = [], normals = [], uvs = [], triMat = [];
    for (let i = 0; i < pos.count; i++) {
      positions.push(pos.getX(i), pos.getY(i), pos.getZ(i));
      const ny = norm.getY(i);
      normals.push(norm.getX(i), ny, norm.getZ(i));
      uvs.push(uv.getX(i), uv.getY(i));
    }
    for (let i = 0; i < pos.count; i += 3) {
      const ny = norm.getY(i);
      triMat.push(ny > 0.5 ? 1 : ny < -0.5 ? 2 : 0);
    }
    g.dispose(); geo.dispose();
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    out.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    out.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    let start = 0, cur = triMat[0] ?? 0;
    for (let i = 1; i < triMat.length; i++) {
      if (triMat[i] !== cur) { out.addGroup(start * 3, (i - start) * 3, cur); start = i; cur = triMat[i]; }
    }
    if (triMat.length) out.addGroup(start * 3, (triMat.length - start) * 3, cur);
    out.computeBoundingSphere();
    return out;
  }

  // Studded LEGO-style cube (more expensive; use in detailed mode)
  const base = new THREE.BoxGeometry(0.985, 0.94, 0.985);
  base.translate(0, -0.03, 0);
  const stud = new THREE.CylinderGeometry(0.13, 0.14, 0.1, 8);

  const positions = [];
  const normals = [];
  const uvs = [];
  const matIndexes = []; // per-vertex material index: 0 side, 1 top, 2 bottom

  const append = (geo, resolver) => {
    const g = geo.toNonIndexed();
    const p = g.getAttribute('position');
    const n = g.getAttribute('normal');
    const uv = g.getAttribute('uv');
    for (let i = 0; i < p.count; i++) {
      const ny = n.getY(i);
      positions.push(p.getX(i), p.getY(i), p.getZ(i));
      normals.push(n.getX(i), ny, n.getZ(i));
      uvs.push(uv ? uv.getX(i) : 0, uv ? uv.getY(i) : 0);
      matIndexes.push(resolver(ny));
    }
    g.dispose();
  };

  append(base, (ny) => (ny > 0.5 ? 1 : ny < -0.5 ? 2 : 0));
  const offsets = [[-0.24, -0.24], [0.24, -0.24], [-0.24, 0.24], [0.24, 0.24]];
  for (const [ox, oz] of offsets) {
    const s = stud.clone();
    s.translate(ox, 0.5, oz);
    append(s, () => 1);
  }
  base.dispose(); stud.dispose();

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));

  let start = 0;
  let current = matIndexes[0] ?? 0;
  for (let i = 3; i < matIndexes.length; i += 3) {
    const m = matIndexes[i];
    if (m !== current) { geo.addGroup(start, i - start, current); start = i; current = m; }
  }
  if (matIndexes.length > 0) geo.addGroup(start, matIndexes.length - start, current);
  geo.computeBoundingSphere();
  return geo;
}

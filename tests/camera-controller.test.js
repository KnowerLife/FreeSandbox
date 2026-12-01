import test from 'node:test';
import assert from 'node:assert/strict';
import { createCameraController } from '../src/features/avatar/camera.js';

// The controller only needs vector math and a rotation holder; no WebGL or DOM
// is involved, so these checks run in plain node and stay deterministic.
class V3 {
  constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; }
  set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }
  copy(v) { return this.set(v.x, v.y, v.z); }
  negate() { return this.set(-this.x, -this.y, -this.z); }
  addScaledVector(v, s) { this.x += v.x * s; this.y += v.y * s; this.z += v.z * s; return this; }
  lengthSq() { return this.x ** 2 + this.y ** 2 + this.z ** 2; }
  normalize() {
    const l = Math.sqrt(this.lengthSq()) || 1;
    return this.set(this.x / l, this.y / l, this.z / l);
  }
  distanceTo(v) { return Math.hypot(this.x - v.x, this.y - v.y, this.z - v.z); }
}

const THREE = { Vector3: V3 };
const makeCamera = () => ({
  position: new V3(),
  rotation: {
    x: 0, y: 0, z: 0, order: 'XYZ',
    set(x, y, z, order) { this.x = x; this.y = y; this.z = z; if (order) this.order = order; },
  },
});
const near = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) <= eps, `${a} !~= ${b}`);

test('first person writes the eye directly and ignores stale camera state', () => {
  const camera = makeCamera();
  const rig = createCameraController(THREE, camera, { mode: 'first' });
  camera.position.set(99, 99, 99); // stale pose from a previous third-person frame
  rig.update(1 / 60, { position: { x: 1, y: 2, z: 3 }, yaw: 0.4, pitch: -0.2 });
  near(camera.position.x, 1); near(camera.position.y, 2); near(camera.position.z, 3);
  near(camera.rotation.y, 0.4); near(camera.rotation.x, -0.2);
  assert.equal(rig.crosshair, true);
  assert.equal(rig.debug().mode, 'first');
});

test('third person stays behind the eye and follows small moves without jumps', () => {
  const camera = makeCamera();
  const rig = createCameraController(THREE, camera, { mode: 'third', distance: 4, smoothing: 12 });
  const target = { position: { x: 0, y: 0, z: 0 }, yaw: 0, pitch: 0 };
  rig.update(1 / 60, target);
  near(camera.position.x, 0); near(camera.position.y, 0); near(camera.position.z, 4);
  assert.equal(rig.worldReticle, true);

  let last = camera.position.copy ? { ...camera.position } : null;
  let maxStep = 0;
  for (let i = 1; i <= 40; i++) {
    target.position.x = i * 0.02;
    rig.update(1 / 60, target);
    const dist = camera.position.distanceTo(new V3(target.position.x, target.position.y, target.position.z));
    assert.ok(dist > 3.5 && dist <= 4.001, `distance ${dist}`);
    if (last) maxStep = Math.max(maxStep, camera.position.distanceTo(new V3(last.x, last.y, last.z)));
    last = { ...camera.position };
  }
  assert.ok(maxStep < 0.2, `camera jumped ${maxStep.toFixed(3)} units on a 0.02-unit move`);
});

test('wallsafe distance pulls in at once and eases back out', () => {
  const camera = makeCamera();
  const rig = createCameraController(THREE, camera, { mode: 'third', distance: 4, smoothing: 12 });
  const target = { position: { x: 0, y: 0, z: 0 }, yaw: 0, pitch: 0 };
  rig.update(1 / 60, target, () => null);
  near(rig.debug().distance, 4);

  rig.update(1 / 60, target, () => 1);
  assert.ok(rig.debug().distance <= 1.001, `wall did not pull camera in: ${rig.debug().distance}`);

  let last = rig.debug().distance;
  let maxStep = 0;
  for (let i = 0; i < 60; i++) {
    rig.update(1 / 60, target, () => null);
    const d = rig.debug().distance;
    assert.ok(d >= last - 1e-9, `distance shrank while easing out: ${last} -> ${d}`);
    maxStep = Math.max(maxStep, d - last);
    last = d;
  }
  assert.ok(last > 3.9, `camera did not recover: ${last}`);
  assert.ok(maxStep < 0.8, `camera snapped outward by ${maxStep.toFixed(3)}`);
});

test('toggling back to first person resets third-person follow state', () => {
  const camera = makeCamera();
  const rig = createCameraController(THREE, camera, { mode: 'first' });
  assert.equal(rig.toggle(), 'third');
  rig.update(1 / 60, { position: { x: 0, y: 0, z: 0 }, yaw: 0, pitch: 0 }, () => 1);
  assert.ok(rig.debug().initialized);
  assert.equal(rig.toggle(), 'first');
  assert.equal(rig.debug().initialized, false);
  rig.update(1 / 60, { position: { x: 2, y: 3, z: 4 }, yaw: 0, pitch: 0 });
  near(camera.position.z, 4);
});

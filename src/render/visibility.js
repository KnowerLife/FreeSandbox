import * as THREE from 'three';

/**
 * Section visibility for the chunk meshes in Game.instanced.
 *
 * Three's renderer already does a per-object frustum test, but the game also
 * needs one shared snapshot for distance culling and aim picking. Keeping both
 * here avoids rebuilding the projection*view matrix twice per frame and gives
 * the perf harness a single source of culling counters.
 *
 * Distance culling uses hysteresis: a visible section is kept until it passes
 * `exitDistance`, while a hidden section only comes back inside
 * `enterDistance`. This stops sections flickering at the fog boundary.
 */
export class SectionVisibility {
  constructor({ camera = null, frustum = null, matrix = null } = {}) {
    this.camera = camera;
    this.frustum = frustum || new THREE.Frustum();
    this.matrix = matrix || new THREE.Matrix4();
    this.enterDistance = 56;
    this.exitDistance = 72;
    this.snapshotVersion = 0;
    this.stats = {
      visibleSections: 0,
      totalSections: 0,
      cull: { frustum: 0, distance: 0, visible: 0 },
      hysteresisOn: 0,
      hysteresisOff: 0,
    };
  }

  configure({ fog = 55, low = false, cameraFar = 260 } = {}) {
    const farLimit = Math.max(60, Number(cameraFar) || 260);
    // Fog is the perceived view distance; keep a small safety band so chunks
    // do not visibly pop while the player walks toward the fog edge.
    const exit = Math.max(40, Math.min(farLimit - 12, Number(fog) + 24 + (low ? -10 : 10)));
    this.exitDistance = exit;
    this.enterDistance = Math.max(20, exit - 8);
  }

  updateCamera(camera = this.camera) {
    if (!camera) return this.frustum;
    this.camera = camera;
    camera.updateMatrixWorld();
    this.matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    this.frustum.setFromProjectionMatrix(this.matrix);
    this.snapshotVersion++;
    return this.frustum;
  }

  /**
   * Update mesh.visible for every chunk section and return fresh counters.
   * `instanced` is Game.instanced: Map<id, { mesh, entries, greedy }>.
   */
  update(instanced, camera = this.camera, opts = {}) {
    if (opts.fog != null || opts.low != null || opts.cameraFar != null) {
      this.configure({
        fog: opts.fog ?? 55,
        low: !!opts.low,
        cameraFar: opts.cameraFar ?? camera?.far ?? 260,
      });
    }
    this.updateCamera(camera);

    const px = camera?.position?.x ?? 0;
    const py = camera?.position?.y ?? 0;
    const pz = camera?.position?.z ?? 0;
    const enterSq = this.enterDistance * this.enterDistance;
    const exitSq = this.exitDistance * this.exitDistance;
    const cull = this.stats.cull;
    cull.frustum = cull.distance = cull.visible = 0;
    let visible = 0, total = 0;

    for (const entry of instanced?.values?.() || []) {
      const mesh = entry?.mesh;
      if (!mesh) continue;
      total++;
      const sphere = mesh.boundingSphere;
      if (!sphere) {
        mesh.visible = true;
        mesh.userData.visibilityVisible = true;
        visible++;
        cull.visible++;
        continue;
      }

      const dx = sphere.center.x - px;
      const dy = sphere.center.y - py;
      const dz = sphere.center.z - pz;
      const distSq = dx * dx + dy * dy + dz * dz;
      const wasVisible = mesh.userData.visibilityVisible !== false;
      const limitSq = wasVisible ? exitSq : enterSq;
      let reason = null;
      if (distSq > limitSq) reason = 'distance';
      else if (!this.frustum.intersectsSphere(sphere)) reason = 'frustum';

      if (reason) {
        if (wasVisible) this.stats.hysteresisOff++;
        mesh.visible = false;
        mesh.userData.visibilityVisible = false;
        cull[reason]++;
      } else {
        if (!wasVisible) this.stats.hysteresisOn++;
        mesh.visible = true;
        mesh.userData.visibilityVisible = true;
        visible++;
        cull.visible++;
      }
    }

    this.stats.totalSections = total;
    this.stats.visibleSections = visible;
    return this.stats;
  }

  snapshot() {
    return {
      visibleSections: this.stats.visibleSections,
      totalSections: this.stats.totalSections,
      cull: { ...this.stats.cull },
      hysteresisOn: this.stats.hysteresisOn,
      hysteresisOff: this.stats.hysteresisOff,
      enterDistance: this.enterDistance,
      exitDistance: this.exitDistance,
      snapshotVersion: this.snapshotVersion,
    };
  }
}

export default SectionVisibility;

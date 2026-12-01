// First/third-person camera controller. THREE and the camera are injected;
// keyboard/V binding and HUD crosshair drawing stay with the lead integrator.
//
// The camera position is an output, never the smoothing state. Third person
// keeps its own follow position/distance so gameplay code can read or reset the
// camera without feeding a stale rendered pose back into the controller.

function finite(value, fallback = 0) {
  return Number.isFinite(value) ? value : fallback;
}

function normalizeMode(mode) {
  if (mode === 'third' || mode === 'third-person' || mode === 'tp' || mode === 3) return 'third';
  return 'first';
}

export function createCameraController(THREE, camera, opts = {}) {
  if (!camera) throw new Error('createCameraController needs a camera');

  const settings = {
    mode: normalizeMode(opts.mode ?? opts.defaultMode ?? 'first'),
    distance: Math.max(0.5, finite(opts.distance, 4.2)),
    minDistance: Math.max(0.2, finite(opts.minDistance, 0.6)),
    smoothing: Math.max(1, finite(opts.smoothing, 12)),
    eyeHeight: finite(opts.eyeHeight, 0),
    margin: Math.max(0, finite(opts.margin, 0.2)),
    teleportSnap: Math.max(1, finite(opts.teleportSnap, 12)),
  };
  const eye = new THREE.Vector3();
  const lastEye = new THREE.Vector3();
  const forward = new THREE.Vector3();
  const follow = new THREE.Vector3();
  const desired = new THREE.Vector3();
  const rayOrigin = new THREE.Vector3();
  const rayDir = new THREE.Vector3();
  let initialized = false;
  let followDistance = settings.distance;
  let disposed = false;

  function readPosition(target) {
    const source = target?.position || target;
    if (!source) {
      eye.set(finite(camera.position?.x), finite(camera.position?.y), finite(camera.position?.z));
      return;
    }
    eye.set(finite(source.x), finite(source.y), finite(source.z));
    eye.y += settings.eyeHeight;
  }

  function readAngles(target) {
    const yaw = finite(target?.yaw, finite(camera.rotation?.y));
    const pitch = finite(target?.pitch, finite(camera.rotation?.x));
    const cp = Math.cos(pitch);
    // Matches the game's yaw convention: forward is -Z at yaw 0.
    forward.set(-Math.sin(yaw) * cp, Math.sin(pitch), -Math.cos(yaw) * cp);
    if (forward.lengthSq() > 0) forward.normalize();
    return { yaw, pitch };
  }

  function applyRotation(yaw, pitch, target) {
    const look = target?.lookAt;
    if (look) {
      if (Number.isFinite(look.x) && Number.isFinite(look.y) && Number.isFinite(look.z)) {
        camera.lookAt(look.x, look.y, look.z);
      } else {
        camera.lookAt(look);
      }
      return;
    }
    if (camera.rotation) {
      if ('order' in camera.rotation) camera.rotation.order = 'YXZ';
      camera.rotation.set(pitch, yaw, 0, 'YXZ');
    }
  }

  function resetFollow() {
    initialized = false;
    followDistance = settings.distance;
  }

  function setMode(next) {
    const mode = normalizeMode(next);
    if (mode !== settings.mode) {
      settings.mode = mode;
      resetFollow();
    }
    return settings.mode;
  }

  function teleported() {
    if (!initialized) return true;
    return typeof eye.distanceTo === 'function'
      ? eye.distanceTo(lastEye) > settings.teleportSnap
      : Math.abs(eye.x - lastEye.x) + Math.abs(eye.y - lastEye.y) + Math.abs(eye.z - lastEye.z) > settings.teleportSnap;
  }

  function update(dt, target, worldRaycast) {
    if (disposed) return camera;
    const step = Math.max(0, finite(dt, 0));
    readPosition(target);
    const { yaw, pitch } = readAngles(target);

    if (settings.mode === 'first') {
      camera.position.copy(eye);
      applyRotation(yaw, pitch, target);
      resetFollow();
      lastEye.copy(eye);
      return camera;
    }

    // forward currently points where the player looks; negate it so the camera
    // sits behind the eye without changing the gameplay yaw/pitch state.
    forward.negate();
    let allowed = settings.distance;
    if (typeof worldRaycast === 'function') {
      rayOrigin.copy(eye);
      rayDir.copy(forward);
      const result = worldRaycast(rayOrigin, rayDir, settings.distance);
      const hit = typeof result === 'number' ? result : result?.distance;
      if (Number.isFinite(hit) && hit > 0) {
        allowed = Math.max(settings.minDistance, Math.min(settings.distance, hit - settings.margin));
      }
    }

    const alpha = 1 - Math.exp(-settings.smoothing * step);
    if (teleported() || step <= 0) {
      followDistance = allowed;
      follow.copy(eye).addScaledVector(forward, allowed);
    } else {
      // Pull in immediately when a wall appears, but ease back out once there
      // is room. Quantised raycast steps then cannot make the image jump.
      if (allowed < followDistance) followDistance = allowed;
      else followDistance += (allowed - followDistance) * alpha;
      if (Math.abs(allowed - followDistance) < 0.002) followDistance = allowed;
      follow.copy(eye).addScaledVector(forward, followDistance);
    }
    desired.copy(eye).addScaledVector(forward, allowed);
    const offset = follow.distanceTo?.(eye);
    if (Number.isFinite(offset) && offset > allowed + 0.001) follow.copy(desired);

    camera.position.copy(follow);
    applyRotation(yaw, pitch, target);
    lastEye.copy(eye);
    initialized = true;
    return camera;
  }

  const controller = {
    get mode() {
      return settings.mode;
    },
    set mode(value) {
      setMode(value);
    },
    get crosshair() {
      return settings.mode === 'first';
    },
    get crosshairMode() {
      return settings.mode === 'first';
    },
    get worldReticle() {
      return settings.mode === 'third';
    },
    toggle() {
      return setMode(settings.mode === 'first' ? 'third' : 'first');
    },
    setMode,
    update,
    reset() {
      resetFollow();
      return camera;
    },
    debug: () => ({
      mode: settings.mode,
      initialized,
      distance: Math.round(followDistance * 1000) / 1000,
      follow: [follow.x, follow.y, follow.z].map((n) => Math.round(n * 1000) / 1000),
    }),
    dispose() {
      disposed = true;
      resetFollow();
    },
  };
  return controller;
}

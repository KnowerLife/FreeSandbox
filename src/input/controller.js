export function isTouchDevice() {
  return window.matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
}

// v148a right-button gesture tuning. state.settings can override these so the
// tap/hold boundary stays designer-tunable without another code change.
const RMB_HOLD_MS = 150;
const RMB_TAP_SLOP_PX = 8;
const RMB_LOOK_DISTANCE_PX = 100;

// One code can map to one game action. Keeping the mapping here (instead of
// scattering `e.key === 'w'` checks) makes held keys, key repeats and physical
// keyboard layouts behave consistently.
const ACTION_KEYS = {
  KeyA: 'left', ArrowLeft: 'left',
  KeyD: 'right', ArrowRight: 'right',
  KeyW: 'up', ArrowUp: 'up',
  KeyS: 'down', ArrowDown: 'down',
  Space: 'action', KeyJ: 'action',
  ShiftLeft: 'sprint', ShiftRight: 'sprint',
  KeyF: 'eat', KeyV: 'camera', Escape: 'pause',
};
const BOUND_KEYS = new Set([...Object.keys(ACTION_KEYS), 'KeyQ', 'KeyE']);
function isBoundKey(code) { return BOUND_KEYS.has(code) || /^Digit[0-9]$/.test(code); }
function isEditableTarget(target) {
  const el = target?.nodeType === 1 ? target : document.activeElement;
  if (!el || el.nodeType !== 1) return false;
  return !!el.isContentEditable || el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT';
}

// Some embedded/headless browsers deliver key events with an empty `code`.
// Fall back to the physical key value so shortcuts still work there.
export function eventCode(e) {
  if (e.code) return e.code;
  const key = e.key;
  if (key === ' ') return 'Space';
  if (key === 'Shift') return 'ShiftLeft';
  if (/^[0-9]$/.test(key)) return `Digit${key}`;
  if (/^[a-zA-Z]$/.test(key)) return `Key${key.toUpperCase()}`;
  return key || '';
}

export function attachInput({ canvas, lookArea, joystick, knob, onAction, state }) {
  let lookTouch = null, lastLook = { x: 0, y: 0 };
  let mouseDragging = false, lastMouse = { x: 0, y: 0 };
  let hovering = false;
  const heldCodes = new Set();
  const presses = Object.create(null);
  const queued = Object.create(null);
  const recordPress = (action) => {
    presses[action] = (presses[action] || 0) + 1;
    queued[action] = (queued[action] || 0) + 1;
  };
  // Called once per fixed simulation step by Game.simTick(). Edge actions are
  // consumed by the first step after the keydown even if that frame hitches.
  const takePress = (action) => {
    const n = queued[action] || 0;
    if (n <= 0) return false;
    queued[action] = n - 1;
    return true;
  };
  const heldActions = () => [...new Set([...heldCodes].map((c) => ACTION_KEYS[c]).filter(Boolean))];
  const syncControls = () => {
    const held = heldActions();
    const has = (a) => held.includes(a);
    state.controls.forward = has('up');
    state.controls.back = has('down');
    state.controls.left = has('left');
    state.controls.right = has('right');
    state.controls.sprint = has('sprint');
    state.controls.jump = has('action');
  };
  // v148a: right button is a two-way gesture. A short, nearly still tap places
  // once on release; holding past the threshold or dragging far enough turns
  // the same press into look-around, which never places.
  const rmb = {
    active: false, mode: 'idle', pointerId: null,
    startX: 0, startY: 0, lastX: 0, lastY: 0,
    startAt: 0, distance: 0, lockedX: 0, lockedY: 0,
  };
  const rmbHoldMs = () => state.settings?.rmbHoldMs ?? RMB_HOLD_MS;
  const rmbTapSlop = () => state.settings?.rmbTapSlopPx ?? RMB_TAP_SLOP_PX;
  const rmbLookDistance = () => state.settings?.rmbLookDistancePx ?? RMB_LOOK_DISTANCE_PX;
  const currentRmbMode = () => {
    if (!rmb.active) return 'idle';
    if (rmb.mode === 'look') return 'look';
    if (performance.now() - rmb.startAt >= rmbHoldMs()) return 'look';
    return rmb.distance >= rmbLookDistance() ? 'look' : 'pending';
  };
  const syncRmbMode = () => { if (currentRmbMode() === 'look') rmb.mode = 'look'; };
  const cancelRmb = () => {
    rmb.active = false;
    rmb.mode = 'idle';
    rmb.pointerId = null;
    rmb.distance = 0;
    rmb.lockedX = 0;
    rmb.lockedY = 0;
  };
  const round2 = (n) => Math.round(n * 100) / 100;
  const rmbDebug = () => ({
    mode: currentRmbMode(),
    pressed: rmb.active,
    heldMs: rmb.active ? round2(performance.now() - rmb.startAt) : 0,
    distancePx: round2(rmb.distance),
    tapSlopPx: rmbTapSlop(),
    pointerId: rmb.pointerId,
  });
  const inputDebug = {
    debug: () => ({ held: heldActions(), presses: { ...presses } }),
    takePress,
    // Touch buttons reuse the keyboard edge path so a tap is consumed by the
    // same fixed sim step as Space, including the authoritative network input.
    recordPress,
    // v148a deterministic hooks for the RMB gate; the three original probe
    // members above keep their exact signatures.
    rightButtonMode: currentRmbMode,
    rmbDebug,
  };
  // Debug probes must follow the live controller. Keeping the first probe
  // forever made restart diagnostics read stale counters from a disposed game.
  window.__gameInput = inputDebug;

  const onKeyDown = (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const code = eventCode(e);
    if (isEditableTarget(e.target)) {
      if (isBoundKey(code) && heldCodes.has(code)) { heldCodes.delete(code); syncControls(); }
      return;
    }
    if (!isBoundKey(code)) return;
    e.preventDefault();
    state.unlockAudio?.();
    // OS auto-repeat must never re-fire edge actions such as eat/jump/select.
    if (e.repeat) return;
    if (code === 'Escape') { releaseAll(); onAction('pause'); return; }
    if (state.paused) return;
    const action = ACTION_KEYS[code];
    if (action) recordPress(action);
    heldCodes.add(code);
    syncControls();
    if (code === 'KeyF') onAction('eat');
    if (code === 'KeyV') onAction('camera');
    if (code.startsWith('Digit')) {
      const n = Number(code.slice(5));
      // 1-9 select slots 1-9, 0 selects slot 10; Q/E and the wheel reach the rest.
      const index = n === 0 ? 9 : n - 1;
      if (index >= 0) onAction('select', index);
    }
    if (code === 'KeyQ') onAction('cycle', -1);
    if (code === 'KeyE') onAction('cycle', 1);
  };
  const onKeyUp = (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const code = eventCode(e);
    if (isEditableTarget(e.target)) {
      if (isBoundKey(code)) { heldCodes.delete(code); syncControls(); }
      return;
    }
    if (!isBoundKey(code)) return;
    e.preventDefault();
    heldCodes.delete(code);
    syncControls();
  };
  const releaseAll = () => { heldCodes.clear(); cancelRmb(); syncControls(); };
  const onVisibilityChange = () => { if (document.hidden) releaseAll(); };
  window.addEventListener('blur', releaseAll);
  document.addEventListener('visibilitychange', onVisibilityChange);
  const updateMouse = (e) => {
    const r = canvas.getBoundingClientRect();
    state.mouse.x = ((e.clientX - r.left) / r.width) * 2 - 1;
    state.mouse.y = -(((e.clientY - r.top) / r.height) * 2 - 1);
    state.hasMouse = true;
  };

  // Shared v148a look path: locked pointer uses raw movement, unlocked drag /
  // hover keeps the existing 2x client-delta scale.
  const applyLook = (dx, dy, sens, scale) => {
    if (!dx && !dy) return;
    state.yaw -= dx * sens * scale;
    state.pitch -= dy * sens * scale;
    state.pitch = Math.max(-1.4, Math.min(1.4, state.pitch));
  };
  const onPointerMove = (e) => {
    if (state.paused) return;
    if (!isTouchDevice()) updateMouse(e);
    const sens = 0.0022 * (state.settings?.sensitivity ?? 1);
    if (rmb.active && !isTouchDevice()) {
      const locked = !!state.pointerLocked;
      const dx = locked ? (e.movementX || 0) : e.clientX - rmb.lastX;
      const dy = locked ? (e.movementY || 0) : e.clientY - rmb.lastY;
      rmb.lastX = e.clientX;
      rmb.lastY = e.clientY;
      if (locked) {
        // Pointer lock keeps clientX/Y pinned, so accumulate movementX/Y.
        rmb.lockedX += dx;
        rmb.lockedY += dy;
        rmb.distance = Math.hypot(rmb.lockedX, rmb.lockedY);
      } else {
        rmb.distance = Math.hypot(e.clientX - rmb.startX, e.clientY - rmb.startY);
      }
      syncRmbMode();
      if (rmb.mode === 'look') {
        applyLook(dx, dy, sens, locked ? 1 : 2.0);
        return;
      }
    }
    if (state.pointerLocked) {
      applyLook(e.movementX || 0, e.movementY || 0, sens, 1);
      return;
    }
    if (!isTouchDevice() && (mouseDragging || hovering)) {
      const dx = e.clientX - lastMouse.x;
      const dy = e.clientY - lastMouse.y;
      lastMouse = { x: e.clientX, y: e.clientY };
      if (dx || dy) applyLook(dx, dy, sens, 2.0);
    }
  };
  const requestLock = () => {
    if (state.paused || isTouchDevice()) return;
    if (document.pointerLockElement === canvas) return;
    try {
      const p = canvas.requestPointerLock?.();
      if (p && typeof p.catch === 'function') p.catch(() => {});
    } catch {}
  };
  const onClick = (e) => {
    state.unlockAudio?.();
    if (state.paused) return;
    if (!isTouchDevice()) updateMouse(e);
    if (isTouchDevice()) { onAction('break'); return; }
    if (state.pointerLocked) { onAction('break'); return; }
    requestLock();
    onAction('break'); // fallback when pointer lock is unavailable
  };
  const onMouseEnter = (e) => { hovering = true; lastMouse = { x: e.clientX, y: e.clientY }; };
  canvas.addEventListener('mouseenter', onMouseEnter);
  const beginDrag = (x, y, pointerId) => {
    mouseDragging = true;
    lastMouse = { x, y };
    try { if (pointerId != null) canvas.setPointerCapture?.(pointerId); } catch {}
  };
  const onPointerDown = (e) => {
    state.unlockAudio?.();
    if (state.paused || isTouchDevice()) return;
    canvas.focus?.();
    updateMouse(e);
    if (e.button === 2) {
      e.preventDefault();
      // v148a: resolve on release, never on press. contextmenu also does not
      // place, so a browser-generated menu cannot double-fire the action.
      rmb.active = true;
      rmb.mode = 'pending';
      rmb.pointerId = e.pointerId ?? null;
      rmb.startX = rmb.lastX = e.clientX;
      rmb.startY = rmb.lastY = e.clientY;
      rmb.startAt = performance.now();
      rmb.distance = 0;
      rmb.lockedX = 0;
      rmb.lockedY = 0;
      return;
    }
    if (e.button !== 0) return;
    if (!state.pointerLocked) {
      requestLock();
      beginDrag(e.clientX, e.clientY, e.pointerId);
      return;
    }
    onAction('break');
  };
  const onPointerUp = (e) => {
    mouseDragging = false;
    if (e.button !== 2 || !rmb.active) return;
    if (state.paused) { cancelRmb(); return; }
    syncRmbMode();
    // Only a short, nearly stationary right press places, exactly once here.
    if (rmb.mode === 'pending' && rmb.distance <= rmbTapSlop()) onAction('place');
    cancelRmb();
  };
  const onPointerCancel = (e) => {
    mouseDragging = false;
    if (rmb.active && (e.button === 2 || e.button == null || e.button < 0)) cancelRmb();
  };
  const onPointerEnter = (e) => { hovering = true; lastMouse = { x: e.clientX, y: e.clientY }; };
  const onPointerLeave = () => { hovering = false; mouseDragging = false; };
  const onContext = (e) => { e.preventDefault(); }; // v148a: never place from contextmenu
  const onWheel = (e) => {
    if (state.paused || isTouchDevice()) return;
    e.preventDefault();
    const dir = Math.sign(e.deltaY);
    if (!dir) return;
    onAction('cycle', dir);
  };
  const onLock = () => {
    state.pointerLocked = document.pointerLockElement === canvas;
    if (state.pointerLocked) onAction('lock', true);
    else onAction('lock', false);
  };
  const onLockError = () => { state.pointerLocked = false; };

  document.addEventListener('keydown', onKeyDown);
  document.addEventListener('keyup', onKeyUp);
  document.addEventListener('pointermove', onPointerMove);
  document.addEventListener('pointerup', onPointerUp);
  document.addEventListener('pointercancel', onPointerCancel);
  document.addEventListener('pointerlockchange', onLock);
  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointerenter', onPointerEnter);
  canvas.addEventListener('pointerleave', onPointerLeave);
  canvas.addEventListener('click', onClick);
  canvas.addEventListener('contextmenu', onContext);
  canvas.addEventListener('wheel', onWheel, { passive: false });
  document.addEventListener('pointerlockerror', onLockError);

  lookArea?.addEventListener('touchstart', (e) => { const t = e.changedTouches[0]; lookTouch = t.identifier; lastLook = { x: t.clientX, y: t.clientY }; }, { passive: true });
  lookArea?.addEventListener('touchmove', (e) => {
    for (const t of e.changedTouches) {
      if (t.identifier !== lookTouch) continue;
      state.yaw -= (t.clientX - lastLook.x) * 0.004;
      state.pitch -= (t.clientY - lastLook.y) * 0.004;
      state.pitch = Math.max(-1.4, Math.min(1.4, state.pitch));
      lastLook = { x: t.clientX, y: t.clientY };
    }
  }, { passive: true });
  lookArea?.addEventListener('touchend', (e) => { for (const t of e.changedTouches) if (t.identifier === lookTouch) lookTouch = null; }, { passive: true });
  // touch tap handlers attached below with cleanup refs

  let joyTouch = null;
  const setKnob = (dx, dy) => { if (knob) knob.style.transform = `translate(${dx}px,${dy}px)`; };
  joystick?.addEventListener('touchstart', (e) => { joyTouch = e.changedTouches[0].identifier; }, { passive: true });
  joystick?.addEventListener('touchmove', (e) => {
    for (const t of e.changedTouches) {
      if (t.identifier !== joyTouch || !joystick) continue;
      const r = joystick.getBoundingClientRect();
      const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      let dx = t.clientX - cx, dy = t.clientY - cy;
      const max = 38; const len = Math.hypot(dx, dy) || 1;
      if (len > max) { dx = dx / len * max; dy = dy / len * max; }
      setKnob(dx, dy); state.joy = { x: dx / max, y: dy / max };
    }
  }, { passive: true });
  const joyEnd = (e) => { for (const t of e.changedTouches) if (t.identifier === joyTouch) { joyTouch = null; state.joy = { x: 0, y: 0 }; setKnob(0, 0); } };
  joystick?.addEventListener('touchend', joyEnd, { passive: true });
  joystick?.addEventListener('touchcancel', joyEnd, { passive: true });

  const onTouchStart = (e) => {
    if (state.paused || !isTouchDevice()) return;
    const t = e.changedTouches[0];
    if (!t) return;
    state.touchTap = { x: t.clientX, y: t.clientY, time: performance.now(), moved: false };
  };
  const onTouchMove = (e) => {
    if (!state.touchTap) return;
    const t = e.changedTouches[0];
    if (!t) return;
    if (Math.hypot(t.clientX - state.touchTap.x, t.clientY - state.touchTap.y) > 8) state.touchTap.moved = true;
  };
  const onTouchEnd = (e) => {
    const tap = state.touchTap; state.touchTap = null;
    if (state.paused || !tap || tap.moved) return;
    if (performance.now() - tap.time > 280) return;
    state.hasMouse = true;
    state.mouse.x = (tap.x / window.innerWidth) * 2 - 1;
    state.mouse.y = -(tap.y / window.innerHeight) * 2 + 1;
    onAction('break');
  };
  canvas.addEventListener('touchstart', onTouchStart, { passive: true });
  canvas.addEventListener('touchmove', onTouchMove, { passive: true });
  canvas.addEventListener('touchend', onTouchEnd, { passive: true });

  const dispose = () => {
    document.removeEventListener('keydown', onKeyDown);
    document.removeEventListener('keyup', onKeyUp);
    window.removeEventListener('blur', releaseAll);
    document.removeEventListener('visibilitychange', onVisibilityChange);
    if (window.__gameInput === inputDebug) delete window.__gameInput;
    cancelRmb();
    document.removeEventListener('pointermove', onPointerMove);
    document.removeEventListener('pointerup', onPointerUp);
    document.removeEventListener('pointercancel', onPointerCancel);
    document.removeEventListener('pointerlockchange', onLock);
    document.removeEventListener('pointerlockerror', onLockError);
    canvas.removeEventListener('mouseenter', onMouseEnter);
    canvas.removeEventListener('pointerdown', onPointerDown);
    canvas.removeEventListener('pointerenter', onPointerEnter);
    canvas.removeEventListener('pointerleave', onPointerLeave);
    canvas.removeEventListener('click', onClick);
    canvas.removeEventListener('contextmenu', onContext);
    canvas.removeEventListener('wheel', onWheel);
    canvas.removeEventListener('touchstart', onTouchStart);
    canvas.removeEventListener('touchmove', onTouchMove);
    canvas.removeEventListener('touchend', onTouchEnd);
  };
  return { ...inputDebug, dispose };
}

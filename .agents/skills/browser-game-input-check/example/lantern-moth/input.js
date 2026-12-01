// input.js - keyboard input for browser games (GameSkill browser-game-input-check, MIT)

export const DEFAULT_BINDINGS = {
  left: ['ArrowLeft', 'KeyA'],
  right: ['ArrowRight', 'KeyD'],
  up: ['ArrowUp', 'KeyW'],
  down: ['ArrowDown', 'KeyS'],
  action: ['Space', 'KeyJ'],
  pause: ['Escape', 'KeyP'],
};

export function createInput(target = window, bindings = DEFAULT_BINDINGS, options = {}) {
  const codeToActions = new Map();
  for (const [action, codes] of Object.entries(bindings)) {
    for (const code of codes) {
      if (!codeToActions.has(code)) codeToActions.set(code, []);
      codeToActions.get(code).push(action);
    }
  }

  const heldCodes = new Set();
  const heldActions = new Set();
  const actionCodeCounts = new Map();
  const edgeQueue = []; // { code, type: 'down'|'up' }
  const pressedActions = new Set();
  const releasedActions = new Set();
  let ignoredRepeats = 0;
  let resets = 0;
  const pressCounts = new Map();

  function isEditableTarget(el) {
    if (!el || !el.tagName) return false;
    const tag = el.tagName.toLowerCase();
    return tag === 'input' || tag === 'textarea' || tag === 'select' || el.isContentEditable;
  }

  function handleKeyDown(e) {
    if (isEditableTarget(e.target)) return;
    if (!codeToActions.has(e.code)) return;
    if (e.ctrlKey || e.metaKey) return;
    e.preventDefault();
    if (e.repeat) {
      ignoredRepeats++;
      return;
    }
    if (!heldCodes.has(e.code)) {
      edgeQueue.push({ code: e.code, type: 'down' });
      heldCodes.add(e.code);
    }
  }

  function handleKeyUp(e) {
    if (!codeToActions.has(e.code)) return;
    // Always release, even from a text field or with Ctrl held, or the key sticks.
    if (!isEditableTarget(e.target) && !e.ctrlKey && !e.metaKey) e.preventDefault();
    if (heldCodes.has(e.code)) {
      edgeQueue.push({ code: e.code, type: 'up' });
      heldCodes.delete(e.code);
    }
  }

  function handleBlur() {
    reset();
  }

  function handleVisibility() {
    if (document.hidden) reset();
  }

  function reset() {
    heldCodes.clear();
    heldActions.clear();
    actionCodeCounts.clear();
    edgeQueue.length = 0;
    pressedActions.clear();
    releasedActions.clear();
    resets++;
  }

  function update() {
    pressedActions.clear();
    releasedActions.clear();

    for (const edge of edgeQueue.splice(0)) {
      const actions = codeToActions.get(edge.code) || [];
      for (const action of actions) {
        const count = actionCodeCounts.get(action) || 0;
        if (edge.type === 'down') {
          if (count === 0) {
            pressedActions.add(action);
            pressCounts.set(action, (pressCounts.get(action) || 0) + 1);
          }
          actionCodeCounts.set(action, count + 1);
          heldActions.add(action);
        } else {
          const newCount = count - 1;
          if (newCount <= 0) {
            actionCodeCounts.delete(action);
            heldActions.delete(action);
            releasedActions.add(action);
          } else {
            actionCodeCounts.set(action, newCount);
          }
        }
      }
    }
  }

  function held(action) {
    return heldActions.has(action);
  }

  function pressed(action) {
    return pressedActions.has(action);
  }

  function released(action) {
    return releasedActions.has(action);
  }

  function axis(negAction, posAction) {
    const neg = held(negAction) ? -1 : 0;
    const pos = held(posAction) ? 1 : 0;
    return neg + pos;
  }

  function destroy() {
    target.removeEventListener('keydown', handleKeyDown);
    target.removeEventListener('keyup', handleKeyUp);
    window.removeEventListener('blur', handleBlur);
    document.removeEventListener('visibilitychange', handleVisibility);
  }

  function debug() {
    const heldList = [...heldActions].sort();
    const presses = {};
    for (const [action, count] of pressCounts) {
      presses[action] = count;
    }
    return { held: heldList, presses, ignoredRepeats, resets };
  }

  target.addEventListener('keydown', handleKeyDown);
  target.addEventListener('keyup', handleKeyUp);
  window.addEventListener('blur', handleBlur);
  document.addEventListener('visibilitychange', handleVisibility);

  const input = { held, pressed, released, axis, update, reset, destroy, debug };

  if (options.expose) {
    window.__gameInput = input;
  }

  return input;
}

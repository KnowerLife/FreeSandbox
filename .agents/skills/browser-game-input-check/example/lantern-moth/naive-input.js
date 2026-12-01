// naive-input.js - BROKEN ON PURPOSE (GameSkill browser-game-input-check example, MIT).
// The keyboard code most games start with. tools/input_check.mjs should fail it on: layout (event.key),
// key repeat, page scroll, stuck keys after blur, two keys on one action, typing in a text field and lost taps.
const MAP = { arrowleft: 'left', a: 'left', arrowright: 'right', d: 'right', arrowup: 'up', w: 'up',
  arrowdown: 'down', s: 'down', ' ': 'action', j: 'action', escape: 'pause', p: 'pause' };

export function createInput(target = window, _bindings, options = {}) {
  const held = new Set(); let prev = new Set(); let now = new Set();
  const presses = {};
  target.addEventListener('keydown', (e) => {          // event.key: breaks on AZERTY, Shift changes it
    const a = MAP[e.key.toLowerCase()]; if (a) held.add(a);
  });
  target.addEventListener('keyup', (e) => {            // one key up releases the action even if WASD is still down
    const a = MAP[e.key.toLowerCase()]; if (a) held.delete(a);
  });
  const input = {
    update() {                                         // a tap between two updates is lost
      prev = now; now = new Set(held);
      for (const a of now) if (!prev.has(a)) presses[a] = (presses[a] || 0) + 1;
    },
    held: (a) => now.has(a),
    pressed: (a) => now.has(a) && !prev.has(a),
    released: (a) => !now.has(a) && prev.has(a),
    axis: (n, p) => (now.has(p) ? 1 : 0) - (now.has(n) ? 1 : 0),
    reset() { held.clear(); },
    debug: () => ({ held: [...held].sort(), presses: { ...presses }, ignoredRepeats: 0, resets: 0 }),
  };
  if (options.expose) window.__gameInput = input;
  return input;
}

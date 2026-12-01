// Lightweight feature hook registry. game.js stays the orchestrator; every
// v147 subsystem is registered here and can be disabled independently by
// tests or by the performance harness.

export const DEFAULT_FEATURE_FLAGS = Object.freeze({
  underground: true,
  settlements: true,
  avatar: true,
  equipment: true,
  mobs: true,
  bosses: true,
});

const HOOKS = ['init', 'update', 'render', 'onSave', 'onLoad', 'dispose'];

export function createFeatureRegistry(flags = {}) {
  const enabledFlags = { ...DEFAULT_FEATURE_FLAGS, ...flags };
  const features = new Map();

  // Unknown feature names default to enabled; flags are explicit overrides.
  const isEnabled = (name) => enabledFlags[name] !== false;

  function register(name, feature = {}) {
    if (!name || typeof name !== 'string') throw new Error('feature name required');
    for (const hook of HOOKS) {
      if (feature[hook] != null && typeof feature[hook] !== 'function') {
        throw new Error(`feature ${name}.${hook} must be a function`);
      }
    }
    features.set(name, feature);
    return feature;
  }

  function call(hook, ctx, ...args) {
    const results = new Map();
    for (const [name, feature] of features) {
      if (!isEnabled(name)) continue;
      const fn = feature[hook];
      if (!fn) continue;
      results.set(name, fn(ctx, ...args));
    }
    return results;
  }

  return {
    flags: enabledFlags,
    features,
    register,
    unregister(name) { return features.delete(name); },
    isEnabled,
    setEnabled(name, value) {
      if (!name || typeof name !== 'string') return false;
      enabledFlags[name] = !!value;
      return true;
    },
    init: (ctx) => call('init', ctx),
    update: (ctx, dt) => call('update', ctx, dt),
    render: (ctx, dt) => call('render', ctx, dt),
    onSave: (state) => call('onSave', state),
    onLoad: (state) => call('onLoad', state),
    dispose: (ctx) => call('dispose', ctx),
    names: () => Array.from(features.keys()),
  };
}

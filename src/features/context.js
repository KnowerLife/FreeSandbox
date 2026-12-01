// Pure adapter between Game and feature modules. Features never receive the
// whole Game object, which keeps them testable in Node and worker-safe.

export function createFeatureContext(deps = {}) {
  const {
    seed = 0,
    minY = -32,
    maxY = 24,
    flags = {},
    getBlock = () => null,
    setBlock = () => false,
    terrainHeight = () => 0,
    biomeAt = () => 'plains',
    timeOfDay = () => 0.5,
    player = () => ({ x: 0, y: 0, z: 0 }),
    rng = Math.random,
    events = null,
  } = deps;

  const emit = events && typeof events.emit === 'function' ? events.emit.bind(events) : () => {};

  return {
    seed,
    minY,
    maxY,
    flags,
    getBlock,
    setBlock,
    terrainHeight,
    biomeAt,
    timeOfDay,
    player,
    rng,
    emit,
    isSolid(x, y, z) {
      const id = getBlock(x, y, z);
      return !!id && id !== 'water' && id !== 'lava' && id !== 'torch' && id !== 'ladder';
    },
    isAir(x, y, z) { return !getBlock(x, y, z); },
  };
}

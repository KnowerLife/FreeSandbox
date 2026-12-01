/**
 * Per-player interest sets. Callers pass the chunk keys a player should see
 * (typically derived from their position and radiusChunks); update() returns
 * only the delta so the transport can subscribe/unsubscribe incrementally.
 */
export function createInterest(radiusChunks = 2) {
  const radius = Number.isFinite(Number(radiusChunks)) ? Math.max(0, Math.floor(Number(radiusChunks))) : 2;
  const players = new Map(); // playerId -> Set<chunkKey>

  return {
    radiusChunks: radius,

    update(playerId, chunkKeys) {
      if (playerId === null || playerId === undefined) return { subscribe: [], unsubscribe: [] };
      const id = String(playerId);
      const next = new Set();
      if (Array.isArray(chunkKeys)) {
        for (const key of chunkKeys) if (typeof key === 'string' && key) next.add(key);
      }
      const prev = players.get(id) || new Set();
      const subscribe = [...next].filter((key) => !prev.has(key));
      const unsubscribe = [...prev].filter((key) => !next.has(key));
      players.set(id, next);
      return { subscribe, unsubscribe };
    },

    getChunks(playerId) {
      return [...(players.get(String(playerId)) || [])];
    },

    removePlayer(playerId) {
      return players.delete(String(playerId));
    },

    clear() {
      players.clear();
    },
  };
}

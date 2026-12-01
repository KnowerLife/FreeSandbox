// Texture atlas placeholder: current MVP uses per-face CanvasTexture materials.
// This module centralizes atlas future-work and provides a stable API.
export function createTextureAtlas(blocks) {
  return { type: 'per-face-canvas', blocks: blocks.map(b => b.id), ready: true };
}

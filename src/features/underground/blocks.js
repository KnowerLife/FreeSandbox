// Plain block definitions and texture palettes for underground-only blocks.
// No imports: safe to load in a worker or in Node tests. Colors follow the
// pixel-friendly palette already used by src/core/constants.js.

export const UNDERGROUND_BLOCK_DEFS = [
  { id: 'deepstone', name: 'Deepstone', color: '#4b5563', top: '#5b6472', bottom: '#3a4250', roughness: 0.96, metalness: 0.02, solid: true },
  { id: 'stone_bricks', name: 'Ruined Stone Bricks', color: '#7b8694', top: '#9ca3af', bottom: '#57534e', roughness: 0.92, metalness: 0.02, solid: true },
  { id: 'lava', name: 'Lava', color: '#f97316', top: '#fb923c', bottom: '#b91c1c', roughness: 0.3, metalness: 0, solid: false, placeable: false, hazard: true },
  { id: 'torch', name: 'Torch', color: '#fbbf24', top: '#fde68a', bottom: '#92400e', roughness: 0.8, metalness: 0, transparent: true, cutout: true, opacity: 1, solid: false },
  { id: 'ladder', name: 'Ladder', color: '#a16207', top: '#d97706', bottom: '#78350f', roughness: 0.9, metalness: 0, transparent: true, cutout: true, opacity: 1, solid: false },
  { id: 'diamond_ore', name: 'Diamond Ore', color: '#6b7280', top: '#a5f3fc', bottom: '#0e7490', roughness: 0.55, metalness: 0.2, solid: true },
].map((def) => ({ placeable: true, ...def }));

export const UNDERGROUND_PALETTE = Object.freeze({
  deepstone: Object.freeze({ base: '#4b5563', dark: '#374151', light: '#6b7280', crack: '#1f2937' }),
  stone_bricks: Object.freeze({ base: '#7b8694', dark: '#57534e', light: '#a8a29e', mortar: '#44403c' }),
  lava: Object.freeze({ base: '#f97316', dark: '#b91c1c', light: '#fde047', crust: '#78350f' }),
  torch: Object.freeze({ base: '#92400e', dark: '#78350f', light: '#fbbf24', flame: '#fde68a' }),
  ladder: Object.freeze({ base: '#a16207', dark: '#78350f', light: '#d97706', rung: '#fcd34d' }),
  diamond_ore: Object.freeze({ base: '#6b7280', dark: '#374151', light: '#9ca3af', ore: '#22d3ee', spark: '#a5f3fc' }),
});

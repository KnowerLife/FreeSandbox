const BLOCK_DEFS = [
  { id: 'grass', name: 'Grass', color: '#5fae45', top: '#74c653', bottom: '#8b5a2b', roughness: 0.95, metalness: 0.02, solid: true },
  { id: 'dirt', name: 'Dirt', color: '#8b5a2b', roughness: 1, metalness: 0.01, solid: true },
  { id: 'stone', name: 'Stone', color: '#9ca3af', roughness: 0.9, metalness: 0.03, solid: true },
  { id: 'wood', name: 'Wood', color: '#8b5e34', top: '#b07a45', bottom: '#b07a45', roughness: 0.85, metalness: 0.02, solid: true },
  { id: 'planks', name: 'Planks', color: '#c48a4a', roughness: 0.8, metalness: 0.02, solid: true },
  // Cutouts are alpha-tested: one opaque pass, depth write on, no doubled alpha.
  { id: 'leaves', name: 'Leaves', color: '#4d7c0f', top: '#65a30d', bottom: '#3f6212', roughness: 1, metalness: 0, transparent: true, cutout: true, opacity: 1, solid: true },
  // Glass uses the blended pass: the atlas carries per-texel alpha so the
  // frame stays opaque while the pane shows the world behind it.
  { id: 'glass', name: 'Glass', color: '#bfdbfe', roughness: 0.1, metalness: 0.1, transparent: true, blend: true, opacity: 1, solid: true },
  { id: 'sand', name: 'Sand', color: '#f2d16b', roughness: 1, metalness: 0, solid: true },
  { id: 'brick', name: 'Brick', color: '#c2410c', roughness: 0.9, metalness: 0.02, solid: true },
  // Water blends with material opacity; glass blends with per-texel alpha in
  // its atlas, so each material applies transparency exactly once.
  { id: 'water', name: 'Water', color: '#38bdf8', top: '#7dd3fc', bottom: '#0ea5e9', roughness: 0.05, metalness: 0.1, transparent: true, blend: true, opacity: 0.55, solid: false, placeable: false },
  { id: 'snow', name: 'Snow', color: '#e8f1f8', top: '#f8fbff', bottom: '#dbeafe', roughness: 0.95, metalness: 0.01, solid: true },
  { id: 'ice', name: 'Ice', color: '#a5d8ff', top: '#dbeafe', bottom: '#93c5fd', roughness: 0.08, metalness: 0.05, transparent: true, cutout: true, opacity: 1, solid: true },
  { id: 'clay', name: 'Clay', color: '#b45309', top: '#c2410c', bottom: '#92400e', roughness: 0.92, metalness: 0.01, solid: true },
  { id: 'cobble', name: 'Cobblestone', color: '#78716c', top: '#8b8680', bottom: '#57534e', roughness: 0.98, metalness: 0.02, solid: true },
  { id: 'thatch', name: 'Thatch', color: '#b0893b', top: '#c9a227', bottom: '#92702a', roughness: 1, metalness: 0, solid: true },
  { id: 'mud', name: 'Mud', color: '#5b3a29', top: '#6b4423', bottom: '#4a2f20', roughness: 1, metalness: 0, solid: true },
  { id: 'sandstone', name: 'Sandstone', color: '#d4b45a', top: '#e0c46a', bottom: '#b89840', roughness: 0.92, metalness: 0.01, solid: true },
  { id: 'gravel', name: 'Gravel', color: '#8a8680', top: '#9a9590', bottom: '#6f6b66', roughness: 1, metalness: 0.02, solid: true },
  { id: 'moss', name: 'Moss', color: '#5f7a3a', top: '#739447', bottom: '#4a5f2d', roughness: 1, metalness: 0, solid: true },
  { id: 'pine_leaves', name: 'Pine Leaves', color: '#2f5f2f', top: '#3f7a3f', bottom: '#234823', roughness: 1, metalness: 0, transparent: true, cutout: true, opacity: 1, solid: true },
  { id: 'cactus', name: 'Cactus', color: '#4f8a3a', top: '#5fa046', bottom: '#3d6b2d', roughness: 0.9, metalness: 0, solid: true },
  { id: 'permafrost', name: 'Permafrost', color: '#9fb3c8', top: '#c9dbe8', bottom: '#7a93aa', roughness: 0.95, metalness: 0.02, solid: true },
  { id: 'crystal', name: 'Crystal', color: '#a78bfa', top: '#c4b5fd', bottom: '#7c3aed', roughness: 0.15, metalness: 0.1, transparent: true, cutout: true, opacity: 1, solid: true, light: true },
  { id: 'glow_moss', name: 'Glow Moss', color: '#4d7c5f', top: '#6ee7b7', bottom: '#365f45', roughness: 0.95, metalness: 0, solid: true, light: true },
  { id: 'mushroom', name: 'Mushroom', color: '#c084fc', top: '#e9d5ff', bottom: '#7e22ce', roughness: 0.9, metalness: 0, solid: false, transparent: true, cutout: true, opacity: 1 },
  { id: 'loot_crate', name: 'Loot Crate', color: '#92400e', top: '#b45309', bottom: '#78350f', roughness: 0.85, metalness: 0.05, solid: true, placeable: false },
  { id: 'coal_ore', name: 'Coal Ore', color: '#6b7280', top: '#7b8088', bottom: '#4b5563', roughness: 0.95, metalness: 0.05, solid: true },
  { id: 'iron_ore', name: 'Iron Ore', color: '#9aa3ad', top: '#b8b1a6', bottom: '#6b7280', roughness: 0.85, metalness: 0.15, solid: true },
  { id: 'gold_ore', name: 'Gold Ore', color: '#a3a3a3', top: '#facc15', bottom: '#7a7a7a', roughness: 0.75, metalness: 0.35, solid: true },
  { id: 'respawn_anchor', name: 'Respawn Anchor', color: '#22d3ee', top: '#67e8f9', bottom: '#0891b2', roughness: 0.35, metalness: 0.25, solid: true },
  { id: 'apple', name: 'Apple', color: '#ef4444', top: '#f87171', bottom: '#b91c1c', roughness: 0.7, metalness: 0, solid: false, food: 4, placeable: false },
  { id: 'bread', name: 'Bread', color: '#d8a24a', top: '#f2c879', bottom: '#a16207', roughness: 0.9, metalness: 0, solid: false, food: 5, placeable: false },
  // v147 underground palette. Lava is a static hazard in this version.
  { id: 'deepstone', name: 'Deepstone', color: '#52525b', top: '#5b5b66', bottom: '#3f3f46', roughness: 0.96, metalness: 0.04, solid: true },
  { id: 'stone_bricks', name: 'Stone Bricks', color: '#7c7f86', top: '#8d9096', bottom: '#5f636a', roughness: 0.92, metalness: 0.03, solid: true },
  { id: 'lava', name: 'Lava', color: '#f97316', top: '#fb923c', bottom: '#c2410c', roughness: 0.35, metalness: 0.1, solid: false, placeable: false, hazard: true },
  { id: 'torch', name: 'Torch', color: '#fbbf24', top: '#fde68a', bottom: '#b45309', roughness: 0.8, metalness: 0, solid: false, transparent: true, cutout: true, opacity: 1, light: true },
  { id: 'ladder', name: 'Ladder', color: '#a16207', top: '#ca8a04', bottom: '#713f12', roughness: 0.9, metalness: 0, solid: false, transparent: true, cutout: true, opacity: 1 },
  { id: 'diamond_ore', name: 'Diamond Ore', color: '#5eead4', top: '#99f6e4', bottom: '#0f766e', roughness: 0.4, metalness: 0.3, solid: true },
];

// Every block is placeable unless it opts out. Keeping the default here means
// addons only need to set `placeable: false` for food/fluids/non-world items.
export const BLOCKS = BLOCK_DEFS.map((def) => ({ placeable: true, ...def }));

export const RECIPES = [
  { id: 'wood-planks', name: 'Planks', from: { wood: 1 }, to: { planks: 4 } },
  { id: 'sand-glass', name: 'Glass', from: { sand: 2 }, to: { glass: 1 } },
  { id: 'stone-brick', name: 'Brick', from: { stone: 2 }, to: { brick: 1 } },
  { id: 'leaves-dirt', name: 'Compost Dirt', from: { leaves: 4 }, to: { dirt: 1 } },
  { id: 'planks-wood', name: 'Wood Bundle', from: { planks: 4 }, to: { wood: 1 } },
  { id: 'glass-sand', name: 'Crushed Sand', from: { glass: 1 }, to: { sand: 2 } },
  { id: 'brick-planks-respawn-anchor', name: 'Respawn Anchor', from: { brick: 1, planks: 2 }, to: { respawn_anchor: 1 } },
  { id: 'leaves-apple', name: 'Apple', from: { leaves: 2 }, to: { apple: 2 } },
  { id: 'thatch-bread', name: 'Bread', from: { thatch: 2 }, to: { bread: 1 } },
  { id: 'stone-stone-bricks', name: 'Stone Bricks', from: { stone: 2 }, to: { stone_bricks: 2 } },
  { id: 'deepstone-stone', name: 'Smooth Stone', from: { deepstone: 1 }, to: { stone: 1 } },
  { id: 'sand-sandstone', name: 'Sandstone', from: { sand: 4 }, to: { sandstone: 2 } },
  { id: 'gravel-cobble', name: 'Cobble', from: { gravel: 2 }, to: { cobble: 1 } },
  { id: 'moss-glow-moss', name: 'Glow Moss', from: { moss: 2, glass: 1 }, to: { glow_moss: 2 } },
  { id: 'pine-planks', name: 'Pine Planks', from: { pine_leaves: 4 }, to: { planks: 1 } },
  { id: 'cactus-sand', name: 'Desert Sand', from: { cactus: 1 }, to: { sand: 2 } },
  { id: 'mushroom-bread', name: 'Mushroom Stew Base', from: { mushroom: 2, planks: 1 }, to: { bread: 1 } },
];
export const BLOCK_BY_ID = Object.fromEntries(BLOCKS.map((b) => [b.id, b]));
export const WORLD_SIZE = 32; // legacy/default finite size
// Surface-top alias kept for backwards compatibility. v147 adds a real floor
// below zero without shifting any existing surface coordinate.
export const WORLD_MIN_Y = -32;
export const WORLD_MAX_Y = 24;
export const WORLD_HEIGHT = WORLD_MAX_Y;
export const CHUNK_SIZE = 16;
export const SECTION_HEIGHT = 8; // vertical mesh section; edits remesh only affected bands
export const RENDER_DISTANCE = 3; // default view-distance radius (chunks)
export const SIMULATION_DISTANCE = 2; // chunks: entity/drop/mob simulation radius
export const MAX_MOBS = 8;
export const MAX_DROPS = 40;
export const PLAYER = { height: 1.7, radius: 0.3, speed: 5.2, jump: 8.5, gravity: 24 };
export const key = (x, y, z) => `${x},${y},${z}`;
export const parseKey = (k) => k.split(',').map(Number);
export const chunkCoord = (x, z) => [Math.floor(x / CHUNK_SIZE), Math.floor(z / CHUNK_SIZE)];
export const chunkId = (cx, cz, type) => `${cx},${cz}:${type}`;
export const chunkKey = (cx, cz) => `${cx},${cz}`;
export const sectionMeshId = (cx, cz, sy, type) => `${cx},${cz}:s${sy}:${type}`;
export const meshJobKey = (cx, cz, sy = null) => sy == null ? chunkKey(cx, cz) : `${chunkKey(cx, cz)}:s${sy}`;
// Full-chunk mesh results are stored under the reserved section id `s-1`.
// A section result must purge that mesh too, otherwise an edit leaves the old
// full-chunk quads (and the broken block's texture) rendered on top.
export const meshPrefixesForResult = (cx, cz, sy = null) => {
  const ck = chunkKey(cx, cz);
  return sy == null ? [`${ck}:`] : [`${ck}:s${sy}:`, `${ck}:s-1:`];
};
// A block edit can change faces of the voxels directly above and below it, so
// remesh the containing section plus a section crossed by that 1-block halo.
export function sectionsForEdit(y, height = WORLD_HEIGHT, sectionHeight = SECTION_HEIGHT) {
  const count = Math.max(1, Math.ceil(height / sectionHeight));
  const out = new Set();
  for (const by of [y - 1, y, y + 1]) {
    const sy = Math.floor(by / sectionHeight);
    if (sy >= 0 && sy < count) out.add(sy);
  }
  return out;
}

// Section indices remain surface-relative (y=0 -> s0) so existing meshes and
// saves stay valid. Underground bands use negative section ids.
export const sectionIndex = (y, sectionHeight = SECTION_HEIGHT) => Math.floor(y / sectionHeight);
export const sectionBounds = (sy, sectionHeight = SECTION_HEIGHT) => [sy * sectionHeight, (sy + 1) * sectionHeight];
export function worldSectionRange(minY = WORLD_MIN_Y, maxY = WORLD_MAX_Y, sectionHeight = SECTION_HEIGHT) {
  const first = Math.floor(minY / sectionHeight);
  const last = Math.floor((maxY - 1) / sectionHeight);
  const out = [];
  for (let sy = first; sy <= last; sy++) out.push(sy);
  return out;
}
// DDA/remesh halo for edits at negative y. Unlike sectionsForEdit this keeps
// the negative ids and validates against the full world floor/ceiling.
export function sectionsForWorldEdit(y, minY = WORLD_MIN_Y, maxY = WORLD_MAX_Y, sectionHeight = SECTION_HEIGHT) {
  const out = new Set();
  for (const by of [y - 1, y, y + 1]) {
    if (by < minY || by >= maxY) continue;
    out.add(sectionIndex(by, sectionHeight));
  }
  return out;
}

// Runtime world sections are y-relative (s-4..s2 for y=-32..23). Mesh job ids
// must be non-negative because `s-1` is reserved for a full-chunk result, so
// translate them into a zero-based mesh band (u0..u6) at the queue boundary.
export const MESH_SECTION_OFFSET = Math.floor(WORLD_MIN_Y / SECTION_HEIGHT);
export const meshSectionForWorld = (sy) => sy - MESH_SECTION_OFFSET;
export const worldSectionForMesh = (sy) => sy + MESH_SECTION_OFFSET;

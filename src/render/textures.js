import * as THREE from 'three';
import { BLOCKS } from '../core/constants.js?v=148a';

function hash2(x, y, seed) {
  // Keep the original v145 generator byte-for-byte: the block patterns, stud hints
  // and two-tone pixel noise are the look the game had before the v146 atlas
  // migration. Do not "fix" this with Math.imul - it changes every pattern.
  let n = x * 374761393 + y * 668265263 + seed * 1442695041;
  n = (n ^ (n >> 13)) * 1274126177;
  n = n ^ (n >> 16);
  return (n >>> 0) / 4294967295;
}

function makePixelCanvas(size, drawOrHeight, maybeDraw) {
  const height = typeof drawOrHeight === 'function' ? size : (drawOrHeight || size);
  const draw = typeof drawOrHeight === 'function' ? drawOrHeight : maybeDraw;
  const c = document.createElement('canvas');
  c.width = size; c.height = height;
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  draw?.(ctx, size, height);
  return c;
}

function px(ctx, x, y, color) {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, 1, 1);
}

function fill(ctx, size, color) {
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, size, size);
}

function shade(hex, amt) {
  const c = new THREE.Color(hex);
  c.r = Math.min(1, Math.max(0, c.r + amt));
  c.g = Math.min(1, Math.max(0, c.g + amt));
  c.b = Math.min(1, Math.max(0, c.b + amt));
  return '#' + c.getHexString();
}

const PALETTES = {
  grass:  { base: '#5fae45', dark: '#4a9138', light: '#78c45a', dirt: '#8b5a2b', dirtDark: '#704620' },
  dirt:   { base: '#8b5a2b', dark: '#704620', light: '#9d6b39', pebble: '#6b5540' },
  stone:  { base: '#9ca3af', dark: '#7b8694', light: '#b4bcc8', crack: '#6b7280' },
  wood:   { base: '#8b5e34', dark: '#6f4826', light: '#a87443', ring: '#5c3d1f' },
  planks: { base: '#c48a4a', dark: '#a87239', light: '#d49a5a', line: '#8b5e2e' },
  leaves: { base: '#4d7c0f', dark: '#3b6210', light: '#65a30d', gap: '#2f5210' },
  glass:  { base: '#bfdbfe', dark: '#93c5fd', light: '#e0efff', frame: '#9cc0e8', pane: 'rgba(191,219,254,0.34)', shine: '#ffffff' },
  sand:   { base: '#f2d16b', dark: '#deb854', light: '#f7de8a', speck: '#c9a84a' },
  brick:  { base: '#c2410c', dark: '#9a3412', light: '#d95a2a', mortar: '#a8a29e' },
  water:  { base: '#38bdf8', dark: '#0ea5e9', light: '#7dd3fc', foam: '#bae6fd' },
  snow:   { base: '#e8f1f8', dark: '#d6e4f0', light: '#ffffff', blue: '#cfe0f0' },
  ice:    { base: '#a5d8ff', dark: '#7cc0f0', light: '#d4ecff', crack: '#e8f4ff' },
  clay:   { base: '#b45309', dark: '#92400e', light: '#c9641a', mark: '#78350f' },
  cobble: { base: '#78716c', dark: '#57534e', light: '#94908a', gap: '#44403c' },
  thatch: { base: '#b0893b', dark: '#92702a', light: '#c9a227', straw: '#7a5c1e' },
  mud:    { base: '#5b3a29', dark: '#4a2f20', light: '#6b4423', wet: '#3d2618' },
  sandstone: { base: '#d4b45a', dark: '#b89840', light: '#e8ce7a', line: '#c9a84a' },
  gravel: { base: '#8a8680', dark: '#6f6b66', light: '#a8a39d', pebble: '#55524e' },
  moss: { base: '#5f7a3a', dark: '#4a5f2d', light: '#739447', spot: '#3f5224' },
  pine_leaves: { base: '#2f5f2f', dark: '#234823', light: '#3f7a3f', gap: '#1a351a' },
  cactus: { base: '#4f8a3a', dark: '#3d6b2d', light: '#6aab52', spine: '#d9e8c8', rib: '#2f5422' },
  permafrost: { base: '#9fb3c8', dark: '#7a93aa', light: '#c9dbe8', ice: '#dff0ff' },
  crystal: { base: '#a78bfa', dark: '#7c3aed', light: '#ddd6fe', glow: '#f5f3ff' },
  glow_moss: { base: '#4d7c5f', dark: '#365f45', light: '#6ee7b7', glow: '#bbf7d0' },
  mushroom: { base: '#c084fc', dark: '#7e22ce', light: '#e9d5ff', stem: '#f5f5f4', spot: '#fdf4ff' },
  loot_crate: { base: '#92400e', dark: '#78350f', light: '#d97706', band: '#fbbf24', mark: '#fef3c7' },
  coal_ore: { base: '#6b7280', dark: '#4b5563', light: '#9ca3af', ore: '#111827', spark: '#374151' },
  iron_ore: { base: '#9aa3ad', dark: '#6b7280', light: '#c7cbd1', ore: '#d9a06b', spark: '#f0c49a' },
  gold_ore: { base: '#a3a3a3', dark: '#737373', light: '#c9c9c9', ore: '#facc15', spark: '#fde68a' },
  respawn_anchor: { base: '#0e7490', dark: '#083344', light: '#22d3ee', core: '#a5f3fc', frame: '#164e63' },
  apple: { base: '#ef4444', dark: '#b91c1c', light: '#f87171', stem: '#78350f', leaf: '#65a30d' },
  bread: { base: '#d8a24a', dark: '#92400e', light: '#f2c879', crust: '#b45309' },
  // v147 underground / prop palettes. Each block gets its own face pattern so
  // none of the newer entries fall back to the generic grey noise tile.
  deepstone: { base: '#52525b', dark: '#3f3f46', light: '#71717a', strata: '#81818d', crack: '#27272a' },
  stone_bricks: { base: '#7c7f86', dark: '#5f636a', light: '#a1a1aa', mortar: '#4b4b52' },
  lava: { base: '#f97316', dark: '#c2410c', light: '#fb923c', hot: '#fde047', crust: '#7c2d12' },
  torch: { base: '#b45309', dark: '#713f12', light: '#fbbf24', flame: '#fde68a', core: '#fff7d6', ember: '#ef4444' },
  ladder: { base: '#a16207', dark: '#713f12', light: '#ca8a04', rung: '#d97706' },
  diamond_ore: { base: '#6b7280', dark: '#3f3f46', light: '#9ca3af', ore: '#5eead4', spark: '#ccfbf1' },
};

function drawFace(id, face, seedBase) {
  const size = 16;
  const p = PALETTES[id] || { base: '#888', dark: '#666', light: '#aaa' };
  return makePixelCanvas(size, (ctx) => {
    fill(ctx, size, p.base);
    const seed = seedBase + (face === 'top' ? 1 : face === 'bottom' ? 2 : 3);

    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const r = hash2(x, y, seed);
      if (r < 0.18) px(ctx, x, y, p.dark);
      else if (r > 0.84) px(ctx, x, y, p.light);
    }

    // Original v145 pixel stud hint on top faces. It is part of the
    // block identity, not a lighting gradient, so keep it in the texture.
    if (face === 'top' && !['water', 'glass', 'ice', 'leaves'].includes(id)) {
      const studs = [[3, 3], [11, 3], [3, 11], [11, 11]];
      for (const [sx, sy] of studs) {
        for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
          const x = sx + dx, y = sy + dy;
          if (x < 0 || y < 0 || x >= size || y >= size) continue;
          const d = Math.abs(dx) + Math.abs(dy);
          if (d > 3) continue;
          const rr = hash2(x, y, seed + 41);
          if (d <= 1) px(ctx, x, y, rr < 0.25 ? p.light : shade(p.light, 0.04));
          else if (d === 2) px(ctx, x, y, rr < 0.5 ? p.base : p.dark);
          else if (d === 3 && rr < 0.35) px(ctx, x, y, p.dark);
        }
      }
    }

    if (id === 'grass') {
      if (face === 'top') {
        for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
          const r = hash2(x, y, seed + 7);
          if (r < 0.12) px(ctx, x, y, '#3f7d2c');
          else if (r > 0.88) px(ctx, x, y, '#8ad06a');
        }
      } else if (face === 'bottom') {
        fill(ctx, size, p.dirt);
        for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
          const r = hash2(x, y, seed);
          if (r < 0.2) px(ctx, x, y, p.dirtDark);
        }
      } else {
        fill(ctx, size, p.dirt);
        for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
          const r = hash2(x, y, seed);
          if (r < 0.2) px(ctx, x, y, p.dirtDark);
          if (y < 4) {
            const g = hash2(x, y, seed + 11);
            if (g < 0.55 + (3 - y) * 0.12) px(ctx, x, y, g < 0.2 ? p.dark : p.base);
          }
          if (y === 4 && hash2(x, y, seed + 19) < 0.35) px(ctx, x, y, p.dark);
        }
      }
    }

    if (id === 'stone' || id === 'cobble') {
      for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
        const r = hash2(x, y, seed + 3);
        if (r < 0.08) px(ctx, x, y, p.crack || p.gap);
        if (id === 'cobble') {
          if (x % 8 === 0 || y % 8 === 0) px(ctx, x, y, p.gap);
          if ((x + y * 3) % 11 === 0) px(ctx, x, y, p.light);
        }
      }
    }

    if (id === 'wood') {
      if (face === 'top' || face === 'bottom') {
        fill(ctx, size, '#b07a45');
        for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
          const dx = x - 7.5, dy = y - 7.5;
          const d = Math.sqrt(dx * dx + dy * dy);
          if (Math.abs((d % 3) - 1.5) < 0.5) px(ctx, x, y, p.ring);
          if (hash2(x, y, seed) < 0.08) px(ctx, x, y, p.dark);
        }
      } else {
        for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
          if (x % 4 === 0) px(ctx, x, y, p.dark);
          if (hash2(x, y, seed + 2) < 0.1) px(ctx, x, y, p.light);
        }
      }
    }

    if (id === 'planks') {
      for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
        if (y % 4 === 0) px(ctx, x, y, p.line);
        if ((y % 8 < 4 ? x === 8 : x === 0)) px(ctx, x, y, p.line);
        if (hash2(x, y, seed + 5) < 0.07) px(ctx, x, y, p.dark);
      }
    }

    if (id === 'leaves') {
      // Transparent gaps for leafy volume
      ctx.clearRect(0, 0, size, size);
      for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
        const r = hash2(x, y, seed + 1);
        if (r < 0.18) { /* gap - transparent */ }
        else if (r < 0.32) px(ctx, x, y, p.dark);
        else if (r > 0.82) px(ctx, x, y, p.light);
        else px(ctx, x, y, p.base);
      }
    }

    if (id === 'glass') {
      // Per-texel alpha: the frame and glints stay opaque, the pane lets the
      // scene behind show through. The material is a single blended pass with
      // no alphaTest, so alpha is applied once by the texture sampler.
      ctx.clearRect(0, 0, size, size);
      fill(ctx, size, p.pane);
      for (let i = 0; i < size; i++) {
        px(ctx, i, 0, p.frame); px(ctx, i, size - 1, p.frame);
        px(ctx, 0, i, p.frame); px(ctx, size - 1, i, p.frame);
      }
      for (let i = 2; i < size - 2; i++) {
        if (i === 7 || i === 8) { px(ctx, i, 2, p.frame); px(ctx, i, size-3, p.frame); px(ctx, 2, i, p.frame); px(ctx, size-3, i, p.frame); }
      }
      px(ctx, 3, 3, p.shine); px(ctx, 4, 4, p.shine); px(ctx, 11, 5, p.shine);
      px(ctx, 5, 11, p.light);
    }

    if (id === 'sand') {
      for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
        const r = hash2(x, y, seed + 4);
        if (r < 0.06) px(ctx, x, y, p.speck);
        else if (r > 0.9) px(ctx, x, y, p.light);
      }
    }

    if (id === 'brick') {
      fill(ctx, size, p.mortar);
      for (let row = 0; row < 4; row++) {
        const y0 = row * 4;
        const offset = row % 2 === 0 ? 0 : 4;
        for (let col = -1; col < 3; col++) {
          const x0 = col * 8 + offset;
          for (let y = y0; y < y0 + 3 && y < size; y++) for (let x = x0; x < x0 + 7 && x < size; x++) {
            if (x < 0) continue;
            const r = hash2(x, y, seed + row);
            px(ctx, x, y, r < 0.15 ? p.dark : r > 0.85 ? p.light : p.base);
          }
        }
      }
    }

    if (id === 'water') {
      // Fully opaque texels: opacity is applied once by the blended material.
      fill(ctx, size, p.base);
      for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
        const r = hash2(x, y, seed + 8);
        if (r < 0.1) px(ctx, x, y, p.dark);
        else if (r > 0.9) px(ctx, x, y, p.light);
        if ((x + y + Math.floor(seed/10)) % 8 === 0 && r > 0.55) px(ctx, x, y, p.foam);
      }
    }

    if (id === 'snow') {
      for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
        const r = hash2(x, y, seed + 2);
        if (r < 0.1) px(ctx, x, y, p.blue);
        else if (r > 0.92) px(ctx, x, y, p.light);
      }
    }

    if (id === 'ice') {
      ctx.clearRect(0, 0, size, size);
      fill(ctx, size, p.base);
      for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
        const r = hash2(x, y, seed + 6);
        if (r < 0.05) px(ctx, x, y, p.light);
        else if (r > 0.9) px(ctx, x, y, shade(p.base, 0.08));
        if ((x - y) % 9 === 0) px(ctx, x, y, p.dark);
      }
    }

    if (id === 'clay' || id === 'mud') {
      for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
        const r = hash2(x, y, seed + 9);
        if (r < 0.08) px(ctx, x, y, p.mark || p.wet);
      }
    }

    if (id === 'thatch') {
      for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
        const r = hash2(x, y, seed + 3);
        if ((y % 3 === 0) && r < 0.5) px(ctx, x, y, p.straw);
        if (x % 4 === (y % 2)) px(ctx, x, y, shade(p.base, r < 0.5 ? -0.04 : 0.04));
      }
    }

    if (id === 'coal_ore' || id === 'iron_ore' || id === 'gold_ore' || id === 'diamond_ore') {
      // Stable 4px ore pockets read clearly at pixel scale and differ by color.
      const density = id === 'gold_ore' ? 0.48 : id === 'coal_ore' ? 0.4 : id === 'diamond_ore' ? 0.32 : 0.36;
      for (let cy = 0; cy < 4; cy++) for (let cx = 0; cx < 4; cx++) {
        if (hash2(cx, cy, seed + 17) >= density) continue;
        const ox = cx * 4 + 1, oy = cy * 4 + 1;
        for (let dy = -1; dy <= 2; dy++) for (let dx = -1; dx <= 2; dx++) {
          const x = ox + dx, y = oy + dy;
          if (x < 0 || y < 0 || x >= size || y >= size) continue;
          if (Math.abs(dx) + Math.abs(dy) > 2) continue;
          const r = hash2(x, y, seed + 23);
          px(ctx, x, y, r > 0.86 ? p.spark : r > 0.08 ? p.ore : p.dark);
        }
      }
    }

    if (id === 'deepstone') {
      // Layered bands plus short cracks distinguish the underground wall from
      // surface stone without changing the surface palette.
      fill(ctx, size, p.base);
      for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
        const r = hash2(x, y, seed + 31);
        if (y % 5 === 0) px(ctx, x, y, p.strata);
        else if (y % 5 === 1 && r < 0.65) px(ctx, x, y, p.dark);
        else if (r < 0.06) px(ctx, x, y, p.crack);
        else if (r > 0.9) px(ctx, x, y, p.light);
      }
      for (let cy = 2; cy < 14; cy += 5) {
        const cx = 3 + ((cy * 3 + seed) % 9);
        px(ctx, cx, cy, p.crack); px(ctx, cx + 1, cy, p.dark); px(ctx, cx + 1, cy + 1, p.crack);
      }
    }

    if (id === 'stone_bricks') {
      fill(ctx, size, p.mortar);
      for (let row = 0; row < 4; row++) {
        const y0 = row * 4;
        const offset = row % 2 === 0 ? 0 : 4;
        for (let col = -1; col < 3; col++) {
          const x0 = col * 8 + offset;
          for (let y = y0; y < y0 + 3 && y < size; y++) for (let x = x0; x < x0 + 7 && x < size; x++) {
            if (x < 0) continue;
            const r = hash2(x, y, seed + 37);
            px(ctx, x, y, r < 0.12 ? p.dark : r > 0.86 ? p.light : p.base);
          }
        }
      }
    }

    if (id === 'lava') {
      // Static pixel lava: bright pockets over a dark crust. Movement is not
      // simulated, but the face is no longer a flat orange noise tile.
      fill(ctx, size, p.base);
      for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
        const r = hash2(x, y, seed + 41);
        if (r < 0.16) px(ctx, x, y, p.crust);
        else if (r > 0.84) px(ctx, x, y, p.hot);
        else if (r > 0.68) px(ctx, x, y, p.light);
        else if (r < 0.34) px(ctx, x, y, p.dark);
      }
      if (face === 'top') for (let i = 1; i < size - 1; i++) {
        px(ctx, i, 4 + (i % 3), p.hot);
      }
    }

    if (id === 'torch') {
      ctx.clearRect(0, 0, size, size);
      for (let y = 6; y < size; y++) {
        px(ctx, 7, y, p.dark); px(ctx, 8, y, p.base);
        if (y % 3 === 0) px(ctx, 8, y, p.light);
      }
      const flame = face === 'top' ? [[6,5],[7,4],[8,4],[9,5],[6,6],[7,6],[8,6],[9,6]]
        : face === 'bottom' ? [[7,8],[8,8],[7,9],[8,9]]
        : [[7,1],[8,1],[6,2],[7,2],[8,2],[9,2],[6,3],[7,3],[8,3],[9,3],[7,4],[8,4],[7,5],[8,5]];
      for (const [x, y] of flame) px(ctx, x, y, p.flame);
      px(ctx, 7, 2, p.core); px(ctx, 8, 3, p.core);
      px(ctx, 6, 4, p.ember); px(ctx, 9, 4, p.ember);
    }

    if (id === 'ladder') {
      ctx.clearRect(0, 0, size, size);
      for (let y = 0; y < size; y++) {
        px(ctx, 3, y, y % 2 ? p.dark : p.base);
        px(ctx, 4, y, p.light);
        px(ctx, 11, y, y % 2 ? p.base : p.dark);
        px(ctx, 12, y, p.light);
      }
      for (const rung of [3, 7, 11, 14]) {
        for (let x = 4; x <= 11; x++) px(ctx, x, rung, p.rung);
        for (let x = 5; x <= 10; x++) px(ctx, x, rung + 1, p.dark);
      }
    }

    if (id === 'respawn_anchor') {
      fill(ctx, size, p.dark);
      for (let i = 0; i < size; i++) {
        px(ctx, i, 0, p.frame); px(ctx, i, size - 1, p.frame);
        px(ctx, 0, i, p.frame); px(ctx, size - 1, i, p.frame);
      }
      for (let y = 2; y <= 13; y++) for (let x = 2; x <= 13; x++) {
        const edge = x === 2 || x === 13 || y === 2 || y === 13;
        px(ctx, x, y, edge ? p.base : hash2(x, y, seed + 5) > 0.9 ? p.light : p.frame);
      }
      const core = face === 'top' ? 4 : 3;
      for (let dy = -core; dy <= core; dy++) for (let dx = -core; dx <= core; dx++) {
        if (Math.abs(dx) + Math.abs(dy) > core) continue;
        const x = 7 + dx, y = 7 + dy;
        px(ctx, x, y, Math.abs(dx) + Math.abs(dy) >= core ? p.light : p.core);
      }
      px(ctx, 3, 3, p.core); px(ctx, 12, 12, p.core);
    }

    if (id === 'apple') {
      fill(ctx, size, p.base);
      for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
        const r = hash2(x, y, seed + 11);
        if (x < 5 && y < 5 && r > 0.35) px(ctx, x, y, p.light);
        else if (r < 0.1) px(ctx, x, y, p.dark);
      }
      const stemY = face === 'bottom' ? size - 3 : 1;
      px(ctx, 8, stemY, p.stem); px(ctx, 8, stemY + 1, p.stem);
      px(ctx, 9, stemY, p.leaf); px(ctx, 10, stemY, p.leaf);
    }

    if (id === 'bread') {
      fill(ctx, size, p.crust);
      for (let y = 1; y < size - 1; y++) for (let x = 1; x < size - 1; x++) {
        const r = hash2(x, y, seed + 13);
        px(ctx, x, y, r < 0.14 ? p.dark : r > 0.78 ? p.light : p.base);
      }
      for (let i = 2; i < size - 2; i++) {
        const y = i + Math.floor(i / 4);
        if (y < size - 1) {
          px(ctx, i, y, p.crust); px(ctx, i + 1, y, p.crust);
          if (face === 'top') px(ctx, i, y + 1, p.dark);
        }
      }
    }

    if (id === 'sandstone') {
      fill(ctx, size, p.base);
      for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
        const r = hash2(x, y, seed + 7);
        if (y === 4 || y === 12) px(ctx, x, y, p.line);
        else if (r < 0.1) px(ctx, x, y, p.dark);
        else if (r > 0.9) px(ctx, x, y, p.light);
      }
    }

    if (id === 'gravel') {
      fill(ctx, size, p.base);
      for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
        const r = hash2(x, y, seed + 13);
        if (r < 0.22) px(ctx, x, y, p.dark);
        else if (r > 0.82) px(ctx, x, y, p.light);
        if (r > 0.35 && r < 0.38) px(ctx, x, y, p.pebble);
      }
    }

    if (id === 'moss') {
      fill(ctx, size, p.base);
      for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
        const r = hash2(x, y, seed + 17);
        if (r < 0.14) px(ctx, x, y, p.spot);
        else if (r > 0.86) px(ctx, x, y, p.light);
      }
    }

    if (id === 'pine_leaves') {
      ctx.clearRect(0, 0, size, size);
      for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
        const r = hash2(x, y, seed + 19);
        if (r < 0.14) { /* gap */ }
        else if (r < 0.30) px(ctx, x, y, p.dark);
        else if (r > 0.84) px(ctx, x, y, p.light);
        else px(ctx, x, y, p.base);
      }
    }

    if (id === 'cactus') {
      fill(ctx, size, p.base);
      for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
        const r = hash2(x, y, seed + 23);
        if (x % 4 === 0) px(ctx, x, y, p.rib);
        else if (r < 0.08) px(ctx, x, y, p.dark);
        else if (r > 0.92) px(ctx, x, y, p.light);
        if ((x % 4 === 2) && (y % 5 === 1) && face !== 'top' && face !== 'bottom') px(ctx, x, y, p.spine);
      }
      if (face === 'top' || face === 'bottom') {
        for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
          const dx=x-7.5, dy=y-7.5;
          if (Math.abs(dx*dx+dy*dy - 20) < 3) px(ctx, x, y, p.dark);
          if (Math.abs(dx) < 1.5 && Math.abs(dy) < 1.5) px(ctx, x, y, p.light);
        }
      }
    }

    if (id === 'permafrost') {
      fill(ctx, size, p.base);
      for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
        const r = hash2(x, y, seed + 29);
        if (r < 0.12) px(ctx, x, y, p.dark);
        else if (r > 0.88) px(ctx, x, y, p.light);
        if (face === 'top' && r > 0.75) px(ctx, x, y, p.ice);
        if ((x + y) % 7 === 0 && r < 0.25) px(ctx, x, y, p.ice);
      }
    }

    if (id === 'crystal') {
      ctx.clearRect(0, 0, size, size);
      for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
        const r = hash2(x, y, seed + 31);
        if (r < 0.28) { /* gap */ }
        else if (r < 0.45) px(ctx, x, y, p.dark);
        else if (r > 0.88) px(ctx, x, y, p.glow);
        else if (r > 0.75) px(ctx, x, y, p.light);
        else px(ctx, x, y, p.base);
      }
      // crystal shard highlights
      for (let i = 2; i < 14; i += 4) {
        px(ctx, i, i - 1 < 0 ? 0 : i - 1, p.glow);
        px(ctx, i + 1, i, p.light);
      }
    }

    if (id === 'glow_moss') {
      fill(ctx, size, p.base);
      for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
        const r = hash2(x, y, seed + 37);
        if (r < 0.10) px(ctx, x, y, p.dark);
        else if (r > 0.90) px(ctx, x, y, p.glow);
        else if (r > 0.78) px(ctx, x, y, p.light);
      }
      if (face === 'top') {
        for (let i = 0; i < 6; i++) {
          const gx = 2 + ((seed + i * 7) % 12);
          const gy = 2 + ((seed + i * 11) % 12);
          px(ctx, gx, gy, p.glow);
        }
      }
    }

    if (id === 'mushroom') {
      ctx.clearRect(0, 0, size, size);
      // stem
      for (let y = 8; y < 15; y++) { px(ctx, 7, y, p.stem); px(ctx, 8, y, p.stem); }
      // cap
      for (let y = 3; y <= 8; y++) for (let x = 3; x <= 12; x++) {
        const dx = Math.abs(x - 7.5), dy = Math.abs(y - 5.5);
        if (dx + dy * 1.2 <= 5.5) {
          const r = hash2(x, y, seed + 41);
          px(ctx, x, y, r > 0.85 ? p.spot : r < 0.2 ? p.dark : p.base);
        }
      }
      if (face === 'top') { px(ctx, 6, 5, p.spot); px(ctx, 9, 6, p.spot); }
    }

    if (id === 'loot_crate') {
      fill(ctx, size, p.base);
      for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
        const r = hash2(x, y, seed + 47);
        if (r < 0.12) px(ctx, x, y, p.dark);
        else if (r > 0.9) px(ctx, x, y, p.light);
        if (x === 0 || x === 15 || y === 0 || y === 15) px(ctx, x, y, p.dark);
      }
      for (let i = 1; i < 15; i++) { px(ctx, i, 4, p.band); px(ctx, i, 11, p.band); }
      px(ctx, 7, 7, p.mark); px(ctx, 8, 7, p.mark); px(ctx, 7, 8, p.mark); px(ctx, 8, 8, p.mark);
    }
  });
}

function canvasToTexture(canvas) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  // Keep Three.js's default flipY=true so a face's top UV still samples the
  // top of its 16x16 canvas row. The shader below compensates for the atlas
  // rows being stored side/top/bottom from the top of the canvas.
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function makeStudTexture() {
  // Legacy name kept for compatibility; no studs in pixel mode.
  const c = makePixelCanvas(2, (ctx) => { fill(ctx, 2, '#ffffff'); });
  return canvasToTexture(c);
}

const materialCache = new Map();

// One atlas texture per block: side/top/bottom occupy three stacked rows.
// A tiny vertex-shader patch picks the row from the face normal, so every
// block (and every chunk section) needs only one material/draw call instead
// of three. That matters more than mesh count under software rendering.
const FACE_SIZE = 16;
const FACE_ROWS = ['side', 'top', 'bottom'];

function makeFaceAtlas(id, seedBase) {
  const c = makePixelCanvas(FACE_SIZE, FACE_SIZE * FACE_ROWS.length, () => {});
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  FACE_ROWS.forEach((face, row) => {
    ctx.drawImage(drawFace(id, face, seedBase), 0, row * FACE_SIZE);
  });
  return c;
}

function atlasMaterial(map, def, fast) {
  const isBlend = def.blend === true;
  const isCutout = def.cutout === true;
  const Ctor = fast ? THREE.MeshBasicMaterial : THREE.MeshLambertMaterial;
  const mat = new Ctor({
    map,
    // Cutouts are opaque alpha-tested passes. Blended blocks (water and the
    // new pane-alpha glass) supply transparency once from either material
    // opacity or texture alpha, never both.
    transparent: isBlend,
    opacity: isBlend ? (def.opacity ?? 0.55) : 1,
    depthWrite: !isBlend,
    alphaTest: isCutout ? 0.35 : 0,
    side: def.transparent ? THREE.DoubleSide : THREE.FrontSide,
  });
  mat.onBeforeCompile = (shader) => {
    // Greedy quads carry UVs in block units (0..w / 0..h), so fract() must be
    // evaluated per fragment. Doing it in the vertex shader collapses every
    // quad corner to 0 and makes the whole face sample one texel row.
    // flipY=true maps GL v 0..1/3 to the canvas bottom row, 1/3..2/3 to the
    // middle (top) row and 2/3..1 to the canvas top (side) row.
    shader.vertexShader = `varying float vAtlasRow;\n${shader.vertexShader}`.replace(
      '#include <uv_vertex>',
      `#include <uv_vertex>
      vAtlasRow = normal.y > 0.5 ? 1.0 : (normal.y < -0.5 ? 0.0 : 2.0);`
    );
    // The fast path uses MeshBasicMaterial (no light loop). Apply a flat
    // side/top/bottom tone here, leaving the pixel texture itself untouched.
    const faceTone = fast
      ? `
        float faceTone = vAtlasRow > 1.5 ? 0.84 : vAtlasRow > 0.5 ? 1.0 : 0.62;
        diffuseColor.rgb *= faceTone;`
      : '';
    shader.fragmentShader = `varying float vAtlasRow;\n${shader.fragmentShader}`.replace(
      '#include <map_fragment>',
      `#ifdef USE_MAP
        vec2 atlasUv = vec2(fract(vMapUv.x), (fract(vMapUv.y) + vAtlasRow) / 3.0);
        vec4 sampledDiffuseColor = texture2D( map, atlasUv );
        #ifdef DECODE_VIDEO_TEXTURE
          sampledDiffuseColor = sRGBTransferEOTF( sampledDiffuseColor );
        #endif
        diffuseColor *= sampledDiffuseColor;
      #endif${faceTone}`
    );
  };
  return mat;
}

export function createMaterials(_studTex, blocks = BLOCKS, opts = {}) {
  // _studTex ignored in pixel mode
  const fast = !!opts.fast;
  const mats = new Map();
  for (const def of blocks) {
    const seedBase = [...def.id].reduce((a, ch) => a + ch.charCodeAt(0), 0);
    const tex = canvasToTexture(makeFaceAtlas(def.id, seedBase));
    mats.set(def.id, atlasMaterial(tex, def, fast));
  }
  return mats;
}

const swatchCache = new Map();
const swatchUrlCache = new Map();

// Pixel-art UI icons are the real generated 16x16 top-face canvas, not a flat
// colour or CSS gradient. The caller uses image-rendering:pixelated so every
// source texel stays crisp at any slot size.
export function blockSwatchUrl(id, blocks = BLOCKS) {
  const blockId = typeof id === 'string' ? id : id?.id;
  if (!blockId) return '';
  if (swatchUrlCache.has(blockId)) return swatchUrlCache.get(blockId);
  const def = blocks.find((b) => b.id === blockId);
  if (!def) return '';
  const seedBase = [...blockId].reduce((a, ch) => a + ch.charCodeAt(0), 0);
  const url = drawFace(blockId, 'top', seedBase).toDataURL('image/png');
  swatchUrlCache.set(blockId, url);
  return url;
}

// UI swatches come from the generated top-face pixels, not a second hardcoded
// palette, so hotbar/inventory previews always match the block as rendered.
export function blockSwatch(id, blocks = BLOCKS) {
  const blockId = typeof id === 'string' ? id : id?.id;
  if (!blockId) return '#888888';
  if (swatchCache.has(blockId)) return swatchCache.get(blockId);
  const def = blocks.find((b) => b.id === blockId);
  if (!def) return '#888888';
  const seedBase = [...blockId].reduce((a, ch) => a + ch.charCodeAt(0), 0);
  const canvas = drawFace(blockId, 'top', seedBase);
  const pixels = canvas.getContext('2d').getImageData(4, 4, 8, 8).data;
  let r = 0, g = 0, b = 0, count = 0;
  for (let i = 0; i < pixels.length; i += 4) {
    if (pixels[i + 3] < 128) continue;
    r += pixels[i]; g += pixels[i + 1]; b += pixels[i + 2]; count++;
  }
  const swatch = count
    ? '#' + [r, g, b].map((v) => Math.round(v / count).toString(16).padStart(2, '0')).join('')
    : (def.top || def.color || '#888888');
  swatchCache.set(blockId, swatch);
  return swatch;
}

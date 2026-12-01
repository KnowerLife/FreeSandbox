// Three original, generic buildings written as specs on top of ModelKit. Not real landmarks.
// Each returns { id, name, tier, plot, maxHeight, intent, parts: [{ name, kind, material, mesh }] }.
// kind: 'mass' (counts for silhouette and support), 'roof', 'detail' (must touch a mass, ignored by silhouette).
import { loft, box, gable, pyramid, cylinder, windowGrid, merge } from './kit.js';

export const PALETTE = {
  plaster: 0xf2e6cf, brick: 0xd9825b, roofRed: 0xc2533f, roofSlate: 0x5d6b7a, wood: 0x8a5a3b, glass: 0x7fb7c9,
  frame: 0x34404d, stone: 0xcfc6b4, gold: 0xe8b84a, awning: 0x3fa37a, white: 0xfafafa, concrete: 0xb9c0c7,
};

/** Tier 1: a corner bakery. One mass, a gable roof, a chimney, an awning, a door and four windows. */
export function bakery() {
  const W = 7, D = 6, H = 4.2;
  return {
    id: 'bakery', name: 'Corner bakery', tier: 1, plot: { w: 10, d: 10 }, maxHeight: 9,
    intent: { roof: 'gable', taper: 'none' },
    parts: [
      { name: 'body', kind: 'mass', material: 'plaster', mesh: box(W, H, D) },
      { name: 'roof', kind: 'roof', material: 'roofRed', mesh: gable(W + 0.6, D + 0.8, 2.6, [0, H, 0]) },
      { name: 'chimney', kind: 'detail', material: 'brick', mesh: box(0.7, 2.4, 0.7, [2, H + 0.6, -1.2]) },
      { name: 'awning', kind: 'detail', material: 'awning', mesh: gable(4.2, 1.4, 0.35, [-0.6, 2.5, D / 2 + 0.7]) },
      { name: 'door', kind: 'detail', material: 'wood', mesh: box(1.1, 2.1, 0.1, [2.2, 0, D / 2 + 0.05]) },
      { name: 'windows', kind: 'detail', material: 'glass', mesh: merge(windowGrid({ cx: -0.6, cz: 0, w: 4.6, d: D, y0: 0, y1: H }, '+z', 1, 2, { wh: 1.4, ww: 1.3, margin: 1.0 }), windowGrid({ cx: 0, cz: 0, w: W, d: D, y0: 0, y1: H }, '+x', 1, 2, { wh: 1.2, margin: 1.4 })) },
    ],
  };
}

/** Tier 2: a market hall with a clock tower. Podium, hall, tower, pyramid roof, clock faces. */
export function clockHall() {
  const PW = 9, PD = 7, PH = 1.0, HW = 8, HD = 6, HH = 4.5, TW = 2.6, TH = 7.5;
  const hallTop = PH + HH;
  return {
    id: 'clock-hall', name: 'Market hall with clock tower', tier: 2, plot: { w: 10, d: 10 }, maxHeight: 16,
    intent: { roof: 'pyramid', taper: 'none' },
    parts: [
      { name: 'podium', kind: 'mass', material: 'stone', mesh: box(PW, PH, PD) },
      { name: 'hall', kind: 'mass', material: 'brick', mesh: box(HW, HH, HD, [0, PH, 0]) },
      { name: 'hall-roof', kind: 'roof', material: 'roofSlate', mesh: gable(HW + 0.4, HD + 0.6, 2.2, [0, hallTop, 0], 'z') },
      { name: 'tower', kind: 'mass', material: 'stone', mesh: box(TW, TH, TW, [0, hallTop, 0]) },
      { name: 'tower-roof', kind: 'roof', material: 'roofSlate', mesh: pyramid(TW + 0.5, TW + 0.5, 2.4, [0, hallTop + TH, 0]) },
      { name: 'clock', kind: 'detail', material: 'white', mesh: merge(cylinder(0.85, 0.12, 12, [0, hallTop + TH - 1.6, TW / 2], 'z'), cylinder(0.85, 0.12, 12, [0, hallTop + TH - 1.6, -TW / 2 - 0.12], 'z')) },
      { name: 'arches', kind: 'detail', material: 'wood', mesh: windowGrid({ cx: 0, cz: 0, w: HW, d: HD, y0: PH, y1: PH + HH }, '+z', 1, 3, { ww: 1.4, wh: 2.6, margin: 1.2 }) },
      { name: 'windows', kind: 'detail', material: 'glass', mesh: merge(windowGrid({ cx: 0, cz: 0, w: HW, d: HD, y0: PH, y1: PH + HH }, '+x', 2, 3, { margin: 0.9 }), windowGrid({ cx: 0, cz: 0, w: HW, d: HD, y0: PH, y1: PH + HH }, '-x', 2, 3, { margin: 0.9 })) },
    ],
  };
}

/**
 * Tier 3: a harbour office tower. The slab narrows on the side elevation only (depth shrinks, width stays),
 * the roofline is level, two recessed feature bands, a podium and a mast. Front and side read differently.
 */
export function harborTower() {
  const PH = 3, W = 7, D0 = 6.5, D1 = 3.6, H = 24;
  const lv = (y, d) => [PH + y, W / 2, d / 2];
  const depthAt = (y) => (y < 12 ? D0 : D0 + ((D1 - D0) * (y - 12)) / (H - 12)); // straight to 12 m, then narrows
  const levels = [0, 6, 12, 15, 18, 21, 24].map((y) => lv(y, depthAt(y)));
  const band = (y) => loft([[0, W / 2 + 0.1, depthAt(y) / 2 + 0.1], [0.6, W / 2 + 0.1, depthAt(y + 0.6) / 2 + 0.1]], [0, PH + y, 0]);
  return {
    id: 'harbor-tower', name: 'Harbour office tower', tier: 3, plot: { w: 10, d: 10 }, maxHeight: 32,
    intent: { roof: 'level', taper: 'side', taperFrom: (PH + 12) / (PH + H) },
    parts: [
      { name: 'podium', kind: 'mass', material: 'stone', mesh: box(9, PH, 8.5) },
      { name: 'slab', kind: 'mass', material: 'glass', mesh: loft(levels) },
      { name: 'bands', kind: 'detail', material: 'frame', mesh: merge(band(12.2), band(18.5)) },
      { name: 'roof', kind: 'roof', material: 'concrete', mesh: box(W - 0.6, 0.5, D1 - 0.5, [0, PH + H, 0]) },
      { name: 'mast', kind: 'detail', material: 'frame', mesh: cylinder(0.12, 4, 6, [1.6, PH + H + 0.5, 0]) },
      // windows only on the straight lower part, grouped 4 across: readable at board size, no moire
      { name: 'windows', kind: 'detail', material: 'frame', mesh: merge(
        windowGrid({ cx: 0, cz: 0, w: W, d: D0, y0: PH, y1: PH + 12 }, '+z', 5, 4, { ww: 1.1, wh: 1.3, margin: 0.9, depth: 0.06 }),
        windowGrid({ cx: 0, cz: 0, w: W, d: D0, y0: PH, y1: PH + 12 }, '+x', 5, 3, { ww: 1.1, wh: 1.3, margin: 0.9, depth: 0.06 }),
        windowGrid({ cx: 0, cz: 0, w: W, d: D0, y0: PH, y1: PH + 12 }, '-x', 5, 3, { ww: 1.1, wh: 1.3, margin: 0.9, depth: 0.06 })) },
      { name: 'entrance', kind: 'detail', material: 'gold', mesh: box(3, 2.2, 0.6, [0, 0, 8.5 / 2 + 0.3]) },
    ],
  };
}

export const BUILDINGS = [bakery, clockHall, harborTower];

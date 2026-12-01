// GameSkill original (MIT). Parts spec for splitting a prop mesh by colour, and a linter for it.
// The opponent-colour formula matches blender/rig_prop.py so the lint predicts what the split will do.

export const BONES = ['root', 'slide', 'trigger', 'mag'];
export const RIG_KEYS = ['root_at', 'slide', 'trigger', 'mag', 'muzzle'];
// Names that point at real firearms, makers or games. Examples must stay fictional (DMCA / trademark).
export const BLOCKED_NAMES = /\b(glock|beretta|colt|sig ?sauer|smith ?& ?wesson|kalashnikov|ak-?47|ak-?74|m-?16|m-?4a1|ar-?15|mp-?5|uzi|desert eagle|remington|winchester|heckler|h&k|fn ?scar|p90|famas|steyr|walther|ruger|mossberg|call of duty|counter-?strike|valorant|battlefield|halo|fortnite|apex legends|overwatch|doom|destiny)\b/i;

const srgb = (c) => c.map((x) => x / 255);
/** Luminance plus two chroma axes; shading moves luminance more than chroma, so luminance is down-weighted. */
export function opponent([r, g, b]) { return [0.3 * r + 0.59 * g + 0.11 * b, r - g, (r + g) / 2 - b]; }
export function colourDistance(a, b) {
  const p = opponent(srgb(a)), q = opponent(srgb(b));
  return 0.35 * (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2;
}
export function chroma(c) { const [, a, b] = opponent(srgb(c)); return Math.hypot(a, b); }
/** Nearest part for an sRGB 0-255 colour, as the Blender labeller does it. */
export function nearestPart(spec, rgb) {
  let best = null, d = Infinity;
  for (const [k, p] of Object.entries(spec.parts)) { const e = colourDistance(rgb, p.color); if (e < d) { d = e; best = k; } }
  return best;
}

/** Colour pairs closer than this get mixed up on a shaded AI texture (tuned on the rivet-launcher spike). */
export const CONFUSABLE = 0.02;
/** Parts with less chroma than this are greys: fine as parts, useless for orientation. */
export const GREY = 0.12;

/**
 * Lint a parts spec. Returns { errors, warnings, confusable } (errors stop the pipeline).
 * mode 'ai' adds the checks that only matter when the split comes from baked colours.
 */
export function lintSpec(spec, { mode = 'ai' } = {}) {
  const errors = [], warnings = [], confusable = [];
  const parts = spec?.parts ?? {};
  const names = Object.keys(parts);
  if (!names.length) errors.push('no parts');
  if (!(spec?.length_m > 0.05 && spec.length_m < 2)) errors.push('length_m must be between 0.05 and 2 metres');
  if (spec?.fictional !== true) errors.push('set "fictional": true: the prop must be invented, not a real gun or another game\'s weapon');
  const text = JSON.stringify({ prop: spec?.prop, names }).replace(/_/g, ' ');   // m16_mag must still match
  const hit = text.match(BLOCKED_NAMES);
  if (hit) errors.push(`"${hit[0]}" names a real firearm, maker or game; rename the prop and parts`);
  for (const [k, p] of Object.entries(parts)) {
    if (!/^[a-z][a-z0-9_]*$/.test(k)) errors.push(`part name "${k}": use lower_snake_case`);
    if (!Array.isArray(p.color) || p.color.length !== 3 || p.color.some((x) => !Number.isInteger(x) || x < 0 || x > 255)) errors.push(`${k}: color must be [r, g, b] in 0-255`);
    if (!BONES.includes(p.bone)) errors.push(`${k}: bone must be one of ${BONES.join(', ')}`);
    if (mode === 'procedural' && !p.build) errors.push(`${k}: the procedural route needs a build primitive`);
  }
  const rig = spec?.rig ?? {};
  for (const r of RIG_KEYS) if (!names.includes(rig[r])) errors.push(`rig.${r} must name a part`);
  for (const [r, b] of [['slide', 'slide'], ['trigger', 'trigger'], ['mag', 'mag']]) if (parts[rig[r]] && parts[rig[r]].bone !== b) errors.push(`rig.${r} part "${rig[r]}" must use bone "${b}"`);
  const t = spec?.travel ?? {};
  if (!(t.slide_m > 0 && t.slide_m < 0.2)) errors.push('travel.slide_m must be between 0 and 0.2');
  if (!(t.trigger_deg > 0 && t.trigger_deg <= 45)) errors.push('travel.trigger_deg must be between 0 and 45');
  if (!(t.mag_drop_m > 0 && t.mag_drop_m < 0.5)) errors.push('travel.mag_drop_m must be between 0 and 0.5');
  if (mode === 'ai') {
    const o = spec?.orient ?? {};
    if (o.method !== undefined && !['pairs', 'pca'].includes(o.method)) errors.push('orient.method must be pairs or pca');
    for (const ax of ['forward', 'up']) {
      const pair = o[ax];
      if (!Array.isArray(pair) || pair.length !== 2 || !pair.every((p) => names.includes(p)) || pair[0] === pair[1]) { errors.push(`orient.${ax} must be two different part names`); continue; }
      for (const p of pair) if (chroma(parts[p].color) < GREY) warnings.push(`orient.${ax} uses "${p}", a grey; pick strongly coloured parts`);
    }
    const hints = spec?.hints ?? [];
    for (const h of hints) {
      if (!Array.isArray(h.among) || !h.among.includes(h.part) || !h.among.every((p) => names.includes(p))) errors.push(`hint for "${h.part}": among must list known parts including it`);
      if (!['front', 'back'].includes(h.rule)) errors.push(`hint for "${h.part}": rule must be front or back`);
      if (!(h.fraction > 0 && h.fraction < 1)) errors.push(`hint for "${h.part}": fraction must be between 0 and 1`);
    }
    for (let i = 0; i < names.length; i++) for (let j = i + 1; j < names.length; j++) {
      const d = colourDistance(parts[names[i]].color, parts[names[j]].color);
      if (d >= CONFUSABLE) continue;
      const pair = [names[i], names[j]]; confusable.push({ pair, distance: +d.toFixed(4) });
      if (!hints.some((h) => pair.every((p) => h.among?.includes(p)))) errors.push(`${pair.join(' and ')} have colours too close to split (${d.toFixed(4)} < ${CONFUSABLE}); add a spatial hint or recolour one`);
    }
  }
  return { errors, warnings, confusable };
}

/** The colour list to put in the image prompt so the generated texture can be split. */
export function promptColours(spec) {
  const hex = (c) => '#' + c.map((x) => x.toString(16).padStart(2, '0')).join('');
  return Object.entries(spec.parts).map(([k, p]) => `${k.replace(/_/g, ' ')} ${hex(p.color)}`).join(', ');
}

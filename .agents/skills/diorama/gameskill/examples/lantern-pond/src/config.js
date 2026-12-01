/** Lantern Pond scene constants (metres). The templates read POOL and the helpers. */
export const POOL = { waterY: 0.06, hx: 3.6, hz: 1.9, bottomY: -1.1 };
export const SCENE = { slab: { hx: 7.4, hz: 4.4, thick: 0.42 } };
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (t) => {
  const u = clamp(t, 0, 1);
  return u * u * (3 - 2 * u);
};
export function groundY() {
  return 0;
}

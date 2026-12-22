// Analytic shadows: project points from the lamp onto the wall z = 0 and take the outline.
import { solids, level, TOP } from './level1.js';

export function project(L, v) {
  const t = L[2] / (L[2] - v[2]);
  return [L[0] + t * (v[0] - L[0]), L[1] + t * (v[1] - L[1])];
}

/** Convex hull, counter-clockwise (monotone chain). */
export function hull(points) {
  const p = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = (pts) => {
    const h = [];
    for (const q of pts) {
      while (h.length > 1 && cross(h[h.length - 2], h[h.length - 1], q) <= 1e-9) h.pop();
      h.push(q);
    }
    h.pop();
    return h;
  };
  return [...half(p), ...half(p.reverse())];
}

export function shadowPolys(state) {
  const L = [0, TOP, state.lamp];
  return solids(state).map(({ id, pts }) => {
    const poly = hull(pts.map((v) => project(L, v)));
    const xs = poly.map((q) => q[0]);
    return { id, poly, x0: Math.min(...xs), x1: Math.max(...xs) };
  });
}

/** Vertical extent [min, max] of a convex polygon inside the slab a..b, or null. */
export function slab(s, a, b) {
  if (s.x1 <= a || s.x0 >= b) return null;
  let lo = Infinity, hi = -Infinity;
  const add = (y) => { if (y < lo) lo = y; if (y > hi) hi = y; };
  const { poly } = s;
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i], q = poly[(i + 1) % poly.length];
    if (p[0] >= a && p[0] <= b) add(p[1]);
    for (const x of [a, b]) {
      if ((p[0] < x) !== (q[0] < x)) add(p[1] + ((q[1] - p[1]) * (x - p[0])) / (q[0] - p[0]));
    }
  }
  return hi > lo ? [lo, hi] : null;
}

/** How much of the doorway's width the cat's shadow hides (0..1). */
export function doorCover(polys) {
  const { x, w } = level.door;
  let x0 = Infinity, x1 = -Infinity;
  for (const s of polys) if (s.id === 'cat') { x0 = Math.min(x0, s.x0); x1 = Math.max(x1, s.x1); }
  return Math.max(0, Math.min(x1, x + w / 2) - Math.max(x0, x - w / 2)) / w;
}
export const DOOR_BLOCKED = 0.16;

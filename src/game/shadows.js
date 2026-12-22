// Analytic shadows: project points from the lamp onto the wall z = 0 and take the outline.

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


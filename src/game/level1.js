// Level 1, "The Book Bridge". Units: wall is the plane z = 0, floor is y = 0.
// Cabinet and table tops sit exactly at lamp height, so their shadows stay level
// however far away the lamp is; only sideways size changes.
export const TOP = 4;

export const level = {
  number: 1,
  name: 'The Book Bridge',
  budget: 3,
  par: 2,            // moves for three stars
  parTime: 60,       // seconds for two stars when over par
  start: { lamp: 10, book: -1.2, cat: 4.3 },
  range: { lamp: [4.6, 10], book: [-1.6, 1.6], cat: [4.2, 4.7] },
  spawn: { x: -7.6, y: TOP },
  door: { x: 7.6, w: 0.9, h: 1.7, y: TOP },
  bounds: [-9.6, 9.6],
};

export const dims = {
  cabL: { x0: -9, x1: -4.35, y0: 0, y1: TOP, z0: 0.1, z1: 0.85 },
  cabR: { x0: 4.35, x1: 9, y0: 0, y1: TOP, z0: 0.1, z1: 0.85 },
  book: { hw: 1.1, y0: 3.8, y1: TOP, z0: 2.9, z1: 3.8 },
  cradle: { hw: 0.5, y0: 3.7, y1: 3.8, z0: 3.1, z1: 3.6 },
  pole: { r: 0.08, y0: 0, y1: 3.7, z: 3.35 },
  table: { x0: 3.9, x1: 5.3, y0: 3.84, y1: TOP, z0: 1.2, z1: 2.0 },
  catZ: 1.6,
  // Ellipsoids relative to (cat.x, TOP, catZ): centre xyz, radii xyz
  cat: {
    body: [0.05, 0.2, 0, 0.42, 0.21, 0.24],
    head: [-0.3, 0.35, 0.06, 0.17, 0.15, 0.16],
    tail: [0.42, 0.1, 0.08, 0.13, 0.1, 0.12],
    ears: [[-0.45, -0.31, -0.42], [-0.29, -0.15, -0.18]], // base x0, base x1, tip x
    earY: [0.42, 0.61],
  },
};

const box = (x0, x1, y0, y1, z0, z1) => {
  const pts = [];
  for (const x of [x0, x1]) for (const y of [y0, y1]) for (const z of [z0, z1]) pts.push([x, y, z]);
  return pts;
};
const boxOf = (b, x = 0) => ('hw' in b
  ? box(x - b.hw, x + b.hw, b.y0, b.y1, b.z0, b.z1)
  : box(b.x0, b.x1, b.y0, b.y1, b.z0, b.z1));
const cylinder = (x, z, r, y0, y1, n = 8) => {
  const pts = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    for (const y of [y0, y1]) pts.push([x + Math.cos(a) * r, y, z + Math.sin(a) * r]);
  }
  return pts;
};
const ellipsoid = (ox, oy, oz, [cx, cy, cz, rx, ry, rz], rings = 9, seg = 16) => {
  const pts = [];
  for (let j = 0; j <= rings; j++) {
    const v = (j / rings) * Math.PI;
    for (let i = 0; i < seg; i++) {
      const u = (i / seg) * Math.PI * 2;
      pts.push([ox + cx + rx * Math.sin(v) * Math.cos(u), oy + cy + ry * Math.cos(v), oz + cz + rz * Math.sin(v) * Math.sin(u)]);
    }
  }
  return pts;
};

/** Every convex shadow-casting part, as world-space points, for a given arrangement. */
export function solids({ book, cat }) {
  const d = dims, c = d.cat;
  const list = [
    { id: 'cabL', pts: boxOf(d.cabL) },
    { id: 'cabR', pts: boxOf(d.cabR) },
    { id: 'table', pts: boxOf(d.table) },
    { id: 'book', pts: boxOf(d.book, book) },
    { id: 'cradle', pts: boxOf(d.cradle, book) },
    { id: 'pole', pts: cylinder(book, d.pole.z, d.pole.r, d.pole.y0, d.pole.y1) },
    { id: 'cat', pts: ellipsoid(cat, TOP, d.catZ, c.body) },
    { id: 'cat', pts: ellipsoid(cat, TOP, d.catZ, c.head) },
    { id: 'cat', pts: ellipsoid(cat, TOP, d.catZ, c.tail) },
  ];
  for (const [x0, x1, tip] of c.ears) {
    list.push({ id: 'cat', pts: [[cat + x0, TOP + c.earY[0], d.catZ], [cat + x1, TOP + c.earY[0], d.catZ], [cat + tip, TOP + c.earY[1], d.catZ]] });
  }
  return list;
}

export function stars(moves, seconds) {
  if (moves <= level.par) return 3;
  return seconds <= level.parTime ? 2 : 1;
}

// The rules of the wall: shadows cast by a level's solids, and how Wisp rides them.
// Pure logic, shared by the game, the level check and the design search.
import { column, hull, project, slab } from './shadows.js';
import { TUNE } from './physics.js';
import shapes from './shapes.js';

const box = ([x0, x1, y0, y1, z0, z1]) => {
  const p = [];
  for (const x of [x0, x1]) for (const y of [y0, y1]) for (const z of [z0, z1]) p.push([x, y, z]);
  return p;
};
/** A model's convex pieces, stretched to size [w, h, d] and stood at [x, y, z]. */
const fitted = ({ model, size, at }) => {
  const { size: s, parts } = shapes[model], k = size.map((v, i) => v / s[i]);
  return parts.map((pts) => pts.map((p) => p.map((v, i) => v * k[i] + at[i])));
};
/** An unseen block behind a prop's mouldings, so their slivers are neither footholds nor traps. fill = [width, height] shares. */
const filler = ({ size: [w, h, d], at: [x, y, z], fill: [fw, fh] }) => Object.assign(box([x - (w * fw) / 2, x + (w * fw) / 2, y, y + h * fh, z - d / 2, z + d / 2]), { unseen: true });
const pieces = (s) => (s.pieces ??= [...(s.boxes ?? []).map(box), ...(s.props ?? []).flatMap((p) => (p.fill ? [...fitted(p), filler(p)] : fitted(p)))]);

/** One solid's shadow parts. s = { id, move?: 'x'|'z', props?: [{ model, size, at, fill? }], boxes?: [[x0,x1,y0,y1,z0,z1]] }, d = its slide. */
export function castSolid(s, lamp, d = 0) {
  const dx = s.move === 'x' ? d : 0, dz = s.move === 'z' ? d : 0;
  return pieces(s).map((pts) => {
    const poly = hull(pts.map((p) => project(lamp, [p[0] + dx, p[1], p[2] + dz])));
    let x0 = Infinity, x1 = -Infinity;
    for (const p of poly) { if (p[0] < x0) x0 = p[0]; if (p[0] > x1) x1 = p[0]; }
    return { id: s.id, poly, x0, x1, unseen: pts.unseen };
  });
}
/** state = { lx, ly, [id]: slide } */
export function cast(level, state) {
  const L = [state.lx, state.ly, level.lampZ];
  return level.solids.flatMap((s) => castSolid(s, L, state[s.id] ?? 0));
}

const roof = (x) => 12.7 - Math.abs(x) * (5.4 / 11);
const span = (polys, id) => {
  let a = Infinity, b = -Infinity;
  for (const s of polys) if (s.id === id) { if (s.x0 < a) a = s.x0; if (s.x1 > b) b = s.x1; }
  return [a, b];
};
const under = (polys, x) => column(polys, x - TUNE.w / 2, x + TUNE.w / 2);

/** What is Wisp standing on? Returns { x, y, id, u }: u is his place along that shadow, 0..1. */
export function hold(polys, x, y) {
  let best = null, bt = -Infinity;
  for (const r of under(polys, x)) if (Math.abs(r[1] - y) < 0.09 && r[1] > bt + 1e-3) { bt = r[1]; best = r[2]; }
  if (!best) return null;
  const [a, b] = span(polys, best);
  return { x, y: bt, id: best, u: (x - a) / (b - a) };
}

const LIFT = 0.16, REACH = 0.4;
/** Wisp carried along after shadows moved a little. Returns the new grip, or null if he would be squashed. */
export function ride(level, polys, w) {
  const [a, b] = span(polys, w.id);
  let g = { ...w, x: a + w.u * (b - a) };
  const col = under(polys, g.x);
  // The part of his shadow nearest to where he stood, so he can ride a table's top or the shelf below it
  let y = -Infinity;
  for (const r of col) if (r[2] === g.id && r[1] < w.y + REACH && r[1] > y) y = r[1];
  if (y < w.y - REACH) return null;
  g.y = y;
  for (let pass = 0; pass < 2; pass++) {
    let up = null;
    for (const r of col) {
      if (r[1] <= g.y + 1e-3 || r[0] >= g.y + TUNE.h) continue;
      if (r[1] - g.y > LIFT) return null;               // a side sweeping into him, or no head room
      if (!up || r[1] > up.y) up = { y: r[1], id: r[2] }; // a top rising under his feet picks him up
    }
    if (!up) break;
    const [c, d] = span(polys, up.id);
    g = { x: g.x, y: up.y, id: up.id, u: (g.x - c) / (d - c) };
  }
  if (g.x < level.bounds[0] || g.x > level.bounds[1] || g.y < 0.05 || g.y + TUNE.h > roof(g.x)) return null;
  return g;
}

export const RIDE_STEP = 0.06; // how far a control may move between ride() calls
export const touches = (p, x, y) => Math.abs(p.x - x) < 0.5 && p.y > y - 0.35 && p.y < y + TUNE.h + 0.35;
export const atDoor = (d, x, y) => Math.abs(x - d.x) < 0.24 && Math.abs(y - d.y) < 0.3;
/** Fraction of the doorway hidden behind any shadow that rises above its sill. */
export function doorHidden(level, polys) {
  const d = level.door; let hid = 0;
  for (let i = 0; i < 5; i++) {
    const x = d.x - d.w / 2 + (d.w * (i + 0.5)) / 5;
    if (polys.some((s) => { const r = slab(s, x - 0.02, x + 0.02); return r && r[1] > d.y + 0.35 && r[0] < d.y + d.h - 0.3; })) hid++;
  }
  return hid / 5;
}

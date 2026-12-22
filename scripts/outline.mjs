// Turns a 3D model into a few convex pieces whose shadows match the model's real outline.
//   node scripts/outline.mjs public/models/*.glb   → src/game/shapes.js
// Each model is cut into thin horizontal bands; every separate lump in a band becomes a convex piece,
// and pieces that continue straight on from each other are merged again.
import fs from 'node:fs';
import path from 'node:path';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import { hull, project } from '../src/game/shadows.js';

await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
const DIRS = [];
for (let i = 0; i < 90; i++) { const y = 1 - (2 * i + 1) / 90, r = Math.sqrt(1 - y * y), a = i * 2.39996; DIRS.push([r * Math.cos(a), y, r * Math.sin(a)]); }
for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) DIRS.push([x, y, z], [x, y * 0.05, z], [x * 0.05, y, z * 0.05], [x, y * 0.02, 0], [0, y * 0.02, z]);

async function triangles(file) {
  const doc = await io.read(file), out = [];
  for (const node of doc.getRoot().listNodes()) {
    if (!node.getMesh()) continue;
    const m = node.getWorldMatrix();
    for (const p of node.getMesh().listPrimitives()) {
      const pos = p.getAttribute('POSITION'), idx = p.getIndices(), v = [];
      for (let i = 0; i < pos.getCount(); i++) {
        const [x, y, z] = pos.getElement(i, []);
        v.push([m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]]);
      }
      for (let i = 0; i < idx.getCount(); i += 3) out.push([v[idx.getScalar(i)], v[idx.getScalar(i + 1)], v[idx.getScalar(i + 2)]]);
    }
  }
  return out;
}
const clip = (poly, y, keepAbove) => {
  const out = [], inside = (p) => (keepAbove ? p[1] >= y : p[1] <= y);
  poly.forEach((p, i) => {
    const q = poly[(i + 1) % poly.length];
    if (inside(p)) out.push(p);
    if (inside(p) !== inside(q)) { const t = (y - p[1]) / (q[1] - p[1]); out.push([p[0] + t * (q[0] - p[0]), y, p[2] + t * (q[2] - p[2])]); }
  });
  return out;
};
const extremes = (pts) => { // the few points that matter for the convex hull
  const keep = new Map();
  for (const d of DIRS) {
    let b = null, bv = -Infinity;
    for (const p of pts) { const v = p[0] * d[0] + p[1] * d[1] + p[2] * d[2]; if (v > bv) { bv = v; b = p; } }
    keep.set(b.map((c) => c.toFixed(3)).join(), b);
  }
  return [...keep.values()];
};
const area = (p) => { let a = 0; p.forEach((q, i) => { const r = p[(i + 1) % p.length]; a += q[0] * r[1] - r[0] * q[1]; }); return a / 2; };
const face = (pts, k) => area(hull(pts.map((p) => [p[k], p[1]])));

function lumps(polys, cell) { // connected groups of triangles, seen from above
  const owner = new Map(), root = polys.map((_, i) => i);
  const find = (i) => { while (root[i] !== i) i = root[i] = root[root[i]]; return i; };
  polys.forEach((poly, i) => {
    const xs = poly.map((p) => p[0]), zs = poly.map((p) => p[2]), h = hull(poly.map((p) => [p[0], p[2]]));
    for (let a = Math.floor(Math.min(...xs) / cell); a <= Math.floor(Math.max(...xs) / cell); a++) for (let b = Math.floor(Math.min(...zs) / cell); b <= Math.floor(Math.max(...zs) / cell); b++) {
      const c = [(a + 0.5) * cell, (b + 0.5) * cell]; // skip cells a big triangle does not reach
      if (h.length > 2 && h.some((p, j) => { const q = h[(j + 1) % h.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; return ((q[0] - p[0]) * (c[1] - p[1]) - (q[1] - p[1]) * (c[0] - p[0])) / l < -cell * 0.71; })) continue;
      const k = a * 65536 + b;
      if (owner.has(k)) root[find(i)] = find(owner.get(k)); else owner.set(k, i);
    }
  });
  const g = new Map();
  polys.forEach((p, i) => { const r = find(i); if (!g.has(r)) g.set(r, []); g.get(r).push(...p); });
  return [...g.values()];
}

function outline(tris, bands) {
  const all = tris.flat(), [y0, y1] = [Math.min(...[all.reduce((m, p) => Math.min(m, p[1]), Infinity)]), all.reduce((m, p) => Math.max(m, p[1]), -Infinity)];
  const H = y1 - y0, W = all.reduce((m, p) => Math.max(m, Math.abs(p[0]), Math.abs(p[2])), 0), slack = H * W * 0.0011;
  const done = []; let open = [];
  for (let i = 0; i < bands; i++) {
    const lo = y0 + (H * i) / bands, hi = y0 + (H * (i + 1)) / bands, cut = [];
    for (const t of tris) {
      if (Math.max(t[0][1], t[1][1], t[2][1]) < lo || Math.min(t[0][1], t[1][1], t[2][1]) > hi) continue;
      const p = clip(clip(t, lo, true), hi, false);
      if (p.length > 2) cut.push(p);
    }
    const next = lumps(cut, W / 45).map(extremes).filter((p) => Math.max(face(p, 0), face(p, 2)) > slack * 0.25);
    const free = new Set(open);
    open = next.map((p) => {
      let best = null, cost = slack;
      for (const o of free) {
        const j = [...o.pts, ...p], c = Math.max(...[0, 2].map((k) => face(j, k) - face(o.pts, k) - face(p, k)));
        if (c < cost) { cost = c; best = o; }
      }
      if (!best) return { pts: p, slack: 0 };
      free.delete(best); return { pts: extremes([...best.pts, ...p]) };
    });
    done.push(...free);
  }
  return [...done, ...open].map((o) => o.pts);
}

const inside = (h, x, y) => h.every((p, i) => { const q = h[(i + 1) % h.length]; return (q[0] - p[0]) * (y - p[1]) - (q[1] - p[1]) * (x - p[0]) >= 0; });
/** Overlap between the model's true shadow and the pieces' shadow, 0..1. */
function match(tris, pieces, L) {
  const n = 220, f = (poly) => poly.map((v) => project(L, v)), T = tris.map(f), all = T.flat();
  const [a, b, c, d] = [0, 1].flatMap((k) => [all.reduce((m, p) => Math.min(m, p[k]), Infinity), all.reduce((m, p) => Math.max(m, p[k]), -Infinity)]);
  const s = Math.max(b - a, d - c) / n, paint = (sets) => {
    const g = new Uint8Array(n * n + n);
    for (const p of sets) {
      if (p.length < 3) continue;
      const q = [0, 1].flatMap((k) => [Math.min(...p.map((v) => v[k])), Math.max(...p.map((v) => v[k]))]);
      for (let i = Math.max(0, Math.floor((q[0] - a) / s)); i <= (q[1] - a) / s && i < n; i++) for (let j = Math.max(0, Math.floor((q[2] - c) / s)); j <= (q[3] - c) / s && j < n; j++) if (inside(p, a + (i + 0.5) * s, c + (j + 0.5) * s)) g[i * n + j] = 1;
    }
    return g;
  };
  const A = paint(T.map(hull)), B = paint(pieces.map((p) => hull(f(p))));
  let and = 0, or = 0; for (let i = 0; i < A.length; i++) { and += A[i] & B[i]; or += A[i] | B[i]; }
  return and / or;
}

const out = {};
for (const file of process.argv.slice(2)) {
  const name = path.basename(file, '.glb');
  const tris = await triangles(file), pts = tris.flat();
  const lim = [0, 1, 2].map((k) => [pts.reduce((m, p) => Math.min(m, p[k]), Infinity), pts.reduce((m, p) => Math.max(m, p[k]), -Infinity)]);
  // Centre on the floor: x and z about the middle, y from the base
  const off = [(lim[0][0] + lim[0][1]) / 2, lim[1][0], (lim[2][0] + lim[2][1]) / 2], seen = new Set();
  for (const p of pts) if (!seen.has(p)) { seen.add(p); for (let k = 0; k < 3; k++) p[k] -= off[k]; }
  const parts = outline(tris, 48), H = lim[1][1] - lim[1][0];
  const fit = [[0.2, 0.5], [2, 1.4], [-2, 0.2]].map(([x, y]) => match(tris, parts.map((p) => p), [x * H, y * H, 4 * H]));
  out[name] = { size: lim.map(([a, b]) => +(b - a).toFixed(4)), offset: off.map((v) => +v.toFixed(4)), parts: parts.map((p) => p.map((q) => q.map((v) => +v.toFixed(4)))) };
  console.log(name, 'pieces', parts.length, 'points', parts.flat().length, 'match', fit.map((v) => v.toFixed(3)).join(' '));
}
const dest = new URL('../src/game/shapes.js', import.meta.url);
const old = fs.existsSync(dest) ? (await import(dest)).default : {};
fs.writeFileSync(dest, `// Made by scripts/outline.mjs. Do not edit by hand.\nexport default ${JSON.stringify({ ...old, ...out })};\n`);

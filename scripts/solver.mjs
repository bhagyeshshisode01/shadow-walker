// Breadth-first solver over whole playthroughs: rearrange, walk, rearrange, walk...
// Uses the game's own movement code; only the shadow lookups are cached on a fine grid for speed.
import { castSolid, touches, atDoor } from '../src/game/world.js';
import { fuse, slab } from '../src/game/shadows.js';
import { Body, TUNE } from '../src/game/physics.js';

const lin = (a, b, n) => Array.from({ length: n }, (_, i) => a + ((b - a) * i) / Math.max(1, n - 1));
const Q = 0.05, N = Math.round(20 / Q) + 1, HW = TUNE.w / 2;
const roof = (x) => 12.7 - Math.abs(x) * (5.4 / 11);

class FastBody extends Body {
  constructor(level) { super([], { x: 0, y: 0 }, level.bounds); }
  tops(x) { return this.world.col(Math.round((x + 10) / Q)); }
  wallAhead(x, dir) {
    let top = -Infinity;
    for (const r of this.tops(x + dir * 0.3)) if (r[0] < this.y + TUNE.h && r[1] > top) top = r[1];
    return top;
  }
}

/** Shadows for every arrangement, computed once per solid and sampled in columns as wide as Wisp. */
function worlds(level) {
  const solids = new Map(), all = new Map();
  const solid = (s, si, lx, ly, d) => {
    const key = ((Math.round((lx + 10) * 200) * 4096 + Math.round((ly + 1) * 200)) * 4096 + Math.round((d + 10) * 200)) * 8 + si;
    let c = solids.get(key);
    if (!c) {
      const polys = castSolid(s, [lx, ly, level.lampZ], d);
      solids.set(key, (c = { polys, x0: Math.min(...polys.map((p) => p.x0)), x1: Math.max(...polys.map((p) => p.x1)), cols: new Array(N) }));
    }
    return c;
  };
  const colOf = (c, si, i) => {
    let v = c.cols[i];
    if (v === undefined) {
      v = [];
      const x = i * Q - 10;
      if (x + HW > c.x0 && x - HW < c.x1) for (const p of c.polys) { const r = slab(p, x - HW, x + HW); if (r) { r.push(si); v.push(r); } }
      v = fuse(v);
      c.cols[i] = v;
    }
    return v;
  };
  return (st) => {
    let key = Math.round((st.lx + 10) * 200) * 4096 + Math.round((st.ly + 1) * 200);
    for (const s of level.solids) if (s.move) key = key * 1024 + Math.round((st[s.id] + 10) * 40);
    let w = all.get(key);
    if (!w) {
      const cs = level.solids.map((s, i) => solid(s, i, st.lx, st.ly, st[s.id] ?? 0)), cols = new Array(N);
      all.set(key, (w = { cs, col(i) {
        i = i < 0 ? 0 : i >= N ? N - 1 : i;
        let c = cols[i];
        if (!c) { c = []; for (let k = 0; k < cs.length; k++) for (const r of colOf(cs[k], k, i)) c.push(r); cols[i] = c; }
        return c;
      } }));
    }
    return w;
  };
}

function hold(w, x, y) {
  let top = -Infinity, id = -1;
  for (const r of w.col(Math.round((x + 10) / Q))) if (Math.abs(r[1] - y) < 0.12 && r[1] > top + 1e-3) { top = r[1]; id = r[2]; }
  return id < 0 ? null : { x, y: top, id, u: (x - w.cs[id].x0) / (w.cs[id].x1 - w.cs[id].x0) };
}
function ride(level, w, g, lift) { // same rules as world.js
  const c = w.cs[g.id], x = c.x0 + g.u * (c.x1 - c.x0);
  if (x < level.bounds[0] || x > level.bounds[1]) return null;
  const col = w.col(Math.round((x + 10) / Q));
  let y = -Infinity, id = g.id;
  for (const r of col) if (r[2] === id && r[1] < g.y + 0.55 && r[1] > y) y = r[1];
  if (y < g.y - 0.55) return null;
  for (let pass = 0; pass < 2; pass++) {
    let up = -Infinity, ui = -1;
    for (const r of col) {
      if (r[1] <= y + 1e-3 || r[0] >= y + TUNE.h) continue;
      if (r[1] - y > lift) return null;
      if (r[1] > up) { up = r[1]; ui = r[2]; }
    }
    if (ui < 0) break;
    y = up; id = ui;
  }
  if (y < 0.05 || y + TUNE.h > roof(x)) return null;
  const s = w.cs[id];
  return { x, y, id, u: (x - s.x0) / (s.x1 - s.x0) };
}

/**
 * Fewest walks from start to exit. Options: grid (samples per control), deadline (ms clock), maxWalks,
 * step/lift (how finely rides are simulated), standing (also try jumps from standstill),
 * fine (how close two spots must be to count as the same: smaller finds more routes).
 */
export function solveLevel(level, { grid = level.grid, deadline = Infinity, maxWalks = 12, step = 0.16, lift = 0.22, standing = false, fine = 0.25 } = {}) {
  const axes = Object.keys(level.range).map((k) => ({ k, v: lin(...level.range[k], grid[k]) }));
  const world = worlds(level), at = new Map(), b = new FastBody(level);
  const stateOf = (c) => { const o = {}; axes.forEach((a, i) => { o[a.k] = a.v[c[i]]; }); return o; };
  const cid = (c) => c.reduce((n, v) => n * 16 + v, 0);
  const worldAt = (c) => { const k = cid(c); let w = at.get(k); if (!w) at.set(k, (w = world(stateOf(c)))); return w; };
  const near = (a, x) => a.v.reduce((q, v, i) => (Math.abs(v - x) < Math.abs(a.v[q] - x) ? i : q), 0);
  const key = (n, r) => ((cid(n.c) * 256 + Math.round((n.x + 10) / r)) * 128 + Math.round(n.y / (r < 0.2 ? 0.1 : 0.2))) * 8 + n.key;
  const hidden = (w) => {
    if (w.hid === undefined) {
      const d = level.door; let h = 0;
      for (const o of [-0.35, 0, 0.35]) if (w.col(Math.round((d.x + o + 10) / Q)).some((r) => r[1] > d.y + 0.35 && r[0] < d.y + d.h - 0.3)) h++;
      w.hid = h > 0;
    }
    return w.hid;
  };
  const every = (1 << level.keys.length) - 1; // keys held, as bits
  const grab = (got, x, y) => { level.keys.forEach((k, i) => { if (!(got & (1 << i)) && touches(k, x, y)) got |= 1 << i; }); return got; };
  const moves = [[1, 0, 1], [-1, 0, 1], [1, 1, 1], [-1, 1, 1]];
  if (standing) moves.push([1, 1, 0], [-1, 1, 0]);
  const seen3 = new Set(), seen2 = new Set();
  let layer = [{ c: axes.map((a) => near(a, level.start[a.k])), x: level.spawn.x, y: level.spawn.y, key: 0, prev: null, how: 'start' }];
  let expanded = 0;
  for (let walks = 1; walks <= maxWalks; walks++) {
    const q = layer, reached = [];
    for (let h = 0; h < q.length; h++) { // first in, first out: shortest routes
      const n = q[h], k = key(n, fine);
      if (seen2.has(k)) continue;
      seen2.add(k); reached.push(n);
      if ((++expanded & 127) === 0 && performance.now() > deadline) return { timeout: true, walks, expanded };
      const w = worldAt(n.c);
      b.world = w;
      if (n.key === every && atDoor(level.door, n.x, n.y) && !hidden(w)) return { walks, end: n, expanded };
      for (const [dir, jump, v0] of moves) {
        b.x = n.x; b.y = n.y; b.vx = dir * TUNE.run * v0; b.vy = 0; b.grounded = true; b.air = 0; b.want = 0; b.dead = false;
        let got = n.key;
        for (let i = 0; i < 50; i++) {
          b.update(dir, jump && i === 0, 1 / 60);
          got = grab(got, b.x, b.y);
          if (b.dead || (b.grounded && i >= 2)) break;
        }
        if (!b.dead && b.grounded && (Math.abs(b.x - n.x) > 0.02 || got !== n.key)) q.push({ c: n.c, x: b.x, y: b.y, key: got, prev: n, how: 'w', act: [dir, jump] });
      }
    }
    const next = [], r = [];
    for (const n of reached) { const g = hold(worldAt(n.c), n.x, n.y); if (g) r.push({ c: n.c, x: n.x, y: n.y, key: n.key, g, prev: n, how: '3' }); }
    for (let h = 0; h < r.length; h++) {
      const n = r[h], k = key(n, 0.35) * 8 + n.g.id;
      if (seen3.has(k)) continue;
      seen3.add(k);
      if ((++expanded & 127) === 0 && performance.now() > deadline) return { timeout: true, walks, expanded };
      if (!seen2.has(key(n, fine))) next.push({ c: n.c, x: n.x, y: n.y, key: n.key, prev: n, how: '2' });
      for (let i = 0; i < axes.length; i++) for (const d of [-1, 1]) {
        const a = axes[i], j = n.c[i] + d;
        if (j < 0 || j >= a.v.length) continue;
        const from = a.v[n.c[i]], to = a.v[j], m = Math.max(1, Math.ceil(Math.abs(to - from) / step));
        const st = stateOf(n.c); let g = n.g, got = n.key;
        for (let s = 1; s <= m && g; s++) {
          st[a.k] = from + ((to - from) * s) / m;
          g = ride(level, world(st), g, lift);
          if (g) got = grab(got, g.x, g.y);
        }
        if (!g) continue;
        const c = n.c.slice(); c[i] = j;
        r.push({ c, g, x: g.x, y: g.y, key: got, prev: n, how: '3' });
      }
    }
    if (!next.length) return { walks: Infinity, expanded };
    layer = next;
  }
  return { walks: Infinity, expanded };
}

/** Fewest walks over several slightly different players. One run can overlook a shortcut; four rarely do. */
export function fewest(level, opts = {}) {
  const keep = { run: TUNE.run, jump: TUNE.jump }; let min = Infinity;
  for (const [run, jump, fine, standing] of [[4.6, 8.55, 0.25, false], [5, 8.9, 0.16, true], [4.8, 8.9, 0.21, false], [5, 8.7, 0.12, false]]) {
    Object.assign(TUNE, { run, jump });
    const r = solveLevel(level, { fine, standing, maxWalks: Math.min(min - 1, 12), ...opts });
    if (r.end) min = Math.min(min, r.walks);
    if (r.timeout) { Object.assign(TUNE, keep); return { min, timeout: true }; }
    if (min <= (opts.stopAt ?? 0)) break;
  }
  Object.assign(TUNE, keep);
  return { min };
}

/** Human-readable summary of a solution. */
export function story(level, end) {
  const path = []; for (let n = end; n; n = n.prev) path.push(n);
  path.reverse();
  const names = Object.keys(level.range), out = []; let last = null;
  const f = (n) => ({ at: [+n.x.toFixed(1), +n.y.toFixed(1)], key: n.key, room: Object.fromEntries(names.map((k, i) => { const [a, b] = level.range[k]; return [k, +(a + ((b - a) * n.c[i]) / (level.grid[k] - 1)).toFixed(2)]; })) });
  path.forEach((n, i) => { const mode = n.how === '3' ? 'arrange' : 'walk'; if (last && (mode !== last || i === path.length - 1)) out.push({ [last]: f(path[i === path.length - 1 ? i : i - 1]) }); last = mode; });
  return out;
}

/** The solution as inputs: drags in order, then runs and jumps with where to take them. */
export function script(level, end) {
  const path = []; for (let n = end; n; n = n.prev) path.push(n);
  path.reverse();
  const names = Object.keys(level.range), val = (n, i) => { const [a, b] = level.range[names[i]]; return level.grid[names[i]] > 1 ? a + ((b - a) * n.c[i]) / (level.grid[names[i]] - 1) : a; };
  const out = []; let cur = null;
  path.forEach((n, j) => {
    const p = path[j - 1]; if (!p) return;
    if (n.how === '3') {
      if (cur?.kind !== 'arrange') out.push((cur = { kind: 'arrange', drags: [] }));
      const i = n.c.findIndex((v, q) => v !== p.c[q]);
      if (i < 0) return;
      const last = cur.drags.at(-1);
      if (last && last[0] === names[i]) last[1] = val(n, i); else cur.drags.push([names[i], val(n, i)]);
    } else if (n.how === 'w') {
      if (cur?.kind !== 'walk') out.push((cur = { kind: 'walk', steps: [] }));
      const [dir, jump] = n.act, last = cur.steps.at(-1);
      if (jump) cur.steps.push({ jump: dir, from: +p.x.toFixed(2), to: +n.x.toFixed(2) });
      else if (last && last.run === dir) last.to = +n.x.toFixed(2); else cur.steps.push({ run: dir, to: +n.x.toFixed(2) });
    }
  });
  return out;
}

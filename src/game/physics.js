// Wisp's movement on the wall. Pure logic, shared by the game and scripts/check-level.mjs.
import { slab } from './shadows.js';

export const TUNE = {
  w: 0.36, h: 0.95,
  run: 4.4, accel: 44, airAccel: 34,
  gravity: 41, jump: 8.6,      // ~0.9 high, ~0.42 s in the air
  grace: 0.46,                 // seconds Wisp survives without touching shadow
  coyote: 0.06, buffer: 0.11,
  step: 0.34, ledge: 0.16,
};
export const STEP = 1 / 120;

export class Body {
  constructor(polys, spawn, bounds) {
    this.polys = polys; this.bounds = bounds;
    this.spawn = spawn;
    this.reset();
  }

  reset() {
    Object.assign(this, { x: this.spawn.x, y: this.spawn.y, vx: 0, vy: 0, grounded: true, air: 0, want: 0, facing: 1, dead: false, jumped: false, landed: 0 });
  }

  tops(x) {
    const out = [];
    for (const s of this.polys) {
      const r = slab(s, x - TUNE.w / 2, x + TUNE.w / 2);
      if (r) out.push(r);
    }
    return out;
  }

  /** dir: -1, 0, 1. jump: true on the frame it is pressed. */
  update(dir, jump, dt = STEP) {
    if (this.dead) return;
    const T = TUNE;
    this.jumped = false; this.landed = 0;
    this.want = jump ? T.buffer : Math.max(0, this.want - dt);
    if (dir) this.facing = dir;

    const target = dir * T.run, a = (this.grounded ? T.accel : T.airAccel) * dt;
    this.vx += Math.max(-a, Math.min(a, target - this.vx));

    if (this.want > 0 && (this.grounded || (this.air < T.coyote && this.vy <= 0))) {
      this.vy = T.jump; this.grounded = false; this.want = 0; this.jumped = true; this.air = 0;
    }

    this.moveX(this.vx * dt);
    this.moveY(dt);

    if (this.grounded) this.air = 0;
    else {
      this.air += dt;
      if (this.air > T.grace || this.y < -0.5) this.dead = true;
    }
  }

  moveX(dx) {
    if (!dx) return;
    const T = TUNE;
    const nx = Math.max(this.bounds[0], Math.min(this.bounds[1], this.x + dx));
    const limit = this.grounded ? T.step : T.ledge;
    let lift = this.y;
    for (const [lo, hi] of this.tops(nx)) {
      if (lo < this.y + T.h && hi > this.y + 1e-4) {
        // Steps are fine; steep sides are walls even when each frame's rise is tiny.
        const ahead = this.wallAhead(nx, Math.sign(dx));
        if (hi - this.y > limit || (this.grounded && ahead - this.y > limit)) { this.vx = 0; return; }
        lift = Math.max(lift, hi);
      }
    }
    this.x = nx;
    if (lift > this.y) { this.y = lift; if (this.vy < 0) this.vy = 0; }
  }

  wallAhead(x, dir) {
    let top = -Infinity;
    const e = x + dir * (TUNE.w / 2 + 0.12);
    for (const s of this.polys) {
      const r = slab(s, e - 0.12, e + 0.12);
      if (r && r[0] < this.y + TUNE.h) top = Math.max(top, r[1]);
    }
    return top;
  }

  moveY(dt) {
    const T = TUNE, was = this.grounded;
    this.vy -= T.gravity * dt;
    let ny = this.y + this.vy * dt;
    const snap = was && this.vy <= 0 ? 0.08 : 0; // stay glued to gentle downhill slopes
    let hit = false;
    for (const [lo, hi] of this.tops(this.x)) {
      if (this.vy <= 0 && this.y >= hi - 0.05 && ny - snap <= hi) { if (!hit || hi > ny) ny = hi; hit = true; }
      else if (this.vy > 0 && this.y + T.h <= lo && ny + T.h > lo) { ny = lo - T.h; this.vy = 0; }
    }
    if (hit) {
      if (!was) this.landed = -this.vy;
      this.vy = 0;
    }
    this.grounded = hit;
    this.y = ny;
  }
}

/** Is Wisp standing in the open doorway? */
export const atDoor = (b, door) => b.grounded && Math.abs(b.x - door.x) < 0.22 && Math.abs(b.y - door.y) < 0.25;

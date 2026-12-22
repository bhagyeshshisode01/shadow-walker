import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { level, TOP, dims, stars } from './game/level1.js';
import { shadowPolys, doorCover, DOOR_BLOCKED } from './game/shadows.js';
import { Body, STEP, TUNE, atDoor } from './game/physics.js';
import { buildRoom } from './view/room.js';
import { makeInk, makeDoor, makeWisp, makeParticles, makeBeam } from './view/wallart.js';
import { ui } from './ui.js';

const canvas = document.getElementById('scene');
const small = matchMedia('(pointer: coarse)').matches || innerWidth < 700;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const { clamp, lerp, smoothstep } = THREE.MathUtils;
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

/* ---- renderer ---- */
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.shadowMap.autoUpdate = false;
renderer.toneMapping = THREE.NeutralToneMapping;
const camera = new THREE.PerspectiveCamera(40, 1, 1, 160);
const room = buildRoom({ small });
const { scene } = room;
const ink = makeInk(), door = makeDoor(), wisp = makeWisp(), bits = makeParticles(), beam = makeBeam(small);
scene.add(ink.mesh, door.mesh, wisp.mesh, bits.points, beam.dust);
scene.add(beam.cone);
const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: small ? 2 : 4 }));
const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.42, 0.65, 1.0);
composer.addPass(new RenderPass(scene, camera));
composer.addPass(bloom);
composer.addPass(new OutputPass());

/* ---- state ---- */
const want = { ...level.start };   // where the player put things
const now = { ...level.start };    // eased positions actually shown
let mode = '3d';                   // 3d | to2d | 2d | to3d
let k = 0;                         // 0 = room, 1 = wall
let used = 0, secs = 0, running = false, state = 'play'; // play | dying | exiting | won
let stateT = 0, drag = null, blocked = false, taught = false;
const body = new Body(shadowPolys(now), level.spawn, level.bounds);
const keys = new Set(), touches = new Map();
let jumpQueued = false;

const locked = () => used >= level.budget;
function refreshShadows() {
  body.polys = shadowPolys(now);
  const cats = body.polys.filter((s) => s.id === 'cat');
  const x0 = Math.min(...cats.map((s) => s.x0)), x1 = Math.max(...cats.map((s) => s.x1));
  const top = Math.max(...cats[0].poly.map((p) => p[1]));
  door.u.cat.value.set((x0 + x1) / 2, TOP + (top - TOP) / 2, (x1 - x0) / 2, (top - TOP) / 2 + 0.05);
  blocked = doorCover(body.polys) > DOOR_BLOCKED;
}

function toggle() {
  if (state !== 'play') return;
  running = true;
  if (mode === '3d' || mode === 'to3d') {
    endDrag();
    Object.assign(now, want); refreshShadows();
    ink.bake(body.polys);
    body.reset(); bits.clear(); jumpQueued = false;
    mode = 'to2d'; ui.setMode('2d'); ui.hint('');
  } else {
    mode = 'to3d'; ui.setMode('3d'); ui.hint('');
    keys.clear(); touches.clear(); ui.touch(false, false);
    if (locked()) { ui.hint('No moves left. Walk it, or restart.', 4); ui.nudge(true); }
  }
}

function restart() {
  endDrag();
  Object.assign(want, level.start);
  used = 0; secs = 0; running = false; state = 'play';
  body.reset(); bits.clear(); keys.clear(); touches.clear();
  if (mode !== '3d') mode = 'to3d';
  ui.setMode('3d'); ui.moves(0, level.budget); ui.closeWin(); ui.nudge(false); ui.touch(false, false);
  Object.assign(wisp.u.burn, { value: 0 }); wisp.u.glow.value = 0; wisp.mesh.scale.setScalar(1); door.u.burst.value = 0;
  ui.hint('Drag anything red', 5);
}

/* ---- dragging, along one axis per object ---- */
const AXES = {
  lamp: { dir: new THREE.Vector3(0, 0, 1), at: () => [[0, TOP, now.lamp], [0, TOP + 0.5, now.lamp]], base: () => new THREE.Vector3(0, TOP, 0) },
  book: { dir: new THREE.Vector3(1, 0, 0), at: () => [[now.book - dims.book.hw, TOP, dims.pole.z], [now.book + dims.book.hw, TOP, dims.pole.z]], base: () => new THREE.Vector3(0, TOP, dims.pole.z) },
  cat: { dir: new THREE.Vector3(1, 0, 0), at: () => [[now.cat - 0.3, TOP + 0.25, dims.catZ], [now.cat + 0.4, TOP + 0.2, dims.catZ]], base: () => new THREE.Vector3(0, TOP + 0.2, dims.catZ) },
};
const ray = new THREE.Raycaster(), v = new THREE.Vector3();
const toScreen = (p) => { v.set(...p).project(camera); return [(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight]; };
function pick(x, y, coarse) {
  let best = null, bd = coarse ? 46 : 34;
  for (const id in AXES) {
    const [a, b] = AXES[id].at().map(toScreen);
    const ex = b[0] - a[0], ey = b[1] - a[1];
    const h = clamp(((x - a[0]) * ex + (y - a[1]) * ey) / (ex * ex + ey * ey || 1), 0, 1);
    const d = Math.hypot(x - a[0] - ex * h, y - a[1] - ey * h);
    if (d < bd) { bd = d; best = id; }
  }
  return best;
}
/** Position along the object's axis closest to the pointer's ray. */
function axisAt(id, x, y) {
  ray.setFromCamera(new THREE.Vector2((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2), camera);
  const { origin: o, direction: r } = ray.ray, { dir, base } = AXES[id];
  const w = base().sub(o), b = dir.dot(r), den = 1 - b * b;
  return den < 1e-4 ? null : (b * r.dot(w) - dir.dot(w)) / den;
}
function endDrag() {
  if (!drag) return;
  const { id, from } = drag;
  drag = null; canvas.classList.remove('grabbing');
  if (Math.abs(want[id] - from) < 0.05) { want[id] = from; return; }
  used++; taught = true;
  ui.moves(used, level.budget);
  if (locked()) ui.hint('That was your last move', 3); else ui.hint('');
}

let hover = null;
const capture = (e) => { try { canvas.setPointerCapture(e.pointerId); } catch { /* pointer already gone */ } };
canvas.addEventListener('pointerdown', (e) => {
  if (state !== 'play') return;
  if (mode === '3d') {
    if (drag) return;
    const id = pick(e.clientX, e.clientY, e.pointerType !== 'mouse');
    if (!id) return;
    if (locked()) { ui.shake(); ui.nudge(true); ui.hint('No moves left. Walk it, or restart.', 3); return; }
    const p = axisAt(id, e.clientX, e.clientY);
    if (p === null) return;
    running = true;
    // Fingers are coarse and phones are small: move objects a little slower than the finger
    drag = { id, from: want[id], p0: p, gain: e.pointerType === 'mouse' ? 1 : 0.6, pointer: e.pointerId };
    capture(e); canvas.classList.add('grabbing');
  } else if (mode === '2d') {
    if (e.pointerType === 'mouse') return;
    if (e.clientY < innerHeight / 2) jumpQueued = true;
    else touches.set(e.pointerId, e.clientX < innerWidth / 2 ? -1 : 1);
    capture(e);
  }
});
canvas.addEventListener('pointermove', (e) => {
  if (drag && e.pointerId === drag.pointer) {
    const p = axisAt(drag.id, e.clientX, e.clientY);
    if (p !== null) want[drag.id] = clamp(drag.from + (p - drag.p0) * drag.gain, ...level.range[drag.id]);
  } else if (touches.has(e.pointerId)) touches.set(e.pointerId, e.clientX < innerWidth / 2 ? -1 : 1);
  else if (e.pointerType === 'mouse') {
    hover = mode === '3d' && !locked() ? pick(e.clientX, e.clientY) : null;
    canvas.classList.toggle('can-grab', !!hover);
  }
});
const lift = (e) => { if (drag && e.pointerId === drag.pointer) endDrag(); touches.delete(e.pointerId); };
canvas.addEventListener('pointerup', lift);
canvas.addEventListener('pointercancel', lift);
canvas.addEventListener('contextmenu', (e) => e.preventDefault());

addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if (state === 'won') { if (e.code === 'KeyR') restart(); return; }
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
  if (e.repeat) return;
  if (e.code === 'Space') toggle();
  else if (e.code === 'KeyR') restart();
  else if (e.code === 'KeyW' || e.code === 'ArrowUp') { if (mode === '2d') jumpQueued = true; }
  else keys.add(e.code);
});
addEventListener('keyup', (e) => { if (e.code === 'Space' && state !== 'won') e.preventDefault(); keys.delete(e.code); });
addEventListener('blur', () => { keys.clear(); touches.clear(); endDrag(); });
ui.mode.addEventListener('click', () => { toggle(); ui.mode.blur(); });
ui.restart.addEventListener('click', () => { restart(); ui.restart.blur(); });
ui.again.addEventListener('click', restart);

/* ---- camera: interpolate framing, not position, so the swoop stays on the wall ---- */
let camX = level.spawn.x, dpr = 1;
const tgt = new THREE.Vector3();
function placeCamera(e, t) {
  const a = innerWidth / innerHeight, tall = clamp((1.25 - a) / 0.75, 0, 1);
  const w3 = lerp(20.5, 17.2, tall), h3 = Math.max(12.2, w3 / a);
  const yaw = lerp(0.62, 0.26, tall), pitch = lerp(0.2, 0.56, tall);
  const h2 = a < 1 ? 16.5 : Math.max(11.6, Math.min(21.6 / a, 14.5));
  const half = (h2 * a) / 2, room2 = Math.max(0, 10.9 - half);
  const follow = clamp(camX, -room2, room2);
  const h = lerp(h3, h2, e), fov = lerp(36, 9, e);
  const y = yaw * (1 - e) + (calm ? 0 : Math.sin(t * 0.17) * 0.012 * (1 - e)), p = pitch * (1 - e);
  tgt.set(lerp(lerp(0.4, 0.45, tall), follow, e), lerp(lerp(4.0, 4.5, tall), a < 1 ? 4.4 : 4.9, e), lerp(3.2, 0, e));
  const dist = h / 2 / Math.tan(THREE.MathUtils.degToRad(fov / 2));
  camera.position.set(tgt.x + Math.sin(y) * Math.cos(p) * dist, tgt.y + Math.sin(p) * dist, tgt.z + Math.cos(y) * Math.cos(p) * dist);
  camera.fov = fov; camera.aspect = a;
  camera.near = Math.max(1, dist - 22); camera.far = dist + 60;
  scene.fog.near = dist + 8; scene.fog.far = dist + 34;
  camera.up.set(calm ? 0 : Math.sin(e * Math.PI) * 0.05, 1, 0);
  camera.lookAt(tgt); camera.updateProjectionMatrix();
  bits.u.px.value = (innerHeight * dpr) / h;
  beam.du.px.value = (innerHeight * dpr) / 2 / Math.tan(THREE.MathUtils.degToRad(fov / 2));
}
function resize(max) {
  dpr = Math.min(devicePixelRatio || 1, max);
  renderer.setPixelRatio(dpr); renderer.setSize(innerWidth, innerHeight, false);
  composer.setPixelRatio(dpr); composer.setSize(innerWidth, innerHeight);
}
addEventListener('resize', () => resize(dprCap));

/* ---- lamp swing ---- */
const swing = { x: 0, v: 0, last: now.lamp };
function placeProps(t, dt) {
  let moved = false;
  for (const id of ['lamp', 'book', 'cat']) {
    const d = want[id] - now[id];
    if (Math.abs(d) > 1e-4) { now[id] += d * (1 - Math.exp(-dt * 16)); moved = true; } else now[id] = want[id];
  }
  const e = 1 - k, vel = (now.lamp - swing.last) / Math.max(dt, 1e-3);
  swing.last = now.lamp;
  swing.v += (-swing.x * 26 - swing.v * 2.6 - clamp(vel, -14, 14) * 0.05) * dt; swing.x += swing.v * dt;
  const idle = calm ? 0 : 1;
  const ax = (swing.x + Math.sin(t * 0.9) * 0.005 * idle) * e, az = Math.sin(t * 0.7) * 0.012 * idle * e;
  room.lamp.position.z = now.lamp; room.lamp.rotation.set(ax, 0, az);
  room.book.position.x = now.book; room.cat.position.x = now.cat;
  room.scene.updateMatrixWorld();
  room.head.getWorldPosition(room.spot.position);
  const flick = calm ? 1 : 1 + 0.018 * Math.sin(t * 11.3) * Math.sin(t * 3.7) + 0.012 * Math.sin(t * 23);
  room.spot.intensity = 3.6 * now.lamp * lerp(flick, 1, k);
  room.spill.position.copy(room.spot.position).add(v.set(0, -2.2, -0.6)); room.spill.intensity = 9 * flick * e;
  beam.cone.position.copy(room.spot.position); beam.cone.rotation.set(-0.1 + ax, 0, 0);
  beam.du.lamp.value.copy(room.spot.position);
  if (moved) refreshShadows();
}

const ARROWS = room.arrows, pulse = { lamp: 0, book: 0, cat: 0 };
function placeArrows(t, dt) {
  ARROWS.lamp.g.position.z = now.lamp;
  for (const id in ARROWS) {
    const A = ARROWS[id], [lo, hi] = level.range[id], on = drag?.id === id || hover === id;
    pulse[id] += ((on ? 1 : 0) - pulse[id]) * (1 - Math.exp(-dt * 14));
    const vis = mode === '3d' && !locked() && state === 'play' ? 1 : 0;
    A.m.opacity += (vis * (taught ? 0.55 + pulse[id] * 0.45 : 0.95) - A.m.opacity) * (1 - Math.exp(-dt * 12));
    A.g.visible = A.m.opacity > 0.02;
    const bob = calm ? 0 : Math.sin(t * 3.4) * 0.07;
    for (const { c, s } of A.pair) {
      c.position[A.axis] = s * (A.gap + bob + pulse[id] * 0.12);
      const end = s < 0 ? now[id] - lo : hi - now[id];
      c.scale.setScalar((1 + pulse[id] * 0.35) * smoothstep(end, 0, 0.15) + 1e-3);
    }
    if (id === 'lamp') room.hotMats.lamp.color.set('#e8553a').multiplyScalar(1 + pulse.lamp * 0.35);
    else room.hotMats[id].emissiveIntensity = 0.16 + pulse[id] * 0.4;
  }
}

/* ---- Wisp ---- */
const W = { squash: 1, sv: 0, ear: 0, ev: 0, step: 0, tail: 0, blinkT: 2, trail: 0, fx: 1 };
function animateWisp(t, dt) {
  const u = wisp.u, sp = Math.abs(body.vx) / TUNE.run;
  if (body.jumped) { W.sv += 5.2; bits.puff(body.x, body.y, 6); }
  if (body.landed > 3) { W.sv -= body.landed * 0.75; W.ev -= body.landed * 0.9; bits.puff(body.x, body.y, 8); }
  W.sv += ((1 - W.squash) * 340 - W.sv * 17) * dt; W.squash = clamp(W.squash + W.sv * dt, 0.62, 1.35);
  const earGoal = body.grounded ? 0.42 * sp : clamp(body.vy * 0.07, -0.55, 0.6);
  W.ev += ((earGoal - W.ear) * 190 - W.ev * 13) * dt; W.ear = clamp(W.ear + W.ev * dt, -0.9, 1);
  W.tail += ((body.grounded ? 0 : -body.vy * 0.05) + Math.sin(t * (2 + sp * 9)) * 0.16 - W.tail) * (1 - Math.exp(-dt * 12));
  W.step += body.vx * W.fx * dt * 5.6;
  W.fx += (body.facing - W.fx) * (1 - Math.exp(-dt * 26));
  if ((W.blinkT -= dt) < 0) W.blinkT = 1.6 + Math.random() * 3.2;
  if (mode === '2d' && sp > 0.4 && (W.trail += dt) > 0.045) { W.trail = 0; bits.trail(body.x - body.facing * 0.2, body.y); }
  u.t.value = t; u.squash.value = W.squash; u.ear.value = W.ear; u.step.value = W.step; u.tail.value = W.tail;
  u.run.value += ((body.grounded ? sp : 0) - u.run.value) * (1 - Math.exp(-dt * 18));
  u.air.value += ((body.grounded ? 0 : 1) - u.air.value) * (1 - Math.exp(-dt * 20));
  u.facing.value = Math.abs(W.fx) < 0.15 ? Math.sign(W.fx || 1) * 0.15 : W.fx;
  u.blink.value = W.blinkT < 0.13 ? Math.abs(W.blinkT / 0.065 - 1) : 1;
  u.look.value.set(0.032, clamp(body.vy * 0.006, -0.035, 0.035));
  if (state === 'play') {
    const heat = body.grounded ? 0 : smoothstep(body.air, 0.16, TUNE.grace) * 0.5;
    u.burn.value += (heat - u.burn.value) * (1 - Math.exp(-dt * (heat > u.burn.value ? 30 : 9)));
  }
  wisp.mesh.position.set(body.x, body.y + 1.1, 0.05);
}

function play(dt) {
  if (state === 'play' && mode === '2d') {
    let dir = 0;
    if (keys.has('ArrowLeft') || keys.has('KeyA')) dir--;
    if (keys.has('ArrowRight') || keys.has('KeyD')) dir++;
    for (const d of touches.values()) dir = d;
    ui.touch([...touches.values()].includes(-1), [...touches.values()].includes(1));
    acc += dt;
    let jumped = false, landed = 0;
    while (acc >= STEP) {
      acc -= STEP;
      body.update(dir, jumpQueued); jumpQueued = false;
      jumped ||= body.jumped; landed = Math.max(landed, body.landed);
      if (body.dead || (!blocked && atDoor(body, level.door))) break;
    }
    body.jumped = jumped; body.landed = landed;
    if (dir) ui.hint('');
    if (body.dead) { state = 'dying'; stateT = 0; bits.burn(body.x, body.y); ui.hint(''); }
    else if (atDoor(body, level.door)) {
      if (blocked) ui.hint('The cat’s shadow is covering the way out', 2.5);
      else { state = 'exiting'; stateT = 0; body.vx = 0; keys.clear(); touches.clear(); ui.touch(false, false); ui.hint(''); bits.gold(level.door.x, TOP); }
    }
  } else { body.jumped = false; body.landed = 0; acc = 0; }

  stateT += dt;
  if (state === 'dying') {
    wisp.u.burn.value = Math.min(1.6, 0.5 + stateT * 3.2);
    if (stateT > 0.8) {
      state = 'play'; body.reset(); wisp.u.burn.value = 1.1; bits.puff(body.x, body.y, 10);
      ui.hint('Stay in the shadows', 1.8);
    }
  } else if (state === 'exiting') {
    const q = Math.min(1, stateT / 0.75);
    body.x = lerp(body.x, level.door.x, 0.2); wisp.u.glow.value = q;
    wisp.mesh.scale.setScalar(Math.max(0.001, 1 - ease(q)));
    door.u.burst.value = Math.sin(Math.min(1, stateT / 1.1) * Math.PI);
    if (stateT > 1.15) { state = 'won'; ui.win(stars(used, secs), used, secs); }
  }
}

/* ---- loop ---- */
let taught2 = false, paused = false; // paused: dev tests drive step() themselves
let last = performance.now(), T = 0, acc = 0, dprCap = small ? 1.75 : 1.6, slow = 0, frames = 0;
function frame(ms) {
  const raw = (ms - last) / 1000, dt = clamp(raw, 0, 0.05);
  last = ms;
  // Drop resolution once if the device clearly can't keep up
  if (raw < 0.2 && document.visibilityState === 'visible') { frames++; if (raw > 0.024) slow++; }
  if (frames >= 90) { if (slow > 55 && dprCap > 1) { dprCap = Math.max(1, dprCap - 0.35); resize(dprCap); } frames = slow = 0; }
  if (!paused) step(dt);
  requestAnimationFrame(frame);
}
function step(dt, draw = true) {
  T += dt;
  if (running && (state === 'play' || state === 'dying')) secs += dt;
  ui.clock(secs);

  const rate = dt / (calm ? 0.3 : 1.05);
  if (mode === 'to2d' && (k = Math.min(1, k + rate)) === 1) {
    mode = '2d'; canvas.classList.remove('can-grab'); hover = null;
    if (!taught2) { taught2 = true; ui.hint(matchMedia('(pointer: coarse)').matches ? 'Hold a side to walk, tap up top to jump' : 'Arrow keys to walk, up to jump', 5); }
  }
  if (mode === 'to3d' && (k = Math.max(0, k - rate)) === 0) mode = '3d';

  play(dt);
  placeProps(T, dt);
  placeArrows(T, dt);
  animateWisp(T, dt);
  if (state === 'exiting' || state === 'won') wisp.mesh.position.y = body.y + 1.1 * wisp.mesh.scale.x + (1 - wisp.mesh.scale.x) * 0.6;
  bits.update(dt);

  const ahead = body.x + (mode === '2d' ? body.facing * 0.9 : 0);
  camX += (ahead - camX) * (1 - Math.exp(-dt * 4.5));
  placeCamera(ease(k), T);

  // Furniture dissolves first, then the shadows set into ink
  const seen = 1 - smoothstep(k, 0.08, 0.62), set = smoothstep(k, 0.4, 1);
  for (const m of room.faders) m.opacity = seen;
  room.props.visible = seen > 0.004 || k < 1; room.side.visible = seen > 0.004;
  room.floor.material.opacity = 1 - smoothstep(k, 0.55, 0.98);
  ink.mesh.visible = k > 0.3; ink.u.set.value = set; ink.u.t.value = calm ? 0 : T;
  room.spot.shadow.intensity = 1 - smoothstep(k, 0.86, 1);
  room.wall.material.emissiveIntensity = set * 0.2;
  room.ambient.intensity = lerp(0.85, 1.25, set);
  beam.u.a.value = beam.du.a.value = seen; beam.u.t.value = beam.du.t.value = T;
  beam.cone.visible = beam.dust.visible = seen > 0.004;
  door.u.t.value = T; door.u.live.value = 1 - set;
  door.u.open.value += ((blocked ? 0 : 1) - door.u.open.value) * (1 - Math.exp(-dt * 9));
  renderer.shadowMap.needsUpdate = k < 1;
  if (draw) composer.render(dt);
}
refreshShadows();
ui.moves(0, level.budget);
ui.hint('Drag anything red');
resize(dprCap);
requestAnimationFrame(frame);

if (import.meta.env.DEV) window.__sw = { step, keys, pick, solo(on) { paused = on; }, get secs() { return secs; }, want, now, body, level, renderer, room, get mode() { return mode; }, get state() { return state; }, get used() { return used; }, get blocked() { return blocked; }, get dpr() { return dpr; }, toScreen, toggle, restart };

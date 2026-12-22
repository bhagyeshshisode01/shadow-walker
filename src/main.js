import { connect, exit } from './home.js';
import { guide, startGuide, closeGuide, pin } from './guide.js';
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { level, solid, stars, MOVABLE } from './game/level1.js';
import { cast, hold, ride, touches, atDoor, doorHidden, RIDE_STEP } from './game/world.js';
import { Body, STEP, TUNE } from './game/physics.js';
import { buildRoom } from './view/room.js';
import { loadAssets } from './view/assets.js';
import { makeInk, makeDoor, makeKey, makeWisp, makeParticles, makeBeam } from './view/wallart.js';
import { ui } from './ui.js';
import { sfx, setWall, setKeys, setLamp, toggleMute, lightning, rest } from './audio/index.js';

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
const assets = await loadAssets([...new Set(level.solids.flatMap((s) => (s.props ?? []).map((p) => p.model))), 'hanging_industrial_lamp'], ui.loading);
const room = buildRoom({ small, assets, renderer });
const { scene } = room;
const ink = makeInk(), door = makeDoor(), wisp = makeWisp(), bits = makeParticles(), beam = makeBeam(small);
scene.add(ink.mesh, door.mesh, wisp.mesh, bits.points, beam.dust);
const keyArt = level.keys.map(makeKey);
scene.add(beam.cone, ...keyArt.map((q) => q.mesh));
const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 2 }));
const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.42, 0.65, 1.0);
const bloomSize = bloom.setSize.bind(bloom);
bloom.setSize = (w, h) => bloomSize(w / 2, h / 2); // a soft glow needs no detail
composer.addPass(new RenderPass(scene, camera));
composer.addPass(bloom);
composer.addPass(new OutputPass());

/* ---- state ---- */
const ALL = (1 << level.keys.length) - 1;
const want = { ...level.start };   // where the player is dragging things
let now = { ...level.start };      // where they actually are; Wisp can hold them back
let mode = '3d';                   // 3d | to2d | 2d | to3d
let k = 0;                         // 0 = room, 1 = wall
let secs = 0, running = false, state = 'play'; // play | dying | exiting | won
let stateT = 0, drag = null, hidden = false, taught = false, rewind = false;
let got = 0, turns = 0;            // keys held (bits), rearrangements used
let switchSoon = false, jumpQueued = false, blockedAt = -9;
const body = new Body(cast(level, now), level.spawn, level.bounds);
let grip = hold(body.polys, body.x, body.y);         // the shadow Wisp stands on
let save = { x: body.x, y: body.y, got: 0 };         // where he returns if the light gets him
let walked = { ...now };                             // the room as it was on the last walk
const keys = new Set(), fingers = new Map();

const refresh = () => { hidden = doorHidden(level, body.polys) > 0.3; };
function collect() {
  level.keys.forEach((q, i) => {
    if (got & (1 << i) || !touches(q, body.x, body.y)) return;
    got |= 1 << i; ui.keys(got); setKeys(level.keys.filter((_, j) => got & (1 << j)).length); sfx('key', [got === ALL]); bits.gold(q.x, q.y - 0.6);
    if (got === ALL) ui.hint('The door is open', 2.5);
  });
}

function toggle() {
  if (state !== 'play' || rewind) return;
  running = true;
  if (mode === '3d' || mode === 'to3d') {
    endDrag(); Object.assign(want, now);
    if (MOVABLE.some((id) => Math.abs(now[id] - walked[id]) > 0.05)) turns++;
    walked = { ...now };
    ink.bake(body.polys);
    body.place(grip); save = { x: body.x, y: body.y, got }; bits.clear(); jumpQueued = false;
    mode = 'to2d'; setWall(true); ui.setMode('2d'); ui.hint('');
  } else if (!body.grounded) switchSoon = true;      // wait for his feet to touch a shadow
  else {
    const g = hold(body.polys, body.x, body.y);
    if (!g) return;
    grip = g; body.vx = 0; switchSoon = false;
    mode = 'to3d'; setWall(false); ui.setMode('3d'); ui.hint('');
    keys.clear(); fingers.clear(); ui.touch(false, false);
  }
}

function restart() {
  endDrag();
  setWall(false); setKeys(0); sfx('full'); sfx('rewind', [], 0.6);
  Object.assign(want, level.start);
  rewind = true; walked = { ...level.start };
  got = 0; turns = 0; secs = 0; running = false; state = 'play'; switchSoon = false;
  body.place(level.spawn); bits.clear(); keys.clear(); fingers.clear();
  if (mode !== '3d') mode = 'to3d';
  ui.setMode('3d'); ui.keys(0); ui.closeWin(); ui.touch(false, false);
  wisp.u.burn.value = 0; wisp.u.glow.value = 0; wisp.mesh.scale.setScalar(1); door.u.burst.value = 0;
  ui.hint('Drag anything red', 5);
}

/** Move the room towards where the player is dragging it, carrying Wisp on his shadow. */
function moveRoom(dt) {
  if (rewind) {
    let far = 0;
    for (const id of MOVABLE) { now[id] += (want[id] - now[id]) * (1 - Math.exp(-dt * 9)); far = Math.max(far, Math.abs(want[id] - now[id])); }
    if (far < 0.01 && mode === '3d') { now = { ...level.start }; rewind = false; }
    body.polys = cast(level, now); body.place(level.spawn);
    if (!rewind) grip = hold(body.polys, body.x, body.y);
    refresh();
    return;
  }
  if (mode !== '3d') return;
  for (const id of MOVABLE) {
    const d = want[id] - now[id];
    if (Math.abs(d) < 1e-4) continue;
    const go = Math.abs(d) < 0.004 ? d : d * (1 - Math.exp(-dt * 16)), n = Math.ceil(Math.abs(go) / RIDE_STEP), from = now[id];
    for (let i = 1; i <= n; i++) {
      const next = { ...now, [id]: from + (go * i) / n }, polys = cast(level, next), g = ride(level, polys, grip);
      if (!g) { // Wisp would be squashed, so the object refuses to move
        want[id] = now[id];
        if (T - blockedAt > 0.5) { W.sv -= 4; W.ev -= 5; ui.hint('Wisp is in the way', 1.8); sfx('blocked'); }
        blockedAt = T;
        break;
      }
      now = next; grip = g; body.polys = polys; body.x = g.x; body.y = g.y;
      collect();
    }
    refresh();
  }
}

/** Whatever moved this frame creaks; a higher lamp makes the music brighter. */
let sliding = false;
function hearRoom(was, dt) {
  const id = rewind ? null : MOVABLE.find((m) => Math.abs(now[m] - was[m]) > 0.12 * dt);
  if (id) sfx('slide', [id, (now[id] - was[id]) / dt, dt]); else if (sliding) sfx('still');
  sliding = !!id;
  const [lo, hi] = level.range.ly; setLamp((now.ly - lo) / (hi - lo));
}

/* ---- dragging, along one axis per object ---- */
const mid = (id) => { const { size, at } = solid(id).props[0]; return { hw: size[0] / 2, y: size[1] - 0.12, z: at[2] }; };
const slider = (id) => {
  const { hw, y, z } = mid(id);
  return { dir: new THREE.Vector3(1, 0, 0), at: () => [[now[id] - hw, y, z], [now[id] + hw, y, z]], base: () => new THREE.Vector3(0, y, z) };
};
const AXES = {
  ly: { dir: new THREE.Vector3(0, 1, 0), at: () => [[now.lx, now.ly - 0.2, level.lampZ], [now.lx, now.ly + 0.4, level.lampZ]], base: () => new THREE.Vector3(now.lx, 0, level.lampZ) },
  low: slider('low'), tall: slider('tall'),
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
  drag = null; taught = true; canvas.classList.remove('grabbing');
}

let hover = null;
const capture = (e) => { try { canvas.setPointerCapture(e.pointerId); } catch { /* pointer already gone */ } };
canvas.addEventListener('pointerdown', (e) => {
  if (state !== 'play' || rewind) return;
  if (mode === '3d') {
    if (drag) return;
    const id = pick(e.clientX, e.clientY, e.pointerType !== 'mouse');
    if (!id) return;
    const p = axisAt(id, e.clientX, e.clientY);
    if (p === null) return;
    running = true; if (T - blockedAt > 2) ui.hint('');
    // Fingers are coarse and phones are small: move objects a little slower than the finger
    drag = { id, from: want[id], p0: p, gain: e.pointerType === 'mouse' ? 1 : 0.6, pointer: e.pointerId };
    capture(e); canvas.classList.add('grabbing'); sfx('grab');
  } else if (mode === '2d') {
    if (e.pointerType === 'mouse') return;
    const c = ui.control(e.clientX, e.clientY);
    if (c === 'jump') { jumpQueued = true; ui.tapJump(); } else fingers.set(e.pointerId, c);
    capture(e);
  }
});
canvas.addEventListener('pointermove', (e) => {
  if (drag && e.pointerId === drag.pointer) {
    const p = axisAt(drag.id, e.clientX, e.clientY);
    if (p !== null) want[drag.id] = clamp(drag.from + (p - drag.p0) * drag.gain, ...level.range[drag.id]);
  } else if (fingers.has(e.pointerId)) { const c = ui.control(e.clientX, innerHeight); fingers.set(e.pointerId, c === 'jump' ? 1 : c); }
  else if (e.pointerType === 'mouse') {
    hover = mode === '3d' ? pick(e.clientX, e.clientY) : null;
    canvas.classList.toggle('can-grab', !!hover);
  }
});
const lift = (e) => { if (drag && e.pointerId === drag.pointer) endDrag(); fingers.delete(e.pointerId); };
canvas.addEventListener('pointerup', lift);
canvas.addEventListener('pointercancel', lift);
canvas.addEventListener('contextmenu', (e) => e.preventDefault());

addEventListener('keydown', (e) => {
  if (atHome) return;
  if (e.code === 'Escape') { exit(); return; }
  if (guide.on) return;                      // the title page and guide have their own buttons
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if (state === 'won') { if (e.code === 'KeyR') restart(); return; }
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
  if (e.repeat) return;
  if (e.code === 'Space') toggle();
  else if (e.code === 'KeyR') restart();
  else if (e.code === 'KeyM') mute();
  else if (e.code === 'KeyW' || e.code === 'ArrowUp') { if (mode === '2d') jumpQueued = true; }
  else keys.add(e.code);
});
addEventListener('keyup', (e) => { if (e.code === 'Space' && state !== 'won') e.preventDefault(); keys.delete(e.code); });
addEventListener('blur', () => { keys.clear(); fingers.clear(); endDrag(); });
ui.mode.addEventListener('click', () => { toggle(); ui.mode.blur(); });
ui.restart.addEventListener('click', () => { restart(); ui.restart.blur(); });
const mute = () => ui.muted(toggleMute());
ui.sound.addEventListener('click', () => { mute(); ui.sound.blur(); });
ui.again.addEventListener('click', restart);
for (const b of ui.exits) b.addEventListener('click', () => { b.blur(); exit(); });

/* ---- camera: interpolate framing, not position, so the swoop stays on the wall ---- */
let camX = level.spawn.x, dpr = 1;
const tgt = new THREE.Vector3();
function placeCamera(e, t) {
  const a = innerWidth / innerHeight, tall = clamp((1.25 - a) / 0.75, 0, 1);
  const w3 = lerp(20.5, 17.2, tall), h3 = Math.max(12.2, w3 / a);
  const yaw = lerp(0.7, 0.3, tall), pitch = lerp(0.31, 0.56, tall);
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

/* ---- lamp sway and everything that follows the room ---- */
function placeProps(t) {
  const e = 1 - k, idle = calm ? 0 : e, drop = room.PIVOT - now.ly;
  room.lamp.rotation.set(Math.sin(t * 0.9) * 0.006 * idle, 0, Math.sin(t * 0.7) * 0.011 * idle);
  room.head.position.y = -drop;
  room.cord.scale.y = drop - 0.5; room.cord.position.y = -(drop - 0.5) / 2;
  room.low.position.x = now.low; room.tall.position.x = now.tall;
  room.scene.updateMatrixWorld();
  room.head.getWorldPosition(room.spot.position);
  const flick = calm ? 1 : 1 + 0.018 * Math.sin(t * 11.3) * Math.sin(t * 3.7) + 0.012 * Math.sin(t * 23);
  room.spot.intensity = 3.6 * level.lampZ * lerp(flick, 1, k);
  room.spill.position.copy(room.spot.position).add(v.set(0, -1.2, -0.8)); room.spill.intensity = 7 * flick * e;
  beam.cone.position.copy(room.spot.position); beam.cone.rotation.set(-0.1, 0, 0);
  beam.du.lamp.value.copy(room.spot.position);
}

const ARROWS = room.arrows, pulse = { ly: 0, low: 0, tall: 0 };
function placeArrows(t, dt) {
  ARROWS.ly.g.position.y = now.ly;
  for (const id in ARROWS) {
    const A = ARROWS[id], [lo, hi] = level.range[id], on = drag?.id === id || hover === id;
    pulse[id] += ((on ? 1 : 0) - pulse[id]) * (1 - Math.exp(-dt * 14));
    const vis = mode === '3d' && state === 'play' ? 1 : 0;
    A.m.opacity += (vis * (taught ? 0.55 + pulse[id] * 0.45 : 0.95) - A.m.opacity) * (1 - Math.exp(-dt * 12));
    A.g.visible = A.m.opacity > 0.02;
    const bob = calm ? 0 : Math.sin(t * 3.4) * 0.07;
    for (const { c, s } of A.pair) {
      c.position[A.axis] = s * (A.gap + bob + pulse[id] * 0.12);
      const end = s < 0 ? now[id] - lo : hi - now[id];
      c.scale.setScalar((1 + pulse[id] * 0.35) * smoothstep(end, 0, 0.15) + 1e-3);
    }
    room.hot[id].emissiveIntensity = (id === 'ly' ? 0.5 : 0.3) + pulse[id] * 0.7;
  }
}

/* ---- Wisp ---- */
const W = { squash: 1, sv: 0, ear: 0, ev: 0, step: 0, tail: 0, blinkT: 2, trail: 0, foot: 0, fx: 1 };
function animateWisp(t, dt) {
  const u = wisp.u, sp = Math.abs(body.vx) / TUNE.run;
  if (body.jumped) { sfx('jump'); W.sv += 5.2; bits.puff(body.x, body.y, 6); }
  if (body.landed > 3) { sfx('land', [body.landed]); W.sv -= body.landed * 0.75; W.ev -= body.landed * 0.9; bits.puff(body.x, body.y, 8); }
  W.sv += ((1 - W.squash) * 340 - W.sv * 17) * dt; W.squash = clamp(W.squash + W.sv * dt, 0.62, 1.35);
  const earGoal = body.grounded ? 0.42 * sp : clamp(body.vy * 0.07, -0.55, 0.6);
  W.ev += ((earGoal - W.ear) * 190 - W.ev * 13) * dt; W.ear = clamp(W.ear + W.ev * dt, -0.9, 1);
  W.tail += ((body.grounded ? 0 : -body.vy * 0.05) + Math.sin(t * (2 + sp * 9)) * 0.16 - W.tail) * (1 - Math.exp(-dt * 12));
  W.step += body.vx * W.fx * dt * 5.6;
  if (mode === '2d' && body.grounded && sp > 0.3 && (W.foot += Math.abs(body.vx) * dt) > 0.62) { W.foot = 0; sfx('step'); }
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
    for (const d of fingers.values()) dir = d;
    ui.touch([...fingers.values()].includes(-1), [...fingers.values()].includes(1));
    acc += dt;
    let jumped = false, landed = 0;
    while (acc >= STEP) {
      acc -= STEP;
      body.update(dir, jumpQueued); jumpQueued = false;
      jumped ||= body.jumped; landed = Math.max(landed, body.landed);
      collect();
      if (body.dead || (got === ALL && !hidden && body.grounded && atDoor(level.door, body.x, body.y))) break;
    }
    body.jumped = jumped; body.landed = landed;
    if (dir) ui.hint('');
    if (body.dead) { sfx('die'); state = 'dying'; stateT = 0; bits.burn(body.x, body.y); ui.hint(''); }
    else if (body.grounded && atDoor(level.door, body.x, body.y)) {
      if (got !== ALL) { ui.hint('Locked. Find both keys', 2); sfx('locked', [], 1.6); }
      else if (hidden) ui.hint('A shadow is covering the door', 2);
      else { sfx('leave'); state = 'exiting'; stateT = 0; body.vx = 0; keys.clear(); fingers.clear(); ui.touch(false, false); ui.hint(''); bits.gold(level.door.x, level.door.y); }
    }
    if (switchSoon && body.grounded && state === 'play') toggle();
  } else { body.jumped = false; body.landed = 0; acc = 0; }

  stateT += dt;
  if (state === 'dying') {
    wisp.u.burn.value = Math.min(1.6, 0.5 + stateT * 3.2);
    if (stateT > 0.8) {
      state = 'play'; switchSoon = false; body.place(save); got = save.got; ui.keys(got); setKeys(level.keys.filter((_, j) => got & (1 << j)).length); wisp.u.burn.value = 1.1; bits.puff(body.x, body.y, 10);
      ui.hint('Stay in the shadows', 1.8);
    }
  } else if (state === 'exiting') {
    const q = Math.min(1, stateT / 0.75);
    body.x = lerp(body.x, level.door.x, 0.2); wisp.u.glow.value = q;
    wisp.mesh.scale.setScalar(Math.max(0.001, 1 - ease(q)));
    door.u.burst.value = Math.sin(Math.min(1, stateT / 1.1) * Math.PI);
    if (stateT > 1.15) { state = 'won'; sfx('stars', [stars(turns)]); ui.win(stars(turns), turns, level.par, secs); }
  }
}

/* ---- guide: each frame is the real game, brought to the right moment and held there ---- */
function stageGuide() {
  const f = guide.frame;
  if (mode !== f.mode) { if (mode === '2d' || mode === '3d') toggle(); return; }
  if (guide.step === 2) want.ly = 3.3;               // lower the lamp, so Wisp is seen riding up
  const at = (...p) => toScreen(p);
  pin(guide.step === 0 ? [['Up and down', ...at(now.lx, now.ly, level.lampZ), 'left', 'hot'], ['Side to side', ...at(now.tall + 0.6, 4.3, 2.2), 'right', 'hot'], ['Its shadow', ...at(-3.5, 4.9, 0), 'up']]
    : guide.step === 1 ? [['Wisp', ...at(body.x, body.y + 1.5, 0), 'up'], ['Shadow: safe', ...at(-6.7, 3.5, 0), 'down', 'pale'], ['Light: burns', ...at(-4.75, 5.9, 0), 'up', 'glow']]
    : [['Rides up', ...at(body.x, body.y + 1.5, 0), 'up'], ...level.keys.map((q) => ['Key', ...at(q.x, q.y + 0.5, 0), 'up', 'glow']), ['Door', ...at(level.door.x, level.door.y, 0), 'down']]);
}

/* ---- loop ---- */
let taught2 = false, taught3 = false, paused = false, atHome = true; // paused: dev tests drive step() themselves
let last = performance.now(), T = 0, acc = 0, dprCap = small ? 1.75 : 1.6, slow = 0, frames = 0, spent = 0;
function frame(ms) {
  const raw = (ms - last) / 1000, dt = clamp(raw, 0, 0.05);
  last = ms;
  // Lower the resolution, a step at a time, on a device that clearly can't keep up.
  // Only while focused: browsers slow down pages nobody is looking at.
  if (raw < 0.6 && !atHome && document.hasFocus()) { frames++; spent += raw; if (raw > 0.024) slow++; }
  if (frames >= 90 || (spent > 2 && frames >= 6)) {
    if (slow > frames * 0.6 && dprCap > 0.8) { dprCap = Math.max(0.8, Math.min(dpr, dprCap) - (spent / frames > 0.06 ? 0.6 : 0.3)); resize(dprCap); }
    frames = slow = spent = 0;
  }
  // Behind the title page, only finish putting the room back in order
  if (!paused && !(atHome && mode === '3d' && !rewind)) step(dt);
  requestAnimationFrame(frame);
}
function step(dt, draw = true) {
  T += dt;
  if (running && (state === 'play' || state === 'dying')) secs += dt;
  ui.clock(secs);

  const rate = dt / (calm ? 0.3 : 1.05);
  if (mode === 'to2d' && (k = Math.min(1, k + rate)) === 1) {
    mode = '2d'; canvas.classList.remove('can-grab'); hover = null;
    if (!taught2) { taught2 = true; ui.hint(matchMedia('(pointer: coarse)').matches ? 'Hold an arrow to walk, tap Jump' : 'Arrow keys to walk, up to jump', 5); }
  }
  if (mode === 'to3d' && (k = Math.max(0, k - rate)) === 0) {
    mode = '3d';
    if (!taught3 && !rewind) { taught3 = true; ui.hint('Wisp rides the shadow he stands on', 5); }
  }

  if (guide.on) stageGuide();
  play(dt);
  const was = { ...now };
  moveRoom(dt);
  hearRoom(was, dt);
  placeProps(T);
  placeArrows(T, dt);
  animateWisp(T, dt);
  if (state === 'exiting' || state === 'won') wisp.mesh.position.y = body.y + 1.1 * wisp.mesh.scale.x + (1 - wisp.mesh.scale.x) * 0.6;
  bits.update(dt);

  const ahead = body.x + (mode === '2d' ? body.facing * 0.9 : 0);
  camX += (ahead - camX) * (1 - Math.exp(-dt * 4.5));
  placeCamera(ease(k), T);

  // Furniture dissolves first, then the shadows set into ink
  const seen = 1 - smoothstep(k, 0.08, 0.62), set = smoothstep(k, 0.4, 1);
  for (const m of room.faders) m.opacity = seen * (m.userData.base ?? 1);
  const bolt = calm ? 0 : lightning();
  room.storm.t.value = calm ? 0 : T; room.storm.flash.value = bolt;
  room.glow.a.value = seen * (1 + bolt * 3); room.moonbeam.visible = seen > 0.004;
  room.props.visible = seen > 0.004 || k < 1; room.side.visible = seen > 0.004;
  room.floor.material.opacity = 1 - smoothstep(k, 0.55, 0.98);
  ink.mesh.visible = k > 0.3; ink.u.set.value = set; ink.u.t.value = calm ? 0 : T;
  room.spot.shadow.intensity = 1 - smoothstep(k, 0.86, 1);
  room.wall.material.emissiveIntensity = set * 0.2;
  room.ambient.intensity = lerp(1.1, 1.25, set) + bolt * 0.45;
  beam.u.a.value = beam.du.a.value = seen; beam.u.t.value = beam.du.t.value = T;
  beam.cone.visible = beam.dust.visible = seen > 0.004;
  door.u.t.value = T; 
  door.u.open.value += ((got === ALL && !hidden ? 1 : 0) - door.u.open.value) * (1 - Math.exp(-dt * 9));
  keyArt.forEach(({ mesh, u }, i) => { u.t.value = T + i * 2; u.a.value += ((got & (1 << i) ? 0 : 1) - u.a.value) * (1 - Math.exp(-dt * 12)); mesh.visible = u.a.value > 0.01; });
  renderer.shadowMap.needsUpdate = k < 1;
  if (draw) composer.render(dt);
}
refresh();
ui.keys(0);
resize(dprCap);
step(0.016); // compile everything behind the loading screen
ui.loaded();
requestAnimationFrame(frame);
connect(
  () => { atHome = false; rest(false); startGuide().then(() => { taught2 = taught3 = true; restart(); }); },
  () => { rest(true); closeGuide(); atHome = true; restart(); ui.hint(''); },
);

if (import.meta.env.DEV) window.__sw = { sfx, want, body, level, renderer, step, toScreen, toggle, restart, solo(on) { paused = on; }, get now() { return now; }, get mode() { return mode; }, get state() { return state; }, get got() { return got; }, get turns() { return turns; }, get secs() { return secs; }, get grip() { return grip; }, get dpr() { return dpr; }, get bolt() { return room.storm.flash.value; } };

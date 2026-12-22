// Everything heard in the game is synthesised here. One tune plays in two voices at once:
// a music box for the room (3D) and plucked strings for the wall (2D); switching crossfades them.
// Every method takes a time, so the same code also renders offline for measuring.
import { BARS, BAR, BEAT } from './tune.js';

const hz = (m) => 440 * 2 ** ((m - 69) / 12);

export function createEngine(ctx) {
  const now = () => ctx.currentTime;
  const node = (gain, to) => { const g = ctx.createGain(); g.gain.value = gain; g.connect(to); return g; };
  const filter = (type, f, q, to) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; b.connect(to); return b; };
  const glide = (param, v, t, s = 0.12) => param.setTargetAtTime(v, t, s);

  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -10; limiter.ratio.value = 8; limiter.attack.value = 0.004; limiter.release.value = 0.2;
  limiter.connect(ctx.destination);
  const master = node(1.4, limiter);

  // A small wooden attic: a noisy, quickly darkening tail
  const tail = ctx.createBuffer(2, ctx.sampleRate * 2, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = tail.getChannelData(c); let low = 0;
    for (let i = 0; i < d.length; i++) { const q = i / d.length; low += (Math.random() * 2 - 1 - low) * (0.6 - 0.5 * q); d[i] = low * (1 - q) ** 3.2; }
  }
  const verb = ctx.createConvolver(); verb.buffer = tail; verb.connect(node(0.55, master));

  const music = node(0.5, master), sfx = node(0.8, master);
  const roomTone = filter('lowpass', 5200, 0.3, music), roomBus = node(1, roomTone), wallBus = node(0, music), clockBus = node(1, music);
  const send = (bus, g) => bus.connect(node(g, verb));
  send(roomTone, 0.5); send(wallBus, 0.28); send(clockBus, 0.2); send(sfx, 0.22);
  const extra = [node(0, music), node(0, music)]; extra.forEach((b) => send(b, 0.6)); // one new voice per key

  // Bends the pitch of the whole tune, like a music box running down
  const bend = ctx.createConstantSource(); bend.offset.value = 0; bend.start();

  const hiss = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  { const d = hiss.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }

  /* ---- instruments ---- */
  function tone(out, t, f, gain, decay, { type = 'sine', attack = 0.003, to = f, tuned = true } = {}) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t); if (to !== f) o.frequency.exponentialRampToValueAtTime(to, t + decay * 0.6);
    if (tuned) bend.connect(o.detune);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + attack); g.gain.setTargetAtTime(0, t + attack, decay / 4);
    o.connect(g).connect(out); o.start(t); o.stop(t + attack + decay * 1.4);
    o.onended = () => { if (tuned) bend.disconnect(o.detune); g.disconnect(); };
  }
  function puff(out, t, gain, decay, type, f, q = 1, to = f, attack = 0.002) {
    const s = ctx.createBufferSource(), g = ctx.createGain(), b = filter(type, f, q, g);
    s.buffer = hiss; s.loop = true;
    if (to !== f) { b.frequency.setValueAtTime(f, t); b.frequency.exponentialRampToValueAtTime(to, t + decay); }
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + attack); g.gain.setTargetAtTime(0, t + attack, decay / 4);
    g.connect(out); s.connect(b); s.start(t, Math.random() * 0.9); s.stop(t + attack + decay * 1.4);
    s.onended = () => g.disconnect();
  }
  const box = (out, t, m, g, tuned = true) => { // a steel comb tooth: clear, with a short bright ping
    const f = hz(m); tone(out, t, f, g, 1.9, { tuned }); tone(out, t, f * 2.003, g * 0.28, 0.9, { tuned }); tone(out, t, f * 5.42, g * 0.14, 0.12, { tuned });
  };
  const pluck = (out, t, m, g, decay = 0.55, tuned = true) => { // a finger on a string
    const lp = filter('lowpass', 2600, 0.8, out), f = hz(m);
    lp.frequency.setValueAtTime(Math.min(4200, f * 9), t); lp.frequency.exponentialRampToValueAtTime(f * 1.6, t + decay * 0.5);
    tone(lp, t, f, g, decay, { type: 'sawtooth', tuned }); tone(lp, t, f, g * 0.9, decay * 1.3, { type: 'triangle', tuned });
    puff(out, t, g * 0.35, 0.03, 'bandpass', 1500, 1);
  };
  const hum = (out, t, m, g, len) => { // low breath behind the wall
    const lp = filter('lowpass', 420, 0.5, out);
    for (const d of [-4, 5]) {
      const o = ctx.createOscillator(), e = ctx.createGain(); o.type = 'sawtooth'; o.frequency.value = hz(m); o.detune.value = d; bend.connect(o.detune);
      e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(g, t + len * 0.35); e.gain.setValueAtTime(g, t + len * 0.7); e.gain.linearRampToValueAtTime(0, t + len * 1.15);
      o.connect(e).connect(lp); o.start(t); o.stop(t + len * 1.2); o.onended = () => { bend.disconnect(o.detune); lp.disconnect(); };
    }
  };
  const tick = (out, t, g, tock) => { puff(out, t, g, 0.035, 'bandpass', tock ? 1900 : 2700, 6); tone(out, t, tock ? 620 : 840, g * 0.22, 0.05, { tuned: false }); };
  const wood = (t, g, f) => { tone(sfx, t, f * 1.6, g, 0.16, { to: f, tuned: false }); puff(sfx, t, g * 0.5, 0.05, 'lowpass', f * 6); };

  /* ---- the tune ---- */
  let at = null, bar = 0; // when the next bar starts, and which it is
  const laid = [];
  function playBar(t, n) {
    const { bass, chord, melody } = BARS[n % BARS.length], round = Math.floor(n / BARS.length), rest = round % 3 === 2 && n % 16 < 8;
    laid.push({ t, chord }); if (laid.length > 6) laid.shift();
    const human = () => Math.random() * 0.012;
    // The room: music box over a soft low note. Every third time round, half the melody rests.
    if (!rest) for (const [b, m] of melody) box(roomBus, t + b * BEAT + human(), m + 12, 0.17);
    tone(roomBus, t, hz(bass + 12), 0.17, 1.7, { type: 'triangle', attack: 0.02 });
    [1, 2].forEach((b, i) => { box(roomBus, t + b * BEAT + human(), chord[i], 0.055); box(roomBus, t + b * BEAT + human(), chord[2], 0.055); });
    // The wall: the same tune plucked low, with a skipping bass
    for (const [b, m] of melody) pluck(wallBus, t + b * BEAT + human(), m, 0.12);
    pluck(wallBus, t, bass + 12, 0.24, 0.7); pluck(wallBus, t + 1.5 * BEAT, chord[0] - 12, 0.1, 0.35); pluck(wallBus, t + 2.5 * BEAT, chord[1] - 12, 0.12, 0.35);
    hum(wallBus, t, chord[0] - 12, 0.045, BAR); hum(wallBus, t, chord[1] - 12, 0.03, BAR);
    // The grandfather clock keeps time in both
    for (let b = 0; b < 3; b++) tick(clockBus, t + b * BEAT, b ? 0.05 : 0.085, (n * 3 + b) % 2);
    // Voices the keys unlock: falling glass, then a slow singing line
    [2, 1, 0].forEach((c, i) => tone(extra[0], t + (i + 0.5) * BEAT, hz(chord[c] + 24), 0.1, 0.8));
    tone(extra[1], t, hz(chord[n % 3]), 0.12, BAR * 1.5, { attack: 0.35, type: 'triangle' });
  }
  /** Lay down every bar that starts before `until`. */
  function schedule(until) {
    if (at === null || at < now() - BAR) at = now() + 0.08;
    while (at < until) { playBar(at, bar++); at += BAR; }
  }
  const chordAt = (t) => { let c = BARS[0].chord; for (const l of laid) if (l.t <= t + 0.03) c = l.chord; return c; };

  /* ---- actions, always in tune with the chord playing ---- */
  let rung = 0, lastJump = -9, foot = 0, travelled = 0;
  const rub = ctx.createBufferSource(), rubGain = node(0, sfx), rubTone = filter('bandpass', 320, 1.4, rubGain);
  rub.buffer = hiss; rub.loop = true; rub.connect(rubTone); rub.start();

  return {
    schedule,
    mode(wall, t = now()) {
      glide(roomBus.gain, wall ? 0 : 1, t, 0.28); glide(wallBus.gain, wall ? 1 : 0, t, 0.28);
      puff(sfx, t, 0.4, 0.95, 'bandpass', wall ? 1800 : 260, 0.9, wall ? 220 : 1900, 0.3);
      const c = chordAt(t);
      if (wall) tone(sfx, t + 0.55, hz(c[0] - 24), 0.3, 1.1, { type: 'triangle', attack: 0.05 });
      else box(sfx, t + 0.5, c[2] + 12, 0.1);
    },
    keys(n, t = now()) { extra.forEach((b, i) => glide(b.gain, n > i ? 1 : 0, t, 0.5)); },
    /** The lamp's height (0 low, 1 high) brightens the room's voice. */
    lamp(h, t = now()) { glide(roomTone.frequency, 1500 * 5 ** h, t); },
    jump(t = now()) {
      rung = t - lastJump < 1.8 ? (rung + 1) % 6 : 0; lastJump = t;
      const c = chordAt(t); pluck(sfx, t, c[rung % 3] + 12 * (1 + Math.floor(rung / 3)), 0.2, 0.5, false);
      puff(sfx, t, 0.07, 0.14, 'bandpass', 500, 1, 1500);
    },
    land(hard, t = now()) { wood(t, 0.1 + 0.2 * Math.min(1, hard / 12), 95); },
    step(t = now()) { foot ^= 1; puff(sfx, t, 0.3, 0.05, 'bandpass', foot ? 700 : 900, 1.2); },
    /** Called each frame while an object moves; `speed` in units per second. */
    slide(id, speed, dt, t = now()) {
      const s = Math.min(1, Math.abs(speed) / 5);
      glide(rubGain.gain, id === 'ly' ? 0 : s * 0.75, t, 0.04); glide(rubTone.frequency, 240 + 260 * s, t, 0.05);
      travelled += Math.abs(speed) * dt;
      if (travelled > (id === 'ly' ? 0.16 : 0.55)) { travelled = 0; if (id === 'ly') tick(sfx, t, 0.5, foot ^= 1); else tone(sfx, t, 150 + Math.random() * 60, 0.07, 0.09, { type: 'sawtooth', to: 120, tuned: false }); }
    },
    still(t = now()) { glide(rubGain.gain, 0, t, 0.05); },
    grab(t = now()) { wood(t, 0.12, 210); },
    blocked(t = now()) { wood(t, 0.3, 120); wood(t + 0.11, 0.2, 105); },
    key(last, t = now()) {
      const c = chordAt(t); [0, 1, 2, 3, 4].forEach((i) => box(sfx, t + i * 0.07, c[i % 3] + 12 * (1 + Math.floor(i / 3)), 0.15, false));
      if (last) { wood(t + 0.5, 0.35, 140); puff(sfx, t + 0.5, 0.2, 0.05, 'highpass', 2500); box(sfx, t + 0.62, c[0] + 24, 0.14, false); }
    },
    locked(t = now()) { for (let i = 0; i < 3; i++) { puff(sfx, t + i * 0.075, 0.35, 0.04, 'bandpass', 2100 + i * 180, 5); wood(t + i * 0.075, 0.1, 180); } },
    /** Light touches Wisp: the music box runs down, then is wound back up. */
    die(t = now()) {
      puff(sfx, t, 0.24, 0.8, 'highpass', 900, 0.7, 5000);
      const p = bend.offset; p.cancelScheduledValues(t); p.setValueAtTime(0, t); p.linearRampToValueAtTime(-1500, t + 0.75);
      p.linearRampToValueAtTime(0, t + 1.15);
      for (let i = 0; i < 7; i++) tick(sfx, t + 0.78 + i * 0.05, 0.45, i % 2);
    },
    rewind(t = now()) {
      const p = bend.offset; p.cancelScheduledValues(t); p.setValueAtTime(0, t); p.linearRampToValueAtTime(700, t + 0.25); p.linearRampToValueAtTime(0, t + 0.6);
      for (let i = 0; i < 10; i++) tick(sfx, t + i * 0.045, 0.5, i % 2);
    },
    leave(t = now()) { // through the door: a warm major ending
      glide(music.gain, 0.12, t, 0.15);
      [50, 57, 62, 66, 69, 74, 78, 81].forEach((m, i) => box(sfx, t + i * 0.09, m + 12, 0.11, false));
      for (const m of [38, 50, 57, 66]) tone(sfx, t + 0.1, hz(m), 0.09, 3, { type: 'triangle', attack: 0.3, tuned: false });
    },
    stars(n, t = now()) { [74, 78, 86].slice(0, n).forEach((m, i) => box(sfx, t + 0.25 + i * 0.16, m + 12, 0.17, false)); glide(music.gain, 0.3, t + 2.2, 0.8); },
    full(t = now()) { music.gain.cancelScheduledValues(t); glide(music.gain, 0.5, t, 0.3); },
  };
}

// Everything heard in the game is synthesised here, on two clearly separate sides:
//   music + weather: warm, dark, wobbly, a little far away (like a tape in the next room)
//   actions:         dry, close, brighter, and never made of notes (paper, wood, metal, a small voice)
// Every method takes a time, so the same code also renders offline for measuring.
import { SONG, PERIOD, BAR, BEAT, SWING } from './tune.js';

const hz = (m) => 440 * 2 ** ((m - 69) / 12), rnd = (a, b) => a + Math.random() * (b - a);

export function createEngine(ctx, { onLightning = () => {} } = {}) {
  const now = () => ctx.currentTime, sr = ctx.sampleRate;
  const gain = (v, to) => { const g = ctx.createGain(); g.gain.value = v; g.connect(to); return g; };
  const filter = (type, f, q, to) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; b.connect(to); return b; };
  const glide = (p, v, t, s = 0.12) => p.setTargetAtTime(v, t, s);
  const buffer = (secs, fill, ch = 1) => { const b = ctx.createBuffer(ch, sr * secs, sr); for (let c = 0; c < ch; c++) fill(b.getChannelData(c)); return b; };
  const loop = (buf, to, t = 0) => { const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true; s.connect(to); s.start(t); return s; };

  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -9; limiter.ratio.value = 10; limiter.attack.value = 0.003; limiter.release.value = 0.16;
  limiter.connect(ctx.destination);

  /* ---- the tape side ---- */
  const LEVEL = 0.36, music = gain(LEVEL, limiter), duck = gain(1, music);          // `duck` steps back when Wisp does something
  const tape = filter('lowpass', 6500, 0.4, duck);
  const crush = ctx.createWaveShaper(); crush.curve = Float32Array.from({ length: 1025 }, (_, i) => Math.tanh((i / 512 - 1) * 1.7) / 0.93); crush.connect(tape);
  const room = ctx.createConvolver();
  room.buffer = buffer(1.6, (d) => { let l = 0; for (let i = 0; i < d.length; i++) { const q = i / d.length; l += (Math.random() * 2 - 1 - l) * (0.5 - 0.4 * q); d[i] = l * (1 - q) ** 3; } }, 2);
  room.connect(gain(0.5, tape));
  const drums = gain(0.9, crush), bass = gain(1, crush), pump = gain(1, crush);                 // `pump`: chords dip under each kick
  const epTone = filter('lowpass', 2600, 0.5, pump), ep = gain(1, epTone); epTone.connect(gain(0.35, room));
  const whistle = gain(0, crush); whistle.connect(gain(0.7, room));                             // the ghost sings while Wisp walks
  const lead = gain(1, pump); lead.connect(gain(0.4, room));                                    // dusty piano takes the hook while arranging
  const drive = gain(0, crush), shaker = gain(0, crush), vibes = gain(0, crush); vibes.connect(gain(0.7, room)); // extra layers
  // Pitch shared by every instrument: slow tape wobble, plus `stop` for running down
  const wobble = gain(1, ctx.createGain()), stop = ctx.createConstantSource(); stop.offset.value = 0; stop.connect(wobble); stop.start();
  for (const [f, c] of [[0.43, 9], [5.7, 2.2]]) { const o = ctx.createOscillator(); o.frequency.value = f; o.connect(gain(c, wobble)); o.start(); }

  const hiss = buffer(2, (d) => { for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; });
  loop(buffer(5, (d) => { // vinyl: dust, ticks and a faint rumble
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * 0.012;
    for (let n = 0; n < 75; n++) { const at = Math.floor(Math.random() * (d.length - 60)), a = rnd(0.05, 0.3) ** 1.3; for (let i = 0; i < 40; i++) d[at + i] += (Math.random() * 2 - 1) * a * Math.exp(-i / 7); }
  }), gain(0.4, tape));

  /* ---- weather ---- */
  const sky = gain(0.8, limiter), roof = filter('lowpass', 7500, 0.3, sky);
  loop(buffer(6, (d) => { // rain: a steady wash plus hundreds of separate drops
    let p = 0; for (let i = 0; i < d.length; i++) { p += (Math.random() * 2 - 1 - p) * 0.35; d[i] = p * 0.16; }
    for (let n = 0; n < 900; n++) { const at = Math.floor(Math.random() * (d.length - 400)), a = rnd(0.02, 0.22) ** 1.2, f = rnd(0.12, 0.4); for (let i = 0; i < 260; i++) d[at + i] += Math.sin(i * f * (1 - i / 900)) * a * Math.exp(-i / 45); }
  }, 2), filter('highpass', 420, 0.3, gain(0.95, roof)));
  const windGain = gain(0.13, sky), wind = filter('bandpass', 380, 3.5, windGain); loop(hiss, wind);
  const gust = ctx.createOscillator(); gust.frequency.value = 0.07; gust.connect(gain(170, wind.frequency)); gust.connect(gain(0.08, windGain.gain)); gust.start();
  function thunder(t, near) {
    onLightning(t - rnd(0.5, 1.1), near);
    const lp = filter('lowpass', 150 + near * 260, 0.4, sky), g = gain(0, lp), s = loop(hiss, g, t), len = 4.5;
    g.gain.setValueAtTime(0, t); let u = t, a = 1.6 + near * 1.6;
    while (u < t + len) { const q = 1 - (u - t) / len; g.gain.linearRampToValueAtTime(a * rnd(0.35, 1) * q * q, u += rnd(0.08, 0.4)); }
    g.gain.linearRampToValueAtTime(0, u + 0.4); s.stop(u + 0.5); s.onended = () => lp.disconnect();
  }

  /* ---- instruments ---- */
  function osc(out, t, f, g, decay, { type = 'sine', attack = 0.003, to = f, slide = decay * 0.5, tuned = true } = {}) {
    const o = ctx.createOscillator(), e = ctx.createGain(); o.type = type;
    o.frequency.setValueAtTime(f, t); if (to !== f) o.frequency.exponentialRampToValueAtTime(to, t + slide);
    if (tuned) wobble.connect(o.detune);
    e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(g, t + attack); e.gain.setTargetAtTime(0, t + attack, decay / 4);
    o.connect(e).connect(out); o.start(t); o.stop(t + attack + decay * 1.4);
    o.onended = () => { if (tuned) wobble.disconnect(o.detune); e.disconnect(); };
    return o;
  }
  function noise(out, t, g, decay, type, f, q = 1, to = f, attack = 0.002) {
    const s = ctx.createBufferSource(), e = ctx.createGain(), b = filter(type, f, q, e); s.buffer = hiss; s.loop = true;
    if (to !== f) { b.frequency.setValueAtTime(f, t); b.frequency.exponentialRampToValueAtTime(to, t + attack + decay * 0.8); }
    e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(g, t + attack); e.gain.setTargetAtTime(0, t + attack, decay / 4);
    e.connect(out); s.connect(b); s.start(t, Math.random() * 1.9); s.stop(t + attack + decay * 1.4); s.onended = () => e.disconnect();
  }
  function rhodes(out, t, m, g, decay) { // electric piano: a sine bent by another sine, brighter when struck
    const f = hz(m), c = osc(out, t, f, g, decay, { attack: 0.006 }), i = ctx.createGain(), o = ctx.createOscillator();
    o.frequency.value = f; i.gain.setValueAtTime(f * 1.5, t); i.gain.setTargetAtTime(f * 0.25, t, 0.18); o.connect(i).connect(c.frequency); o.start(t); o.stop(t + decay * 1.4 + 0.01);
    osc(out, t, f * 7, g * 0.05, 0.12);
  }
  function piano(out, t, m, g) { const f = hz(m); osc(out, t, f, g, 0.8, { type: 'triangle' }); osc(out, t, f * 1.006, g * 0.6, 0.7, { type: 'triangle' }); osc(out, t, f * 2, g * 0.25, 0.3); noise(out, t, g * 0.25, 0.02, 'bandpass', 1300); }
  const kick = (t, g) => { osc(drums, t, 135, g, 0.24, { to: 47, slide: 0.07, tuned: false }); noise(drums, t, g * 0.16, 0.015, 'lowpass', 1500); pump.gain.setTargetAtTime(0.5, t, 0.012); pump.gain.setTargetAtTime(1, t + 0.07, 0.09); };
  const snare = (out, t, g) => { noise(out, t, g, 0.17, 'bandpass', 1700, 0.6); osc(out, t, 215, g * 0.5, 0.1, { to: 165, tuned: false }); };
  const rim = (t, g) => { noise(drums, t, g, 0.03, 'bandpass', 1500, 5); osc(drums, t, 430, g * 0.3, 0.035, { tuned: false }); };
  const hat = (out, t, g, open) => noise(out, t, g, open ? 0.2 : 0.045, 'highpass', 6200, 0.7);

  // The whistling ghost: one voice that slides from note to note
  const ghost = ctx.createOscillator(), breath = gain(0, whistle), vib = ctx.createOscillator(), depth = gain(0, ghost.detune);
  ghost.type = 'triangle'; ghost.frequency.value = 520; wobble.connect(ghost.detune); ghost.connect(filter('lowpass', 1700, 0.6, breath)); ghost.start();
  vib.frequency.value = 5.3; vib.connect(depth); vib.start();
  const sing = (t, m, len) => {
    glide(ghost.frequency, hz(m), t, 0.028); glide(breath.gain, 0.17, t, 0.025); glide(breath.gain, 0, t + len * 0.86, 0.05);
    depth.gain.setTargetAtTime(6, t, 0.02); depth.gain.setTargetAtTime(34, t + 0.16, 0.12);
  };

  /* ---- the band ---- */
  let at = null, bar = 0, storm = 5;
  const HATS = [0.7, 0, 0.45, 0.2, 0.8, 0, 0.5, 0, 0.7, 0.15, 0.45, 0, 0.85, 0, 0.5, 0.35];
  function playBar(t, n) {
    const { root, chord, hook, keys } = SONG[n % SONG.length], four = n % 4, last = n % PERIOD === PERIOD - 1, s16 = BEAT / 4;
    const on = (s) => t + Math.floor(s / 2) * 2 * s16 + (s % 2 ? 2 * s16 * SWING : 0), loose = () => rnd(0, 0.012);
    const intro = n < 2;
    // Drums: lazy snare, kicks that never land quite the same way, a hole or a fill every eighth bar
    const kicks = [[0, 7, 10], [0, 3, 10], [0, 7, 10, 13], [0, 6, 9]][four];
    if (!intro) {
      for (const s of kicks) if (!(last && s > 8)) kick(on(s) + loose() * 0.5, s ? 0.5 : 0.62);
      snare(drums, on(4) + 0.016, 0.3); snare(drums, on(12) + 0.02, 0.33);
      if (last) [13, 14, 15].forEach((s, i) => snare(drums, on(s), 0.1 + i * 0.07)); else if (Math.random() < 0.5) snare(drums, on(9), 0.05);
      if (four === 3) rim(on(10), 0.2);
    }
    HATS.forEach((v, s) => { if (v && !(last && s > 11)) hat(drums, on(s) + loose() * 0.5, v * rnd(0.22, 0.3), s === 14 && four === 1); });
    // Bass: root, a push, and a walk into the next bar
    const next = SONG[(n + 1) % SONG.length].root;
    const low = (s, m, g, len) => { osc(bass, on(s), hz(m), g, len, { attack: 0.01 }); osc(bass, on(s), hz(m), g * 0.35, len * 0.7, { type: 'triangle', attack: 0.008 }); };
    low(0, root, 0.42, 0.75); low(7, root, 0.3, 0.3); low(10, root + 7, 0.32, 0.4); low(14, next + (next > root ? -1 : 1), 0.28, 0.25);
    // Chords: strummed, off the beat the second time
    chord.forEach((m, i) => { rhodes(ep, on(0) + 0.01 + i * 0.013, m, 0.085, 1.7); if (four % 2) rhodes(ep, on(7) + i * 0.008, m, 0.06, 0.7); else rhodes(ep, on(10) + i * 0.008, m, 0.055, 0.9); });
    if (hook) for (const [s, m, len] of hook) { piano(lead, on(s) + loose(), m, 0.1); sing(on(s), m, len * s16); }
    if (keys) for (const [s, m] of keys) piano(lead, on(s) + loose(), m, 0.09);
    // While walking: tighter, busier drums. Each key adds a layer: shaker, then vibraphone
    for (let s = 0; s < 16; s++) { if (s % 2) hat(drive, on(s), 0.16); noise(shaker, on(s), s % 4 === 2 ? 0.13 : 0.06, 0.05, 'bandpass', 5200, 1.5, 5200, 0.012); }
    if (!intro) { snare(drive, on(4) + 0.016, 0.12); snare(drive, on(12) + 0.02, 0.12); noise(drive, on(6), 0.1, 0.03, 'bandpass', 900, 5); noise(drive, on(11), 0.08, 0.03, 'bandpass', 1200, 5); }
    [3, 6, 11].forEach((s, i) => osc(vibes, on(s), hz(chord[(i + n) % 4] + 12), 0.075, 1.1));
    if (n >= storm) { thunder(t + rnd(0.9, 2.4), Math.random()); storm = n + 9 + Math.floor(Math.random() * 9); }
  }
  /** Lay down every bar that starts before `until`. */
  function schedule(until) {
    if (at === null || at < now() - 0.2) at = now() + 0.08;
    while (at < until) { playBar(at, bar++); at += BAR; }
  }

  /* ---- actions: paper, wood, metal and a small voice ---- */
  const near = gain(1, limiter), sfx = filter('highshelf', 3000, 0.7, near); sfx.gain.value = 3;
  const step = { foot: 0, gone: 0 };
  const dip = (t, to = 0.62, hold = 0.12) => { duck.gain.cancelScheduledValues(t); glide(duck.gain, to, t, 0.012); glide(duck.gain, 1, t + hold, 0.16); };
  const flick = (t, g, a, b, len) => { noise(sfx, t, g, len, 'bandpass', a, 1.1, b, len * 0.3); noise(sfx, t, g * 0.8, 0.012, 'highpass', 3500); };
  const thud = (t, g, f) => { osc(near, t, f * 1.7, g, 0.12, { to: f, slide: 0.04, tuned: false }); noise(near, t, g * 0.9, 0.03, 'lowpass', 900); };
  function chirp(t, g, path, len) { // Wisp's voice: a buzz pushed through two mouth shapes
    const o = ctx.createOscillator(), e = gain(0, sfx), k = rnd(0.92, 1.1); o.type = 'sawtooth';
    path.forEach((f, i) => { const u = t + (len * i) / (path.length - 1); if (i) o.frequency.exponentialRampToValueAtTime(f * k, u); else o.frequency.setValueAtTime(f * k, u); });
    for (const [f, q, a] of [[1050, 5, 1], [2700, 7, 0.7]]) o.connect(filter('bandpass', f, q, gain(a, e)));
    e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(g, t + 0.012); e.gain.setValueAtTime(g, t + len * 0.6); e.gain.linearRampToValueAtTime(0, t + len);
    o.start(t); o.stop(t + len + 0.01); o.onended = () => e.disconnect();
  }
  const metal = (t, g, base, len) => [1, 1.47, 2.09, 2.76].forEach((r, i) => osc(sfx, t, base * r * rnd(0.98, 1.02), g / (1 + i * 0.5), len, { attack: 0.001, tuned: false }));
  const click = (t, g, f) => { noise(sfx, t, g, 0.02, 'bandpass', f, 3); noise(near, t + 0.004, g * 0.5, 0.03, 'lowpass', 500); };

  const rubGain = gain(0, near), rub = filter('bandpass', 500, 1.1, rubGain); loop(hiss, rub);
  const run = (t, points) => { const p = stop.offset; p.cancelScheduledValues(t); p.setValueAtTime(0, t); let u = t; for (const [v, s] of points) p.linearRampToValueAtTime(v, u += s); };

  return {
    schedule, thunder,
    /** Room: open, rain on the roof. Wall: the ghost whistles, drums push, rain goes dull. */
    mode(wall, t = now()) {
      for (const [g, v] of [[lead, wall ? 0 : 1], [whistle, wall ? 1 : 0], [drive, wall ? 1 : 0]]) glide(g.gain, v, t, 0.22);
      glide(roof.frequency, wall ? 700 : 7500, t, 0.3); glide(sky.gain, wall ? 0.95 : 0.8, t, 0.3);
      click(t, 0.5, wall ? 1500 : 2200); click(t + 0.07, 0.35, wall ? 1100 : 1700);
      noise(sfx, t + 0.08, 0.3, 0.7, 'bandpass', wall ? 3200 : 700, 0.8, wall ? 600 : 3400, 0.22); dip(t, 0.6, 0.35);
    },
    keys(n, t = now()) { glide(shaker.gain, n > 0 ? 1 : 0, t, 0.3); glide(vibes.gain, n > 1 ? 1 : 0, t, 0.3); },
    /** Raising the lamp opens up the electric piano. */
    lamp(h, t = now()) { glide(epTone.frequency, 650 * 5.5 ** h, t); },
    jump(t = now()) { flick(t, 0.5, 900, 3800, 0.13); chirp(t + 0.01, 0.34, [430, 760, 690], 0.12); dip(t); },
    land(hard, t = now()) { const h = Math.min(1, hard / 12); thud(t, 0.2 + 0.3 * h, 105); noise(sfx, t, 0.16 + 0.2 * h, 0.07, 'bandpass', 1700, 0.8, 800); },
    step(t = now()) { step.foot ^= 1; noise(sfx, t, 0.36, 0.03, 'bandpass', (step.foot ? 2300 : 2900) * rnd(0.92, 1.08), 1.6); },
    slide(id, speed, dt, t = now()) {
      const s = Math.min(1, Math.abs(speed) / 5), lamp = id === 'ly';
      glide(rubGain.gain, lamp ? 0 : 0.1 + s * 0.4, t, 0.03); glide(rub.frequency, 380 + 700 * s, t, 0.05);
      step.gone += Math.abs(speed) * dt;
      if (step.gone > (lamp ? 0.17 : 0.4)) { step.gone = 0; if (lamp) click(t, 0.8, (step.foot ^= 1) ? 2600 : 3100); else osc(sfx, t, rnd(240, 330), 0.07, 0.1, { type: 'sawtooth', to: rnd(170, 220), tuned: false }); }
    },
    still(t = now()) { glide(rubGain.gain, 0, t, 0.04); },
    grab(t = now()) { click(t, 0.3, 1800); thud(t, 0.16, 190); },
    blocked(t = now()) { thud(t, 0.4, 130); chirp(t + 0.03, 0.4, [420, 330], 0.1); chirp(t + 0.17, 0.4, [390, 270], 0.16); dip(t, 0.6, 0.3); },
    key(last, t = now()) {
      [0, 0.055, 0.12, 0.2].forEach((d, i) => metal(t + d, 0.13 - i * 0.018, rnd(2300, 3300), 0.16)); chirp(t + 0.16, 0.3, [560, 900, 1050], 0.15); dip(t, 0.5, 0.45);
      if (last) { click(t + 0.55, 0.7, 1300); thud(t + 0.56, 0.5, 120); click(t + 0.68, 0.55, 1000); }
    },
    locked(t = now()) { for (let i = 0; i < 4; i++) { metal(t + i * 0.07, 0.11, 1500 + i * 90, 0.04); click(t + i * 0.07, 0.6, 1500); } },
    /** Light touches Wisp: he fizzes away, the tape grinds to a halt, then spools back. */
    die(t = now()) {
      noise(sfx, t, 0.2, 0.55, 'highpass', 2200, 0.7, 6500); chirp(t, 0.4, [820, 560, 300, 210], 0.42);
      run(t, [[-3600, 0.7], [-3600, 0.12], [0, 0.3]]);
      duck.gain.cancelScheduledValues(t); duck.gain.setValueAtTime(1, t); duck.gain.linearRampToValueAtTime(0.9, t + 0.5); duck.gain.linearRampToValueAtTime(0, t + 0.74); duck.gain.setValueAtTime(0, t + 0.84); duck.gain.linearRampToValueAtTime(1, t + 1.15);
      noise(sfx, t + 0.82, 0.2, 0.32, 'bandpass', 900, 4, 4200, 0.05); click(t + 0.8, 0.5, 1800);
    },
    rewind(t = now()) { run(t, [[1900, 0.25], [1900, 0.15], [0, 0.22]]); click(t, 0.8, 1700); noise(sfx, t + 0.03, 0.5, 0.5, 'bandpass', 1100, 5, 4600, 0.08); click(t + 0.6, 0.5, 1500); dip(t, 0.35, 0.5); },
    leave(t = now()) { click(t, 0.6, 1300); for (let i = 0; i < 9; i++) osc(sfx, t + 0.08 + i * 0.045 + i * i * 0.003, 300 + i * 26, 0.13, 0.05, { type: 'sawtooth', tuned: false }); chirp(t + 0.3, 0.5, [600, 1000], 0.09); chirp(t + 0.42, 0.55, [700, 1300, 1150], 0.17); glide(music.gain, LEVEL * 0.4, t, 0.3); },
    stars(n, t = now()) { for (let i = 0; i < n; i++) { const u = t + 0.25 + i * 0.17; thud(u, 0.3, 150 + i * 30); metal(u, 0.1, 2100 + i * 450, 0.35); } glide(music.gain, LEVEL * 0.8, t + 1.2, 0.5); },
    full(t = now()) { music.gain.cancelScheduledValues(t); glide(music.gain, LEVEL, t, 0.2); },
  };
}

// Small procedural textures, for the things no model covers.
import * as THREE from 'three';

export function rng(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}
function canvas(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

/** Wood with the grain running along u. */
export const wood = (base, dark, seed = 1) => canvas(512, 256, (g, w, h) => {
  const r = rng(seed);
  g.fillStyle = base; g.fillRect(0, 0, w, h);
  g.strokeStyle = dark;
  for (let i = 0; i < 90; i++) {
    const y = r() * h, amp = 1 + r() * 3, ph = r() * 6.28, f = 1 + Math.floor(r() * 2);
    g.globalAlpha = 0.05 + r() * 0.2;
    g.lineWidth = 0.6 + r() * 2.6;
    g.beginPath();
    for (let x = 0; x <= w; x += 16) g.lineTo(x, y + Math.sin((x / w) * 6.2832 * f + ph) * amp);
    g.stroke();
  }
  for (let k = 0; k < 2; k++) {
    const x = 60 + r() * (w - 120), y = 40 + r() * (h - 80);
    for (let i = 6; i > 0; i--) { g.globalAlpha = 0.12; g.lineWidth = 1.5; g.beginPath(); g.ellipse(x, y, i * 5, i * 2.4, 0, 0, 6.3); g.stroke(); }
  }
});

export const plaster = (seed = 5) => canvas(2048, 1210, (g, w, h) => {
  const r = rng(seed);
  g.fillStyle = '#e6e6dc'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 120; i++) {
    const x = r() * w, y = r() * h, R = 60 + r() * 160, c = r() > 0.5 ? '255,250,236' : '176,172,176';
    const gr = g.createRadialGradient(x, y, 0, x, y, R);
    gr.addColorStop(0, `rgba(${c},.13)`); gr.addColorStop(1, `rgba(${c},0)`);
    g.fillStyle = gr; g.fillRect(x - R, y - R, R * 2, R * 2);
  }
  for (let i = 0; i < 16000; i++) {
    g.fillStyle = r() > 0.5 ? 'rgba(255,255,255,.12)' : 'rgba(110,100,120,.10)';
    g.fillRect(r() * w, r() * h, 1 + r() * 2.4, 1 + r() * 2.4);
  }
  g.lineWidth = 1.4; g.strokeStyle = 'rgba(100,90,110,.28)';
  for (let i = 0; i < 5; i++) {
    let x = r() * w, y = r() * h, a = r() * 6.28;
    g.beginPath(); g.moveTo(x, y);
    for (let k = 0; k < 14; k++) { a += (r() - 0.5) * 1.1; x += Math.cos(a) * 11; y += Math.sin(a) * 11; g.lineTo(x, y); }
    g.stroke();
  }
});

/** A worn oriental rug: borders, a medallion and a woven grain. */
export const rug = () => canvas(1024, 620, (g, w, h) => {
  const r = rng(11), C = ['#3a1c33', '#6b2f3c', '#c49a5c', '#2b2747', '#8a4b3a', '#d8c39a'];
  const band = (m, c) => { g.fillStyle = c; g.fillRect(m, m, w - m * 2, h - m * 2); };
  band(0, C[5]); band(10, C[0]); band(26, C[2]); band(32, C[3]); band(92, C[2]); band(98, C[1]);
  const star = (x, y, R, n, c, k = 0.55) => { g.fillStyle = c; g.beginPath(); for (let i = 0; i <= n * 2; i++) { const a = (i * Math.PI) / n, q = i % 2 ? R * k : R; g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } g.fill(); };
  for (let i = 0; i < 30; i++) for (const y of [62, h - 62]) { const x = 62 + (i * (w - 124)) / 29; star(x, y, 17, 4, i % 2 ? C[2] : C[4]); star(x, y, 7, 4, C[5]); }
  for (let i = 1; i < 16; i++) for (const x of [62, w - 62]) { const y = 62 + (i * (h - 124)) / 16; star(x, y, 17, 4, i % 2 ? C[4] : C[2]); star(x, y, 7, 4, C[5]); }
  for (let i = 0; i < 46; i++) { const x = 130 + r() * (w - 260), y = 130 + r() * (h - 260); star(x, y, 9 + r() * 8, 6, r() > 0.5 ? C[4] : C[0], 0.4); }
  g.save(); g.translate(w / 2, h / 2); g.scale(1.7, 1); g.translate(-w / 2, -h / 2);
  star(w / 2, h / 2, 176, 12, C[2], 0.84); star(w / 2, h / 2, 166, 12, C[3], 0.84); star(w / 2, h / 2, 112, 8, C[4], 0.7); star(w / 2, h / 2, 72, 8, C[5], 0.6); star(w / 2, h / 2, 44, 8, C[1], 0.6);
  g.restore();
  for (let y = 0; y < h; y += 3) { g.fillStyle = `rgba(0,0,0,${0.08 + r() * 0.12})`; g.fillRect(0, y, w, 1.3); }
  for (let i = 0; i < 26000; i++) { g.fillStyle = r() > 0.5 ? 'rgba(255,235,200,.10)' : 'rgba(0,0,0,.16)'; g.fillRect(r() * w, r() * h, 1 + r() * 4, 1.4); }
});

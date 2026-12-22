// Small procedural textures, so there is nothing to download.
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

export const planks = (seed = 3) => canvas(1024, 512, (g, w, h) => {
  const r = rng(seed), rows = 6, ph = h / rows;
  for (let j = 0; j < rows; j++) {
    let x = -r() * 300;
    while (x < w) {
      const len = 340 + r() * 320, l = 17 + r() * 8;
      g.globalAlpha = 1;
      g.fillStyle = `hsl(${22 + r() * 6} ${36 + r() * 8}% ${l}%)`;
      g.fillRect(x, j * ph, len, ph);
      g.strokeStyle = '#1a0f0c';
      for (let i = 0; i < 12; i++) {
        const y = j * ph + r() * ph;
        g.globalAlpha = 0.08 + r() * 0.14; g.lineWidth = 0.6 + r() * 1.6;
        g.beginPath(); g.moveTo(x, y); g.bezierCurveTo(x + len / 3, y + r() * 8 - 4, x + len / 1.5, y + r() * 8 - 4, x + len, y); g.stroke();
      }
      g.globalAlpha = 0.85; g.lineWidth = 3;
      g.strokeRect(x, j * ph, len, ph);
      x += len;
    }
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

export const cover = () => canvas(512, 256, (g, w, h) => {
  const r = rng(9);
  g.fillStyle = '#e8553a'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 2600; i++) { g.fillStyle = r() > 0.5 ? 'rgba(255,190,150,.10)' : 'rgba(80,10,10,.10)'; g.fillRect(r() * w, r() * h, 2, 2); }
  g.strokeStyle = '#f3c35c'; g.lineWidth = 5; g.strokeRect(20, 20, w - 40, h - 40);
  g.lineWidth = 2; g.strokeRect(32, 32, w - 64, h - 64);
  g.fillStyle = '#f3c35c';
  g.beginPath(); g.arc(w / 2, h / 2, 34, 0, 6.3); g.fill();
  g.fillStyle = '#e8553a'; g.beginPath(); g.arc(w / 2 + 14, h / 2 - 7, 30, 0, 6.3); g.fill();
});

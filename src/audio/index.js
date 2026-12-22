// The browser side: start on the first touch, pause when hidden, mute button.
import { createEngine } from './engine.js';

let ctx = null, engine = null, muted = false;
const state = { wall: false, keys: 0, lamp: 0.9 };
const last = {};

function start() {
  if (muted) return;
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    engine = createEngine(ctx);
    engine.lamp(state.lamp); engine.keys(state.keys); if (state.wall) engine.mode(true);
    setInterval(() => { if (ctx.state === 'running') engine.schedule(ctx.currentTime + 0.35); }, 80);
  }
  if (ctx.state !== 'running' && !document.hidden) ctx.resume().catch(() => {});
}
for (const e of ['pointerdown', 'pointerup', 'keydown']) addEventListener(e, start, true);
document.addEventListener('visibilitychange', () => { if (!ctx) return; if (document.hidden) ctx.suspend(); else start(); });

const live = () => engine && !muted && ctx.state === 'running';
/** Play an action sound; `gap` stops one repeating every frame. */
export function sfx(name, args = [], gap = 0) {
  if (!live() || ctx.currentTime - (last[name] ?? -9) < gap) return;
  last[name] = ctx.currentTime; engine[name](...args);
}
export const setWall = (wall) => { if (wall !== state.wall) { state.wall = wall; engine?.mode(wall); } };
export const setKeys = (n) => { state.keys = n; engine?.keys(n); };
export const setLamp = (h) => { if (Math.abs(h - state.lamp) > 0.01) { state.lamp = h; engine?.lamp(h); } };
export function toggleMute() {
  muted = !muted;
  if (muted) ctx?.suspend(); else start();
  return muted;
}
if (import.meta.env.DEV) window.__audio = { get ctx() { return ctx; }, get muted() { return muted; }, last, state };

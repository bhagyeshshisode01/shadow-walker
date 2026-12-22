// The title page. The light follows the pointer and the title's shadow falls away from it,
// carrying Wisp, so the page shows the idea of the game before anyone reads it.
import './style.css';

const home = document.getElementById('home'), title = home.querySelector('h1'), play = document.getElementById('play');
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
let aim = null, x = 0.5, y = 0.8, open = true;

home.addEventListener('pointermove', (e) => { aim = { x: e.clientX / innerWidth, y: e.clientY / innerHeight, t: performance.now() }; });
home.addEventListener('pointerleave', () => { aim = null; });

function frame(ms) {
  if (!open) return;
  // Left alone, the light sways by itself
  const idle = !aim || (ms - aim.t > 4000);
  const tx = idle ? 0.5 + (calm ? 0 : 0.26 * Math.sin(ms / 1900)) : aim.x, r = title.getBoundingClientRect();
  const top = (r.bottom + 10) / innerHeight, ty = clamp(idle ? 0.8 : aim.y, top, 0.95);
  x += (tx - x) * 0.09; y += (ty - y) * 0.09;
  const dx = (r.left + r.width / 2) / innerWidth - x, dy = (r.top + r.height / 2) / innerHeight - y;
  const s = home.style;
  s.setProperty('--lx', `${(x * 100).toFixed(2)}%`); s.setProperty('--ly', `${(y * 100).toFixed(2)}%`);
  s.setProperty('--sx', `${(dx * r.width * 0.3).toFixed(1)}px`); s.setProperty('--sy', `${(dy * r.height * 0.5).toFixed(1)}px`);
  s.setProperty('--far', `${(dx * 70).toFixed(1)}px`);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

let onPlay = null, onExit = null, pending = false;
/** `start` runs on Play (at once if it was already pressed), `stop` when the player comes back here. */
export function connect(start, stop) { onPlay = start; onExit = stop; if (pending) { pending = false; start(); } }

play.addEventListener('click', () => {
  if (!open) return;
  open = false;
  const b = play.getBoundingClientRect();
  home.style.setProperty('--ox', `${b.left + b.width / 2}px`); home.style.setProperty('--oy', `${b.top + b.height / 2}px`);
  home.classList.add('leave'); play.blur();
  setTimeout(() => { if (!open) home.hidden = true; }, 800);
  if (!history.state?.game) history.pushState({ game: true }, ''); // so the browser's back button returns here
  if (onPlay) onPlay(); else pending = true;
});

function show() {
  if (open) return;
  open = true; pending = false; aim = null;
  home.hidden = false; home.getBoundingClientRect(); home.classList.remove('leave');
  play.focus({ preventScroll: true, focusVisible: false });
  requestAnimationFrame(frame);
  onExit?.();
}
addEventListener('popstate', () => { if (!history.state?.game) show(); });
/** Leave the game. Goes through the browser history, so back and exit never pile up. */
export function exit() {
  if (open) return;
  if (history.state?.game) { history.back(); setTimeout(show, 400); } else show();
}

// The game itself is much bigger than this page, so it loads after it
import('./main.js');

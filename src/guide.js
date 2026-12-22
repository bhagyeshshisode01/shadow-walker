// Three frames of the real room, stopped for the player to look at, before the game starts.
import { ui } from './ui.js';

const el = document.getElementById('guide'), $ = (s) => el.querySelector(s);
const touch = matchMedia('(pointer: coarse)').matches;
export const FRAMES = [
  { mode: '3d', title: 'Arrange the room', text: 'Drag the red lamp and the red tables. Their shadows move across the wall.', ok: 'OK' },
  { mode: '2d', title: 'Walk the shadows', text: `Press Walk and Wisp can run on the shadows. ${touch ? 'Hold a side to walk, tap the top half to jump.' : 'Arrow keys to walk, up to jump.'} Light burns him, so cross it in quick jumps.`, ok: 'OK' },
  { mode: '3d', title: 'Ride to the door', text: 'Press Arrange again: Wisp stays put and rides the shadow under him. Collect both keys, then reach the door.', ok: 'Start' },
];

export const guide = { step: -1, get on() { return this.step >= 0; }, get frame() { return FRAMES[this.step]; } };
let tags = [], finish;

function show(i) {
  guide.step = i;
  document.body.classList.toggle('guiding', guide.on);
  el.hidden = !guide.on;
  if (!guide.on) return;
  const f = FRAMES[i];
  $('h2').textContent = f.title; $('p').textContent = f.text; $('.ok').textContent = f.ok;
  [...el.querySelectorAll('.dots i')].forEach((d, n) => d.classList.toggle('on', n === i));
  $('.dots').setAttribute('aria-label', `Step ${i + 1} of ${FRAMES.length}`);
  $('.tags').replaceChildren(); tags = [];
  el.dataset.step = i;
  $('.ok').focus({ preventScroll: true });
}
const end = () => { show(-1); finish(); };
/** Close without starting the game. */
export const closeGuide = () => show(-1);
$('.ok').addEventListener('click', () => (guide.step === FRAMES.length - 1 ? end() : show(guide.step + 1)));
$('.skip').addEventListener('click', end);

export const startGuide = () => new Promise((r) => { finish = r; ui.hint(''); show(0); });

/** Pin labels to points in the room. `list` holds [text, x, y, side, kind], in screen pixels. */
export function pin(list) {
  if (!tags.length) tags = list.map(([text, , , side, kind = '']) => {
    const t = document.createElement('span'); t.className = `tag ${side} ${kind}`; t.textContent = text; $('.tags').append(t); return t;
  });
  list.forEach(([, x, y, side], i) => {
    const w = tags[i].offsetWidth, half = side === 'up' || side === 'down' ? w / 2 : 0;
    const lo = side === 'left' ? w + 20 : half + 8, hi = innerWidth - (side === 'right' ? w + 20 : half + 8);
    tags[i].style.translate = `${Math.min(hi, Math.max(lo, x)).toFixed(1)}px ${y.toFixed(1)}px`;
  });
}

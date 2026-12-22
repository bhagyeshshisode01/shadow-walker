import './style.css';

const $ = (id) => document.getElementById(id);
const hint = $('hint'), moves = $('moves'), clock = $('clock'), win = $('win');
let timer, lastClock = '';

export const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
export const ui = {
  mode: $('mode'), restart: $('restart'), again: $('again'),
  setMode(m) { document.body.dataset.mode = m; },
  hint(text, secs = 0) {
    clearTimeout(timer);
    if (text) hint.textContent = text;
    hint.classList.toggle('on', !!text);
    if (text && secs) timer = setTimeout(() => hint.classList.remove('on'), secs * 1000);
  },
  moves(used, budget) {
    [...moves.children].forEach((d, i) => d.classList.toggle('used', i >= budget - used));
    moves.setAttribute('aria-label', `${budget - used} of ${budget} moves left`);
  },
  shake() { moves.classList.remove('shake'); void moves.offsetWidth; moves.classList.add('shake'); },
  nudge(on) { $('restart').classList.toggle('nudge', on); },
  clock(s) { const t = fmt(s); if (t !== lastClock) clock.textContent = lastClock = t; },
  touch(l, r) { document.querySelector('#touch .l').classList.toggle('on', l); document.querySelector('#touch .r').classList.toggle('on', r); },
  win(stars, used, secs) {
    [...win.querySelectorAll('.stars svg')].forEach((s, i) => s.classList.toggle('on', i < stars));
    win.querySelector('.stars').setAttribute('aria-label', `${stars} of 3 stars`);
    $('win-text').textContent = `${used} moves in ${fmt(secs)}`;
    win.hidden = false; $('again').focus({ preventScroll: true });
  },
  closeWin() { win.hidden = true; },
};

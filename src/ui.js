const $ = (id) => document.getElementById(id);
const hint = $('hint'), held = $('keys'), clock = $('clock'), win = $('win');
let timer, lastClock = '';

export const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
export const ui = {
  mode: $('mode'), restart: $('restart'), again: $('again'), sound: $('sound'), exits: [$('exit'), $('win-home')],
  muted(m) { ui.sound.setAttribute('aria-pressed', String(!m)); },
  setMode(m) { document.body.dataset.mode = m; },
  hint(text, secs = 0) {
    clearTimeout(timer);
    if (document.body.classList.contains('guiding')) return;
    if (text) hint.textContent = text;
    hint.classList.toggle('on', !!text);
    if (text && secs) timer = setTimeout(() => hint.classList.remove('on'), secs * 1000);
  },
  keys(bits) {
    const n = [...held.children].filter((d, i) => d.classList.toggle('on', !!(bits & (1 << i)))).length;
    held.setAttribute('aria-label', `${n} of ${held.children.length} keys`);
  },
  clock(s) { const t = fmt(s); if (t !== lastClock) clock.textContent = lastClock = t; },
  touch(l, r) { document.querySelector('#touch .l').classList.toggle('on', l); document.querySelector('#touch .r').classList.toggle('on', r); },
  /** Which control a finger is on: -1 left, 1 right, 'jump'. Zones are wider than the buttons, so thumbs can be sloppy. */
  control(x, y) {
    const [l, r, j] = [...document.querySelectorAll('#touch span')].map((e) => e.getBoundingClientRect());
    if (!j.width) return y < innerHeight / 2 ? 'jump' : x < innerWidth / 2 ? -1 : 1; // no buttons shown (touchscreen laptop)
    if (y < innerHeight / 2 || x > (r.right + j.left) / 2) return 'jump';
    return x < (l.right + r.left) / 2 ? -1 : 1;
  },
  tapJump() { const j = document.querySelector('#touch .j'); j.classList.add('on'); setTimeout(() => j.classList.remove('on'), 140); },
  win(stars, turns, par, secs) {
    [...win.querySelectorAll('.stars svg')].forEach((s, i) => s.classList.toggle('on', i < stars));
    win.querySelector('.stars').setAttribute('aria-label', `${stars} of 3 stars`);
    $('win-text').textContent = `${turns} rearrangements in ${fmt(secs)}${turns > par ? `. It can be done in ${par}.` : ''}`;
    win.hidden = false; $('again').focus({ preventScroll: true });
  },
  loading(f) { $('loading').style.setProperty('--f', f); },
  loaded() { $('loading').classList.add('off'); setTimeout(() => $('loading').remove(), 900); },
  closeWin() { win.hidden = true; },
};

// Plays Level 1 with the real physics over a grid of arrangements and checks the puzzle holds:
// no solution in 0 or 1 moves, a fair-sized two-move solution, and the obvious move fails.
import { level } from '../src/game/level1.js';
import { shadowPolys, doorCover, DOOR_BLOCKED } from '../src/game/shadows.js';
import { Body, atDoor, TUNE } from '../src/game/physics.js';

const keep = (b) => ({ x: b.x, y: b.y, vx: b.vx, vy: b.vy, grounded: true, air: 0, want: 0, dead: false });

/**
 * Searches jump timings while running right. Returns 'ok' or why it fails.
 * margin > 0 only allows jumps taken that far before an edge, i.e. ones a person makes easily.
 */
export function solve(state, margin = 0) {
  const polys = shadowPolys(state);
  if (doorCover(polys) > DOOR_BLOCKED) return 'door';
  const b = new Body(polys, level.spawn, level.bounds);
  b.x = -5.5; b.vx = TUNE.run; // the run-up along the left cabinet is always flat
  const stack = [keep(b)], seen = new Set();
  let far = -9;
  while (stack.length) {
    const s = stack.pop();
    const key = Math.round(s.x / 0.03) + ':' + Math.round(s.y / 0.1);
    if (seen.has(key)) continue;
    seen.add(key);
    far = Math.max(far, s.x);
    for (const jump of [true, false]) {
      Object.assign(b, s);
      if (jump && margin && !b.tops(s.x + TUNE.w / 2 + margin).some((r) => Math.abs(r[1] - s.y) < 0.2)) continue;
      for (let i = 0; i < 90; i++) {
        b.update(1, jump && i === 0);
        // Landing past the door counts: with the doorway clear, it is a step back to it.
        if (atDoor(b, level.door) || (b.grounded && b.x > level.door.x && Math.abs(b.y - level.door.y) < 0.02)) return 'ok';
        if (b.dead || (b.grounded && i >= 1)) break;
      }
      if (!b.dead && b.grounded) stack.push(keep(b));
    }
  }
  return far < 3 ? 'gap' : 'stuck@' + far.toFixed(1);
}

const lin = ([a, b], n) => Array.from({ length: n }, (_, i) => +(a + ((b - a) * i) / (n - 1)).toFixed(3));
if (process.argv[1].endsWith('check-level.mjs')) {
  const t0 = performance.now(), S = level.start, R = level.range;
  const lamps = lin(R.lamp, 28), books = lin(R.book, 33), cats = lin(R.cat, 8);
  const count = (list) => list.filter((s) => solve({ ...S, ...s }) === 'ok').length;
  const start = solve(S);
  const one = { lamp: count(lamps.map((lamp) => ({ lamp }))), book: count(books.map((book) => ({ book }))), cat: count(cats.map((cat) => ({ cat }))) };
  const lampBook = [];
  for (const lamp of lamps) for (const book of books) if (solve({ ...S, lamp, book }) === 'ok') lampBook.push([lamp, book]);
  const lampCat = count(lamps.flatMap((lamp) => cats.map((cat) => ({ lamp, cat }))));
  const bookCat = count(books.flatMap((book) => cats.map((cat) => ({ book, cat }))));
  const easy = lampBook.filter(([lamp, book]) => solve({ ...S, lamp, book }, 0.05) === 'ok');
  const L = easy.map((p) => p[0]), B = easy.map((p) => p[1]);
  const obvious = solve({ ...S, lamp: R.lamp[0] }), centredFar = solve({ ...S, book: 0 }), centredNear = solve({ ...S, book: 0, lamp: R.lamp[0] });
  console.log({ start, one, lampBook: `${lampBook.length}/${lamps.length * books.length}`, easy: easy.length, lampCat, bookCat,
    easyLamp: [Math.min(...L), Math.max(...L)], easyBook: [Math.min(...B), Math.max(...B)], obvious, centredFar, centredNear, ms: Math.round(performance.now() - t0) });
  const fail = [];
  if (start === 'ok') fail.push('solved without moving anything');
  if (one.lamp + one.book + one.cat) fail.push('a single move solves it');
  if (easy.length < 0.05 * lamps.length * books.length) fail.push('two-move solution is too small a target');
  if (lampCat || bookCat) fail.push('the cat decoy solves it');
  if (obvious === 'ok' || centredNear !== 'door') fail.push('lamp all the way in should hide the door');
  if (fail.length) { console.error('FAIL: ' + fail.join('; ')); process.exit(1); }
  console.log('Level 1 puzzle OK');
}

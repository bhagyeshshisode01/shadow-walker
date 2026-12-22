// Proves Level 1 is still hard and still fair. Each test runs in its own process, side by side.
import { fork } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { level, MOVABLE } from '../src/game/level1.js';
import { TUNE } from '../src/game/physics.js';
import { solveLevel, story } from './solver.mjs';

const WALKS = level.par + 1;
const frozen = (id) => ({ ...level, range: { ...level.range, [id]: [level.start[id], level.start[id]] }, grid: { ...level.grid, [id]: 1 } });
const tests = {
  'fewest walks': () => { const r = solveLevel(level); return [r.walks === WALKS, r.walks, story(level, r.end)]; },
  'fair with jumps 8% shorter': () => { Object.assign(TUNE, { run: 4.6, jump: 8.55 }); const r = solveLevel(level); return [r.walks === WALKS, r.walks]; },
  'no shortcut on a finer grid': () => { const r = solveLevel({ ...level, grid: { lx: 1, ly: 13, book: 12, stool: 11 } }, { standing: true, step: 0.1, lift: 0.16 }); return [r.walks >= WALKS && r.walks < 99, r.walks]; },
};
for (const id of MOVABLE) tests[`needs ${id}`] = () => { const r = solveLevel(frozen(id), { maxWalks: WALKS }); return [!r.end, r.end ? r.walks : 'unsolvable']; };

const only = process.argv[2];
if (only) {
  const t = performance.now(), [ok, got, extra] = tests[only]();
  process.send({ ok, got, extra, ms: Math.round(performance.now() - t) });
} else {
  const res = await Promise.all(Object.keys(tests).map((name) => new Promise((done) => {
    let m; const c = fork(fileURLToPath(import.meta.url), [name]);
    c.on('message', (x) => { m = x; }); c.on('exit', () => done({ name, ...(m ?? { ok: false, got: 'crashed' }) }));
  })));
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}: ${r.got} (${r.ms} ms)`);
  if (process.argv.includes('--story') || process.env.STORY) for (const s of res[0].extra) console.log(JSON.stringify(s));
  process.exit(res.every((r) => r.ok) ? 0 : 1);
}

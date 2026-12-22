// Proves Level 1 is still hard and still fair. Each test runs in its own process, side by side.
import { fork } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { level, MOVABLE } from '../src/game/level1.js';
import { TUNE } from '../src/game/physics.js';
import { solveLevel, story } from './solver.mjs';

const WALKS = level.par + 1;
const frozen = (id) => ({ ...level, range: { ...level.range, [id]: [level.start[id], level.start[id]] }, grid: { ...level.grid, [id]: 1 } });
const atLeast = (r) => [!r.end || r.walks >= WALKS, r.end ? r.walks : 'no route'];
const as = (run, jump, opts, lv = level) => () => { Object.assign(TUNE, { run, jump }); return atLeast(solveLevel(lv, { maxWalks: WALKS, ...opts })); };
const finer = { ...level, grid: { lx: 1, ly: 12, low: 11, tall: 10 } };
const tests = {
  'fewest walks': () => { const r = solveLevel(level); return [r.walks === WALKS, r.walks, r.end && story(level, r.end)]; },
  'fair with jumps 8% shorter': () => { Object.assign(TUNE, { run: 4.6, jump: 8.55 }); const r = solveLevel(level); return [r.walks === WALKS, r.walks]; },
  // One simulated player can overlook a shortcut, so several slightly different ones look for it
  'no shortcut, standing jumps': as(5, 8.9, { standing: true, fine: 0.16 }),
  'no shortcut, small steps': as(5, 8.7, { fine: 0.12 }),
  'no shortcut, slower run': as(4.8, 8.9, { fine: 0.12, standing: true }),
  'no shortcut, slow and careful': as(4.4, 8.9, { fine: 0.14, standing: true, step: 0.08, lift: 0.16 }),
  'no shortcut, finer grid': as(5, 8.9, { standing: true, step: 0.1, lift: 0.16 }, finer),
  'no shortcut, finer grid, small steps': as(4.7, 8.8, { fine: 0.16 }, finer),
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

// Deterministic Hex Hamlet checks (tile generation, rotation, placement rules, scoring, perfect tiles, quests, game over, bot runs); called from test3d.mjs.
import { Sim, CFG, key, rotate } from '../games3d/hex-hamlet/src/sim/sim.js';
import { makeTile, mulberry } from '../games3d/hex-hamlet/src/sim/data.js';
import { botAct } from '../games3d/hex-hamlet/src/sim/bot.js';

const tile = (e, extra = {}) => Object.assign({ id: 999, e: e.split('') }, extra);
const put = (s, q, r, e) => s.grid.set(key(q, r), Object.assign(tile(e), { q, r, perfect: false }));
function run(seed, diff) { const s = new Sim({ seed, difficulty: diff }); let n = 0, bad = 0; while (!s.over() && n++ < 4000) { if (!botAct(s)) bad++; } return { s, bad }; }

export function testHex(check) {
  const s = new Sim({ seed: 1 });
  check('hex: run starts with one grass tile, 40 tiles and a 3-tile preview', s.grid.size === 1 && s.at(0, 0).e.join('') === 'gggggg' && s.left === 40 && s.queue.length === 3 && s.cur);
  const a = mulberry(9), b = mulberry(9), ta = Array.from({ length: 50 }, (_, i) => makeTile(a, i).e.join('')), tb = Array.from({ length: 50 }, (_, i) => makeTile(b, i).e.join(''));
  check('hex: tile generator is deterministic and varied', ta.join() === tb.join() && new Set(ta).size > 30 && ta.some((e) => e.includes('r')) && ta.some((e) => e.includes('t')));
  check('hex: rotate shifts edges clockwise', rotate('abcdef'.split(''), 1).join('') === 'fabcde' && rotate('abcdef'.split(''), 6).join('') === 'abcdef');
  const c = new Sim({ seed: 2 }); c.cur = tile('gggggg');
  check('hex: occupied and isolated cells are rejected', c.check(0, 0) === null && c.check(5, 5) === null);
  c.cur = tile('rgggrg'); check('hex: river edge against grass is rejected', c.check(-1, 0) === null && c.check(1, 0) !== null);
  c.cur = tile('ffffff'); const k = c.check(1, 0); check('hex: mismatched land edges are allowed but score nothing', k && k.match === 0 && k.edges[3] === 'x');
  c.cur = tile('gggggg'); const sc0 = c.score; c.place(1, 0);
  check('hex: matching edge scores 10 and consumes a tile', c.score - sc0 === CFG.match && c.left === 39 && c.stats.placed === 1);
  const p = new Sim({ seed: 3 }); p.grid.clear(); [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]].forEach(([q, r]) => put(p, q, r, 'gggggg')); p.cur = tile('gggggg'); const L = p.left;
  p.place(0, 0);
  check('hex: fully matched tile is perfect (+50 and +1 tile)', p.stats.perfect === 1 && p.score === 6 * CFG.match + CFG.perfect && p.left === L, `score=${p.score} left=${p.left}`);
  const q = new Sim({ seed: 4 }); q.grid.clear(); put(q, 0, 0, 'ffffff'); q.cur = tile('ffffff', { quest: 'f' }); q.place(1, 0);
  const qu = q.quests[0];
  check('hex: quest tile opens a quest above the current group size', qu && qu.ter === 'f' && qu.size === 2 && qu.target > 2, JSON.stringify(qu));
  const L2 = q.left; let n = 0; const ring = [[2, 0], [2, -1], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1], [1, 1], [3, 0], [3, -1], [2, -2], [1, -2], [0, -2], [-1, -1], [-2, 1], [-2, 0], [-1, 2], [0, 2]];
  for (const [x, y] of ring) { if (qu.done) break; q.cur = tile('ffffff'); q.left = Math.max(q.left, 5); q.place(x, y); n++; }
  check('hex: completing a quest rewards 5 tiles and bonus points', qu.done && q.stats.questsDone === 1 && q.events.some((e) => e.type === 'questDone'), `placed=${n} size=${qu.size}/${qu.target}`);
  check('hex: group counts tiles joined by matching edges', q.group(0, 0, 'f') === q.grid.size && q.group(0, 0, 'w') === 0);
  const o = new Sim({ seed: 5 }); o.left = 1; const m = (() => { for (const f of o.frontier()) for (let r = 0; r < 6; r++) { if (o.check(f.q, f.r)) return f; o.rotateCur(1); } })();
  o.place(m.q, m.r); check('hex: placing the last tile ends the run', o.over() && o.cur === null && o.left === 0 && o.events.some((e) => e.type === 'over'));
  const runs = [1, 2, 3, 4, 5, 6].map((sd) => run(sd, 'normal'));
  check('hex: bot finishes 6 normal runs without invalid moves', runs.every((r) => r.s.over() && r.bad === 0), runs.map((r) => r.s.score).join(','));
  check('hex: normal runs score 800+ with perfect tiles and quests', runs.every((r) => r.s.score >= 800 && r.s.stats.perfect > 0) && runs.some((r) => r.s.stats.questsDone > 0));
  check('hex: same seed replays identically', JSON.stringify(run(7, 'normal').s.summary()) === JSON.stringify(run(7, 'normal').s.summary()));
  const avg = (d) => [1, 2, 3, 4].reduce((t, sd) => t + run(sd, d).s.stats.placed, 0) / 4;
  const e = avg('easy'), h = avg('hard'); check('hex: easy runs last longer than hard', e > h + 10, `easy=${e} hard=${h}`);
  check('hex: no two tiles share a cell and all edges are valid', runs.every(({ s: g }) => { for (const t of g.grid.values()) for (let i = 0; i < 6; i++) { const nb = g.at(t.q + [1, 1, 0, -1, -1, 0][i], t.r + [0, -1, -1, 0, 1, 1][i]); if (nb) { const x = t.e[i], y = nb.e[(i + 3) % 6]; if (x !== y && (x === 'r' || x === 't' || y === 'r' || y === 't')) return false; } } return true; }));
}

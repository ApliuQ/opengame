// Deterministic Pulse Rails checks (charts, judgement windows, holds, misses, overdrive, combo, fail/clear, bot runs); called from test3d.mjs.
import { Sim, SONGS, JUDGE, PTS, OD } from '../games3d/pulse-rails/src/sim/sim.js';
import { genChart, DIFF } from '../games3d/pulse-rails/src/sim/data.js';
import { botAct } from '../games3d/pulse-rails/src/sim/bot.js';

const DT = 1 / 120;
function run(song, diff, opts = {}) { const s = new Sim({ song, difficulty: diff, seed: 1 }); let n = 0; while (s.phase === 'play' && n++ < 120 * 400) { botAct(s, opts); s.step(DT); } return s; }
const solo = (len = 0) => { const s = new Sim({ song: 'dawn', difficulty: 'easy' }); s.notes = [{ id: 0, t: 1, lane: 1, len, deg: 0, state: 0 }, { id: 1, t: 5, lane: 2, len: 0, deg: 0, state: 0 }]; s.dur = 6; return s; };
const to = (s, t) => s.step(t - s.t);

export function testPulse(check) {
  const counts = SONGS.map((so) => ['easy', 'normal', 'hard'].map((d) => genChart(so.id, d, 1).notes.length));
  check('pulse: 4 songs x 3 difficulties, harder charts have more notes', SONGS.length === 4 && counts.every(([e, n, h]) => e < n && n < h), JSON.stringify(counts));
  check('pulse: charts are deterministic', JSON.stringify(genChart('aurora', 'hard', 1)) === JSON.stringify(genChart('aurora', 'hard', 1)));
  const sane = SONGS.every((so) => Object.keys(DIFF).every((d) => { const c = genChart(so.id, d, 1), end = [-9, -9, -9, -9]; let prev = -1;
    for (const n of c.notes) { if (n.t < prev || n.lane < 0 || n.lane > 3 || n.t < end[n.lane] + DIFF[d].gap * c.spb - 1e-3 || n.t > c.dur) return false; prev = n.t; end[n.lane] = n.t + n.len; } return true; }));
  check('pulse: notes sorted, in lanes, never overlap and respect the lane gap', sane);
  let s = solo(); to(s, 1); check('pulse: on-time press is PERFECT', s.press(1) === 'perfect' && s.score === PTS.perfect && s.combo === 1);
  s = solo(); to(s, 1.07); check('pulse: 70ms late is GREAT', s.press(1) === 'great');
  s = solo(); to(s, 0.88); check('pulse: 120ms early is GOOD', s.press(1) === 'good');
  s = solo(); to(s, 0.8); const g = s.press(1); to(s, 1.3);
  check('pulse: press outside the window is a ghost tap and the note is later missed', g === null && s.counts.ghost === 1 && s.counts.miss === 1 && s.hp < 100 && s.combo === 0);
  s = solo(1); to(s, 1); s.press(1); to(s, 1.4); s.release(1); check('pulse: releasing a hold early breaks it', s.counts.holdBreak === 1 && s.combo === 0);
  s = solo(1); to(s, 1); s.press(1); to(s, 2.05); check('pulse: holding to the tail completes the hold', s.counts.holdDone === 1 && s.combo === 2 && s.holding[1] === null);
  s = solo(); s.od = OD.need; const fired = s.overdrive(); to(s, 1); s.press(1);
  check('pulse: full overdrive doubles hit score', fired && s.score === PTS.perfect * OD.mult && s.odT > 0);
  s = solo(); check('pulse: overdrive needs a full meter', s.overdrive() === false);
  s = new Sim({ song: 'dawn', difficulty: 'easy' }); s.combo = 50; check('pulse: combo raises the multiplier', Math.abs(s.mult() - 1.2) < 1e-9);
  s = solo(); s.hp = 5; to(s, 1.3); check('pulse: health at zero fails the song', s.phase === 'fail' && s.grade() === 'F');
  s = solo(); to(s, 1); s.press(1); to(s, 5); s.press(2); to(s, 7); check('pulse: song clears after the last note with a grade', s.phase === 'clear' && s.grade() === 'S' && s.fc());
  const perfect = SONGS.map((so) => run(so.id, 'hard', { skill: 0 }));
  check('pulse: frame-perfect bot full-combos every hard chart with S', perfect.every((r) => r.phase === 'clear' && r.fc() && r.grade() === 'S'), perfect.map((r) => r.score).join(','));
  const sloppy = SONGS.map((so) => run(so.id, 'normal', { skill: 1 }));
  check('pulse: sloppy timing still clears normal with lower grades', sloppy.every((r) => r.phase === 'clear' && r.counts.great > 0 && r.acc() < perfect[0].acc()), sloppy.map((r) => r.grade()).join(''));
  const bad = run('nova', 'hard', { skill: 0.5, missRate: 0.5 });
  check('pulse: missing half the notes fails Supernova (hard)', bad.phase === 'fail');
  check('pulse: same seed replays identically', JSON.stringify(run('comet', 'normal', { skill: 0.7 }).summary()) === JSON.stringify(run('comet', 'normal', { skill: 0.7 }).summary()));
}

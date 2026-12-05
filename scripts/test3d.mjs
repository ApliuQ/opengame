// Headless playability tests for the 3D game: deterministic sim + autopilot bot across seeds and skill levels.
import { Sim, mulberry, EMPTY_INPUT } from '../games3d/staff-legend/src/sim/sim.js';
import { Bot } from '../games3d/staff-legend/src/sim/bot.js';
import { groundY, constrain, ARENA } from '../games3d/staff-legend/src/sim/terrain.js';

let fail = 0, pass = 0;
const check = (name, ok, info = '') => { ok ? pass++ : fail++; console.log(`${ok ? 'PASS' : 'FAIL'} ${name} ${info}`); };
const DT = 1 / 60;

// Players spend spirit at shrines; the bot mirrors that (round-robin vit/str/end).
export function shop(s) { let i = 0; while (s.buyUpgrade(['str', 'vit', 'end'][i++ % 3])); }

function playthrough(seed, skill, limit = 1500) {
  const s = new Sim({ seed }); const b = new Bot(skill, mulberry(seed * 99));
  let nan = false;
  while (s.time < limit && s.phase !== 'victory') {
    s.step(DT, b.input(s, DT));
    if (s.menu != null) { shop(s); s.closeMenu(); }
    if (!Number.isFinite(s.player.x + s.player.z + s.player.y + s.player.hp)) { nan = true; break; }
  }
  return { s, nan };
}

// 1. Basic movement and terrain
{
  const s = new Sim({ seed: 1 });
  for (let i = 0; i < 240; i++) s.step(DT, { ...EMPTY_INPUT, mz: -1 });
  check('player walks forward', s.player.z < -8, `z=${s.player.z.toFixed(1)}`);
  check('player stays on ground', Math.abs(s.player.y - groundY(s.player.x, s.player.z)) < 0.01);
  const [x] = constrain(200, -10, 0.5);
  check('terrain constrains out-of-bounds', Math.abs(x) < 40, `x=${x.toFixed(1)}`);
}
// 2. Combat primitives
{
  const s = new Sim({ seed: 2 });
  s.step(DT, { ...EMPTY_INPUT, light: true });
  check('light attack starts', s.player.state === 'attack');
  for (let i = 0; i < 90; i++) s.step(DT, EMPTY_INPUT);
  const st = s.player.st;
  s.step(DT, { ...EMPTY_INPUT, dodge: true, mz: -1 });
  check('dodge costs stamina', s.player.state === 'dodge' && s.player.st < st);
  for (let i = 0; i < 60; i++) s.step(DT, EMPTY_INPUT);
  s.player.hp = 30; const g = s.player.gourd;
  s.step(DT, { ...EMPTY_INPUT, heal: true });
  for (let i = 0; i < 80; i++) s.step(DT, EMPTY_INPUT);
  check('gourd heals', s.player.hp > 30 && s.player.gourd === g - 1, `hp=${Math.round(s.player.hp)}`);
}
// 3. Full playthroughs across skill levels
const res = [];
for (const skill of [1, 0.6, 0.3]) {
  for (const seed of [1, 2, 3]) {
    const { s, nan } = playthrough(seed, skill);
    res.push({ skill, seed, phase: s.phase, t: Math.round(s.time), deaths: s.save.deaths, kills: s.stats.kills });
    check(`playthrough skill=${skill} seed=${seed}`, s.phase === 'victory' && !nan, `t=${Math.round(s.time)}s deaths=${s.save.deaths} kills=${s.stats.kills} perfect=${s.stats.perfect}`);
  }
}
// 4. Difficulty sanity: an idle player must eventually die to the boss (the game is not trivially safe)
{
  const s = new Sim({ seed: 5 });
  s.player.x = ARENA.x; s.player.z = ARENA.z + ARENA.r - 3; s.gate = true; s.phase = 'boss';
  let died = false;
  for (let i = 0; i < 60 * 60 && !died; i++) { s.step(DT, EMPTY_INPUT); if (s.player.state === 'dead') died = true; }
  check('idle player dies in boss arena', died);
}
// 5. Cloud Racer: track geometry, race completion per difficulty, pickups and hazards
{
  const { buildTrack } = await import('../games3d/cloud-racer/src/sim/track.js');
  const { Race, EMPTY, mulberry: mul } = await import('../games3d/cloud-racer/src/sim/race.js');
  const { makeDriver } = await import('../games3d/cloud-racer/src/sim/driver.js');
  const track = buildTrack();
  let minR = Infinity; for (let s = 0; s < track.L; s += 2) minR = Math.min(minR, 1 / Math.max(1e-6, track.curv(s)));
  const a = track.world(0, 0, 0), b = track.world(track.L - 0.01, 0, 0);
  check('racer track closed and smooth', Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < 2 && minR > 30, `L=${Math.round(track.L)} minR=${Math.round(minR)}`);
  const run = (seed, difficulty, inputFn) => {
    const r = new Race({ seed, track, difficulty }), d = makeDriver(mul(seed));
    let nan = false;
    for (let i = 0; i < 60 * 400 && r.phase !== 'results'; i++) {
      r.step(DT, inputFn ? inputFn(r) : d(r, r.player), d); r.events.length = 0;
      if (!r.racers.every((x) => Number.isFinite(x.s + x.x + x.y + x.v))) { nan = true; break; }
    }
    return { r, nan };
  };
  for (const diff of ['easy', 'normal', 'hard']) {
    const { r, nan } = run(11, diff);
    check(`racer bot finishes 3 laps (${diff})`, r.phase === 'results' && r.player.finished && !nan && r.player.finishT > 90 && r.player.finishT < 260, `t=${r.player.finishT.toFixed(1)} rank=${r.player.rank} rings=${r.stats.rings} hits=${r.stats.hits}`);
  }
  const fresh = new Race({ seed: 2, track });
  check('racer ranks valid during countdown', fresh.phase === 'countdown' && fresh.racers.every((x) => x.rank >= 1 && x.rank <= 6), fresh.racers.map((x) => x.rank).join(','));
  const idle = run(12, 'normal', () => EMPTY).r;
  check('racer idle player loses to rivals', idle.player.rank > 1, `rank=${idle.player.rank}`);
  const r = new Race({ seed: 4, track }); r.phase = 'race';
  const rock = r.items.find((it) => it.kind === 'rock'), p = r.player;
  Object.assign(p, { s: rock.s - 1, x: rock.x, y: rock.y, ii: rock.id, v: 60 });
  for (let i = 0; i < 10; i++) r.step(DT, EMPTY);
  check('racer rock hit stuns and slows', r.stats.hits === 1 && p.v < 45, `v=${p.v.toFixed(1)}`);
  const ring = r.items.find((it) => it.kind === 'ring' && it.s > p.s + 50);
  const b0 = p.boost; Object.assign(p, { s: ring.s - 1, x: ring.x, y: ring.y, ii: ring.id, stun: 0 });
  for (let i = 0; i < 10; i++) r.step(DT, EMPTY);
  check('racer ring refills boost', r.stats.rings === 1 && p.boost > b0, `boost ${Math.round(b0)}->${Math.round(p.boost)}`);
}
const avgT = res.filter((r) => r.skill === 1).reduce((a, r) => a + r.t, 0) / 3;
check('expert run length 4-20 min', avgT > 240 && avgT < 1200, `avg=${Math.round(avgT)}s`);
console.log(`\n3D tests: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

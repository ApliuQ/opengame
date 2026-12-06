// Headless playability tests for the 3D game: deterministic sim + autopilot bot across seeds and skill levels.
import { testBastion } from './test3d-bastion.mjs';
import { testMahjong } from './test3d-mahjong.mjs';
import { testHarbor } from './test3d-harbor.mjs';
import { testHex } from './test3d-hex.mjs';
import { testPulse } from './test3d-pulse.mjs';
import { testGolf } from './test3d-golf.mjs';
import { testOutpost } from './test3d-outpost.mjs';
import { testFactory } from './test3d-factory.mjs';
import { testHeist } from './test3d-heist.mjs';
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
// 4b. Spirit lost on death stays at the death site and is reclaimed by walking back to it
{
  const s = new Sim({ seed: 3 });
  for (let i = 0; i < 30; i++) s.step(DT, EMPTY_INPUT);
  s.save.spirit = 200; const dx = s.player.x, dz = s.player.z;
  s.hitPlayer(9999, false, null);
  const dropped = s.save.drop && s.save.drop.spirit === 100 && s.save.spirit === 100;
  for (let i = 0; i < 60 * 5; i++) s.step(DT, EMPTY_INPUT);
  s.player.x = dx; s.player.z = dz; s.step(DT, EMPTY_INPUT);
  check('spirit drop reclaimed at death site', dropped && !s.save.drop && s.save.spirit === 200, `spirit=${s.save.spirit}`);
}
// 4c. Once the Tiger King arena seals, other enemies (e.g. an aggroed Chief) stay outside it
{
  const s = new Sim({ seed: 4 });
  const chief = s.enemies.find((e) => e.kind === 'chief');
  s.player.x = ARENA.x; s.player.z = ARENA.z; s.step(DT, EMPTY_INPUT);
  chief.x = ARENA.x + 2; chief.z = ARENA.z + 2;
  for (let i = 0; i < 30; i++) s.step(DT, EMPTY_INPUT);
  check('sealed arena keeps the Chief out', s.gate && Math.hypot(chief.x - ARENA.x, chief.z - ARENA.z) >= ARENA.r, `d=${Math.hypot(chief.x - ARENA.x, chief.z - ARENA.z).toFixed(1)}`);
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
  // Casual keyboard player: digital steering with a 0.25 s delay, chases 1 in 5 rings and dodges half of the rocks.
  const casual = (seed, ringP, rockP) => {
    const rnd = mul(seed + 31), seen = new Map(), q = [], dz = (v) => (v > 0.3 ? 1 : v < -0.3 ? -1 : 0);
    return (race) => {
      const p = race.player; let tx = Math.max(-9, Math.min(9, -track.curv(p.s + 40) * 260)), ty = 0, rock = null;
      for (let k = 0, i = p.ii, off = p.lapOff; k < 10; k++) {
        const it = race.items[i], ds = it.s + off - p.s; if (ds > 120) break;
        const key = it.id + ':' + off; if (!seen.has(key)) seen.set(key, rnd());
        if (ds > 0 && it.kind === 'ring' && seen.get(key) < ringP) { tx = it.x; ty = it.y; break; }
        if (ds > 0 && ds < 50 && it.kind === 'rock' && seen.get(key) < rockP && Math.hypot(it.x - p.x, it.y - p.y) < it.r + 3) rock = it;
        i++; if (i >= race.items.length) { i = 0; off += track.L; }
      }
      if (rock) tx = rock.x + (p.x >= rock.x ? 1 : -1) * (rock.r + 4);
      const ff = (track.curv(p.s) * p.v * p.v * 0.12) / 46;
      q.push({ steer: dz((tx - p.x) * 0.22 - p.vx * 0.09 + ff), climb: dz((ty - p.y) * 0.3 - p.vy * 0.08), boost: p.boost > 40, brake: false });
      return q.length > 15 ? q.shift() : EMPTY;
    };
  };
  const wins = (diff, mk) => [1, 2, 3, 4, 5, 6].filter((seed) => { const inp = mk(seed); return run(seed, diff, inp).r.player.rank === 1; }).length;
  const easyCasual = wins('easy', (seed) => casual(seed, 0.2, 0.5));
  check('racer casual keyboard player wins Easy', easyCasual >= 5, `${easyCasual}/6 wins`);
  const normalBot = [1, 2, 3, 4, 5, 6].filter((seed) => run(seed, 'normal').r.player.rank === 1).length;
  check('racer skilled bot wins Normal', normalBot >= 5, `${normalBot}/6 wins`);
  const normalCasual = wins('normal', (seed) => casual(seed, 0.2, 0.5));
  check('racer Normal is harder than Easy for the casual player', normalCasual < easyCasual, `${normalCasual}/6 wins`);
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
// ---- Heaven Havoc (horde survival) ----
{
  const { Sim: HSim, EMPTY: HE, CFG: HC, SKILLS: HS } = await import('../games3d/heaven-havoc/src/sim/sim.js');
  const { botInput, botPick } = await import('../games3d/heaven-havoc/src/sim/bot.js');
  const run = (sim, secs, inp) => { for (let i = 0; i < secs * 60 && (sim.phase === 'play' || sim.phase === 'levelup'); i++) { if (sim.phase === 'levelup') sim.choose(inp ? botPick(sim) : 0); sim.step(1 / 60, inp ? botInput(sim) : HE); } return sim; };
  const a = run(new HSim({ seed: 4 }), 60, true), b = run(new HSim({ seed: 4 }), 60, true);
  check('havoc deterministic for equal seeds', JSON.stringify(a.summary()) === JSON.stringify(b.summary()), `kills=${a.kills}`);
  const idle = run(new HSim({ seed: 2 }), 300, false);
  check('havoc idle player is overrun', idle.phase === 'dead', `t=${Math.round(idle.time)}`);
  const t0 = Date.now(), w = run(new HSim({ seed: 1 }), 480, true);
  check('havoc bot defeats Erlang Shen on normal', w.phase === 'victory' && w.boss && w.boss.dead && w.boss.ph2, `t=${Math.round(w.time)} lv=${w.p.level} kills=${w.kills}`);
  check('havoc boss arrives at 5:00', w.time > HC.bossAt, `t=${Math.round(w.time)}`);
  check('havoc sim fast enough (>10x realtime)', (Date.now() - t0) / 1000 < w.time / 10, `${Date.now() - t0}ms for ${Math.round(w.time)}s`);
  check('havoc weapon slots capped', Object.keys(w.skills).filter((k) => HS[k].weapon).length <= HC.maxWeapons, JSON.stringify(w.skills));
  const l = new HSim({ seed: 3 }); l.gainXp(l.p.need); l.step(1 / 60, HE);
  check('havoc level-up offers 3 distinct choices', l.phase === 'levelup' && l.choices.length === 3 && new Set(l.choices.map((c) => c.id)).size === 3, l.choices && l.choices.map((c) => c.id).join(','));
  const vi = l.choices.findIndex((c) => c.id === 'vital'), hp0 = l.p.maxHp, lv0 = Object.values(l.skills).reduce((x, y) => x + y, 0);
  l.choose(Math.max(0, vi));
  check('havoc choose applies skill and resumes', l.phase === 'play' && Object.values(l.skills).reduce((x, y) => x + y, 0) === lv0 + 1 && (vi < 0 || l.p.maxHp === hp0 + 20));
  const d = new HSim({ seed: 5 }); d.spawnEnemy('soldier', d.p.x + 0.3, d.p.z); d.cds.staff = 99; const h0 = d.p.hp;
  d.step(1 / 60, { mx: 1, mz: 0, dash: true }); for (let i = 0; i < 6; i++) d.step(1 / 60, HE);
  check('havoc dash grants invulnerability', d.p.hp === h0 && d.p.dashCd > 0, `hp=${d.p.hp}`);
  const k = new HSim({ seed: 6 }), e = k.spawnEnemy('soldier', k.p.x, k.p.z - 2); e.hp = 1; k.cds.staff = 0; k.step(1 / 60, HE); k.step(1 / 60, HE);
  check('havoc staff kills and drops a gem', e.dead && k.kills === 1 && k.gems.length >= 1, `gems=${k.gems.length}`);
}
// ---- Star Bastion (tower defense roguelite) ----
testBastion(check);

// ---- Neon Mahjong (mahjong roguelike deckbuilder) ----
testMahjong(check);

// ---- Fog Harbor (open-sea fishing adventure) ----
testHarbor(check);

// ---- Hex Hamlet (hex tile-placement builder) ----
testHex(check);

// ---- Pulse Rails (four-lane rhythm game) ----
testPulse(check);

// ---- Wonder Golf (mini-golf) ----
testGolf(check);
testHeist(check);
testOutpost(check);
testFactory(check);
console.log(`\n3D tests: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

// Deterministic Star Bastion checks (tower defense rules, drafting, enemy traits, bot playthroughs); called from test3d.mjs.
import { Sim as BSim } from '../games3d/star-bastion/src/sim/sim.js';
import { botAct } from '../games3d/star-bastion/src/sim/bot.js';
import { composeWave } from '../games3d/star-bastion/src/sim/data.js';
import { PATH } from '../games3d/star-bastion/src/sim/map.js';

export function testBastion(check) {
  const run = (seed, diff, act = true) => { const b = new BSim({ seed, difficulty: diff }); for (let i = 0; i < 60 * 3600 && !b.over(); i++) { if (act) { if (i % 10 === 0 || b.phase !== 'wave') botAct(b); } else { if (b.phase === 'build') b.startWave(); if (b.phase === 'draft') b.choose(0); } b.step(1 / 60); } return b; };
  const free = (s, list) => list.find(([x, z]) => s.canBuild(x, z));
  const corners = [[2, 2], [16, 16], [2, 16], [16, 2], [3, 3], [15, 15], [3, 15], [15, 3]];
  const a = run(11, 'normal'), a2 = run(11, 'normal');
  check('bastion same seed is deterministic', JSON.stringify(a.summary()) === JSON.stringify(a2.summary()), `${a.stats.kills}/${a2.stats.kills}`);
  check('bastion bot defends all 25 waves on normal', a.phase === 'victory' && a.wave === 25, `phase=${a.phase} wave=${a.wave} core=${a.coreHp}`);
  const h = run(3, 'hard'); check('bastion bot survives hard to wave 15+', h.wave >= 15, `phase=${h.phase} wave=${h.wave} core=${h.coreHp}`);
  const idle = run(5, 'normal', false); check('bastion undefended core falls early', idle.phase === 'defeat' && idle.wave <= 4, `wave=${idle.wave}`);
  const b = new BSim({ seed: 2 }), pt = b.map.paths[0].tiles[3];
  check('bastion cannot build on the path', b.map.get(pt[0], pt[1]) === PATH && !b.build('pulse', pt[0], pt[1]));
  const c0 = b.credits, t = b.build('pulse', ...free(b, corners));
  check('bastion build deducts cost', t && b.credits === c0 - 60, `credits=${b.credits}`);
  check('bastion locked tower cannot be built', !b.build('rail', ...free(b, corners)));
  b.credits = 5000; b.upgrade(t.id); b.upgrade(t.id); check('bastion upgrade caps at Lv3', t.lv === 3 && !b.upgrade(t.id));
  const before = b.credits, back = b.sell(t.id); check('bastion sell refunds 100% in the same build phase', back === t.spent && b.credits === before + back);
  const t2 = b.build('pulse', ...free(b, corners)); b.startWave(); for (let i = 0; i < 60 * 120 && b.phase === 'wave'; i++) b.step(1 / 60);
  check('bastion clearing a wave opens a 3-card draft', b.phase === 'draft' && b.choices.length === 3 && new Set(b.choices).size === 3, `${b.phase} ${b.choices}`);
  const sp = t2.spent, back2 = b.sell(t2.id); check('bastion sell after a wave refunds 70%', back2 === Math.round(sp * 0.7), `${back2}/${sp}`);
  const unl = b.choices.findIndex((id) => id.startsWith('u_')), n0 = b.unlocked.size; b.choose(unl >= 0 ? unl : 0);
  check('bastion unlock card adds a tower', unl < 0 || b.unlocked.size === n0 + 1, [...b.unlocked].join());
  check('bastion paths grow after each wave', b.map.paths[0].tiles.length > 14, b.map.paths[0].tiles.length);
  check('bastion boss waves', composeWave(10).some((g) => g.kind === 'titan') && composeWave(20).some((g) => g.kind === 'hive') && composeWave(25).some((g) => g.kind === 'leviathan'));
  check('bastion new rifts open by wave 7', a.map.paths.length >= 2, a.map.paths.length);
  const f = new BSim({ seed: 4 }); f.unlocked.add('mortar'); f.unlocked.add('frost'); f.phase = 'wave'; f.wave = 1;
  const d = f.spawn('drone', 0, 6), g = f.spawn('crawler', 0, 6), m = f.build('mortar', ...free(f, corners));
  m.x = g.x + 5; m.z = g.z; const tg = f.targets(m, 12, false, true);
  check('bastion mortar never targets air units', tg.includes(g) && !tg.includes(d));
  const fr = f.build('frost', ...free(f, corners)); fr.x = g.x; fr.z = g.z + 1; f.fire(fr, f.stat(fr));
  check('bastion frost slows targets', g.slowT > 0 && g.slowK >= 0.4, `k=${g.slowK}`);
  const sp2 = f.spawn('splitter', 0, 5), n1 = f.enemies.length; f.kill(sp2, null);
  check('bastion splitter splits into crawlers on death', f.enemies.length === n1 + 3 && f.enemies.slice(-3).every((e) => e.kind === 'crawler'));
  check('bastion orbital strike has cooldown', f.strike(0, 0) && !f.strike(0, 0) && f.strikeCd > 20);
}

// Deterministic Orbit Factory checks (placement rules, belts, machines, bridges, splitters, milestones, contracts, upgrades, save/load, bot runs); called from test3d.mjs.
import { Sim, W, HUB, MILESTONES, DIFF, BUILD } from '../games3d/orbit-factory/src/sim/sim.js';
import { Bot } from '../games3d/orbit-factory/src/sim/bot.js';

const run = (s, sec) => { for (let i = 0; i < sec * 30; i++) s.tick(1 / 30); };
const all = (s) => { for (const m of MILESTONES) for (const u of m.unlock) s.unlocked.add(u); s.credits = 1e6; return s; };
const line = (s, x0, x1, z, dir) => { for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) s.place('belt', x, z, dir); };
export function testFactory(check) {
  let s = new Sim();
  check('factory: hub covers 3x3 and start credits follow difficulty', s.at(HUB.x, HUB.z).type === 'hub' && s.at(HUB.x + 2, HUB.z + 2).type === 'hub' && s.credits === DIFF.normal.credits && new Sim({ diff: 'hard' }).credits === DIFF.hard.credits);
  check('factory: drills only on ore, rocks block, locked buildings rejected', !s.place('drill', 0, 0, 0) && s.canPlace('belt', 16, 4).why === '岩石阻挡' && !s.place('smelter', 1, 1, 0) && s.place('drill', 9, 6, 1));
  s = new Sim(); s.place('drill', 11, 10, 2); line(s, 11, 18, 11, 1); for (let z = 11; z < 15; z++) s.place('belt', 18, z, 2); s.place('belt', 18, 15, 1); run(s, 40);
  check('factory: drill -> belts -> hub delivers ore and pays credits', s.delivered.iron >= 15 && s.credits > DIFF.normal.credits - 200, `iron ${s.delivered.iron}`);
  s = new Sim(); for (let x = 9; x < 12; x++) s.place('drill', x, 10, 2); line(s, 9, 18, 11, 1); for (let z = 11; z < 15; z++) s.place('belt', 18, z, 2); s.place('belt', 18, 15, 1); run(s, 60);
  check('factory: first milestone unlocks the smelter and grants a point + bonus', s.ms >= 1 && s.unlocked.has('smelter') && s.points >= 1, `ms ${s.ms}`);
  s = all(new Sim()); s.place('belt', 5, 5, 1);
  check('factory: belts refuse items pushed into their front', !s.accepts(s.at(5, 5), 'iron', 3) && s.accepts(s.at(5, 5), 'iron', 1) && s.accepts(s.at(5, 5), 'iron', 2));
  s = all(new Sim()); s.place('smelter', 16, 15, 1); s.place('belt', 17, 15, 1); s.place('belt', 18, 15, 1);
  check('factory: smelter rejects input through its output side', !s.accepts(s.at(16, 15), 'iron', 3) && s.accepts(s.at(16, 15), 'iron', 1) && !s.accepts(s.at(16, 15), 'gear', 1));
  s.give(s.at(16, 15), 'iron', 1); s.give(s.at(16, 15), 'crystal', 2); run(s, 6);
  check('factory: smelter turns iron into ingots and crystal into lenses', s.delivered.ironbar === 1 && s.delivered.lens === 1, JSON.stringify([s.delivered.ironbar, s.delivered.lens]));
  s = all(new Sim()); s.place('assembler', 17, 15, 1, 'gear'); s.place('belt', 18, 15, 1); const a = s.at(17, 15);
  s.give(a, 'ironbar', 1); run(s, 3); const one = s.delivered.gear; s.give(a, 'ironbar', 1); run(s, 3);
  check('factory: assembler waits for the full recipe (2 ingots -> 1 gear)', one === 0 && s.delivered.gear === 1);
  s.cycleRecipe(17, 15); check('factory: E cycles assembler recipe and clears its buffer', a.recipe === 'wire' && Object.keys(a.buf).length === 0);
  s.give(a, 'copperbar', 1); run(s, 3); check('factory: wire recipe makes two wires from one copper ingot', s.delivered.wire === 2);
  s = all(new Sim()); const cx = [14, 13, 15, 12, 16].find((x) => [...Array(11)].every((_, k) => !s.rock[(10 + k) * W + x]));
  line(s, 10, 18, 15, 1); for (let z = 10; z <= 20; z++) s.place('belt', cx, z, 2); s.place('bridge', cx, 15, 0);
  for (let i = 0; i < 40; i++) { if (!s.at(10, 15).item) s.give(s.at(10, 15), 'iron', 1); if (!s.at(cx, 10).item) s.give(s.at(cx, 10), 'copper', 2); run(s, 1); }
  check('factory: bridge lets two belts cross without mixing', s.at(cx, 15).type === 'bridge' && s.delivered.iron > 15 && s.delivered.copper === 0 && s.at(cx, 20).item === 'copper', `x ${cx} iron ${s.delivered.iron} copper ${s.delivered.copper}`);
  s = all(new Sim()); s.place('splitter', 5, 5, 0); s.place('belt', 5, 4, 0); s.place('belt', 6, 5, 1); s.place('belt', 4, 5, 3);
  const got = { n: 0, e: 0, w: 0 }; for (let i = 0; i < 6; i++) { s.give(s.at(5, 5), 'iron', 0); run(s, 1); if (s.at(5, 4).item) { got.n++; s.at(5, 4).item = null; } if (s.at(6, 5).item) { got.e++; s.at(6, 5).item = null; } if (s.at(4, 5).item) { got.w++; s.at(4, 5).item = null; } }
  check('factory: splitter alternates across its three outputs', got.n === 2 && got.e === 2 && got.w === 2, JSON.stringify(got));
  s = new Sim(); const c0 = s.credits; s.place('drill', 9, 6, 1); s.remove(9, 6);
  check('factory: removing refunds 80%', s.credits === c0 - BUILD.drill.cost + Math.floor(BUILD.drill.cost * 0.8) && !s.at(9, 6));
  s = new Sim(); s.points = 1; check('factory: upgrades spend points and raise speed', s.buyUpgrade('belt') && s.mul('belt') > 1 && !s.buyUpgrade('drill'));
  s = new Sim(); s.ms = 2; s.delivered.gear = 10; run(s, 80); const ct = s.contract;
  check('factory: rush contracts appear mid-game', !!ct && ct.n > 0 && ct.reward > 0, ct && `${ct.item} x${ct.n}`);
  if (ct) { const cr = s.credits; for (let i = 0; i < ct.n; i++) s.deliver(ct.item); check('factory: completing a contract pays its reward', s.contractsDone === 1 && s.credits >= cr + ct.reward); }
  s = new Sim(); s.ms = 2; s.delivered.gear = 10; run(s, 80); run(s, 105); check('factory: contracts expire when time runs out', s.contractsFailed >= 1);
  const b1 = new Bot(); s = new Sim({ seed: 9 }); for (let i = 0; i < 30 * 200; i++) { s.tick(1 / 30); if (i % 15 === 0) b1.act(s, 0.5); }
  const l = Sim.load(JSON.parse(JSON.stringify(s.save())));
  check('factory: save/load restores layout, bridges, recipes and progress', l.buildings.length === s.buildings.length && l.ms === s.ms && l.credits === s.credits && l.buildings.filter((b) => b.type === 'bridge').length === s.buildings.filter((b) => b.type === 'bridge').length && l.buildings.filter((b) => b.recipe).map((b) => b.recipe).join() === s.buildings.filter((b) => b.recipe).map((b) => b.recipe).join());
  const r2 = (seed) => { const x = new Sim({ seed }), b = new Bot(); for (let i = 0; i < 30 * 240; i++) { x.tick(1 / 30); if (i % 15 === 0) b.act(x, 0.5); } return JSON.stringify(x.summary()); };
  check('factory: same seed is deterministic', r2(4) === r2(4));
  for (const diff of ['easy', 'normal', 'hard']) {
    const x = new Sim({ diff, seed: 2 }), b = new Bot(); let i = 0; for (; i < 30 * 3600 && !x.won; i++) { x.tick(1 / 30); if (i % 15 === 0) b.act(x, 0.5); }
    check(`factory: bot lights the warp gate on ${diff}`, x.won && x.ms === MILESTONES.length, `t ${Math.round(x.time)}s, buildings ${x.buildings.length}, failed ${b.failed}`);
  }
}

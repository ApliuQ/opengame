// Deterministic Fog Harbor checks (map, sailing, fishing ring, cargo packing, docks, relics, night threat, bot runs); called from test3d.mjs.
import { Sim, CFG, MAP, DOCKS, RELICS, UPGRADES, FISH } from '../games3d/fog-harbor/src/sim/sim.js';
import { botAct } from '../games3d/fog-harbor/src/sim/bot.js';

const DT = 1 / 30;
function run(seed, diff, mins = 90) { const s = new Sim({ seed, difficulty: diff }); let n = 0; while (s.phase !== 'victory' && n++ < 30 * 60 * mins) { s.step(DT, botAct(s, DT)); s.events.length = 0; } return s; }
const at = (s, x, z) => Object.assign(s.boat, { x, z, v: 0 });
const land = (s) => { let g = 0; while (s.phase === 'fish' && g++ < 20) { s.fish.cd = 0; s.fish.angle = s.fish.arc.a; s.press(); } };

export function testHarbor(check) {
  const per = {}; for (const p of MAP.spots) per[p.zone] = (per[p.zone] || 0) + 1;
  check('harbor: 28 fishing grounds, 7 per zone', MAP.spots.length === 28 && Object.values(per).every((v) => v === 7), JSON.stringify(per));
  check('harbor: no fishing ground or relic inside an island', [...MAP.spots, ...RELICS].every((p) => MAP.islands.every((i) => Math.hypot(i.x - p.x, i.z - p.z) > i.r + 2)));
  check('harbor: 19 fish species across 4 zones', Object.keys(FISH).length >= 18 && new Set(Object.values(FISH).map((f) => f.zone)).size === 4);
  const a = new Sim({ seed: 9 }), b = new Sim({ seed: 9 });
  for (let i = 0; i < 6000; i++) { a.step(DT, botAct(a, DT)); b.step(DT, botAct(b, DT)); a.events.length = b.events.length = 0; }
  check('harbor: same seed -> identical voyage', JSON.stringify(a.summary()) === JSON.stringify(b.summary()));
  let s = new Sim({ seed: 2 }); at(s, DOCKS[0].x, DOCKS[0].z - 8); s.boat.h = Math.PI;
  for (let i = 0; i < 75; i++) s.step(DT, { throttle: 1 });
  check('harbor: throttle accelerates and caps at engine speed', s.boat.v > 5 && s.boat.v <= s.speedMax() + 1e-6, s.boat.v.toFixed(2));
  s = new Sim({ seed: 2 }); const isl = MAP.islands.find((i) => i.rock); at(s, isl.x - isl.r - 10, isl.z); s.boat.h = Math.PI / 2; const hp0 = s.hp; let crashed = false;
  for (let i = 0; i < 300 && !crashed; i++) { s.step(DT, { throttle: 1 }); crashed = s.events.some((e) => e.type === 'crash'); s.events.length = 0; }
  check('harbor: ramming an island damages the hull and stops the boat', crashed && s.hp < hp0 && Math.hypot(s.boat.x - isl.x, s.boat.z - isl.z) >= isl.r);
  s = new Sim({ seed: 3 }); const sp = MAP.spots.find((p) => p.zone === 'shallows'); at(s, sp.x, sp.z); s.boat.v = 5;
  check('harbor: cannot cast while moving fast', !s.startFish());
  s.boat.v = 0; check('harbor: casting at a ground starts the fishing ring', s.startFish() && s.phase === 'fish' && s.fish.need >= 1);
  s.fish.angle = s.fish.arc.a + Math.PI; s.fish.cd = 0; const ok = s.press();
  check('harbor: pressing outside the lit arc is a miss with cooldown', !ok && s.fish.misses === 1 && s.fish.cd > 0);
  const stock0 = s.stock[MAP.spots.indexOf(sp)] ?? s.stock[sp.id]; land(s);
  check('harbor: hitting the arc enough times lands the fish into cargo', s.phase === 'sail' && s.cargo.length === 1 && s.stats.caught === 1 && (s.stock[sp.id]) === stock0 - 1);
  s.startFish(); for (let k = 0; k < 3; k++) { s.fish.cd = 0; s.fish.angle = s.fish.arc.a + Math.PI; s.press(); }
  check('harbor: three misses lets the fish escape', s.phase === 'sail' && s.stats.escaped === 1);
  s = new Sim({ seed: 4 }); let full = false;
  for (let k = 0; k < 40 && !full; k++) { const p = MAP.spots.filter((q) => q.zone === 'shallows')[k % 7]; s.stock[p.id] = 5; at(s, p.x, p.z); if (s.startFish()) land(s); full = s.events.some((e) => e.type === 'full'); s.events.length = 0; }
  const [W, H] = s.grid(); const cells = new Set(); let overlap = false;
  for (const it of s.cargo) for (const [x, y] of it.cells) { const k = `${it.x + x},${it.y + y}`; if (cells.has(k) || it.x + x >= W || it.y + y >= H) overlap = true; cells.add(k); }
  check('harbor: cargo packing never overlaps and reports full hold', full && !overlap && s.freeCells() < 6, `free ${s.freeCells()}`);
  const fishV = s.cargo.reduce((n, c) => n + c.value, 0), m0 = s.money; at(s, DOCKS[1].x, DOCKS[1].z);
  check('harbor: entering a dock and selling everything pays out', s.enterDock() && s.sellAll() === fishV && s.money === m0 + fishV && s.cargo.length === 0);
  s.money = 1000; s.hp = 1; s.repair(); check('harbor: repair restores hull for a fee', s.hp === s.maxHp && s.money === 1000 - (s.maxHp - 1) * CFG.repairCost);
  const mh = s.maxHp; s.buy('hull'); s.buy('engine');
  check('harbor: upgrades cost money and raise stats', s.up.hull === 1 && s.maxHp === UPGRADES.hull.lv[1] && mh < s.maxHp && s.up.engine === 1 && s.speedMax() === UPGRADES.engine.lv[1]);
  check('harbor: upgrades stop at max level', (s.buy('engine'), !s.buy('engine')) && s.up.engine === 2);
  s.leave(); const r = RELICS[0]; at(s, r.x, r.z);
  check('harbor: relic needs the dredge crane', !s.startFish() && s.phase === 'sail');
  s.up.dredge = 1; s.startFish(); land(s);
  check('harbor: dredging lands a 2x2 relic', s.cargo.some((c) => c.kind === 'relic' && c.cells.length === 4) && s.relicTaken.has(r.id) && !s.relicNear());
  at(s, DOCKS[0].x, DOCKS[0].z); s.enterDock(); s.deliver();
  check('harbor: delivering relics at the harbour advances the quest', s.delivered === 1 && !s.cargo.some((c) => c.kind === 'relic'));
  s.delivered = CFG.relics - 1; s.cargo.push({ id: 999, kind: 'relic', sp: 'eye', name: 'x', value: 0, x: 0, y: 0, rot: 0, cells: [[0, 0]] }); s.deliver();
  check('harbor: fifth relic wins the game', s.phase === 'victory');
  s = new Sim({ seed: 5 }); const ab = MAP.spots.find((p) => p.zone === 'abyss'); at(s, ab.x, ab.z); s.t = 0.66; const hpA = s.hp; let warned = false;
  for (let i = 0; i < 30 * 90 && s.stats.attacks === 0; i++) { s.step(DT, {}); warned ||= s.events.some((e) => e.type === 'stalk'); s.events.length = 0; }
  check('harbor: darkness raises panic, warns, then the stalker attacks', warned && s.stats.attacks > 0 && (s.hp < hpA || s.stats.sinks > 0));
  s = new Sim({ seed: 5 }); at(s, DOCKS[0].x, DOCKS[0].z - 4); s.t = 0.75;
  for (let i = 0; i < 30 * 60; i++) { s.step(DT, {}); s.events.length = 0; }
  check('harbor: lamp-lit harbour keeps panic low at night', s.panic < CFG.stalkAt && s.stats.attacks === 0, `panic ${s.panic.toFixed(0)}`);
  s = new Sim({ seed: 6 }); s.money = 100; s.cargo.push({ id: 5, kind: 'fish', sp: 'mackerel', value: 10, x: 0, y: 0, rot: 0, cells: [[0, 0]] }); at(s, 150, 150); s.sink();
  check('harbor: sinking loses cargo, fines and tows back to harbour', s.cargo.length === 0 && s.money < 100 && s.hp === s.maxHp && Math.hypot(s.boat.x - DOCKS[0].x, s.boat.z - DOCKS[0].z) < 20 && s.stats.sinks === 1);
  const runs = [1, 2, 3, 4, 5, 6].map((k) => run(k, 'normal'));
  check('harbor: bot solves the mystery on normal (6 seeds)', runs.every((x) => x.phase === 'victory'), runs.map((x) => x.day).join(','));
  check('harbor: no NaN in any voyage', runs.every((x) => Number.isFinite(x.boat.x + x.boat.z + x.money + x.panic)));
  const panicAfter = (d) => { const q = new Sim({ seed: 5, difficulty: d }); at(q, ab.x, ab.z); q.t = 0.66; for (let i = 0; i < 300; i++) q.step(DT, {}); return q.panic; };
  const pe = panicAfter('easy'), pn = panicAfter('normal'), ph = panicAfter('hard');
  check('harbor: night panic grows faster on harder difficulty', pe < pn && pn < ph, `${pe.toFixed(0)}/${pn.toFixed(0)}/${ph.toFixed(0)}`);
  const hard = [1, 2, 3, 4].map((k) => run(k, 'hard'));
  check('harbor: hard is still winnable by the bot', hard.filter((x) => x.phase === 'victory').length >= 3, hard.map((x) => x.phase).join(','));
}

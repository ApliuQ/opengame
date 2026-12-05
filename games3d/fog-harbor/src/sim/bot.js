// Autopilot captain used by tests, the title-screen demo and the in-game autoplay toggle.
import { CFG, DOCKS, FISH, RELICS, RELIC_CELLS, UPGRADES, MAP } from './data.js';

const PRIORITY = ['rod', 'cargo', 'engine', 'dredge', 'rod', 'hull', 'lamp', 'cargo', 'engine', 'dredge', 'lamp', 'hull'];
const wrapPi = (a) => Math.atan2(Math.sin(a), Math.cos(a));

function catchable(sim, zone) { const night = sim.night(); return Object.values(FISH).some((f) => f.zone === zone && f.rod <= sim.rod() && (f.time === 'any' || (f.time === 'night') === night)); }
function pickGoal(sim) {
  const b = sim.boat, held = sim.cargo.some((c) => c.kind === 'relic');
  const dist = (p) => Math.hypot(p.x - b.x, p.z - b.z);
  const nearestDock = (list) => list.reduce((a, d) => (dist(d) < dist(a) ? d : a));
  if (sim.hp < sim.maxHp && sim.hp <= 1) return { kind: 'dock', p: nearestDock(DOCKS) };
  if (held && (sim.freeCells() < 4 || sim.cargo.filter((c) => c.kind === 'relic').length + sim.delivered >= CFG.relics)) return { kind: 'dock', p: DOCKS[0] };
  if (sim.freeCells() < 2 || (sim.night() && sim.panic > 45)) return { kind: 'dock', p: held ? DOCKS[0] : nearestDock(DOCKS) };
  const relic = RELICS.filter((r) => !sim.relicTaken.has(r.id) && r.dredge <= sim.dredge()).sort((a, c) => dist(a) - dist(c))[0];
  if (relic && sim.findSlot(RELIC_CELLS) && !(sim.night() && relic.dredge > 1)) return { kind: 'relic', p: relic };
  const best = MAP.spots.filter((s) => sim.stock[s.id] > 0 && catchable(sim, s.zone) && !(s.zone === 'abyss' && (sim.rod() < 2 || sim.night())))
    .map((s) => ({ s, score: (s.zone === 'abyss' ? 3 : s.zone === 'shallows' ? 1 : 2) * (sim.rod() >= 2 ? 1 : s.zone === 'shallows' ? 1.4 : 1) / (1 + dist(s) / 60) }))
    .sort((a, c) => c.score - a.score)[0];
  if (best) return { kind: 'spot', p: best.s };
  return { kind: 'dock', p: nearestDock(DOCKS) };
}
function steerTo(sim, p) {
  const b = sim.boat, dx = p.x - b.x, dz = p.z - b.z, d = Math.hypot(dx, dz);
  let vx = dx / d, vz = dz / d;
  for (const is of MAP.islands) {
    const ox = b.x - is.x, oz = b.z - is.z, od = Math.hypot(ox, oz) - is.r;
    const ahead = (-ox * Math.sin(b.h) - oz * Math.cos(b.h)) > -is.r;
    if (od < 18 && ahead) { const w = (18 - od) / 18 * 2.2; vx += (ox / (od + is.r)) * w; vz += (oz / (od + is.r)) * w; const side = Math.sign(ox * Math.cos(b.h) - oz * Math.sin(b.h)) || 1; vx += Math.cos(b.h) * side * w * 0.6; vz -= Math.sin(b.h) * side * w * 0.6; }
  }
  const want = Math.atan2(vx, vz), err = wrapPi(want - b.h);
  const slow = d < 16 ? Math.max(0.15, d / 16) : 1;
  return { steer: Math.max(-1, Math.min(1, err * 2.5)), throttle: Math.abs(err) > 1.6 ? 0.25 : slow * (b.v > sim.speedMax() * slow ? 0 : 1), d };
}
export function botAct(sim, dt = 1 / 30) {
  const S = (sim.bot ||= { goal: null, stuck: 0, lastD: 1e9, rev: 0, re: 0 });
  if (sim.phase === 'victory') return {};
  if (sim.phase === 'dock') {
    if (sim.cargo.some((c) => c.kind === 'fish')) { sim.sellAll(); return {}; }
    if (sim.dockAt === 'harbor' && sim.cargo.some((c) => c.kind === 'relic')) { sim.deliver(); return {}; }
    if (sim.hp < sim.maxHp && sim.money >= CFG.repairCost) { sim.repair(); return {}; }
    const seen = {};
    for (const id of PRIORITY) { seen[id] = (seen[id] || 0) + 1; if (sim.up[id] >= seen[id]) continue; if (sim.money >= UPGRADES[id].cost[sim.up[id]] + 15) { sim.buy(id); return {}; } break; }
    S.goal = null; sim.leave(); return {};
  }
  if (sim.phase === 'fish') {
    const f = sim.fish, a = f.arc, rel = Math.atan2(Math.sin(f.angle - a.a), Math.cos(f.angle - a.a));
    if (f.cd <= 0 && Math.abs(rel) < a.w * 0.3) sim.press();
    return {};
  }
  if (S.rev > 0) { S.rev -= dt; return { throttle: -1, steer: S.re }; }
  if (!S.goal || (S.goal.kind === 'spot' && sim.stock[S.goal.p.id] <= 0) || (S.retarget -= dt) <= 0) { S.goal = pickGoal(sim); S.retarget = 4; }
  const g = S.goal, c = steerTo(sim, g.p);
  if (g.kind === 'dock' && c.d < CFG.dockR - 2 && Math.abs(sim.boat.v) < 4) { if (sim.enterDock()) return {}; }
  if (g.kind === 'spot' && c.d < CFG.spotR - 2) { if (Math.abs(sim.boat.v) < CFG.fishMaxSpeed) { if (sim.startFish()) return {}; S.goal = null; } return { throttle: -0.5, steer: 0 }; }
  if (g.kind === 'relic' && c.d < CFG.spotR - 2) { if (Math.abs(sim.boat.v) < CFG.fishMaxSpeed) { if (sim.startFish()) return {}; S.goal = null; } return { throttle: -0.5, steer: 0 }; }
  S.stuck += dt; if (S.stuck > 6) { if (c.d > S.lastD - 4) { S.rev = 1.6; S.re = sim.rng() < 0.5 ? 1 : -1; S.goal = null; } S.lastD = c.d; S.stuck = 0; }
  return { throttle: c.throttle, steer: c.steer };
}

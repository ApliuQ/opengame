// Autoplay pilot for tests and demo mode: potential-field kiting, gem collection, boss telegraph dodging, scripted skill picks.
import { CFG } from './sim.js';

const PRIORITY = ['staff', 'clone', 'fire', 'eye', 'vital', 'might', 'freeze', 'haste', 'regen', 'cloud', 'swift', 'magnet'];
export function botPick(sim, skill = 1) {
  const ch = sim.choices; if (!ch) return 0;
  if (skill < 0.5) return Math.floor(sim.rnd() * ch.length);
  let best = 0, bi = 1e9;
  ch.forEach((c, i) => { const k = PRIORITY.indexOf(c.id); if (k >= 0 && k < bi) { bi = k; best = i; } });
  return best;
}
export function botInput(sim, skill = 1) {
  const p = sim.p, R = CFG.arenaR; let fx = 0, fz = 0, threat = 0; const bossOn = sim.boss && !sim.boss.dead;
  sim.near(p.x, p.z, 8, (e) => {
    if (e.def.boss) return;
    const dx = p.x - e.x, dz = p.z - e.z, d = Math.max(0.4, Math.hypot(dx, dz) - e.r), w = ((e.def.elite ? 3 : 1) * (bossOn ? 0.35 : 1)) / (d * d);
    fx += (dx / d) * w; fz += (dz / d) * w; threat += w;
  });
  for (const s of sim.shots) {
    const dx = p.x - s.x, dz = p.z - s.z, d = Math.hypot(dx, dz); if (d > 6) continue;
    const sv = Math.hypot(s.vx, s.vz), perp = (dx * s.vz - dz * s.vx) / sv;
    if (dx * s.vx + dz * s.vz > 0) { const side = perp >= 0 ? 1 : -1; fx += (s.vz / sv) * side * 0.6; fz += (-s.vx / sv) * side * 0.6; }
  }
  let tgt = null, td = 1e9;
  for (const o of sim.drops) { if (o.kind === 'peach' && p.hp > p.maxHp * 0.8) continue; const d = Math.hypot(o.x - p.x, o.z - p.z); if (d < td) { td = d; tgt = o; } }
  if (!tgt || td > 30) for (const g of sim.gems) { if (g.mag) continue; const d = Math.hypot(g.x - p.x, g.z - p.z); if (d < td && d < 16) { td = d; tgt = g; } }
  if (tgt) { const w = threat > 0.6 ? 0.15 : 0.45; fx += ((tgt.x - p.x) / td) * w; fz += ((tgt.z - p.z) / td) * w; }
  else { const ex = sim.nearest(1, 40)[0]; if (ex) { const d = Math.hypot(ex.x - p.x, ex.z - p.z); if (d > 6) { fx += ((ex.x - p.x) / d) * 0.2; fz += ((ex.z - p.z) / d) * 0.2; } } }
  const r = Math.hypot(p.x, p.z); if (r > R * 0.55) { const k = (r - R * 0.55) * 0.05; fx -= (p.x / r) * k; fz -= (p.z / r) * k; }
  let dash = false; const b = sim.boss;
  if (b && !b.dead) {
    const dx = p.x - b.x, dz = p.z - b.z, d = Math.hypot(dx, dz) || 0.01, a = b.act;
    if (a) {
      if (a.kind === 'sweep') { fx += (dx / d) * 2; fz += (dz / d) * 2; if (d < 5 && a.t > a.wind - 0.25) dash = true; }
      else if (a.kind === 'charge' || a.kind === 'beam') {
        const side = dx * a.dz - dz * a.dx >= 0 ? 1 : -1; fx += a.dz * side * 2.5; fz += -a.dx * side * 2.5;
        if (Math.abs(dx * a.dz - dz * a.dx) < 2 && a.t > a.wind - 0.3 && a.t < a.wind) dash = true;
      }
    } else {
      const want = sim.lv('fire') >= 2 ? 3.4 : 3.8, pull = d > want + 0.6 ? 1.8 : d < want - 1 ? -0.8 : 0;
      fx -= (dx / d) * pull; fz -= (dz / d) * pull;
    }
  }
  if (threat > 2.2 && p.hp < p.maxHp * 0.6) dash = true;
  if (skill < 1) { fx += (sim.rnd() - 0.5) * (1 - skill) * 2; fz += (sim.rnd() - 0.5) * (1 - skill) * 2; if (skill < 0.6) dash = false; }
  const m = Math.hypot(fx, fz);
  return m < 0.05 ? { mx: 0, mz: 0, dash } : { mx: fx / m, mz: fz / m, dash };
}

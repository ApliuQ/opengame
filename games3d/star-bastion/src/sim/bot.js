// Scripted player for tests and the attract mode: places towers by path coverage, upgrades, drafts and calls strikes.
import { GRID, TOWERS } from './data.js';
import { toWorld, EMPTY } from './map.js';
const ORDER = ['pulse', 'frost', 'pulse', 'mortar', 'tesla', 'pulse', 'rail', 'flak', 'mortar', 'tesla', 'rail', 'pulse'];
const PREF = ['u_mortar', 'u_tesla', 'u_rail', 'u_flak', 'g_rof', 'g_crit', 'b_tesla', 'b_mortar', 'b_pulse', 'b_rail', 'g_range', 'g_armor', 'e_bounty', 'e_interest', 'b_flak', 'b_frost', 's_strike', 'e_discount', 'c_shield', 'e_cash', 'c_repair', 'u_frost'];

export function coverage(sim, tx, tz, range) {
  const x = toWorld(tx), z = toWorld(tz), r2 = range * range; let n = 0;
  for (const p of sim.map.paths) for (const [a, b] of p.tiles) { const dx = toWorld(a) - x, dz = toWorld(b) - z; if (dx * dx + dz * dz <= r2) n += 1 + 2 / (1 + p.tiles.length - p.tiles.indexOf(p.tiles.find((t) => t[0] === a && t[1] === b))) * 0; }
  return n;
}
export function bestTile(sim, type) {
  const T = TOWERS[type]; let best = null, bv = 0;
  for (let tz = 0; tz < GRID; tz++) for (let tx = 0; tx < GRID; tx++) {
    if (sim.map.get(tx, tz) !== EMPTY) continue;
    let v = coverage(sim, tx, tz, T.range);
    if (T.minRange) v -= coverage(sim, tx, tz, T.minRange);
    v -= Math.hypot(tx - 9, tz - 9) * 0.05;
    if (v > bv) { bv = v; best = [tx, tz]; }
  }
  return best;
}
export function botAct(sim, skill = 1) {
  if (sim.phase === 'draft') { const c = sim.choices; let i = 0, bi = 99; c.forEach((id, k) => { const r = PREF.indexOf(id); if (r >= 0 && r < bi) { bi = r; i = k; } }); sim.choose(i); return; }
  if (sim.over()) return;
  for (let guard = 0; guard < 6; guard++) {
    const n = sim.towers.length, want = ORDER.slice(0, n + 1).filter((t) => sim.unlocked.has(t)), type = ORDER.find((t, i) => i >= n % ORDER.length && sim.unlocked.has(t)) || 'pulse';
    const up = sim.towers.filter((t) => t.lv < 3).sort((a, b) => b.dmg - a.dmg)[0];
    if (n >= 8 + sim.wave * 0.4 * skill && up && sim.credits >= sim.upgradeCost(up)) { sim.upgrade(up.id); continue; }
    if (sim.credits < sim.cost(type)) break;
    const tile = bestTile(sim, type); if (!tile) break;
    sim.build(type, tile[0], tile[1]); void want;
  }
  if (sim.phase === 'wave' && sim.strikeCd <= 0) {
    let best = null, bv = 0;
    for (const e of sim.enemies) { if (e.dead) continue; let v = 0; for (const o of sim.enemies) if (!o.dead && Math.hypot(o.x - e.x, o.z - e.z) < 3.2) v += o.hp; if (v > bv) { bv = v; best = e; } }
    if (best && bv > 300) sim.strike(best.x, best.z);
  }
  if (sim.phase === 'build') sim.startWave();
}

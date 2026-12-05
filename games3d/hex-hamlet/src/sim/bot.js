// Greedy placement bot: scores every frontier cell and rotation by matched edges, perfect tiles, quest progress and compactness.
import { DIRS, rotate } from './data.js';

export function bestMove(sim) {
  if (sim.phase !== 'play' || !sim.cur) return null;
  let best = null;
  for (const c of sim.frontier()) for (let k = 0; k < 6; k++) {
    const e = rotate(sim.cur.e, k), r = sim.check(c.q, c.r, e); if (!r) continue;
    let s = r.match * 10 + r.nb * 2 - (r.nb - r.match) * 6 + (r.perfect ? 60 : 0);
    for (const [dq, dr] of DIRS) { const o = sim.at(c.q + dq, c.r + dr); if (o && !o.perfect) { let miss = 0; for (let i = 0; i < 6; i++) if (!sim.at(o.q + DIRS[i][0], o.r + DIRS[i][1])) miss++; if (miss === 1) s += 12; } }
    for (const qu of sim.quests) if (!qu.done && e.includes(qu.ter)) for (let i = 0; i < 6; i++) { const o = sim.at(c.q + DIRS[i][0], c.r + DIRS[i][1]); if (o && e[i] === qu.ter && o.e[(i + 3) % 6] === qu.ter) { s += 8; break; } }
    if (!best || s > best.s) best = { q: c.q, r: c.r, k, s };
  }
  return best;
}
export function botAct(sim) {
  const m = bestMove(sim); if (!m) return false;
  if (m.k) sim.rotateCur(m.k);
  return sim.place(m.q, m.r);
}

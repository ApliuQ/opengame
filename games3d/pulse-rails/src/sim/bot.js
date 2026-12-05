// Autoplay: presses each note at its time plus a deterministic per-note offset scaled by `skill` (0 = frame-perfect), holds to the end and fires overdrive.
import { LANES } from './data.js';

const jit = (seed, id) => { let h = (seed * 374761393 + id * 668265263) >>> 0; h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296 - 0.5; };
export function botAct(sim, opts = {}) {
  if (sim.phase !== 'play') return;
  const skill = opts.skill ?? 0.6, missRate = opts.missRate ?? 0, N = sim.notes;
  for (let i = Math.max(0, sim.next - 4); i < N.length && N[i].t <= sim.t + 0.2; i++) {
    const n = N[i]; if (n.state !== 0) continue;
    if (missRate && jit(sim.seed + 99, n.id) + 0.5 < missRate) continue;
    if (sim.t >= n.t + jit(sim.seed, n.id) * 0.16 * skill) sim.press(n.lane);
  }
  for (let L = 0; L < LANES; L++) { const h = sim.holding[L]; if (h && sim.t >= h.t + h.len) sim.release(L); }
  sim.overdrive();
}

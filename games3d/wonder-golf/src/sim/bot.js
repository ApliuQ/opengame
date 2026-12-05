// AI golfer: a wall-aware distance field to the cup scores simulated shots from a coarse angle/power sweep plus a local refinement.
import { stepBall, DT, BALL_R } from './physics.js';

const RES = 0.25;
function cross(a, b, c, d) { const o = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]); return o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0; }
export function distField(C) {
  if (C._df) return C._df;
  const xs = C.h.shape.map((p) => p[0]), zs = C.h.shape.map((p) => p[1]), x0 = Math.min(...xs), z0 = Math.min(...zs);
  const W = Math.ceil((Math.max(...xs) - x0) / RES) + 1, H = Math.ceil((Math.max(...zs) - z0) / RES) + 1, D = new Float32Array(W * H).fill(1e9), ok = new Uint8Array(W * H), cost = new Float32Array(W * H);
  const cx = (i) => x0 + (i % W) * RES + RES / 2, cz = (i) => z0 + Math.floor(i / W) * RES + RES / 2;
  for (let i = 0; i < W * H; i++) { const x = cx(i), z = cz(i), s = C.surface(x, z); ok[i] = C.inside(x, z) && !(s && s.type === 'water') ? 1 : 0; cost[i] = s && s.type === 'sand' ? 3 : 1; }
  const at = (x, z) => { const i = Math.floor((x - x0) / RES), j = Math.floor((z - z0) / RES); return i >= 0 && j >= 0 && i < W && j < H ? j * W + i : -1; };
  const start = at(C.h.cup[0], C.h.cup[1]); D[start] = 0; const open = [start];
  while (open.length) {
    let bi = 0; for (let k = 1; k < open.length; k++) if (D[open[k]] < D[open[bi]]) bi = k; const i = open[bi]; open[bi] = open[open.length - 1]; open.pop();
    const ix = i % W, iz = Math.floor(i / W);
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dz) continue; const jx = ix + dx, jz = iz + dz; if (jx < 0 || jz < 0 || jx >= W || jz >= H) continue; const j = jz * W + jx; if (!ok[j]) continue;
      const a = [cx(i), cz(i)], b = [cx(j), cz(j)]; if (C.walls.some((w) => cross(a, b, [w[0], w[1]], [w[2], w[3]]))) continue;
      const nd = D[i] + Math.hypot(dx, dz) * RES * cost[j]; if (nd < D[j]) { if (D[j] >= 1e9) open.push(j); D[j] = nd; }
    }
  }
  C._df = (x, z) => { const i = at(x, z); return i < 0 || D[i] >= 1e9 ? 99 : D[i]; }; return C._df;
}
export function simShot(C, ball, t0, angle, power, maxT = 14, dt = DT) {
  const b = { x: ball.x, z: ball.z, vx: Math.cos(angle) * power * 9, vz: Math.sin(angle) * power * 9, holed: false, restT: 0, pcd: 0 }, ev = []; let t = t0, el = 0;
  while (el < maxT) { t += dt; el += dt; ev.length = 0; stepBall(C, b, t, dt, ev); if (b.holed) return { holed: true, x: b.x, z: b.z, el }; if (ev.includes('water')) return { water: true, x: ball.x, z: ball.z, el }; if (b.restT > 0.25) break; }
  return { x: b.x, z: b.z, el };
}
const score = (C, r) => (r.holed ? -100 + r.el * 0.05 : r.water ? 500 : distField(C)(r.x, r.z) + (C.surface(r.x, r.z)?.type === 'sand' ? 1.5 : 0));
// Generator: yields between batches so the browser can spread the search over frames. Returns {angle, power, expect}.
export function* planShot(C, ball, t0, opts = {}) {
  const NA = opts.angles || 48, PW = opts.powers || [0.12, 0.2, 0.28, 0.37, 0.47, 0.58, 0.7, 0.84, 1];
  distField(C); let best = { s: 1e9 }, n = 0;
  const base = Math.atan2(C.h.cup[1] - ball.z, C.h.cup[0] - ball.x);
  for (let a = 0; a < NA; a++) for (const p of PW) { const ang = base + (a / NA) * Math.PI * 2, r = simShot(C, ball, t0, ang, p, 14, DT * 2), s = score(C, r); if (s < best.s) best = { s, angle: ang, power: p, r }; if (++n % 24 === 0) yield n; }
  best.s = score(C, best.r = simShot(C, ball, t0, best.angle, best.power));
  for (let it = 0; it < 2; it++) { const da = it ? 0.008 : 0.03, dp = it ? 0.015 : 0.04, b0 = best;
    for (let i = -3; i <= 3; i++) for (let j = -2; j <= 2; j++) { const ang = b0.angle + i * da, p = Math.max(0.05, Math.min(1, b0.power + j * dp)), r = simShot(C, ball, t0, ang, p), s = score(C, r); if (s < best.s) best = { s, angle: ang, power: p, r }; if (++n % 24 === 0) yield n; } }
  return { angle: best.angle, power: best.power, expect: best.r };
}
export function planNow(C, ball, t0, opts) { const g = planShot(C, ball, t0, opts); let r; while (!(r = g.next()).done); return r.value; }
// Human-like error for AI opponents: skill 0 is perfect, 1 is sloppy.
export function blur(plan, skill, rng) { return { angle: plan.angle + (rng() - 0.5) * skill * 0.16, power: Math.max(0.05, Math.min(1, plan.power * (1 + (rng() - 0.5) * skill * 0.25))) }; }
export { BALL_R };

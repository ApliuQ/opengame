// Mini-golf physics: polygon courses with walls, slopes, surfaces, rotating arms, sliding blocks, bumpers, portals and the cup.
export const BALL_R = 0.12, CUP_R = 0.2, G = 9.8, MAX_V = 9, DT = 1 / 240;
export const SURF = { green: 0.9, sand: 4.2, ice: 0.12, boost: 0.9 };
const BOOST = { acc: 14, max: 8.5 };

export function inPoly(p, x, z) { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const [xi, zi] = p[i], [xj, zj] = p[j]; if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c; } return c; }
export const loopSegs = (p) => p.map((a, i) => { const b = p[(i + 1) % p.length]; return [a[0], a[1], b[0], b[1]]; });

export class Course {
  constructor(hole) {
    this.h = hole; this.par = hole.par; this.patches = hole.patches || []; this.blocks = hole.blocks || [];
    this.walls = [...loopSegs(hole.shape), ...this.blocks.flatMap(loopSegs), ...(hole.walls || [])];
    this.mills = hole.mills || []; this.movers = hole.movers || []; this.bumpers = hole.bumpers || []; this.portals = hole.portals || [];
  }
  inside(x, z) { return inPoly(this.h.shape, x, z) && !this.blocks.some((b) => inPoly(b, x, z)); }
  patch(x, z, key) { for (let i = this.patches.length - 1; i >= 0; i--) { const p = this.patches[i]; if (p[key] && inPoly(p.poly, x, z)) return p; } return null; }
  surface(x, z) { const p = this.patch(x, z, 'type'); return p ? p : null; }
  height(x, z) { const p = this.patch(x, z, 'h'); return p ? p.h[0] + p.h[1] * x + p.h[2] * z : 0; }
  grad(x, z) { const p = this.patch(x, z, 'h'); return p ? [p.h[1], p.h[2]] : [0, 0]; }
  millAngle(m, t) { return (m.ph || 0) + m.w * t; }
  moverPos(m, t) { const k = (Math.PI * 2) / m.T, s = 0.5 - 0.5 * Math.cos(k * t + (m.ph || 0)), v = 0.5 * Math.sin(k * t + (m.ph || 0)) * k; return [m.a[0] + (m.b[0] - m.a[0]) * s, m.a[1] + (m.b[1] - m.a[1]) * s, (m.b[0] - m.a[0]) * v, (m.b[1] - m.a[1]) * v]; }
}

function hitSeg(b, x1, z1, x2, z2, rad, e, w, cx, cz, mvx, mvz) {
  const dx = x2 - x1, dz = z2 - z1, L2 = dx * dx + dz * dz; let u = L2 ? ((b.x - x1) * dx + (b.z - z1) * dz) / L2 : 0; u = u < 0 ? 0 : u > 1 ? 1 : u;
  const px = x1 + dx * u, pz = z1 + dz * u; let nx = b.x - px, nz = b.z - pz; const d = Math.hypot(nx, nz), R = BALL_R + rad;
  if (d >= R || d < 1e-9) return false; nx /= d; nz /= d; b.x = px + nx * R; b.z = pz + nz * R;
  const vx0 = mvx - w * (pz - cz), vz0 = mvz + w * (px - cx), rvx = b.vx - vx0, rvz = b.vz - vz0, vn = rvx * nx + rvz * nz;
  if (vn < 0) { const tx = rvx - vn * nx, tz = rvz - vn * nz; b.vx = vx0 + tx * 0.92 - vn * e * nx; b.vz = vz0 + tz * 0.92 - vn * e * nz; }
  return true;
}

// Advances one ball by dt at course time t; pushes event strings into ev.
export function stepBall(C, b, t, dt, ev) {
  if (b.holed) return;
  const s = C.surface(b.x, b.z), type = s ? s.type : 'green';
  if (type === 'water' || !C.inside(b.x, b.z)) { ev.push('water'); b.vx = b.vz = 0; b.wet = true; return; }
  const [gx, gz] = C.grad(b.x, b.z); let ax = -G * gx * 0.71, az = -G * gz * 0.71;
  if (type === 'boost' && b.vx * s.dir[0] + b.vz * s.dir[1] < BOOST.max) { ax += s.dir[0] * BOOST.acc; az += s.dir[1] * BOOST.acc; }
  const cx = C.h.cup[0] - b.x, cz = C.h.cup[1] - b.z, dc = Math.hypot(cx, cz); let sp = Math.hypot(b.vx, b.vz);
  if (dc < 0.45 && dc > 1e-6 && sp < 1.5) { ax += (cx / dc) * 1.2; az += (cz / dc) * 1.2; }
  b.vx += ax * dt; b.vz += az * dt; sp = Math.hypot(b.vx, b.vz);
  const dec = (SURF[type] ?? 0.9) * dt; if (sp > dec) { const k = (sp - dec) / sp; b.vx *= k; b.vz *= k; } else b.vx = b.vz = 0;
  b.x += b.vx * dt; b.z += b.vz * dt;
  let hit = false;
  for (const w of C.walls) hit = hitSeg(b, w[0], w[1], w[2], w[3], 0.04, 0.72, 0, 0, 0, 0, 0) || hit;
  for (const m of C.mills) {
    const a0 = C.millAngle(m, t), n = m.arms || 2; hit = hitSeg(b, m.c[0], m.c[1], m.c[0], m.c[1], 0.22, 0.6, 0, 0, 0, 0, 0) || hit;
    for (let k = 0; k < n; k++) { const a = a0 + (k * Math.PI * 2) / n; hit = hitSeg(b, m.c[0], m.c[1], m.c[0] + Math.cos(a) * m.L, m.c[1] + Math.sin(a) * m.L, 0.07, 0.6, m.w, m.c[0], m.c[1], 0, 0) || hit; }
  }
  for (const m of C.movers) {
    const [px, pz, mvx, mvz] = C.moverPos(m, t), [hx, hz] = m.half, P = [[px - hx, pz - hz], [px + hx, pz - hz], [px + hx, pz + hz], [px - hx, pz + hz]];
    for (let k = 0; k < 4; k++) { const A = P[k], B = P[(k + 1) % 4]; hit = hitSeg(b, A[0], A[1], B[0], B[1], 0, 0.6, 0, 0, 0, mvx, mvz) || hit; }
  }
  for (const u of C.bumpers) {
    let nx = b.x - u.c[0], nz = b.z - u.c[1]; const d = Math.hypot(nx, nz), R = BALL_R + u.r;
    if (d < R && d > 1e-9) { nx /= d; nz /= d; b.x = u.c[0] + nx * R; b.z = u.c[1] + nz * R; const vn = b.vx * nx + b.vz * nz; if (vn < 0) { const out = Math.max(-vn * 1.15, 2.5); b.vx += (-vn + out) * nx; b.vz += (-vn + out) * nz; } ev.push('bump'); hit = true; }
  }
  if (hit) ev.push('hit');
  if (b.pcd > 0) b.pcd -= dt;
  else for (const p of C.portals) if (Math.hypot(b.x - p.a[0], b.z - p.a[1]) < 0.3) { const v = Math.hypot(b.vx, b.vz); b.x = p.b[0]; b.z = p.b[1]; if (p.dir) { b.vx = p.dir[0] * v; b.vz = p.dir[1] * v; } b.pcd = 0.5; ev.push('portal'); break; }
  sp = Math.hypot(b.vx, b.vz); const dc2 = Math.hypot(C.h.cup[0] - b.x, C.h.cup[1] - b.z);
  if (dc2 < CUP_R) { if (sp < 1.9) { b.holed = true; b.vx = b.vz = 0; b.x = C.h.cup[0]; b.z = C.h.cup[1]; ev.push('holed'); return; } b.vx *= 0.995; b.vz *= 0.995; }
  const g2 = C.grad(b.x, b.z), slope = G * Math.hypot(g2[0], g2[1]) * 0.71, s2 = C.surface(b.x, b.z);
  if (sp < 0.06 && slope < 0.5 && !(s2 && s2.type === 'boost')) { b.vx = b.vz = 0; b.restT += dt; } else b.restT = 0;
}

// Closed sky-course spline sampled every metre with a rotation-minimising-free frame (T, R, U) and signed curvature.
export const CONTROL = [
  [0, 0, 0], [0, 12, -260], [90, 46, -500], [330, 60, -640], [600, 20, -600], [760, -24, -380],
  [720, -40, -110], [560, -6, 60], [470, 48, 230], [260, 72, 360], [20, 40, 420], [-200, 6, 330],
  [-300, -20, 130], [-180, -12, 40]
];
const W = 15, H = 9;
function cr(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return p1.map((_, i) => 0.5 * (2 * p1[i] + (-p0[i] + p2[i]) * t + (2 * p0[i] - 5 * p1[i] + 4 * p2[i] - p3[i]) * t2 + (-p0[i] + 3 * p1[i] - 3 * p2[i] + p3[i]) * t3));
}
const norm = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

export function buildTrack(ctrl = CONTROL) {
  const n = ctrl.length, raw = [];
  for (let i = 0; i < n; i++) for (let k = 0; k < 200; k++) raw.push(cr(ctrl[(i - 1 + n) % n], ctrl[i], ctrl[(i + 1) % n], ctrl[(i + 2) % n], k / 200));
  const cum = [0];
  for (let i = 1; i <= raw.length; i++) { const a = raw[i - 1], b = raw[i % raw.length]; cum.push(cum[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2])); }
  const L = Math.floor(cum[raw.length]), N = L;
  const P = new Float32Array(N * 3), T = new Float32Array(N * 3), R = new Float32Array(N * 3), U = new Float32Array(N * 3), K = new Float32Array(N);
  let j = 0;
  for (let i = 0; i < N; i++) {
    const s = (i / N) * cum[raw.length];
    while (cum[j + 1] < s) j++;
    const f = (s - cum[j]) / (cum[j + 1] - cum[j] || 1), a = raw[j], b = raw[(j + 1) % raw.length];
    for (let c = 0; c < 3; c++) P[i * 3 + c] = a[c] + (b[c] - a[c]) * f;
  }
  for (let i = 0; i < N; i++) {
    const a = (i - 2 + N) % N, b = (i + 2) % N;
    const t = norm([P[b * 3] - P[a * 3], P[b * 3 + 1] - P[a * 3 + 1], P[b * 3 + 2] - P[a * 3 + 2]]);
    const r = norm(cross(t, [0, 1, 0])), u = cross(r, t);
    for (let c = 0; c < 3; c++) { T[i * 3 + c] = t[c]; R[i * 3 + c] = r[c]; U[i * 3 + c] = u[c]; }
  }
  for (let i = 0; i < N; i++) {
    const a = (i - 6 + N) % N, b = (i + 6) % N;
    const dt = [T[b * 3] - T[a * 3], T[b * 3 + 1] - T[a * 3 + 1], T[b * 3 + 2] - T[a * 3 + 2]];
    K[i] = (dt[0] * R[i * 3] + dt[1] * R[i * 3 + 1] + dt[2] * R[i * 3 + 2]) / 12;
  }
  const idx = (s) => { const m = ((s % L) + L) % L; const i = Math.floor(m); return [i, (i + 1) % N, m - i]; };
  const lerp3 = (A, s) => { const [i, k, f] = idx(s); return [A[i * 3] + (A[k * 3] - A[i * 3]) * f, A[i * 3 + 1] + (A[k * 3 + 1] - A[i * 3 + 1]) * f, A[i * 3 + 2] + (A[k * 3 + 2] - A[i * 3 + 2]) * f]; };
  return {
    L, N, P, T, R, U, K, W, H,
    curv(s) { const [i, k, f] = idx(s); return K[i] + (K[k] - K[i]) * f; },
    frame(s) { return { p: lerp3(P, s), t: lerp3(T, s), r: lerp3(R, s), u: lerp3(U, s) }; },
    // World position of a point at track distance s with lateral offset x and vertical offset y.
    world(s, x, y) { const p = lerp3(P, s), r = lerp3(R, s), u = lerp3(U, s); return [p[0] + r[0] * x + u[0] * y, p[1] + r[1] * x + u[1] * y, p[2] + r[2] * x + u[2] * y]; }
  };
}

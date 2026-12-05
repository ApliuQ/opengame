// 地形与可行走区域：渲染层与逻辑层共用，保证角色贴地与碰撞一致。
export const hash = (x, z) => {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return s - Math.floor(s);
};
const smooth = (t) => t * t * (3 - 2 * t);
export function noise(x, z) {
  const xi = Math.floor(x), zi = Math.floor(z);
  const xf = smooth(x - xi), zf = smooth(z - zi);
  const a = hash(xi, zi), b = hash(xi + 1, zi), c = hash(xi, zi + 1), d = hash(xi + 1, zi + 1);
  return a + (b - a) * xf + (c - a) * zf + (a - b - c + d) * xf * zf;
}
export function fbm(x, z, oct = 4) {
  let v = 0, amp = 0.5, f = 1;
  for (let i = 0; i < oct; i++) { v += amp * noise(x * f, z * f); f *= 2.03; amp *= 0.5; }
  return v;
}

// 主路径（折线），每段带半宽；玩家只能在路径胶囊或圆形场地内活动。
export const PATH = [
  { x: 0, z: 8, w: 9 },
  { x: 0, z: -20, w: 9 },
  { x: 10, z: -45, w: 15 },   // 狼营
  { x: 6, z: -78, w: 13 },
  { x: 0, z: -92, w: 4.2 },   // 石桥
  { x: 0, z: -118, w: 4.2 },
  { x: -4, z: -135, w: 14 },  // 古寺前院
  { x: -2, z: -165, w: 16 },
  { x: 0, z: -185, w: 8 },    // 第二座土地庙
  { x: 4, z: -210, w: 14 },   // 白狼统领
  { x: 0, z: -232, w: 6 },    // 雾门
  { x: 0, z: -262, w: 6 }
];
export const ARENA = { x: 0, z: -268, r: 27 };
export const BRIDGE = { z0: -90, z1: -120 };

function segDist(px, pz, a, b) {
  const dx = b.x - a.x, dz = b.z - a.z;
  const L = dx * dx + dz * dz;
  let t = L ? ((px - a.x) * dx + (pz - a.z) * dz) / L : 0;
  t = Math.max(0, Math.min(1, t));
  const qx = a.x + dx * t, qz = a.z + dz * t;
  return { d: Math.hypot(px - qx, pz - qz), qx, qz, w: a.w + (b.w - a.w) * t, t };
}

// 返回到路径中心线的信息（用于地形塑形与约束）
export function pathInfo(x, z) {
  let best = null;
  for (let i = 0; i < PATH.length - 1; i++) {
    const s = segDist(x, z, PATH[i], PATH[i + 1]);
    if (!best || s.d - s.w < best.d - best.w) best = Object.assign(s, { seg: i });
  }
  return best;
}

// 是否在可行走区域；arenaOnly 用于 Boss 战封门后
export function constrain(x, z, r = 0.5, arenaOnly = false) {
  const ad = Math.hypot(x - ARENA.x, z - ARENA.z);
  if (arenaOnly) {
    const lim = ARENA.r - r;
    if (ad > lim) { const k = lim / ad; return [ARENA.x + (x - ARENA.x) * k, ARENA.z + (z - ARENA.z) * k]; }
    return [x, z];
  }
  if (ad <= ARENA.r - r) return [x, z];
  const p = pathInfo(x, z);
  const lim = p.w - r;
  if (p.d <= lim) return [x, z];
  // 落在路径外：比较投影到场地与投影到路径哪个更近
  const px = p.qx + (x - p.qx) * (lim / p.d), pz = p.qz + (z - p.qz) * (lim / p.d);
  if (ad < ARENA.r + 6) {
    const k = (ARENA.r - r) / ad;
    const ax = ARENA.x + (x - ARENA.x) * k, az = ARENA.z + (z - ARENA.z) * k;
    if (Math.hypot(ax - x, az - z) < Math.hypot(px - x, pz - z)) return [ax, az];
  }
  return [px, pz];
}

// 地面高度：路径和场地平缓，两侧抬升成山壁；石桥下方是深谷
export function groundY(x, z) {
  const p = pathInfo(x, z);
  const ad = Math.hypot(x - ARENA.x, z - ARENA.z);
  const base = Math.sin(z * 0.018) * 1.6 + fbm(x * 0.05, z * 0.05, 3) * 1.4 - 0.7;
  let off = Math.max(0, p.d - p.w);
  if (ad < ARENA.r + 8) off = Math.min(off, Math.max(0, ad - ARENA.r));
  const onBridge = z < BRIDGE.z0 && z > BRIDGE.z1;
  if (onBridge) {
    // 桥面平直，桥外是深谷
    const deck = 1.2;
    if (Math.abs(x) <= 4.4) return deck;
    const edge = Math.min(z - BRIDGE.z1, BRIDGE.z0 - z);
    return -14 + Math.min(edge, 6) * 0 + fbm(x * 0.2, z * 0.2) * 3 + Math.min(1, Math.abs(x) / 30) * 10;
  }
  const wall = off > 0 ? Math.pow(off, 1.35) * 0.55 + fbm(x * 0.11, z * 0.11, 4) * off * 0.5 : 0;
  return base + wall;
}

// Fog Harbor static data: fixed archipelago, fishing grounds, species with cargo shapes, upgrades and tuning.
export function mulberry(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2f79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export const CFG = {
  worldR: 230, dayLen: 240, startT: 0.08, nightFrom: 0.63, nightTo: 0.97, money: 30,
  accel: 6, drag: 0.9, turn: 1.6, spotR: 7, dockR: 12, fishMaxSpeed: 1.8,
  panicNight: 1.6, panicDecay: 2.5, lightR: 30, stalkAt: 70, stalkEvery: [8, 14], stalkWarn: 3,
  hitSpeed: 3.2, repairCost: 20, relics: 5, sinkFine: 0.1, miss: 1, missCd: 0.6
};
export const ZONES = {
  shallows: { name: '雾港浅湾', color: 0x4aa8b8, depth: '浅' },
  coral: { name: '珊瑚礁海', color: 0x3ac8c0, depth: '中' },
  mangrove: { name: '红树沼泽', color: 0x4a8a5a, depth: '浅' },
  abyss: { name: '寒鸦深渊', color: 0x1a3a6a, depth: '深' }
};
export function zoneAt(x, z) {
  const d = Math.hypot(x, z);
  if (d < 75) return 'shallows';
  if (z < -95) return 'abyss';
  if (x > 55) return 'coral';
  return 'mangrove';
}
export const DOCKS = [
  { id: 'harbor', name: '雾港', x: 0, z: 34, light: true, keeper: true },
  { id: 'coral', name: '珊瑚镇', x: 158, z: -14, light: true },
  { id: 'crow', name: '寒鸦哨站', x: -54, z: -168, light: true },
  { id: 'mangrove', name: '红树村', x: -150, z: 96, light: true }
];
export const LIGHTHOUSE = { x: 14, z: 46 };
// cells are [x, y] in cargo grid units; value in coins; diff = catches of the timing ring needed; spd = needle rad/s.
export const FISH = {
  mackerel: { name: '鲭鱼', zone: 'shallows', cells: [[0, 0], [1, 0]], value: 10, diff: 2, spd: 2.2, rod: 1, time: 'any' },
  goby: { name: '虾虎鱼', zone: 'shallows', cells: [[0, 0]], value: 6, diff: 1, spd: 2.0, rod: 1, time: 'any' },
  flounder: { name: '比目鱼', zone: 'shallows', cells: [[0, 0], [1, 0], [0, 1]], value: 18, diff: 2, spd: 2.5, rod: 1, time: 'day' },
  squid: { name: '鱿鱼', zone: 'shallows', cells: [[0, 0], [1, 0], [2, 0]], value: 26, diff: 3, spd: 2.8, rod: 1, time: 'night' },
  clown: { name: '小丑鱼', zone: 'coral', cells: [[0, 0]], value: 16, diff: 1, spd: 2.6, rod: 1, time: 'day' },
  grouper: { name: '石斑鱼', zone: 'coral', cells: [[0, 0], [1, 0], [0, 1], [1, 1]], value: 48, diff: 3, spd: 2.8, rod: 1, time: 'any' },
  parrot: { name: '鹦嘴鱼', zone: 'coral', cells: [[0, 0], [1, 0], [2, 0]], value: 34, diff: 2, spd: 3.0, rod: 1, time: 'day' },
  eel: { name: '海鳗', zone: 'coral', cells: [[0, 0], [1, 0], [2, 0], [3, 0]], value: 56, diff: 3, spd: 3.4, rod: 2, time: 'night' },
  tuna: { name: '蓝鳍金枪', zone: 'coral', cells: [[0, 0], [1, 0], [2, 0], [0, 1], [1, 1], [2, 1]], value: 130, diff: 4, spd: 3.6, rod: 2, time: 'any' },
  loach: { name: '泥鳅', zone: 'mangrove', cells: [[0, 0], [1, 0]], value: 14, diff: 2, spd: 2.4, rod: 1, time: 'any' },
  mudskip: { name: '弹涂鱼', zone: 'mangrove', cells: [[0, 0]], value: 12, diff: 1, spd: 2.8, rod: 1, time: 'day' },
  crab: { name: '招潮蟹', zone: 'mangrove', cells: [[0, 0], [1, 0], [0, 1], [1, 1]], value: 40, diff: 2, spd: 2.6, rod: 1, time: 'any' },
  gar: { name: '鳄雀鳝', zone: 'mangrove', cells: [[0, 0], [1, 0], [2, 0], [3, 0]], value: 62, diff: 3, spd: 3.2, rod: 2, time: 'any' },
  catfish: { name: '黑鲶', zone: 'mangrove', cells: [[0, 0], [1, 0], [2, 0], [1, 1]], value: 70, diff: 3, spd: 3.0, rod: 1, time: 'night' },
  lantern: { name: '灯笼鱼', zone: 'abyss', cells: [[0, 0], [1, 0], [0, 1]], value: 60, diff: 3, spd: 3.4, rod: 2, time: 'any' },
  ghost: { name: '幽灵鲨', zone: 'abyss', cells: [[0, 0], [1, 0], [2, 0], [1, 1], [2, 1]], value: 140, diff: 4, spd: 3.8, rod: 2, time: 'night' },
  angler: { name: '鮟鱇', zone: 'abyss', cells: [[0, 0], [1, 0], [0, 1], [1, 1]], value: 110, diff: 4, spd: 3.6, rod: 2, time: 'any' },
  oarfish: { name: '皇带鱼', zone: 'abyss', cells: [[0, 0], [1, 0], [2, 0], [3, 0], [4, 0]], value: 220, diff: 5, spd: 4.0, rod: 3, time: 'any' },
  kraken: { name: '大王乌贼', zone: 'abyss', cells: [[0, 0], [1, 0], [2, 0], [3, 0], [0, 1], [1, 1], [2, 1], [3, 1]], value: 380, diff: 5, spd: 4.2, rod: 3, time: 'night' }
};
export const RELICS = [
  { id: 'bell', name: '沉船铜钟', x: 46, z: -40, dredge: 1, story: '铜钟上刻着三十年前失踪的“晨星号”。守灯人沉默了很久。' },
  { id: 'compass', name: '珊瑚罗盘', x: 196, z: 60, dredge: 1, story: '罗盘的指针不指北，而是指向深渊。' },
  { id: 'idol', name: '泥沼神像', x: -186, z: 30, dredge: 1, story: '红树村的老人说，这尊神像曾被用来安抚海里的东西。' },
  { id: 'logbook', name: '船长日志', x: 40, z: -196, dredge: 2, story: '日志最后一页写着：“灯不能灭。”' },
  { id: 'eye', name: '深渊之眼', x: -120, z: -200, dredge: 2, story: '它在你手里微微跳动，像一颗心脏。' }
];
export const RELIC_CELLS = [[0, 0], [1, 0], [0, 1], [1, 1]];
export const UPGRADES = {
  engine: { name: '引擎', desc: '航速', lv: [9, 12, 15], cost: [120, 340] },
  hull: { name: '船体', desc: '耐久', lv: [3, 4, 6], cost: [110, 320] },
  rod: { name: '钓竿', desc: '判定区更宽，可钓深海鱼', lv: [1, 2, 3], cost: [150, 380] },
  cargo: { name: '货舱', desc: '货舱格数', lv: [[5, 3], [6, 4], [7, 5]], cost: [140, 380] },
  lamp: { name: '船灯', desc: '夜间恐慌增长', lv: [1, 0.6, 0.3], cost: [90, 260] },
  dredge: { name: '打捞吊臂', desc: '打捞沉船遗物', lv: [0, 1, 2], cost: [160, 360] }
};
export const DIFF = { easy: { value: 1.25, panic: 0.7, stalk: 0.7 }, normal: { value: 1, panic: 1, stalk: 1 }, hard: { value: 0.9, panic: 1.3, stalk: 1.4 } };

// Fixed archipelago (same for every run) built from a constant seed, keeping docks, relics and the harbour lane clear.
function buildMap() {
  const r = mulberry(90210), islands = [], spots = [];
  const clear = (x, z, pad) => DOCKS.every((d) => Math.hypot(d.x - x, d.z - z) > pad + 16) && RELICS.every((q) => Math.hypot(q.x - x, q.z - z) > pad + 10) && Math.hypot(LIGHTHOUSE.x - x, LIGHTHOUSE.z - z) > pad + 8;
  for (const d of DOCKS) islands.push({ x: d.x + (d.x > 0 ? 10 : d.x < -10 ? -10 : 0), z: d.z + (d.id === 'harbor' ? 16 : d.z > 0 ? 10 : -10), r: 9, h: 6, dock: d.id });
  islands.push({ x: LIGHTHOUSE.x + 3, z: LIGHTHOUSE.z + 4, r: 6, h: 5, light: true });
  let n = 0;
  while (islands.length < 34 && n++ < 3000) {
    const a = r() * Math.PI * 2, d = 40 + r() * 175, x = Math.cos(a) * d, z = Math.sin(a) * d, rad = 6 + r() * 16;
    if (!clear(x, z, rad) || islands.some((i) => Math.hypot(i.x - x, i.z - z) < i.r + rad + 14)) continue;
    islands.push({ x, z, r: rad, h: 4 + r() * rad * 0.9, rock: r() < 0.35 });
  }
  n = 0;
  const per = { shallows: 0, coral: 0, mangrove: 0, abyss: 0 };
  while (spots.length < 28 && n++ < 5000) {
    const a = r() * Math.PI * 2, d = 25 + r() * 200, x = Math.cos(a) * d, z = Math.sin(a) * d, zone = zoneAt(x, z);
    if (per[zone] >= 7 || islands.some((i) => Math.hypot(i.x - x, i.z - z) < i.r + 10) || spots.some((s) => Math.hypot(s.x - x, s.z - z) < 26) || !clear(x, z, 2)) continue;
    per[zone]++; spots.push({ id: spots.length, x, z, zone });
  }
  return { islands, spots };
}
export const MAP = buildMap();
export const rotCells = (cells, rot) => { let c = cells.map(([x, y]) => [x, y]); for (let k = 0; k < rot; k++) c = c.map(([x, y]) => [-y, x]); const mx = Math.min(...c.map((p) => p[0])), my = Math.min(...c.map((p) => p[1])); return c.map(([x, y]) => [x - mx, y - my]); };

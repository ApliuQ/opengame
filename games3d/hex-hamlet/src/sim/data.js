// Static data for Hex Hamlet: terrains, hex directions, tile generator and difficulty.
export function mulberry(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export const TER = {
  g: { name: '草地', color: 0x8cc85a, land: true },
  f: { name: '森林', color: 0x3f8a3c, land: true },
  w: { name: '麦田', color: 0xe8c450, land: true },
  h: { name: '村庄', color: 0xd88a5a, land: true },
  r: { name: '河流', color: 0x4aa8e0, land: false },
  t: { name: '铁路', color: 0x8a7a6a, land: false }
};
export const DIRS = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]];
export const opp = (i) => (i + 3) % 6;
export const key = (q, r) => q + ',' + r;
export const CFG = { match: 10, perfect: 50, perfectTiles: 1, questTiles: 5, questPts: 10, questEvery: 6, maxQuests: 4, preview: 3 };
export const DIFF = { easy: { stack: 50, quest: 0.9 }, normal: { stack: 40, quest: 1 }, hard: { stack: 30, quest: 1.2 } };
export const QUEST_TER = ['f', 'w', 'h', 'r', 't'];
const LAND = ['g', 'g', 'f', 'f', 'f', 'w', 'w', 'h', 'h'];
const rot = (e, k) => e.map((_, i) => e[(i - k + 6) % 6]);
export const rotate = rot;

// Shapes: mono, two-way split, three-way split, river or rail strips (straight, bend, source) and the occasional bridge.
export function makeTile(rng, n) {
  const pick = (a) => a[Math.floor(rng() * a.length)];
  const land = () => pick(LAND);
  const roll = rng();
  let e;
  if (n === 0) e = ['g', 'g', 'g', 'g', 'g', 'g'];
  else if (roll < 0.2) { const a = land(); e = [a, a, a, a, a, a]; }
  else if (roll < 0.5) { const a = land(), b = land(), k = 1 + Math.floor(rng() * 5); e = Array.from({ length: 6 }, (_, i) => (i < k ? a : b)); }
  else if (roll < 0.66) { const a = land(), b = land(), c = land(), k1 = 1 + Math.floor(rng() * 3), k2 = k1 + 1 + Math.floor(rng() * (5 - k1)); e = Array.from({ length: 6 }, (_, i) => (i < k1 ? a : i < k2 ? b : c)); }
  else {
    const s = rng() < 0.62 ? 'r' : 't', a = land(), b = rng() < 0.5 ? a : land();
    e = [a, a, a, b, b, b];
    const shape = rng();
    if (shape < 0.5) { e[0] = s; e[3] = s; } else if (shape < 0.85) { e[0] = s; e[2] = s; } else e[0] = s;
    if (rng() < 0.08) { const o = s === 'r' ? 't' : 'r'; if (e[1] !== 'r' && e[1] !== 't' && e[4] !== 'r' && e[4] !== 't') { e[1] = o; e[4] = o; } }
  }
  return { id: n, e: rot(e, Math.floor(rng() * 6)) };
}

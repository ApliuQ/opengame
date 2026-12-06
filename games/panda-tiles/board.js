// 熊猫茶馆：多层堆叠三消的纯逻辑（关卡生成、遮挡判断、槽位消除），不依赖渲染，便于单测。
export const TW = 82;
export const TH = 90;
export const TYPES = 16;
export const SLOTS = 7;

function mulberry(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// 关卡参数：第 1 关为教学关，之后逐步增加层数与花色
export function levelSpec(level) {
  if (level <= 1) return { types: 3, layers: 1, target: 18 };
  if (level === 2) return { types: 6, layers: 3, target: 48 };
  return { types: Math.min(6 + Math.floor((level - 1) / 2), 12), layers: Math.min(2 + level, 7), target: Math.min(48 + (level - 2) * 15, 150) };
}

// 生成关卡：坐标以棋盘左上角为原点（单位：逻辑像素，tile 中心点）
function generateRaw(level, seed) {
  const rnd = mulberry(seed);
  const spec = levelSpec(level);
  const slots = [];
  for (let L = 0; L < spec.layers; L++) {
    const odd = L % 2 === 1;
    const cols = odd ? 7 : 8;
    const rows = odd ? 6 : 7;
    const shrink = Math.floor(L / 2);
    const p = spec.layers === 1 ? 0.75 : 0.62 - L * 0.03;
    for (let r = shrink; r < rows - shrink; r++) {
      for (let c = 0; c < Math.ceil(cols / 2); c++) {
        if (rnd() > p) continue;
        const mirror = cols - 1 - c;
        for (const cc of c === mirror ? [c] : [c, mirror]) {
          slots.push({ layer: L, x: cc * TW + TW / 2 + (odd ? TW / 2 : 0), y: r * TH + TH / 2 + (odd ? TH / 2 : 0) });
        }
      }
    }
  }
  // 从高层往下裁剪到 target，并保证是 3 的倍数
  slots.sort((a, b) => a.layer - b.layer);
  let n = Math.min(spec.target, slots.length);
  n -= n % 3;
  while (slots.length > n) slots.splice(slots.length - 1 - Math.floor(rnd() * Math.min(slots.length, 6)), 1);
  const bag = [];
  for (let i = 0; bag.length < n; i++) bag.push(i % spec.types, i % spec.types, i % spec.types);
  for (let i = bag.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [bag[i], bag[j]] = [bag[j], bag[i]]; }
  const typeMap = [];
  for (let i = 0; i < TYPES; i++) typeMap.push(i);
  for (let i = typeMap.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [typeMap[i], typeMap[j]] = [typeMap[j], typeMap[i]]; }
  return slots.map((s, i) => ({ id: i, type: typeMap[bag[i]], layer: s.layer, x: s.x, y: s.y, gone: false }));
}

export function isBlocked(t, tiles) {
  for (const o of tiles) {
    if (o.gone || o.layer <= t.layer) continue;
    if (Math.abs(o.x - t.x) < TW - 2 && Math.abs(o.y - t.y) < TH - 2) return true;
  }
  return false;
}

export function freeTiles(tiles) {
  return tiles.filter((t) => !t.gone && !isBlocked(t, tiles));
}

// 把一张牌插入槽位：相同花色挨在一起；返回被消除的花色（无则 -1）
export function insertSlot(tray, tile) {
  let idx = tray.length;
  for (let i = tray.length - 1; i >= 0; i--) if (tray[i].type === tile.type) { idx = i + 1; break; }
  tray.splice(idx, 0, tile);
  const same = tray.filter((t) => t.type === tile.type);
  if (same.length >= 3) {
    for (const s of same.slice(0, 3)) tray.splice(tray.indexOf(s), 1);
    return tile.type;
  }
  return -1;
}

// 洗牌：保留位置，打乱剩余牌的花色
export function shuffleTypes(tiles, rnd = Math.random) {
  const left = tiles.filter((t) => !t.gone);
  const types = left.map((t) => t.type);
  for (let i = types.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [types[i], types[j]] = [types[j], types[i]]; }
  left.forEach((t, i) => { t.type = types[i]; });
}

// 贪心提示：优先选能和槽位凑成三连的空闲牌
export function hint(tiles, tray) {
  const free = freeTiles(tiles);
  if (!free.length) return null;
  const count = {};
  for (const t of tray) count[t.type] = (count[t.type] || 0) + 1;
  free.sort((a, b) => (count[b.type] || 0) - (count[a.type] || 0) || free.filter((f) => f.type === b.type).length - free.filter((f) => f.type === a.type).length);
  return free[0];
}

// 构造式兜底：按随机的合法拆除顺序，每连续 3 张分配同一花色，保证存在解（解序记录在 tiles.solution）
function assignSolvable(tiles, rnd) {
  const ts = tiles.map((t) => Object.assign({}, t, { gone: false }));
  const triples = [];
  for (let i = 0; i < ts.length / 3; i++) triples.push(tiles[i * 3].type);
  for (let i = triples.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [triples[i], triples[j]] = [triples[j], triples[i]]; }
  const order = [];
  while (order.length < ts.length) {
    const free = freeTiles(ts);
    const t = free[Math.floor(rnd() * free.length)];
    t.gone = true;
    t.type = triples[Math.floor(order.length / 3)];
    order.push(t.id);
  }
  const out = ts.map((t) => Object.assign(t, { gone: false }));
  out.solution = order;
  return out;
}

export function greedySolvable(tiles) {
  const ts = tiles.map((t) => Object.assign({}, t));
  const tray = [];
  while (ts.some((x) => !x.gone)) {
    const h = hint(ts, tray);
    h.gone = true;
    insertSlot(tray, h);
    if (tray.length >= SLOTS) return false;
  }
  return true;
}

// 校验一条解序：每一步都必须是可点击的牌，且槽位不溢出
export function verifySolution(tiles, order) {
  const ts = tiles.map((t) => Object.assign({}, t, { gone: false }));
  const byId = new Map(ts.map((t) => [t.id, t]));
  const tray = [];
  for (const id of order) {
    const t = byId.get(id);
    if (!t || t.gone || isBlocked(t, ts)) return false;
    t.gone = true;
    insertSlot(tray, t);
    if (tray.length >= SLOTS) return false;
  }
  return ts.every((t) => t.gone) && tray.length === 0;
}

// 生成关卡：优先选“贪心提示即可通关”的自然布局；都不满足时用构造式分配花色，保证每关必定有解
export function generate(level, seed = level * 7919 + 13) {
  let tiles = null;
  for (let k = 0; k < 40; k++) {
    tiles = generateRaw(level, seed + k * 104729);
    if (greedySolvable(tiles)) return tiles;
  }
  return assignSolvable(tiles, mulberry(seed ^ 0x5bd1e995));
}

// Depth-first search from the current position (board, tray, moved-out buffer). Returns the first move of a full
// clear as { tile } or { buffer: index }, or null when none is found within the node budget.
export function solveMove(tiles, tray, buffer = [], limit = 6000) {
  const ts = tiles.filter((t) => !t.gone);
  const idx = new Map(ts.map((t, i) => [t, i]));
  const above = ts.map((t) => ts.filter((o) => o.layer > t.layer && Math.abs(o.x - t.x) < TW - 2 && Math.abs(o.y - t.y) < TH - 2).map((o) => idx.get(o)));
  const gone = ts.map(() => false);
  const used = buffer.map(() => false);
  const cnt = {};
  for (const e of tray) cnt[e.type] = (cnt[e.type] || 0) + 1;
  let n = tray.length, left = ts.length + buffer.length, nodes = 0, first = null;
  const seen = new Set();
  const rec = (depth) => {
    if (!left) return n === 0;
    if (++nodes > limit) return false;
    const key = gone.map(Number).join('') + used.map(Number).join('') + Object.keys(cnt).filter((k) => cnt[k]).sort().map((k) => k + ':' + cnt[k]).join(',');
    if (seen.has(key)) return false;
    seen.add(key);
    const moves = [];
    ts.forEach((t, i) => { if (!gone[i] && above[i].every((j) => gone[j])) moves.push({ i, type: t.type }); });
    buffer.forEach((e, b) => { if (!used[b]) moves.push({ b, type: e.type }); });
    const avail = {};
    for (const m of moves) avail[m.type] = (avail[m.type] || 0) + 1;
    moves.sort((a, b) => (cnt[b.type] || 0) - (cnt[a.type] || 0) || avail[b.type] - avail[a.type]);
    for (const m of moves) {
      const c = cnt[m.type] || 0;
      if (c < 2 && n + 1 >= SLOTS) continue;
      if (m.b === undefined) gone[m.i] = true; else used[m.b] = true;
      cnt[m.type] = c === 2 ? 0 : c + 1; n += c === 2 ? -2 : 1; left--;
      const ok = rec(depth + 1);
      cnt[m.type] = c; n -= c === 2 ? -2 : 1; left++;
      if (m.b === undefined) gone[m.i] = false; else used[m.b] = false;
      if (ok) { if (!depth) first = m.b === undefined ? { tile: ts[m.i] } : { buffer: m.b }; return true; }
    }
    return false;
  };
  rec(0);
  return first;
}

// Shuffle the remaining board types, preferring a layout the solver can still clear from the current tray.
export function shuffleSolvable(tiles, tray, buffer = [], rnd = Math.random, tries = 30) {
  for (let k = 0; k < tries; k++) {
    shuffleTypes(tiles, rnd);
    if (solveMove(tiles, tray, buffer, 3000)) return true;
  }
  return false;
}

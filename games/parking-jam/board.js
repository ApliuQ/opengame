// 停车场大逃脱：纯逻辑。车辆只能沿车头方向直行，路径畅通即驶离停车场；生成的关卡保证有解。
export const COLS = 6;
export const ROWS = 9;
export const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]];
export const COLORS = ['red', 'blue', 'green', 'yellow', 'purple', 'orange'];

export function cells(c) {
  const out = [];
  const vert = c.dir % 2 === 0;
  for (let i = 0; i < c.len; i++) out.push(vert ? [c.x, c.y + i] : [c.x + i, c.y]);
  return out;
}

export function occupancy(cars) {
  const g = new Map();
  for (const c of cars) if (!c.out) for (const [x, y] of cells(c)) g.set(x + ',' + y, c);
  return g;
}

// 车头所在格子
export function head(c) {
  const vert = c.dir % 2 === 0;
  if (vert) return c.dir === 0 ? [c.x, c.y] : [c.x, c.y + c.len - 1];
  return c.dir === 3 ? [c.x, c.y] : [c.x + c.len - 1, c.y];
}

// 返回 {free, dist, blocker}：free 表示可直接驶出；dist 为碰到障碍前能前进的格数
export function probe(c, cars, occ = occupancy(cars)) {
  const [dx, dy] = DIRS[c.dir];
  let [x, y] = head(c);
  let dist = 0;
  for (;;) {
    x += dx;
    y += dy;
    if (x < 0 || y < 0 || x >= COLS || y >= ROWS) return { free: true, dist, blocker: null };
    const o = occ.get(x + ',' + y);
    if (o && o !== c) return { free: false, dist, blocker: o };
    dist++;
  }
}

export function solvable(cars) {
  const cs = cars.map((c) => Object.assign({}, c, { out: false }));
  let progress = true;
  while (progress) {
    progress = false;
    const occ = occupancy(cs);
    for (const c of cs) if (!c.out && probe(c, cs, occ).free) { c.out = true; progress = true; break; }
  }
  return cs.every((c) => c.out);
}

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

export function levelCars(level) { return Math.min(5 + level * 2, 24); }

export function generate(level, seed = level * 9973 + 7) {
  const want = levelCars(level);
  let best = null;
  for (let attempt = 0; attempt < 300; attempt++) {
    const rnd = mulberry(seed + attempt * 7919);
    const cars = [];
    let tries = 0;
    while (cars.length < want && tries++ < 600) {
      const dir = Math.floor(rnd() * 4);
      const len = level >= 3 && rnd() < 0.18 ? 3 : 2;
      const vert = dir % 2 === 0;
      const x = Math.floor(rnd() * (vert ? COLS : COLS - len + 1));
      const y = Math.floor(rnd() * (vert ? ROWS - len + 1 : ROWS));
      const c = { id: cars.length, x, y, dir, len, color: len === 3 ? 'bus' : COLORS[Math.floor(rnd() * COLORS.length)], out: false };
      const occ = occupancy(cars);
      if (cells(c).some(([cx, cy]) => occ.has(cx + ',' + cy))) continue;
      // 避免两车车头相对、紧贴形成死锁
      cars.push(c);
      if (!solvable(cars)) cars.pop();
    }
    const occ = occupancy(cars);
    const freeNow = cars.filter((c) => probe(c, cars, occ).free).length;
    const score = cars.length - Math.max(0, freeNow - Math.ceil(cars.length / 3)) * 2;
    if (!best || score > best.score) best = { cars, score };
    if (cars.length >= want && freeNow <= Math.ceil(cars.length / 3)) break;
  }
  best.cars.forEach((c, i) => { c.id = i; });
  return best.cars;
}

// 喵厨合成的物理世界：纯逻辑、无渲染，可在 Node 中做确定性测试。
export const DISHES = [
  { name: '汤圆', r: 32, color: '#fff4e0' },
  { name: '饺子', r: 38, color: '#ffe3a3' },
  { name: '烧卖', r: 46, color: '#ffd23f' },
  { name: '虾饺', r: 52, color: '#ffc2c2' },
  { name: '小笼包', r: 62, color: '#f5deb3' },
  { name: '叉烧包', r: 74, color: '#ff8a65' },
  { name: '蛋挞', r: 86, color: '#ffb300' },
  { name: '月饼', r: 98, color: '#e69138' },
  { name: '蒸笼点心', r: 112, color: '#c8a165' },
  { name: '北京烤鸭', r: 126, color: '#d84315' },
  { name: '满汉全席', r: 146, color: '#ffd700' },
];
// Container depth (danger line to floor) per difficulty; shallower trays overflow sooner.
export const TRAY_DEPTH = { chill: 960, classic: 800, hard: 720 };
export const MAX_LEVEL = DISHES.length - 1;
export const mergeScore = (level) => ((level + 1) * (level + 2)) / 2 * 10;

export class World {
  constructor(o = {}) {
    this.left = o.left || 40;
    this.right = o.right || 680;
    this.floor = o.floor || 1200;
    this.gravity = o.gravity || 2600;
    this.bounce = o.bounce !== undefined ? o.bounce : 0.12;
    this.bodies = [];
    this.nextId = 1;
    this.events = [];
  }
  add(level, x, y, vy = 0) {
    const r = DISHES[level].r;
    const b = { id: this.nextId++, level, r, x: Math.max(this.left + r, Math.min(this.right - r, x)), y, vx: 0, vy, angle: 0, age: 0, scale: 1, dead: false };
    this.bodies.push(b);
    return b;
  }
  remove(b) {
    b.dead = true;
    this.bodies = this.bodies.filter((x) => x !== b);
  }
  step(dt) {
    const SUB = 4;
    const h = dt / SUB;
    const list = this.bodies;
    const merges = [];
    const merging = new Set();
    for (let s = 0; s < SUB; s++) {
      for (const b of list) {
        b.vy += this.gravity * h;
        b.vx *= 0.996;
        b.x += b.vx * h;
        b.y += b.vy * h;
        b.age += h;
        b.angle += (b.vx / b.r) * h;
        if (b.x - b.r < this.left) { b.x = this.left + b.r; b.vx = Math.abs(b.vx) * this.bounce; }
        if (b.x + b.r > this.right) { b.x = this.right - b.r; b.vx = -Math.abs(b.vx) * this.bounce; }
        if (b.y + b.r > this.floor) {
          b.y = this.floor - b.r;
          if (b.vy > 0) b.vy = -b.vy * this.bounce;
          b.vx *= 0.97;
        }
      }
      for (let it = 0; it < 2; it++) {
        for (let i = 0; i < list.length; i++) {
          const a = list[i];
          for (let j = i + 1; j < list.length; j++) {
            const c = list[j];
            const dx = c.x - a.x;
            const dy = c.y - a.y;
            const rs = a.r + c.r;
            const d2 = dx * dx + dy * dy;
            if (d2 >= rs * rs) continue;
            if (a.level === c.level && !merging.has(a) && !merging.has(c)) {
              merging.add(a); merging.add(c);
              merges.push([a, c]);
              continue;
            }
            const d = Math.sqrt(d2) || 0.01;
            const nx = dx / d;
            const ny = dy / d;
            const ov = rs - d;
            const ma = a.r * a.r;
            const mc = c.r * c.r;
            const tot = ma + mc;
            a.x -= nx * ov * (mc / tot);
            a.y -= ny * ov * (mc / tot);
            c.x += nx * ov * (ma / tot);
            c.y += ny * ov * (ma / tot);
            const rv = (c.vx - a.vx) * nx + (c.vy - a.vy) * ny;
            if (rv < 0) {
              const jn = (-(1 + this.bounce) * rv) / (1 / ma + 1 / mc);
              a.vx -= (jn / ma) * nx; a.vy -= (jn / ma) * ny;
              c.vx += (jn / mc) * nx; c.vy += (jn / mc) * ny;
              const tx = -ny;
              const ty = nx;
              const rt = (c.vx - a.vx) * tx + (c.vy - a.vy) * ty;
              const jt = (rt * 0.08) / (1 / ma + 1 / mc);
              a.vx += (jt / ma) * tx; a.vy += (jt / ma) * ty;
              c.vx -= (jt / mc) * tx; c.vy -= (jt / mc) * ty;
            }
          }
        }
      }
    }
    for (const [a, c] of merges) {
      this.bodies = this.bodies.filter((x) => x !== a && x !== c);
      a.dead = c.dead = true;
      const x = (a.x + c.x) / 2;
      const y = (a.y + c.y) / 2;
      if (a.level < MAX_LEVEL) {
        const nb = this.add(a.level + 1, x, y);
        nb.vx = (a.vx + c.vx) * 0.25;
        nb.vy = Math.min(0, (a.vy + c.vy) * 0.25) - 120;
        nb.scale = 0.55;
        nb.age = 1;
        this.events.push({ type: 'merge', level: a.level + 1, x, y, body: nb, score: mergeScore(a.level + 1) });
      } else {
        this.events.push({ type: 'mega', level: MAX_LEVEL, x, y, score: mergeScore(MAX_LEVEL) * 4 });
      }
    }
  }
  kineticEnergy() {
    let e = 0;
    for (const b of this.bodies) e += b.vx * b.vx + b.vy * b.vy;
    return e / Math.max(1, this.bodies.length);
  }
}

export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

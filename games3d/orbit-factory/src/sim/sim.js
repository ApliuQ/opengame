// Orbit Factory simulation: tile grid, buildings, belt transport, machine processing, hub deliveries, milestones, contracts and upgrades. Deterministic fixed-step.
import { W, H, HUB, DIRS, ITEMS, PATCHES, ROCKS, BUILD, SMELT, RECIPES, RECIPE_ORDER, MILESTONES, UPGRADES, DIFF, CFG } from './data.js';
export * from './data.js';
export function mulberry(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export const inside = (x, z) => x >= 0 && z >= 0 && x < W && z < H;
const MACHINES = new Set(['smelter', 'assembler']);

export class Sim {
  constructor({ diff = 'normal', seed = 1 } = {}) {
    this.diffId = DIFF[diff] ? diff : 'normal'; this.diff = DIFF[this.diffId]; this.rng = mulberry(seed);
    this.ore = new Array(W * H).fill(null); this.rock = new Array(W * H).fill(false); this.grid = new Array(W * H).fill(null);
    for (const [item, x0, z0, w, h] of PATCHES) for (let x = x0; x < x0 + w; x++) for (let z = z0; z < z0 + h; z++) this.ore[z * W + x] = item;
    for (const [x, z] of ROCKS) this.rock[z * W + x] = true;
    this.hub = { type: 'hub', x: HUB.x, z: HUB.z, dir: 0, id: 0 };
    for (let x = HUB.x; x < HUB.x + HUB.size; x++) for (let z = HUB.z; z < HUB.z + HUB.size; z++) this.grid[z * W + x] = this.hub;
    this.buildings = []; this.nextId = 1; this.items = 0;
    this.credits = this.diff.credits; this.delivered = {}; this.produced = {}; for (const k in ITEMS) { this.delivered[k] = 0; this.produced[k] = 0; }
    this.ms = 0; this.msGot = 0; this.unlocked = new Set(['belt', 'drill', 'erase']); this.up = { belt: 0, drill: 0, machine: 0 }; this.points = 0;
    this.contract = null; this.contractCd = CFG.contractEvery; this.contractsDone = 0; this.contractsFailed = 0;
    this.time = 0; this.tickN = 0; this.won = false; this.events = []; this.paused = false; this.speed = 1; this.earned = 0; this.spent = 0;
  }
  ev(type, d = {}) { this.events.push(Object.assign({ type }, d)); }
  at(x, z) { return inside(x, z) ? this.grid[z * W + x] : null; }
  oreAt(x, z) { return inside(x, z) ? this.ore[z * W + x] : null; }
  need(i = this.ms) { const m = MILESTONES[i]; return m ? Math.max(1, Math.round(m.n * this.diff.need)) : 0; }
  hasRecipe(r) { return this.unlocked.has('r:' + r); }
  recipes() { return RECIPE_ORDER.filter((r) => this.hasRecipe(r)); }
  canPlace(type, x, z, dir = 0) {
    if (!BUILD[type] || type === 'erase') return { ok: false, why: '无效' };
    if (!this.unlocked.has(type)) return { ok: false, why: '尚未解锁' };
    if (!inside(x, z)) return { ok: false, why: '超出区域' };
    if (this.rock[z * W + x]) return { ok: false, why: '岩石阻挡' };
    const b = this.at(x, z);
    if (b && !(b.type === 'belt' && type === 'bridge') && !(b.type === 'belt' && type === 'belt' && b.dir !== dir)) return { ok: false, why: b.type === 'belt' && type === 'belt' ? '' : '已被占用' };
    if (type === 'drill' && !this.oreAt(x, z)) return { ok: false, why: '钻机必须建在矿脉上' };
    if ((!b || type === 'bridge') && this.credits < BUILD[type].cost) return { ok: false, why: '信用点不足' };
    return { ok: true };
  }
  place(type, x, z, dir = 0, recipe) {
    const c = this.canPlace(type, x, z, dir); if (!c.ok) return false;
    const old = this.at(x, z);
    if (old && type === 'bridge') {
      old.type = 'bridge'; old.lane = [null, null]; if (old.item) old.lane[old.dir % 2] = { item: old.item, p: old.p, d: old.dir, mv: -1 }; old.item = null;
      this.credits -= BUILD.bridge.cost; this.spent += BUILD.bridge.cost; this.ev('place', { b: type, x, z }); return true;
    }
    if (old) { old.dir = dir; this.ev('rotate', { x, z }); return true; }
    const b = { type, x, z, dir, id: this.nextId++, item: null, lane: type === 'bridge' ? [null, null] : null, p: 0, t: 0, buf: {}, q: [], out: [], alt: 0, from: 0, mv: -1, work: 0 };
    if (type === 'assembler') b.recipe = recipe && this.hasRecipe(recipe) ? recipe : (this.recipes()[0] || 'gear');
    if (type === 'drill') b.ore = this.oreAt(x, z);
    this.grid[z * W + x] = b; this.buildings.push(b); this.credits -= BUILD[type].cost; this.spent += BUILD[type].cost;
    this.ev('place', { b: type, x, z }); return true;
  }
  remove(x, z) {
    const b = this.at(x, z); if (!b || b.type === 'hub') return false;
    this.grid[z * W + x] = null; this.buildings.splice(this.buildings.indexOf(b), 1);
    const r = Math.floor(BUILD[b.type].cost * CFG.refund); this.credits += r; this.ev('remove', { b: b.type, x, z, refund: r }); return true;
  }
  setRecipe(x, z, r) { const b = this.at(x, z); if (!b || b.type !== 'assembler' || !this.hasRecipe(r)) return false; if (b.recipe !== r) { b.recipe = r; b.buf = {}; b.t = 0; b.out.length = 0; this.ev('recipe', { x, z, r }); } return true; }
  cycleRecipe(x, z) { const b = this.at(x, z), rs = this.recipes(); if (!b || b.type !== 'assembler' || !rs.length) return false; return this.setRecipe(x, z, rs[(rs.indexOf(b.recipe) + 1) % rs.length]); }
  buyUpgrade(k) { const u = UPGRADES[k]; if (!u || this.points < 1 || this.up[k] >= u.max) return false; this.points--; this.up[k]++; this.ev('upgrade', { k }); return true; }
  mul(k) { return 1 + this.up[k] * UPGRADES[k].step; }
  // d = movement direction of the incoming item (the side it enters from is opposite to d).
  accepts(b, item, d) {
    if (!b) return false;
    switch (b.type) {
      case 'hub': return true;
      case 'belt': return !b.item && b.dir !== (d + 2) % 4;
      case 'splitter': return !b.item;
      case 'bridge': return !b.lane[d % 2];
      case 'smelter': { const o = SMELT[item]; if (!o || (item === 'crystal' && !this.unlocked.has('lens'))) return false; return d !== (b.dir + 2) % 4 && b.q.length < 4; }
      case 'assembler': { const r = RECIPES[b.recipe], n = r && r.in[item]; return !!n && d !== (b.dir + 2) % 4 && (b.buf[item] || 0) < n * 3; }
      default: return false;
    }
  }
  give(b, item, d) {
    switch (b.type) {
      case 'hub': this.deliver(item); break;
      case 'belt': b.item = item; b.p = 0; b.mv = this.tickN; break;
      case 'splitter': b.item = item; b.p = 0; b.from = d; b.mv = this.tickN; break;
      case 'bridge': b.lane[d % 2] = { item, p: 0, d, mv: this.tickN }; break;
      case 'smelter': b.q.push(item); break;
      case 'assembler': b.buf[item] = (b.buf[item] || 0) + 1; break;
    }
  }
  pushFrom(b, item, d) {
    const [dx, dz] = DIRS[d], t = this.at(b.x + dx, b.z + dz);
    if (t && t !== b && this.accepts(t, item, d)) { this.give(t, item, d); return true; }
    return false;
  }
  deliver(item) {
    const v = ITEMS[item].value; this.credits += v; this.earned += v; this.delivered[item]++;
    const m = MILESTONES[this.ms];
    if (m && !this.won && m.item === item && ++this.msGot >= this.need()) {
      for (const u of m.unlock) this.unlocked.add(u);
      this.points++; const bonus = 100 * (this.ms + 1); this.credits += bonus; this.earned += bonus;
      this.ev('milestone', { i: this.ms, text: m.text, bonus }); this.ms++; this.msGot = 0;
      if (this.ms >= MILESTONES.length) { this.won = true; this.ev('win', { time: this.time }); }
    }
    const c = this.contract;
    if (c && c.item === item && ++c.got >= c.n) { this.credits += c.reward; this.earned += c.reward; this.contractsDone++; this.ev('contract', { reward: c.reward, item }); this.contract = null; this.contractCd = CFG.contractEvery; }
  }
  newContract() {
    const pool = Object.keys(ITEMS).filter((k) => this.delivered[k] >= 5 && ITEMS[k].value >= 2);
    if (!pool.length) { this.contractCd = 20; return; }
    const item = pool[Math.floor(this.rng() * pool.length)], v = ITEMS[item].value;
    const n = Math.max(4, Math.round((60 / Math.sqrt(v)) * this.diff.contract * (0.7 + this.rng() * 0.6)));
    this.contract = { item, n, got: 0, t: CFG.contractT, total: CFG.contractT, reward: Math.round(v * n * 2.5 + 60) };
    this.ev('contractNew', { item, n });
  }
  tick(h) {
    this.tickN++; this.time += h;
    const bs = this.mul('belt') * CFG.beltSpeed, ds = this.mul('drill'), ms = this.mul('machine');
    for (const b of this.buildings) {
      if (b.type === 'drill') {
        if (!b.out.length) { b.t += (h * ds) / CFG.drillT; if (b.t >= 1) { b.t = 0; b.out.push(b.ore); this.produced[b.ore]++; } }
      } else if (b.type === 'smelter') {
        if (!b.out.length && b.q.length) { b.t += (h * ms) / CFG.smeltT; b.work = 1; if (b.t >= 1) { b.t = 0; const o = SMELT[b.q.shift()]; b.out.push(o); this.produced[o]++; this.ev('craft', { x: b.x, z: b.z, item: o }); } } else b.work = 0;
      } else if (b.type === 'assembler') {
        const r = RECIPES[b.recipe];
        if (r && !b.out.length && Object.keys(r.in).every((k) => (b.buf[k] || 0) >= r.in[k])) {
          b.t += (h * ms) / r.t; b.work = 1;
          if (b.t >= 1) { b.t = 0; for (const k in r.in) b.buf[k] -= r.in[k]; for (let i = 0; i < r.n; i++) b.out.push(r.out); this.produced[r.out] += r.n; this.ev('craft', { x: b.x, z: b.z, item: r.out }); }
        } else b.work = 0;
      }
      if (b.out.length && this.pushFrom(b, b.out[0], b.dir)) b.out.shift();
    }
    for (const b of this.buildings) {
      if (b.lane) for (let i = 0; i < 2; i++) { const l = b.lane[i]; if (!l || l.mv === this.tickN) continue; l.p = Math.min(1, l.p + h * bs); if (l.p >= 1 && this.pushFrom(b, l.item, l.d)) b.lane[i] = null; }
      if (!b.item || b.mv === this.tickN) continue;
      if (b.type === 'belt') { b.p = Math.min(1, b.p + h * bs); if (b.p >= 1 && this.pushFrom(b, b.item, b.dir)) b.item = null; }
      else if (b.type === 'splitter') {
        b.p = Math.min(1, b.p + h * bs * 1.5);
        if (b.p >= 1) for (let k = 0; k < 3; k++) { const d = (b.from + 3 + ((b.alt + k) % 3)) % 4; if (this.pushFrom(b, b.item, d)) { b.item = null; b.alt = (b.alt + k + 1) % 3; break; } }
      }
    }
    if (this.ms >= 2 && !this.won) {
      if (this.contract) { if ((this.contract.t -= h) <= 0) { this.ev('contractFail', { item: this.contract.item }); this.contract = null; this.contractsFailed++; this.contractCd = CFG.contractEvery; } }
      else if ((this.contractCd -= h) <= 0) this.newContract();
    }
  }
  step(dt) { if (this.paused) return; let rest = Math.min(dt, 0.1) * this.speed; while (rest > 1e-6) { const h = Math.min(1 / 30, rest); rest -= h; this.tick(h); } }
  // Save keeps the layout and progress; items in transit are not stored.
  save() {
    return { v: 1, diff: this.diffId, b: this.buildings.map((b) => [b.type, b.x, b.z, b.dir, b.recipe || 0]), credits: this.credits, ms: this.ms, msGot: this.msGot, unlocked: [...this.unlocked], up: Object.assign({}, this.up), points: this.points,
      time: this.time, delivered: Object.assign({}, this.delivered), produced: Object.assign({}, this.produced), contractsDone: this.contractsDone, contractsFailed: this.contractsFailed, earned: this.earned, spent: this.spent, won: this.won };
  }
  static load(o, seed = 1) {
    const s = new Sim({ diff: o.diff, seed }); s.unlocked = new Set(o.unlocked); s.credits = 1e9;
    for (const [type, x, z, dir, recipe] of o.b) { if (type === 'bridge') { s.place('belt', x, z, dir); s.place('bridge', x, z, dir); } else s.place(type, x, z, dir, recipe || undefined); }
    for (const k of ['credits', 'ms', 'msGot', 'points', 'time', 'contractsDone', 'contractsFailed', 'earned', 'spent', 'won']) s[k] = o[k];
    Object.assign(s.up, o.up); Object.assign(s.delivered, o.delivered); Object.assign(s.produced, o.produced); s.events.length = 0; return s;
  }
  itemCount() { let n = 0; for (const b of this.buildings) n += (b.item ? 1 : 0) + b.out.length + b.q.length + (b.lane ? (b.lane[0] ? 1 : 0) + (b.lane[1] ? 1 : 0) : 0); return n; }
  summary() {
    return { time: this.time, credits: this.credits, ms: this.ms, msGot: this.msGot, msNeed: this.need(), won: this.won, buildings: this.buildings.length, delivered: Object.assign({}, this.delivered), produced: Object.assign({}, this.produced),
      contractsDone: this.contractsDone, contractsFailed: this.contractsFailed, points: this.points, up: Object.assign({}, this.up), earned: this.earned, diff: this.diffId };
  }
}

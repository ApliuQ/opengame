// Fog Harbor deterministic simulation: boat physics, day/night and panic, stalker attacks, timing-ring fishing, cargo packing, docks, upgrades and the relic quest.
import { CFG, ZONES, zoneAt, DOCKS, LIGHTHOUSE, FISH, RELICS, RELIC_CELLS, UPGRADES, DIFF, MAP, mulberry, rotCells } from './data.js';

const TAU = Math.PI * 2;
const wrap = (a) => ((a % TAU) + TAU) % TAU;
const angDist = (a, b) => { const d = Math.abs(wrap(a) - wrap(b)); return Math.min(d, TAU - d); };

export class Sim {
  constructor({ seed = 1, difficulty = 'normal' } = {}) {
    this.seed = seed; this.rng = mulberry(seed); this.difficulty = difficulty; this.D = DIFF[difficulty] || DIFF.normal;
    const h = DOCKS[0];
    this.boat = { x: h.x, z: h.z - 6, h: Math.PI, v: 0 };
    this.t = CFG.startT; this.day = 1; this.clock = 0; this.money = CFG.money;
    this.up = { engine: 0, hull: 0, rod: 0, cargo: 0, lamp: 0, dredge: 0 };
    this.maxHp = UPGRADES.hull.lv[0]; this.hp = this.maxHp; this.panic = 0;
    this.cargo = []; this.nextId = 1; this.stock = MAP.spots.map(() => 3 + Math.floor(this.rng() * 3));
    this.relicTaken = new Set(); this.delivered = 0; this.phase = 'sail'; this.fish = null; this.dockAt = null;
    this.stalkT = this.stalkDelay(); this.warn = 0; this.events = []; this.misses = 0;
    this.stats = { caught: 0, earned: 0, sinks: 0, crashes: 0, attacks: 0, escaped: 0, best: null, journal: {}, aberrant: 0 };
  }
  ev(type, o = {}) { this.events.push(Object.assign({ type }, o)); }
  stalkDelay() { const [a, b] = CFG.stalkEvery; return (a + this.rng() * (b - a)) / this.D.stalk; }
  grid() { return UPGRADES.cargo.lv[this.up.cargo]; }
  speedMax() { return UPGRADES.engine.lv[this.up.engine]; }
  rod() { return UPGRADES.rod.lv[this.up.rod]; }
  dredge() { return UPGRADES.dredge.lv[this.up.dredge]; }
  night() { return this.t >= CFG.nightFrom && this.t < CFG.nightTo; }
  zone() { return zoneAt(this.boat.x, this.boat.z); }
  nearLight() {
    const b = this.boat;
    return DOCKS.some((d) => Math.hypot(d.x - b.x, d.z - b.z) < CFG.lightR) || Math.hypot(LIGHTHOUSE.x - b.x, LIGHTHOUSE.z - b.z) < CFG.lightR * 1.6;
  }
  spotNear() { const b = this.boat; return MAP.spots.find((s) => this.stock[s.id] > 0 && Math.hypot(s.x - b.x, s.z - b.z) < CFG.spotR) || null; }
  relicNear() { const b = this.boat; return RELICS.find((r) => !this.relicTaken.has(r.id) && Math.hypot(r.x - b.x, r.z - b.z) < CFG.spotR) || null; }
  dockNear() { const b = this.boat; return DOCKS.find((d) => Math.hypot(d.x - b.x, d.z - b.z) < CFG.dockR) || null; }
  occupied() { const [W, H] = this.grid(), o = Array.from({ length: H }, () => new Array(W).fill(0)); for (const it of this.cargo) for (const [x, y] of it.cells) o[it.y + y][it.x + x] = it.id; return o; }
  fits(cells, px, py, ignore = 0) {
    const [W, H] = this.grid(), o = this.occupied();
    return cells.every(([x, y]) => { const gx = px + x, gy = py + y; return gx >= 0 && gy >= 0 && gx < W && gy < H && (!o[gy][gx] || o[gy][gx] === ignore); });
  }
  findSlot(base) {
    const [W, H] = this.grid();
    for (let rot = 0; rot < 4; rot++) { const c = rotCells(base, rot); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (this.fits(c, x, y)) return { x, y, rot, cells: c }; }
    return null;
  }
  freeCells() { const [W, H] = this.grid(); return W * H - this.cargo.reduce((n, it) => n + it.cells.length, 0); }

  step(dt, inp = {}) {
    if (this.phase === 'victory') return;
    this.clock += dt;
    if (this.phase !== 'dock') {
      this.t += dt / CFG.dayLen;
      if (this.t >= 1) { this.t -= 1; this.day++; this.stock = this.stock.map((s) => Math.max(s, 3 + Math.floor(this.rng() * 3))); this.ev('dawn', { day: this.day }); }
    }
    const b = this.boat;
    if (this.phase === 'sail') {
      const thr = Math.max(-1, Math.min(1, inp.throttle || 0)), st = Math.max(-1, Math.min(1, inp.steer || 0)), mx = this.speedMax();
      if (thr) b.v += thr * CFG.accel * dt; else b.v -= b.v * CFG.drag * dt;
      b.v = Math.max(-mx * 0.35, Math.min(mx, b.v));
      b.h += st * CFG.turn * dt * Math.min(1, Math.max(0.35, Math.abs(b.v) / 4)) * (b.v < -0.2 ? -1 : 1);
      b.x += Math.sin(b.h) * b.v * dt; b.z += Math.cos(b.h) * b.v * dt;
      for (const is of MAP.islands) {
        const dx = b.x - is.x, dz = b.z - is.z, d = Math.hypot(dx, dz), min = is.r + 2.2;
        if (d < min) {
          b.x = is.x + (dx / d) * min; b.z = is.z + (dz / d) * min;
          if (Math.abs(b.v) > CFG.hitSpeed) { this.hp--; this.stats.crashes++; this.ev('crash', { speed: Math.abs(b.v) }); }
          b.v *= -0.3;
        }
      }
      const r = Math.hypot(b.x, b.z); if (r > CFG.worldR) { b.x *= CFG.worldR / r; b.z *= CFG.worldR / r; b.v *= 0.5; this.ev('edge'); }
    } else if (this.phase === 'fish') {
      const f = this.fish; f.angle = wrap(f.angle + f.spd * dt); if (f.cd > 0) f.cd -= dt; b.v *= 0.9;
    }
    if (this.phase !== 'dock') this.updatePanic(dt);
    if (this.hp <= 0) this.sink();
  }
  updatePanic(dt) {
    const lit = this.nearLight(), night = this.night();
    if (night && !lit) this.panic += CFG.panicNight * UPGRADES.lamp.lv[this.up.lamp] * this.D.panic * (this.zone() === 'abyss' ? 1.5 : 1) * dt;
    else this.panic -= CFG.panicDecay * (night ? 0.5 : 1) * dt;
    this.panic = Math.max(0, Math.min(100, this.panic));
    if (night && this.panic >= CFG.stalkAt && !lit) {
      if (this.warn > 0) {
        this.warn -= dt;
        if (this.warn <= 0) { this.hp--; this.stats.attacks++; this.panic = Math.max(0, this.panic - 15); this.ev('attack'); this.stalkT = this.stalkDelay(); if (this.phase === 'fish') this.endFish('escape'); }
      } else if ((this.stalkT -= dt) <= 0) { this.warn = CFG.stalkWarn; this.ev('stalk'); }
    } else if (this.warn > 0) { this.warn = 0; this.stalkT = this.stalkDelay(); this.ev('stalkLost'); }
  }
  sink() {
    this.stats.sinks++; const fine = Math.floor(this.money * CFG.sinkFine);
    this.money -= fine; this.cargo = []; this.hp = this.maxHp; this.panic = 0; this.warn = 0; this.fish = null; this.phase = 'sail';
    const h = DOCKS[0]; Object.assign(this.boat, { x: h.x, z: h.z - 6, h: Math.PI, v: 0 }); this.ev('sink', { fine });
  }
  // Fishing: a needle sweeps the ring; press inside the lit arc `need` times. Misses cost progress, three misses lose the fish.
  arcFor(diff, base) { const w = Math.max(0.32, 0.62 + 0.16 * (this.rod() - 1) - 0.06 * diff); return { a: wrap(base + Math.PI * (0.6 + this.rng() * 0.8)), w }; }
  startFish() {
    if (this.phase !== 'sail' || Math.abs(this.boat.v) > CFG.fishMaxSpeed) return false;
    const relic = this.relicNear();
    if (relic) {
      if (this.dredge() < relic.dredge) { this.ev('needDredge', { relic: relic.id, need: relic.dredge }); return false; }
      if (!this.findSlot(RELIC_CELLS)) { this.ev('full'); return false; }
      this.fish = { kind: 'relic', relic: relic.id, name: relic.name, need: 4, got: 0, spd: 3.0, angle: 0, cd: 0, misses: 0 };
    } else {
      const spot = this.spotNear(); if (!spot) return false;
      const night = this.night(), pool = Object.entries(FISH).filter(([, f]) => f.zone === spot.zone && (f.time === 'any' || (f.time === 'night') === night));
      const ok = pool.filter(([, f]) => f.rod <= this.rod());
      if (!ok.length) { this.ev('needRod', { zone: spot.zone }); return false; }
      const wsum = ok.reduce((s, [, f]) => s + 1 / (1 + f.value / 40), 0); let r = this.rng() * wsum, pick = ok[0];
      for (const e of ok) { r -= 1 / (1 + e[1].value / 40); if (r <= 0) { pick = e; break; } }
      const [sp, f] = pick, ab = this.rng() < (night ? 0.25 : 0.04);
      this.fish = { kind: 'fish', spot: spot.id, sp, name: (ab ? '异化' : '') + f.name, aberrant: ab, need: f.diff + (ab ? 1 : 0), got: 0, spd: f.spd * (ab ? 1.15 : 1), angle: 0, cd: 0, misses: 0, locked: pool.length > ok.length };
    }
    this.fish.arc = this.arcFor(this.fish.need, 0); this.boat.v = 0; this.phase = 'fish'; this.ev('cast', { name: this.fish.name }); return true;
  }
  press() {
    const f = this.fish; if (this.phase !== 'fish' || f.cd > 0) return false;
    if (angDist(f.angle, f.arc.a) <= f.arc.w / 2) {
      f.got++; this.ev('hit', { got: f.got, need: f.need });
      if (f.got >= f.need) { this.landCatch(); return true; }
      f.arc = this.arcFor(f.need, f.angle); f.spd *= 1.06; f.dir = f.got % 2 ? -1 : 1; if (f.dir < 0) f.spd = -Math.abs(f.spd); else f.spd = Math.abs(f.spd);
      return true;
    }
    f.misses++; f.got = Math.max(0, f.got - CFG.miss); f.cd = CFG.missCd; this.ev('miss', { misses: f.misses });
    if (f.misses >= 3) this.endFish('escape');
    return false;
  }
  endFish(why) { if (why === 'escape') { this.stats.escaped++; this.ev('escape', { name: this.fish && this.fish.name }); } this.fish = null; this.phase = 'sail'; }
  landCatch() {
    const f = this.fish;
    if (f.kind === 'relic') {
      const s = this.findSlot(RELIC_CELLS), R = RELICS.find((r) => r.id === f.relic);
      this.relicTaken.add(R.id); this.cargo.push({ id: this.nextId++, kind: 'relic', sp: R.id, name: R.name, value: 0, x: s.x, y: s.y, rot: s.rot, cells: s.cells });
      this.ev('relicFound', { id: R.id, name: R.name });
    } else {
      const F = FISH[f.sp], s = this.findSlot(F.cells), value = Math.round(F.value * this.D.value * (f.aberrant ? 2 : 1));
      this.stock[f.spot]--; this.stats.journal[f.sp] = (this.stats.journal[f.sp] || 0) + 1;
      if (!s) { this.ev('full', { name: f.name }); }
      else {
        this.cargo.push({ id: this.nextId++, kind: 'fish', sp: f.sp, name: f.name, aberrant: f.aberrant, value, x: s.x, y: s.y, rot: s.rot, cells: s.cells });
        this.stats.caught++; if (f.aberrant) this.stats.aberrant++;
        if (!this.stats.best || value > this.stats.best.value) this.stats.best = { name: f.name, value };
        this.ev('catch', { name: f.name, value, sp: f.sp, aberrant: f.aberrant });
      }
    }
    this.fish = null; this.phase = 'sail';
  }
  cancelFish() { if (this.phase !== 'fish') return false; this.fish = null; this.phase = 'sail'; this.ev('reel'); return true; }
  discard(id) { const i = this.cargo.findIndex((c) => c.id === id); if (i < 0 || this.cargo[i].kind === 'relic') return false; this.cargo.splice(i, 1); this.ev('discard'); return true; }
  move(id, x, y, rot) {
    const it = this.cargo.find((c) => c.id === id); if (!it) return false;
    const base = it.kind === 'relic' ? RELIC_CELLS : FISH[it.sp].cells, cells = rotCells(base, ((rot % 4) + 4) % 4);
    if (!this.fits(cells, x, y, id)) return false; Object.assign(it, { x, y, rot: ((rot % 4) + 4) % 4, cells }); return true;
  }
  // Docks: sell, repair, upgrade; the harbour keeper takes relics.
  enterDock() { const d = this.dockNear(); if (this.phase !== 'sail' || !d || Math.abs(this.boat.v) > 4) return false; this.phase = 'dock'; this.dockAt = d.id; this.boat.v = 0; this.warn = 0; this.ev('dock', { id: d.id }); return true; }
  leave() { if (this.phase !== 'dock') return false; const d = DOCKS.find((q) => q.id === this.dockAt); this.phase = 'sail'; this.dockAt = null; this.boat.h = Math.atan2(-d.x, -d.z); this.ev('leave'); return true; }
  sell(id) { if (this.phase !== 'dock') return false; const i = this.cargo.findIndex((c) => c.id === id && c.kind === 'fish'); if (i < 0) return false; const it = this.cargo.splice(i, 1)[0]; this.money += it.value; this.stats.earned += it.value; this.ev('sell', { value: it.value }); return true; }
  sellAll() { if (this.phase !== 'dock') return 0; let n = 0; for (const it of this.cargo.filter((c) => c.kind === 'fish')) { this.sell(it.id); n += it.value; } return n; }
  repair() { const need = this.maxHp - this.hp, c = need * CFG.repairCost; if (this.phase !== 'dock' || !need || this.money < c) return false; this.money -= c; this.hp = this.maxHp; this.ev('repair'); return true; }
  buy(id) {
    const U = UPGRADES[id], l = this.up[id]; if (this.phase !== 'dock' || !U || l >= U.lv.length - 1 || this.money < U.cost[l]) return false;
    this.money -= U.cost[l]; this.up[id]++;
    if (id === 'hull') { const m = U.lv[this.up.hull]; this.hp += m - this.maxHp; this.maxHp = m; }
    this.ev('upgrade', { id, lv: this.up[id] }); return true;
  }
  deliver() {
    if (this.phase !== 'dock' || this.dockAt !== 'harbor') return false;
    const rs = this.cargo.filter((c) => c.kind === 'relic'); if (!rs.length) return false;
    this.cargo = this.cargo.filter((c) => c.kind !== 'relic'); this.delivered += rs.length;
    for (const r of rs) this.ev('relic', { id: r.sp, name: r.name, story: RELICS.find((q) => q.id === r.sp).story, n: this.delivered });
    if (this.delivered >= CFG.relics) { this.phase = 'victory'; this.ev('victory'); }
    return true;
  }
  summary() {
    const b = this.boat, f = this.fish;
    return { phase: this.phase, day: this.day, t: Math.round(this.t * 1000) / 1000, night: this.night(), zone: this.zone(), x: Math.round(b.x * 10) / 10, z: Math.round(b.z * 10) / 10, h: Math.round(b.h * 100) / 100, v: Math.round(b.v * 10) / 10,
      money: this.money, hp: this.hp, maxHp: this.maxHp, panic: Math.round(this.panic), warn: this.warn > 0, up: Object.assign({}, this.up), grid: this.grid(), free: this.freeCells(),
      cargo: this.cargo.map((c) => ({ id: c.id, kind: c.kind, name: c.name, value: c.value, x: c.x, y: c.y, rot: c.rot })), delivered: this.delivered, relicsHeld: this.cargo.filter((c) => c.kind === 'relic').length,
      fish: f && { name: f.name, got: f.got, need: f.need, misses: f.misses, angle: Math.round(f.angle * 100) / 100, arc: { a: Math.round(f.arc.a * 100) / 100, w: Math.round(f.arc.w * 100) / 100 } },
      dock: this.dockAt, spot: !!this.spotNear(), relicNear: !!this.relicNear(), dockNear: !!this.dockNear(), stats: JSON.parse(JSON.stringify(this.stats)) };
  }
}
export { CFG, ZONES, DOCKS, LIGHTHOUSE, FISH, RELICS, UPGRADES, MAP, DIFF };

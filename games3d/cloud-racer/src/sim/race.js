// Deterministic race simulation in track coordinates: s (distance), x (lateral), y (vertical), v (speed).
import { buildTrack } from './track.js';

export const CFG = {
  laps: 3, base: 58, accel: 20, boostAdd: 30, boostDrain: 34, ringBoost: 26, ringKick: 10, peach: 18, brakeSpeed: 40,
  steer: 46, climb: 34, damp: 3.4, cent: 0.12, wallSlow: 0.9, rockSlow: 0.5, stun: 0.75, thunderSlow: 0.8,
  draftRange: 16, draftAdd: 7, countdown: 3, ringR: 3.6, peachR: 2.4, rockR: 2.8, racerR: 1.6
};
export const RIVALS = [
  { name: '哪吒', color: 0xff5a3c, power: 0.985, skill: 0.95 },
  { name: '二郎神', color: 0x4a9cff, power: 0.975, skill: 0.92 },
  { name: '红孩儿', color: 0xff9a1a, power: 0.965, skill: 0.85 },
  { name: '嫦娥', color: 0xf0e0ff, power: 0.955, skill: 0.88 },
  { name: '东海龙王', color: 0x2ad0a0, power: 0.945, skill: 0.8 }
];
// Rival pace per difficulty, plus the rubber band: `ahead` caps how much rivals speed up when the player leads,
// `behind` caps how much rivals that lead the player ease off.
export const DIFFICULTY = {
  easy: { power: 0.82, ahead: 0, behind: -0.1 },
  normal: { power: 0.93, ahead: 0.03, behind: -0.05 },
  hard: { power: 1.0, ahead: 0.06, behind: -0.02 }
};
export function mulberry(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export const EMPTY = { steer: 0, climb: 0, boost: false, brake: false };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

function placeItems(track, rnd) {
  const items = [], L = track.L;
  for (let s = 140, k = 0; s < L - 60; s += 105 + rnd() * 30, k++) {
    const x = Math.sin(k * 0.9) * 8 + (rnd() - 0.5) * 4, y = Math.cos(k * 0.6) * 4;
    items.push({ kind: 'ring', s, x: clamp(x, -11, 11), y: clamp(y, -6, 6), r: CFG.ringR });
    if (k % 3 === 1) for (let j = 0; j < 3; j++) items.push({ kind: 'peach', s: s + 40 + j * 6, x: clamp(-x * 0.6, -12, 12), y: 0, r: CFG.peachR });
    if (k > 1 && k % 2 === 0) {
      const rx = clamp(x + (rnd() < 0.5 ? -1 : 1) * (5 + rnd() * 3), -12, 12);
      items.push({ kind: 'rock', s: s + 55, x: rx, y: (rnd() - 0.5) * 8, r: CFG.rockR });
    }
  }
  items.sort((a, b) => a.s - b.s);
  items.forEach((it, i) => (it.id = i));
  const zones = [0.3, 0.62, 0.86].map((f) => ({ s0: L * f, s1: L * f + 90, x: (rnd() - 0.5) * 14, y: 0, r: 7 }));
  return { items, zones };
}

export class Race {
  constructor(o = {}) {
    this.seed = o.seed ?? 1; this.rnd = mulberry(this.seed * 7919);
    this.track = o.track || buildTrack();
    this.laps = o.laps || CFG.laps;
    this.diff = DIFFICULTY[o.difficulty] || DIFFICULTY.normal;
    Object.assign(this, placeItems(this.track, mulberry(1234)));
    this.time = 0; this.phase = 'countdown'; this.cd = CFG.countdown; this.events = []; this.doneT = 0;
    const grid = [[-5, 0], [5, 0], [-5, -9], [5, -9], [-5, -18], [5, -18]];
    const order = [0, 1, 2, 3, 4, 5].map((i) => (o.gridPos ?? 5) === i ? -1 : i).filter((i) => i >= 0);
    this.racers = [];
    const mk = (id, name, color, isPlayer, g, power, skill) => ({ id, name, color, isPlayer, s: g[1], x: g[0], y: 0, vx: 0, vy: 0, v: 0,
      boost: 30, boosting: false, stun: 0, wallT: 0, draft: 0, ii: 0, lapOff: 0, lap: 0, finished: false, finishT: 0, rank: 0, power, skill, best: 0, lapStart: 0, rings: 0, hits: 0 });
    this.racers.push(mk(0, '悟空', 0xffd23a, true, grid[o.gridPos ?? 5], 1, 1));
    RIVALS.forEach((r, i) => this.racers.push(mk(i + 1, r.name, r.color, false, grid[order[i]], r.power * this.diff.power, r.skill)));
    this.player = this.racers[0];
    this.stats = { rings: 0, peaches: 0, hits: 0, boosts: 0, walls: 0 };
    this.rank();
  }
  emit(type, o = {}) { this.events.push(Object.assign({ type }, o)); }
  step(dt, input = EMPTY, driver = null) {
    this.events = [];
    if (this.phase === 'countdown') {
      const before = Math.ceil(this.cd); this.cd -= dt; const after = Math.ceil(this.cd);
      if (after !== before && after > 0) this.emit('count', { n: after });
      if (this.cd <= 0) { this.phase = 'race'; this.emit('go'); }
      return;
    }
    this.time += dt;
    for (const r of this.racers) {
      const inp = r.isPlayer && !r.finished ? input : driver ? driver(this, r) : EMPTY;
      this.moveRacer(r, inp, dt);
    }
    this.collideRacers();
    this.rank();
    if (this.phase === 'race' && this.player.finished) { this.phase = 'done'; this.emit('finish', { rank: this.player.rank }); }
    if (this.phase === 'done') { this.doneT += dt; if (this.doneT > 25 || this.racers.every((r) => r.finished)) this.finalize(); }
  }
  moveRacer(r, inp, dt) {
    const tr = this.track, k = tr.curv(r.s);
    r.stun = Math.max(0, r.stun - dt); r.wallT = Math.max(0, r.wallT - dt);
    const wantBoost = inp.boost && r.boost > 1 && r.stun <= 0;
    if (wantBoost && !r.boosting && r.isPlayer) { this.stats.boosts++; this.emit('boostStart', { id: r.id }); }
    r.boosting = wantBoost;
    if (r.boosting) r.boost = Math.max(0, r.boost - CFG.boostDrain * dt);
    let target = CFG.base * r.power * (r.finished ? 0.75 : 1);
    if (!r.isPlayer && !r.finished) { const gap = this.player.s - r.s; target *= 1 + clamp(gap / 900, this.diff.behind, this.diff.ahead); }
    if (r.boosting) target += CFG.boostAdd;
    if (inp.brake) target = Math.min(target, CFG.brakeSpeed);
    if (r.draft > 0.4) target += CFG.draftAdd;
    for (const z of this.zones) {
      const m = ((r.s % tr.L) + tr.L) % tr.L;
      if (m > z.s0 && m < z.s1 && Math.hypot(r.x - z.x, r.y - z.y) < z.r) { target *= CFG.thunderSlow; if (this.rnd() < dt * 2 && r.isPlayer) this.emit('zap', { id: r.id }); }
    }
    if (r.stun > 0) target *= 0.45;
    r.v += clamp(target - r.v, -CFG.accel * 2 * dt, CFG.accel * dt * (r.boosting ? 2.2 : 1));
    const steerK = inp.brake ? 1.35 : 1;
    r.vx += (inp.steer * CFG.steer * steerK - k * r.v * r.v * CFG.cent - r.vx * CFG.damp) * dt;
    r.vy += (inp.climb * CFG.climb - r.vy * CFG.damp) * dt;
    const s0 = r.s;
    r.s += r.v * dt; r.x += r.vx * dt; r.y += r.vy * dt;
    const W = tr.W, H = tr.H;
    if (Math.abs(r.x) > W) { r.x = Math.sign(r.x) * W; r.vx *= -0.3; if (r.wallT <= 0) { r.v *= CFG.wallSlow; r.wallT = 0.4; if (r.isPlayer) { this.stats.walls++; this.emit('wall', { id: r.id }); } } }
    if (Math.abs(r.y) > H) { r.y = Math.sign(r.y) * H; r.vy *= -0.3; }
    this.items_(r, s0);
    r.draft = 0;
    if (!r.finished) {
      const lap = Math.floor(r.s / tr.L);
      if (lap > r.lap) {
        const lt = this.time - r.lapStart; r.lapStart = this.time; r.best = r.best ? Math.min(r.best, lt) : lt; r.lap = lap;
        if (lap >= this.laps) { r.finished = true; r.finishT = this.time; }
        else if (r.isPlayer) this.emit(lap === this.laps - 1 ? 'finalLap' : 'lap', { lap: lap + 1, t: lt });
      }
    }
  }
  items_(r, s0) {
    const L = this.track.L, its = this.items;
    while (true) {
      const it = its[r.ii], at = it.s + r.lapOff;
      if (at > r.s) break;
      if (at > s0 - 1) {
        const d = Math.hypot(r.x - it.x, r.y - it.y);
        if (it.kind === 'ring' && d < it.r) { r.boost = Math.min(100, r.boost + CFG.ringBoost); r.v += CFG.ringKick; r.rings++; if (r.isPlayer) { this.stats.rings++; this.emit('ring', { item: it.id }); } }
        else if (it.kind === 'peach' && d < it.r + CFG.racerR * 0.5) { r.boost = Math.min(100, r.boost + CFG.peach); if (r.isPlayer) { this.stats.peaches++; this.emit('peach', { item: it.id }); } }
        else if (it.kind === 'rock' && d < it.r + CFG.racerR * 0.6 && r.stun <= 0) { r.v *= CFG.rockSlow; r.stun = CFG.stun; r.hits++; if (r.isPlayer) { this.stats.hits++; this.emit('rock', { item: it.id }); } }
      }
      r.ii++; if (r.ii >= its.length) { r.ii = 0; r.lapOff += L; }
    }
  }
  collideRacers() {
    const rs = this.racers;
    for (let i = 0; i < rs.length; i++) for (let j = i + 1; j < rs.length; j++) {
      const a = rs[i], b = rs[j], ds = b.s - a.s;
      if (Math.abs(ds) < 22 && Math.abs(a.x - b.x) < 3 && Math.abs(a.y - b.y) < 3) { if (ds > 0) a.draft += 1; else b.draft += 1; }
      if (Math.abs(ds) < 2.6) {
        const dx = a.x - b.x, dy = a.y - b.y, d = Math.hypot(dx, dy);
        if (d < CFG.racerR * 2) {
          const nx = d > 0.01 ? dx / d : 1, ny = d > 0.01 ? dy / d : 0, push = (CFG.racerR * 2 - d) * 0.5;
          a.x += nx * push; a.y += ny * push; b.x -= nx * push; b.y -= ny * push;
          a.vx += nx * 4; b.vx -= nx * 4;
          if (a.isPlayer || b.isPlayer) this.emit('bump');
        }
      }
    }
  }
  rank() {
    const sorted = [...this.racers].sort((a, b) => (a.finished && b.finished ? a.finishT - b.finishT : a.finished ? -1 : b.finished ? 1 : b.s - a.s));
    sorted.forEach((r, i) => (r.rank = i + 1));
  }
  finalize() {
    if (this.phase === 'results') return;
    for (const r of this.racers) if (!r.finished) { r.finished = true; r.finishT = this.time + (this.laps * this.track.L - r.s) / Math.max(30, r.v); }
    this.rank(); this.phase = 'results'; this.emit('results');
  }
  summary() {
    const p = this.player;
    return { phase: this.phase, time: +this.time.toFixed(2), countdown: +Math.max(0, this.cd).toFixed(2), s: +p.s.toFixed(1), x: +p.x.toFixed(2), y: +p.y.toFixed(2), v: +p.v.toFixed(1),
      lap: Math.min(this.laps, p.lap + 1), laps: this.laps, rank: p.rank, boost: Math.round(p.boost), boosting: p.boosting, stun: p.stun > 0, finished: p.finished, stats: this.stats };
  }
}

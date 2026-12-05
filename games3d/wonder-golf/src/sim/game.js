// Round flow: up to four players (human or AI) take turns on each hole, with penalty strokes, stroke caps and a scorecard.
import { Course, stepBall, MAX_V, DT } from './physics.js';
import { HOLES } from './holes.js';

export const COLORS = [0xffffff, 0xff5a6a, 0x4ab0ff, 0xffd040];
export const NAMES = ['你', '红隼', '蓝鲸', '金雀'];
export const cap = (par) => Math.min(par + 4, 8);
export function mulberry(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

export class Game {
  constructor({ players = [{ name: NAMES[0], bot: null }], holes = null, seed = 1 } = {}) {
    this.ids = holes || HOLES.map((_, i) => i); this.holes = this.ids.map((i) => HOLES[i]); this.seed = seed; this.rng = mulberry(seed);
    this.players = players.map((p, i) => ({ name: p.name || NAMES[i], bot: p.bot ?? null, color: COLORS[i], card: [] }));
    this.events = []; this.hi = -1; this.phase = 'aim'; this.nextHole();
  }
  get hole() { return this.holes[this.hi]; }
  ball(i = this.cur) { return this.balls[i]; }
  nextHole() {
    if (this.hi >= this.holes.length - 1) { this.phase = 'done'; this.events.push({ type: 'done' }); return; }
    this.hi++; this.C = new Course(this.hole); this.t = 0; this.cur = 0; this.phase = 'aim';
    const [tx, tz] = this.hole.tee; this.balls = this.players.map(() => ({ x: tx, z: tz, vx: 0, vz: 0, holed: false, strokes: 0, lx: tx, lz: tz, restT: 1, pcd: 0, picked: false }));
    this.events.push({ type: 'hole', hi: this.hi });
  }
  shoot(angle, power) {
    if (this.phase !== 'aim') return false; const b = this.ball(), v = Math.max(0.02, Math.min(1, power)) * MAX_V;
    b.lx = b.x; b.lz = b.z; b.vx = Math.cos(angle) * v; b.vz = Math.sin(angle) * v; b.restT = 0; b.strokes++; this.phase = 'roll'; this.rollT = 0;
    this.events.push({ type: 'shot', p: this.cur, power }); return true;
  }
  step(dt) {
    if (this.phase === 'done' || this.phase === 'holeDone') return;
    let n = Math.max(1, Math.round(dt / DT)); const ev = [];
    while (n--) {
      this.t += DT; if (this.phase === 'roll') this.rollT += DT;
      for (let i = 0; i < this.balls.length; i++) {
        const b = this.balls[i]; if (b.holed) continue; ev.length = 0; stepBall(this.C, b, this.t, DT, ev);
        for (const e of ev) {
          if (e === 'water') { b.strokes++; b.x = b.lx; b.z = b.lz; b.wet = false; b.restT = 1; b.vx = b.vz = 0; this.events.push({ type: 'water', p: i }); }
          else if (e === 'holed') this.events.push({ type: 'holed', p: i, strokes: b.strokes, par: this.hole.par });
          else if (e === 'hit' || e === 'bump' || e === 'portal') { if (i === this.cur) this.events.push({ type: e, p: i, v: Math.hypot(b.vx, b.vz), x: b.x, z: b.z }); }
        }
      }
      if (this.phase === 'roll') { const b = this.ball(); if (b.holed || b.restT > 0.25 || this.rollT > 25) { if (!b.holed && this.rollT > 25) { b.vx = b.vz = 0; } this.endTurn(); } }
    }
  }
  endTurn() {
    const b = this.ball(), c = cap(this.hole.par);
    if (!b.holed && b.strokes >= c) { b.holed = true; b.picked = true; b.strokes = c; this.events.push({ type: 'pickup', p: this.cur }); }
    if (this.balls.every((x) => x.holed)) { this.players.forEach((p, i) => (p.card[this.hi] = this.balls[i].strokes)); this.phase = 'holeDone'; this.events.push({ type: 'holeDone', hi: this.hi }); return; }
    const N = this.players.length; for (let k = 1; k <= N; k++) { const j = (this.cur + k) % N; if (!this.balls[j].holed) { this.cur = j; break; } }
    this.phase = 'aim'; this.events.push({ type: 'turn', p: this.cur });
  }
  total(i) { return this.players[i].card.reduce((a, s) => a + (s || 0), 0); }
  parSoFar() { return this.holes.slice(0, this.players[0].card.length).reduce((a, h) => a + h.par, 0); }
  standings() { return this.players.map((p, i) => ({ i, name: p.name, total: this.total(i), toPar: this.total(i) - this.parSoFar() })).sort((a, b) => a.total - b.total || a.i - b.i); }
  summary() { return { phase: this.phase, hole: this.hi, par: this.hole.par, cur: this.cur, t: +this.t.toFixed(3), balls: this.balls.map((b) => ({ x: +b.x.toFixed(3), z: +b.z.toFixed(3), holed: b.holed, strokes: b.strokes })), cards: this.players.map((p) => p.card.slice()) }; }
}

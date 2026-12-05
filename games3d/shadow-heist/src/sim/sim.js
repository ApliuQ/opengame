// Shadow Heist rules: turn-based stealth on a tile grid. The thief moves one tile per turn, then every guard acts.
// Ending a turn inside a guard's sight line gets the thief caught; stepping onto a guard from outside its sight is a takedown.
import { LEVELS } from './levels.js';

export const DIRS = { N: [0, -1], E: [1, 0], S: [0, 1], W: [-1, 0] };
export const DIR_KEYS = ['N', 'E', 'S', 'W'];
export const GUARD_TYPES = {
  G: { name: '守卫', sight: 1 },
  P: { name: '巡逻兵', sight: 1 },
  T: { name: '哨兵', sight: 1 },
  N: { name: '狙击手', sight: 99 },
  H: { name: '猎犬', sight: 1, smell: 3 },
};
export const ROCK_RANGE = 2;
export const NOISE_RADIUS = 3;
const turnCW = (d) => DIR_KEYS[(DIR_KEYS.indexOf(d) + 1) % 4];
const opposite = (d) => DIR_KEYS[(DIR_KEYS.indexOf(d) + 2) % 4];
const dist = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

export function parseLevel(def) {
  const rows = def.map, h = rows.length, w = Math.max(...rows.map((r) => r.length));
  const tiles = [], guards = [], vents = [];
  let start = null, exit = null, gi = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let c = rows[y][x] || ' ';
    if (GUARD_TYPES[c]) { guards.push({ id: gi, t: c, x, y, d: (def.dirs || '')[gi] || 'S', alive: true, target: null }); gi++; c = '.'; }
    if (c === 'S') { start = { x, y }; c = '.'; }
    if (c === 'E') exit = { x, y };
    if (c === 'v') vents.push({ x, y });
    tiles.push(c);
  }
  return { w, h, tiles, guards, start, exit, vents, name: def.name, tip: def.tip || '', par: def.par || 0 };
}

export class Sim {
  constructor(levelIndex = 0, def = null) {
    this.index = levelIndex;
    const L = parseLevel(def || LEVELS[levelIndex]);
    Object.assign(this, { w: L.w, h: L.h, exit: L.exit, vents: L.vents, name: L.name, tip: L.tip, par: L.par });
    this.tiles = L.tiles.slice();
    this.guards = L.guards;
    this.p = { x: L.start.x, y: L.start.y, d: 'N' };
    this.rocks = 0; this.keys = 0; this.gem = false; this.hasGem = this.tiles.includes('$');
    this.moves = 0; this.takedowns = 0; this.phase = 'play'; this.caughtBy = null;
    this.events = [];
  }
  clone() {
    const s = Object.create(Sim.prototype);
    Object.assign(s, this);
    s.tiles = this.tiles.slice(); s.p = { ...this.p }; s.events = [];
    s.guards = this.guards.map((g) => ({ ...g, target: g.target && { ...g.target } }));
    return s;
  }
  stateKey() {
    const g = this.guards.map((x) => (x.alive ? `${x.x},${x.y},${x.d},${x.target ? x.target.x + ':' + x.target.y : ''}` : '-')).join('|');
    return `${this.p.x},${this.p.y}/${this.rocks}/${this.keys}/${this.gem ? 1 : 0}/${this.tiles.join('')}/${g}`;
  }
  tile(x, y) { return x < 0 || y < 0 || x >= this.w || y >= this.h ? ' ' : this.tiles[y * this.w + x]; }
  setTile(x, y, c) { this.tiles[y * this.w + x] = c; }
  // Walls, void and locked doors stop movement; doors open for a thief carrying a key.
  walkable(x, y, forGuard = false) { const c = this.tile(x, y); return c !== '#' && c !== ' ' && (c !== 'D' || (!forGuard && this.keys > 0)); }
  blocksSight(x, y) { const c = this.tile(x, y); return c === '#' || c === ' ' || c === 'D'; }
  guardAt(x, y) { return this.guards.find((g) => g.alive && g.x === x && g.y === y) || null; }
  hidden() { return this.tile(this.p.x, this.p.y) === 'b'; }
  sight(g) {
    const out = [], [dx, dy] = DIRS[g.d], range = GUARD_TYPES[g.t].sight;
    let x = g.x, y = g.y;
    for (let i = 0; i < range; i++) { x += dx; y += dy; if (this.blocksSight(x, y)) break; out.push({ x, y }); }
    return out;
  }
  spotter() {
    if (this.hidden()) return null;
    return this.guards.find((g) => g.alive && this.sight(g).some((c) => c.x === this.p.x && c.y === this.p.y)) || null;
  }
  throwTargets() {
    if (this.rocks <= 0) return [];
    const out = [];
    for (let y = this.p.y - ROCK_RANGE; y <= this.p.y + ROCK_RANGE; y++) for (let x = this.p.x - ROCK_RANGE; x <= this.p.x + ROCK_RANGE; x++) {
      const d = Math.abs(x - this.p.x) + Math.abs(y - this.p.y);
      if (d > 0 && d <= ROCK_RANGE && this.walkable(x, y, true) && !this.guardAt(x, y)) out.push({ x, y });
    }
    return out;
  }
  canMove(d) { const [dx, dy] = DIRS[d]; return this.phase === 'play' && this.walkable(this.p.x + dx, this.p.y + dy); }
  // One player action: {type:'move', d} | {type:'wait'} | {type:'throw', x, y}. Returns false for illegal actions.
  act(a) {
    if (this.phase !== 'play') return false;
    if (a.type === 'move') {
      const [dx, dy] = DIRS[a.d], nx = this.p.x + dx, ny = this.p.y + dy;
      if (!this.walkable(nx, ny)) return false;
      this.p.d = a.d;
      if (this.tile(nx, ny) === 'D') { this.keys--; this.setTile(nx, ny, '.'); this.events.push({ type: 'door', x: nx, y: ny }); }
      const g = this.guardAt(nx, ny);
      if (g) { g.alive = false; this.takedowns++; this.events.push({ type: 'takedown', id: g.id, x: nx, y: ny, d: a.d }); }
      this.p.x = nx; this.p.y = ny;
      this.events.push({ type: 'move', x: nx, y: ny, d: a.d });
      this.pickup();
      const v = this.vents.findIndex((c) => c.x === nx && c.y === ny);
      if (v >= 0) { const o = this.vents[v ^ 1]; if (o && !this.guardAt(o.x, o.y)) { this.p.x = o.x; this.p.y = o.y; this.events.push({ type: 'vent', x: o.x, y: o.y, fx: nx, fy: ny }); } }
    } else if (a.type === 'throw') {
      if (!this.throwTargets().some((c) => c.x === a.x && c.y === a.y)) return false;
      this.rocks--;
      this.events.push({ type: 'throw', x: a.x, y: a.y, fx: this.p.x, fy: this.p.y });
      for (const g of this.guards) if (g.alive && g.t !== 'N' && dist(g, a) <= NOISE_RADIUS && this.path(g, a, true)) { g.target = { x: a.x, y: a.y }; this.events.push({ type: 'alert', id: g.id }); }
    } else if (a.type !== 'wait') return false;
    this.moves++;
    if (this.p.x === this.exit.x && this.p.y === this.exit.y) { this.phase = 'won'; this.events.push({ type: 'win' }); return true; }
    if (this.checkCaught()) return true;
    this.guardsAct();
    this.checkCaught();
    return true;
  }
  pickup() {
    const c = this.tile(this.p.x, this.p.y);
    if (c === 'r') { this.rocks++; this.setTile(this.p.x, this.p.y, '.'); this.events.push({ type: 'pickup', item: 'rock', x: this.p.x, y: this.p.y }); }
    else if (c === 'k') { this.keys++; this.setTile(this.p.x, this.p.y, '.'); this.events.push({ type: 'pickup', item: 'key', x: this.p.x, y: this.p.y }); }
    else if (c === '$') { this.gem = true; this.setTile(this.p.x, this.p.y, '.'); this.events.push({ type: 'pickup', item: 'gem', x: this.p.x, y: this.p.y }); }
  }
  checkCaught(by = null) {
    const g = by || this.spotter();
    if (!g) return false;
    this.phase = 'caught'; this.caughtBy = g.id; this.events.push({ type: 'caught', id: g.id });
    return true;
  }
  // Breadth-first path for guards (doors stay shut for them, other guards block). Returns the first step or null.
  path(g, to, any = false) {
    const key = (x, y) => y * this.w + x, prev = new Map([[key(g.x, g.y), null]]), q = [[g.x, g.y]];
    while (q.length) {
      const [x, y] = q.shift();
      if (x === to.x && y === to.y) {
        if (any) return true;
        let k = key(x, y), last = k;
        while (prev.get(k) !== key(g.x, g.y) && prev.get(k) !== null) { last = k; k = prev.get(k); }
        if (prev.get(k) === null) return null;
        const sx = k % this.w, sy = (k - sx) / this.w;
        return DIR_KEYS.find((d) => g.x + DIRS[d][0] === sx && g.y + DIRS[d][1] === sy);
      }
      for (const d of DIR_KEYS) {
        const nx = x + DIRS[d][0], ny = y + DIRS[d][1], k = key(nx, ny);
        if (prev.has(k) || !this.walkable(nx, ny, true)) continue;
        const o = this.guardAt(nx, ny); if (o && o !== g) continue;
        prev.set(k, key(x, y)); q.push([nx, ny]);
      }
    }
    return any ? false : null;
  }
  stepGuard(g, d) {
    const nx = g.x + DIRS[d][0], ny = g.y + DIRS[d][1];
    g.d = d;
    if (this.p.x === nx && this.p.y === ny && !(this.hidden() && !g.target && g.t !== 'H')) { g.x = nx; g.y = ny; this.checkCaught(g); return; }
    if (!this.walkable(nx, ny, true) || this.guardAt(nx, ny) || (this.p.x === nx && this.p.y === ny)) return;
    g.x = nx; g.y = ny; this.events.push({ type: 'gmove', id: g.id, x: nx, y: ny, d });
  }
  guardsAct() {
    for (const g of this.guards) {
      if (!g.alive || this.phase !== 'play') continue;
      if (g.t === 'H' && !this.hidden() && dist(g, this.p) <= GUARD_TYPES.H.smell) {
        const d = this.path(g, this.p);
        if (d) { if (!g.hunting) this.events.push({ type: 'bark', id: g.id }); g.hunting = true; this.stepGuard(g, d); }
        continue;
      }
      if (g.target) {
        const d = g.x === g.target.x && g.y === g.target.y ? null : this.path(g, g.target);
        if (d) this.stepGuard(g, d);
        if (!d || (g.x === g.target.x && g.y === g.target.y)) { g.target = null; this.events.push({ type: 'calm', id: g.id }); }
        continue;
      }
      if (g.t === 'P') {
        const [dx, dy] = DIRS[g.d];
        if (this.walkable(g.x + dx, g.y + dy, true) && !this.guardAt(g.x + dx, g.y + dy)) this.stepGuard(g, g.d);
        else { g.d = opposite(g.d); this.events.push({ type: 'gturn', id: g.id, d: g.d }); }
      } else if (g.t === 'T') { g.d = turnCW(g.d); this.events.push({ type: 'gturn', id: g.id, d: g.d }); }
    }
  }
  stars() {
    const won = this.phase === 'won';
    return [won, won && (!this.hasGem || this.gem), won && this.par > 0 && this.moves <= this.par];
  }
  summary() {
    return { level: this.index, name: this.name, phase: this.phase, moves: this.moves, par: this.par, rocks: this.rocks, keys: this.keys, gem: this.gem, hasGem: this.hasGem,
      takedowns: this.takedowns, p: { ...this.p }, guards: this.guards.filter((g) => g.alive).length, stars: this.stars() };
  }
}

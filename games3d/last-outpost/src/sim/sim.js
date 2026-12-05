// Deterministic Last Outpost simulation: map collision and flow fields, first-person player, hitscan weapons, grenades, barricades, zombie AI, waves, buys and power-ups.
import { WALL_H, SILL, LINTEL, EYE, PLAYER_R, ZOMBIE_R, PLANKS, AREAS, WINDOWS, DOOR, WALL_LINES, PROPS, WEAPONS, BUYS, BOX_POOL, PERKS, POWERUPS, POINTS, DIFF, ZTYPES, CFG, zombieHp, waveCount, spawnGap } from './data.js';

export function mulberry(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const T = 0.5;
// Builds wall boxes with window sills/lintels and the door, plus props. Box: {x0, z0, x1, z1, y0, y1, kind, win?, door?}.
export function buildMap() {
  const boxes = [];
  for (const [x0, z0, x1, z1] of WALL_LINES) {
    const hor = z0 === z1, a0 = hor ? x0 : z0, a1 = hor ? x1 : z1, c = hor ? z0 : x0, cuts = [];
    for (const w of WINDOWS) if ((hor ? w.z : w.x) === c && (hor ? w.x : w.z) > a0 && (hor ? w.x : w.z) < a1) cuts.push({ m: hor ? w.x : w.z, h: 1, win: w.id });
    if (!hor && DOOR.x === c && DOOR.z > a0 && DOOR.z < a1) cuts.push({ m: DOOR.z, h: DOOR.w / 2, door: true });
    cuts.sort((p, q) => p.m - q.m);
    const seg = (s0, s1, y0, y1, kind, extra = {}) => { if (s1 - s0 < 1e-3) return; boxes.push(Object.assign(hor ? { x0: s0, x1: s1, z0: c - T / 2, z1: c + T / 2 } : { x0: c - T / 2, x1: c + T / 2, z0: s0, z1: s1 }, { y0, y1, kind }, extra)); };
    let s = a0 - (hor ? T / 2 : 0);
    for (const k of cuts) {
      seg(s, k.m - k.h, 0, WALL_H, 'wall');
      if (k.win != null) { seg(k.m - k.h, k.m + k.h, 0, SILL, 'sill', { win: k.win }); seg(k.m - k.h, k.m + k.h, LINTEL, WALL_H, 'lintel', { win: k.win }); }
      else seg(k.m - k.h, k.m + k.h, 0, WALL_H, 'door', { door: true });
      s = k.m + k.h;
    }
    seg(s, a1 + (hor ? T / 2 : 0), 0, WALL_H, 'wall');
  }
  for (const [x0, z0, x1, z1, h, kind] of PROPS) boxes.push({ x0, z0, x1, z1, y0: 0, y1: h, kind });
  return boxes;
}
export const inArea = (a, x, z, m = 0) => { const r = AREAS[a]; return x > r[0] + m && x < r[2] - m && z > r[1] + m && z < r[3] - m; };
// Pushes a circle out of solid boxes (lintels are above head height and ignored).
export function collide(boxes, p, r, doorOpen) {
  for (const b of boxes) {
    if (b.y0 > 1 || (b.door && doorOpen)) continue;
    const cx = Math.max(b.x0, Math.min(p.x, b.x1)), cz = Math.max(b.z0, Math.min(p.z, b.z1)), dx = p.x - cx, dz = p.z - cz, d2 = dx * dx + dz * dz;
    if (d2 >= r * r) continue;
    if (d2 > 1e-9) { const d = Math.sqrt(d2), k = (r - d) / d; p.x += dx * k; p.z += dz * k; }
    else { const o = [p.x - b.x0 + r, b.x1 - p.x + r, p.z - b.z0 + r, b.z1 - p.z + r], m = Math.min(...o), i = o.indexOf(m); if (i === 0) p.x -= m; else if (i === 1) p.x += m; else if (i === 2) p.z -= m; else p.z += m; }
  }
}
// Ray vs axis-aligned box; returns entry distance or Infinity.
export function rayBox(o, d, b, maxT) {
  let t0 = 0, t1 = maxT; const lo = [b.x0, b.y0, b.z0], hi = [b.x1, b.y1, b.z1];
  for (let i = 0; i < 3; i++) {
    if (Math.abs(d[i]) < 1e-9) { if (o[i] < lo[i] || o[i] > hi[i]) return Infinity; continue; }
    let a = (lo[i] - o[i]) / d[i], c = (hi[i] - o[i]) / d[i]; if (a > c) [a, c] = [c, a];
    t0 = Math.max(t0, a); t1 = Math.min(t1, c); if (t0 > t1) return Infinity;
  }
  return t0;
}
export function raySphere(o, d, cx, cy, cz, r) {
  const ox = o[0] - cx, oy = o[1] - cy, oz = o[2] - cz, b = ox * d[0] + oy * d[1] + oz * d[2], c = ox * ox + oy * oy + oz * oz - r * r, h = b * b - c;
  if (h < 0) return Infinity; const t = -b - Math.sqrt(h); return t >= 0 ? t : Infinity;
}
// Vertical cylinder [y0, y1] of radius r centred at (cx, cz).
export function rayCyl(o, d, cx, cz, r, y0, y1) {
  const ox = o[0] - cx, oz = o[2] - cz, a = d[0] * d[0] + d[2] * d[2]; if (a < 1e-9) return Infinity;
  const b = ox * d[0] + oz * d[2], c = ox * ox + oz * oz - r * r, h = b * b - a * c; if (h < 0) return Infinity;
  const t = (-b - Math.sqrt(h)) / a; if (t < 0) return Infinity; const y = o[1] + d[1] * t; return y >= y0 && y <= y1 ? t : Infinity;
}
// Flow-field grid over both areas (0.5 m cells).
export const GRID = { x0: -10, z0: -10, cs: 0.5, w: 68, h: 40 };
export function walkGrid(boxes, doorOpen) {
  const g = new Uint8Array(GRID.w * GRID.h), m = ZOMBIE_R + 0.05;
  for (let j = 0; j < GRID.h; j++) for (let i = 0; i < GRID.w; i++) {
    const x = GRID.x0 + (i + 0.5) * GRID.cs, z = GRID.z0 + (j + 0.5) * GRID.cs;
    let ok = inArea('A', x, z, 0.25) || (doorOpen && (inArea('B', x, z, 0.25) || (Math.abs(z - DOOR.z) < DOOR.w / 2 - 0.3 && Math.abs(x - DOOR.x) < 0.6)));
    if (ok) for (const b of boxes) { if (b.y0 > 1 || (b.door && doorOpen)) continue; if (x > b.x0 - m && x < b.x1 + m && z > b.z0 - m && z < b.z1 + m) { ok = false; break; } }
    g[j * GRID.w + i] = ok ? 1 : 0;
  }
  return g;
}
export const cellOf = (x, z) => [Math.floor((x - GRID.x0) / GRID.cs), Math.floor((z - GRID.z0) / GRID.cs)];
export function bfs(walk, tx, tz) {
  const N = GRID.w * GRID.h, dist = new Int16Array(N).fill(-1), q = new Int32Array(N); let [ci, cj] = cellOf(tx, tz);
  ci = Math.max(0, Math.min(GRID.w - 1, ci)); cj = Math.max(0, Math.min(GRID.h - 1, cj));
  let h = 0, t = 0; const s = cj * GRID.w + ci; dist[s] = 0; q[t++] = s;
  while (h < t) {
    const c = q[h++], i = c % GRID.w, j = (c / GRID.w) | 0;
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const a = i + di, b = j + dj; if (a < 0 || b < 0 || a >= GRID.w || b >= GRID.h) continue; const n = b * GRID.w + a; if (dist[n] >= 0 || !walk[n]) continue; dist[n] = dist[c] + 1; q[t++] = n; }
  }
  return dist;
}
// Direction down the field from (x, z); null when unreachable.
export function descend(dist, x, z) {
  const [i, j] = cellOf(x, z); if (i < 0 || j < 0 || i >= GRID.w || j >= GRID.h) return null;
  const d0 = dist[j * GRID.w + i]; let best = d0 < 0 ? 1e9 : d0, bx = 0, bz = 0;
  for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
    if (!di && !dj) continue; const a = i + di, b = j + dj; if (a < 0 || b < 0 || a >= GRID.w || b >= GRID.h) continue;
    const v = dist[b * GRID.w + a]; if (v < 0) continue;
    if (di && dj && (dist[j * GRID.w + a] < 0 || dist[b * GRID.w + i] < 0)) continue;
    const sc = v + (di && dj ? 0.4 : 0); if (sc < best) { best = sc; bx = GRID.x0 + (a + 0.5) * GRID.cs - x; bz = GRID.z0 + (b + 0.5) * GRID.cs - z; }
  }
  const l = Math.hypot(bx, bz); return l > 1e-6 ? [bx / l, bz / l] : null;
}

const fwdOf = (yaw, pitch) => [-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)];
export const winIn = (w, k = 0.85) => ({ x: w.x - w.n[0] * k, z: w.z - w.n[1] * k });
export const winOut = (w, k = 0.85) => ({ x: w.x + w.n[0] * k, z: w.z + w.n[1] * k });
export const NEUTRAL = { move: [0, 0], yaw: 0, pitch: 0, fire: false, ads: false, sprint: false, interact: false, reload: false, melee: false, grenade: false, swap: 0 };

export class Sim {
  constructor({ diff = 'normal', seed = 1, startWave = 1 } = {}) {
    this.diffId = diff; this.D = DIFF[diff]; this.rng = mulberry(seed); this.t = 0; this.events = [];
    this.boxes = buildMap(); this.doorOpen = false; this.walk = walkGrid(this.boxes, false); this.fieldT = 0; this.field = null; this.fieldCache = new Map();
    this.windows = WINDOWS.map((w) => ({ ...w, planks: PLANKS, tearT: 0, repairT: 0 }));
    this.p = { x: 0, z: 3, vx: 0, vz: 0, yaw: 0, pitch: 0, hp: CFG.hp, maxHp: CFG.hp, hurtT: 99, stamina: CFG.stamina, sprinting: false, ads: false, kick: 0,
      slots: [{ w: 'pistol', mag: WEAPONS.pistol.mag, reserve: WEAPONS.pistol.reserve }], cur: 0, fireCd: 0, reloadT: 0, swapT: 0, meleeCd: 0, meleeT: 0, grenades: CFG.grenades, perks: {}, lastFire: false };
    this.points = 500; this.zombies = []; this.nextId = 1; this.grenades = []; this.drops = []; this.dropsWave = 0; this.doubleT = 0; this.instaT = 0;
    this.box = { state: 'idle', t: 0, w: null, uses: 0 }; this.repairPts = 0;
    this.wave = startWave - 1; this.phase = 'break'; this.breakT = CFG.firstBreak; this.toSpawn = 0; this.spawnT = 0;
    this.stats = { kills: 0, heads: 0, shots: 0, hits: 0, earned: 0, repairs: 0, taken: 0, melee: 0, grenadeKills: 0, buys: 0, time: 0 };
    this.over = false;
  }
  ev(type, data = {}) { this.events.push(Object.assign({ type, t: this.t }, data)); }
  weapon() { const s = this.p.slots[this.p.cur]; return { s, W: WEAPONS[s.w] }; }
  addPts(n, mul = true) { const v = Math.round(n * (mul && this.doubleT > 0 ? 2 : 1)); this.points += v; this.stats.earned += v; return v; }
  openAreas() { return this.doorOpen ? ['A', 'B'] : ['A']; }
  areaOf(x, z) { return inArea('B', x, z) ? 'B' : 'A'; }
  fieldTo(x, z) {
    const [i, j] = cellOf(x, z), k = i + ',' + j + (this.doorOpen ? 'o' : 'c');
    let f = this.fieldCache.get(k); if (!f) { if (this.fieldCache.size > 64) this.fieldCache.clear(); f = bfs(this.walk, x, z); this.fieldCache.set(k, f); } return f;
  }
  // Solid geometry hit along a ray (planks do not stop bullets).
  rayWorld(o, d, maxT) { let best = maxT; for (const b of this.boxes) { if (b.door && this.doorOpen) continue; const t = rayBox(o, d, b, best); if (t < best) best = t; } return Math.min(best, o[1] + d[1] * maxT < 0 ? -o[1] / d[1] : maxT); }
  rayZombie(o, d, maxT, skip) {
    let best = { t: maxT, z: null, head: false };
    for (const z of this.zombies) {
      if (z.state === 'dead' || z === skip) continue; const s = z.scale, y = z.y;
      if (!z.headless) { const th = raySphere(o, d, z.hx, y + 1.62 * s, z.hz, 0.2 * s); if (th < best.t) best = { t: th, z, head: true }; }
      const tb = rayCyl(o, d, z.x, z.z, 0.3 * s, y, y + 1.45 * s); if (tb < best.t) best = { t: tb, z, head: false };
    }
    return best;
  }
  // Knee-height ray so low cover (sandbags, crates) forces zombies onto the flow field instead of pushing into it.
  clearPath(x, z) { const o = [x, 0.45, z], d = [this.p.x - x, 0, this.p.z - z], l = Math.hypot(d[0], d[2]); if (l < 1e-6) return true; d[0] /= l; d[2] /= l; for (const b of this.boxes) { if (b.y0 > 1 || (b.door && this.doorOpen)) continue; const q = { x0: b.x0 - 0.3, x1: b.x1 + 0.3, z0: b.z0 - 0.3, z1: b.z1 + 0.3, y0: b.y0, y1: b.y1 }; if (rayBox(o, d, q, l) < l) return false; } return true; }
  losTo(x, y, z) { const o = [this.p.x, EYE, this.p.z], d = [x - o[0], y - o[1], z - o[2]], l = Math.hypot(...d); d[0] /= l; d[1] /= l; d[2] /= l; return this.rayWorld(o, d, l) >= l - 0.05; }
  damage(z, dmg, head, how) {
    if (z.state === 'dead') return false;
    const kill = this.instaT > 0 || (z.hp -= dmg) <= 0;
    if (!kill) { z.hitT = 0.12; z.stagger = Math.min(0.25, z.stagger + 0.08); return false; }
    z.hp = 0; z.state = 'dead'; z.dieT = 0; z.headless = head && how !== 'melee'; this.stats.kills++; if (head) this.stats.heads++; if (how === 'melee') this.stats.melee++; if (how === 'grenade') this.stats.grenadeKills++;
    const pts = how === 'nuke' ? 0 : this.addPts((how === 'melee' ? POINTS.melee : head ? POINTS.head : POINTS.kill) + ZTYPES[z.type].bonus);
    this.ev('kill', { id: z.id, x: z.x, z: z.z, head, how, pts, brute: z.type === 'brute' });
    if (how !== 'nuke' && this.dropsWave < CFG.maxDrops && this.rng() < CFG.dropChance * (z.type === 'brute' ? 4 : 1)) {
      const kinds = Object.keys(POWERUPS), kind = kinds[Math.floor(this.rng() * kinds.length)]; this.drops.push({ kind, x: z.x, z: z.z, t: 25 }); this.dropsWave++; this.ev('drop', { kind, x: z.x, z: z.z });
    }
    return true;
  }
  fire() {
    const P = this.p, { s, W } = this.weapon(), tap = P.perks.tap ? 1.35 : 1;
    s.mag--; P.fireCd = 60 / W.rpm / tap; this.stats.shots++;
    const base = fwdOf(P.yaw, P.pitch), o = [P.x, EYE, P.z], sp = W.spread * (P.ads ? 0.35 : 1) * (Math.hypot(P.vx, P.vz) > 2 ? 1.5 : 1);
    const hitZ = new Set(); const tr = [];
    for (let k = 0; k < W.pellets; k++) {
      const a = this.rng() * Math.PI * 2, r = Math.sqrt(this.rng()) * sp, yaw = P.yaw + Math.cos(a) * r, pitch = P.pitch + Math.sin(a) * r, d = fwdOf(yaw, pitch);
      const tw = this.rayWorld(o, d, 80), hz = this.rayZombie(o, d, tw);
      const end = Math.min(tw, hz.t), hp = [o[0] + d[0] * end, o[1] + d[1] * end, o[2] + d[2] * end]; tr.push(hp);
      if (W.bolt) { this.explode(hp[0], hp[1], hp[2], W.splash, W.dmg * (P.perks.tap ? 1.25 : 1), 'bolt'); continue; }
      if (!hz.z) continue;
      const fall = hz.t > W.range ? 0.5 : 1, dmg = W.dmg * (hz.head ? W.head : 1) * (P.perks.tap ? 1.25 : 1) * fall;
      this.stats.hits++; if (!hitZ.has(hz.z)) { hitZ.add(hz.z); if (hz.z.hp > 0) this.addPts(POINTS.hit); }
      const dead = this.damage(hz.z, dmg, hz.head, 'gun'); this.ev('hit', { x: hp[0], y: hp[1], z: hp[2], head: hz.head, kill: dead, id: hz.z.id });
    }
    P.kick += W.kick * (P.ads ? 0.6 : 1); this.ev('shot', { w: s.w, tr, mag: s.mag, base });
    if (s.mag === 0 && s.reserve > 0) this.startReload();
  }
  startReload() { const P = this.p, { s, W } = this.weapon(); if (P.reloadT > 0 || s.mag >= W.mag || s.reserve <= 0) return false; P.reloadT = W.reload * (P.perks.speed ? 0.5 : 1); P.reloadDur = P.reloadT; this.ev('reload', { w: s.w }); return true; }
  explode(x, y, z, R, dmg, how) {
    this.ev('explode', { x, y, z, r: R, how });
    for (const q of this.zombies) { if (q.state === 'dead') continue; const d = Math.hypot(q.x - x, q.y + 0.9 - y, q.z - z); if (d < R) { this.stats.hits++; this.damage(q, dmg * (1 - (d / R) * 0.6), false, how === 'bolt' ? 'gun' : how); } }
    if (how === 'grenade') { const d = Math.hypot(this.p.x - x, this.p.z - z); if (d < R * 0.7) this.hurt(35 * (1 - d / (R * 0.7)), 'self'); }
  }
  hurt(n, src) { const P = this.p; if (this.over) return; P.hp -= n; P.hurtT = 0; this.stats.taken += n; this.ev('hurt', { n, src }); if (P.hp <= 0) { P.hp = 0; this.over = true; this.phase = 'over'; this.ev('over', { wave: this.wave }); } }
  // ---- zombies and waves ----
  pickWindow() {
    const open = this.windows.filter((w) => this.doorOpen || w.area === 'A'); let tot = 0;
    const ws = open.map((w) => { const d = Math.hypot(w.x - this.p.x, w.z - this.p.z), v = 1 / Math.pow(1 + d / 7, 2); tot += v; return v; });
    let r = this.rng() * tot; for (let i = 0; i < open.length; i++) { r -= ws[i]; if (r <= 0) return open[i]; } return open[open.length - 1];
  }
  spawn() {
    const w = this.pickWindow(), wv = this.wave, D = this.D, r = this.rng();
    const brute = wv >= 5 && this.zombies.filter((z) => z.type === 'brute' && z.state !== 'dead').length < 2 && r < 0.07, type = brute ? 'brute' : 'walker', ZT = ZTYPES[type];
    const run = Math.min(0.85, (wv - 2) * 0.16), sprint = wv >= 7 ? Math.min(0.6, (wv - 6) * 0.12) : 0, q = this.rng();
    let speed = q < sprint ? 3.4 + this.rng() * 0.4 : q < run ? 2.3 + this.rng() * 0.5 : 0.95 + this.rng() * 0.3; if (brute) speed = Math.min(speed, 1.9);
    const dist = 11 + this.rng() * 6, lat = (this.rng() - 0.5) * 8, tx = -w.n[1], tz = w.n[0];
    const x = w.x + w.n[0] * dist + tx * lat, z = w.z + w.n[1] * dist + tz * lat, hp = zombieHp(wv) * ZT.hpMul * D.hp;
    const Z = { id: this.nextId++, type, x, z, y: 0, hx: x, hz: z, yaw: Math.atan2(w.x - x, w.z - z), hp, maxHp: hp, speed: speed * D.speed, gait: speed > 3 ? 'sprint' : speed > 2 ? 'run' : 'walk',
      scale: ZT.scale * (0.94 + this.rng() * 0.12), dmg: ZT.dmg * D.dmg, win: w.id, state: 'rise', st: 0, atkCd: 0.5, swingT: 0, hitT: 0, stagger: 0, dieT: 0, headless: false, phase: this.rng() * 6, tint: this.rng() };
    this.zombies.push(Z); this.ev('spawn', { id: Z.id, x, z, brute });
  }
  startWave() { this.wave++; this.phase = 'wave'; this.toSpawn = Math.round(waveCount(this.wave) * this.D.count); this.spawnT = 0.5; this.dropsWave = 0; this.repairPts = 0; this.ev('wave', { n: this.wave, count: this.toSpawn }); }
  updateZombies(h) {
    const P = this.p, alive = this.zombies.filter((z) => z.state !== 'dead');
    if ((this.fieldT -= h) <= 0) { this.field = bfs(this.walk, P.x, P.z); this.fieldT = 0.2; }
    for (const z of this.zombies) {
      z.hitT = Math.max(0, z.hitT - h); z.stagger = Math.max(0, z.stagger - h); z.phase += h * z.speed * 2.2;
      if (z.state === 'dead') { z.dieT += h; continue; }
      const w = this.windows[z.win], dP = Math.hypot(P.x - z.x, P.z - z.z), slow = z.stagger > 0 ? 0.35 : 1;
      let mx = 0, mz = 0, sp = z.speed * slow;
      if (z.state === 'rise') { z.st += h; z.y = Math.min(0, -1.6 + z.st * 1.6); if (z.st >= 1) { z.state = 'approach'; z.y = 0; } }
      else if (z.state === 'approach') {
        const o = winOut(w, 0.75), dx = o.x - z.x, dz = o.z - z.z, d = Math.hypot(dx, dz);
        if (d < 0.25) { z.state = 'tear'; z.st = 0; } else { mx = dx / d; mz = dz / d; }
      } else if (z.state === 'tear') {
        const o = winOut(w, 0.75); z.x += (o.x - z.x) * Math.min(1, h * 6); z.z += (o.z - z.z) * Math.min(1, h * 6); z.yaw = Math.atan2(-w.n[0], -w.n[1]);
        if (w.planks <= 0) { z.state = 'climb'; z.st = 0; this.ev('climb', { id: z.id, win: w.id }); }
        else if ((z.st += h) >= CFG.plankT) { z.st = 0; w.planks--; this.ev('plank', { win: w.id, n: w.planks, torn: true }); }
      } else if (z.state === 'climb') {
        z.st += h / CFG.climbT; const a = winOut(w, 0.75), b = winIn(w, 0.85), k = Math.min(1, z.st);
        z.x = a.x + (b.x - a.x) * k; z.z = a.z + (b.z - a.z) * k; z.y = Math.sin(k * Math.PI) * 0.75; if (k >= 1) { z.state = 'chase'; z.y = 0; }
      } else if (z.state === 'chase') {
        const direct = dP < 1.2 || (dP < 8 && this.clearPath(z.x, z.z));
        let dir = direct ? [(P.x - z.x) / (dP || 1), (P.z - z.z) / (dP || 1)] : this.field && descend(this.field, z.x, z.z);
        if (!dir) dir = [(P.x - z.x) / (dP || 1), (P.z - z.z) / (dP || 1)];
        if (dP > CFG.attackR * 0.75) { mx = dir[0]; mz = dir[1]; }
        if (z.swingT > 0) sp *= 0.3;
      }
      if (mx || mz) { z.x += mx * sp * h; z.z += mz * sp * h; const ty = Math.atan2(mx, mz); let dy = ty - z.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); z.yaw += dy * Math.min(1, h * 8); }
      else if (z.state === 'chase' || dP < 3) { const ty = Math.atan2(P.x - z.x, P.z - z.z); let dy = ty - z.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); z.yaw += dy * Math.min(1, h * 8); }
      // Attacks: wind-up then strike if the player is still in reach (works through windows too).
      z.atkCd -= h;
      // Through a window only once the barricade is nearly gone (two planks or fewer); intact boards block swipes.
      const reach = z.state === 'chase' || (z.state === 'tear' && w.planks <= 2);
      if (z.swingT > 0) { z.swingT -= h; if (z.swingT <= 0) { if (reach && Math.hypot(P.x - z.x, P.z - z.z) < CFG.attackR + 0.45 && !this.over) this.hurt(z.dmg, 'zombie'); z.atkCd = CFG.attackCd; } }
      else if (z.atkCd <= 0 && reach && dP < CFG.attackR && z.stagger <= 0) { z.swingT = 0.42; this.ev('swing', { id: z.id }); }
      z.hx = z.x + Math.sin(z.yaw) * 0.12 * z.scale; z.hz = z.z + Math.cos(z.yaw) * 0.12 * z.scale;
    }
    // Separation between zombies and against the player; inside zombies also collide with walls and props.
    for (let i = 0; i < alive.length; i++) {
      const a = alive[i]; if (a.state === 'rise' || a.state === 'climb') continue;
      for (let j = i + 1; j < alive.length; j++) {
        const b = alive[j]; if (b.state === 'rise' || b.state === 'climb') continue; const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz), m = ZOMBIE_R * (a.scale + b.scale);
        if (d < m && d > 1e-6) { const k = (m - d) / d * 0.5; a.x -= dx * k; a.z -= dz * k; b.x += dx * k; b.z += dz * k; }
      }
      const dx = P.x - a.x, dz = P.z - a.z, d = Math.hypot(dx, dz), m = ZOMBIE_R * a.scale + PLAYER_R;
      if (d < m && d > 1e-6) { const k = (m - d) / d; a.x -= dx * k * 0.6; a.z -= dz * k * 0.6; P.x += dx * k * 0.4; P.z += dz * k * 0.4; }
      if (a.state === 'chase') collide(this.boxes, a, ZOMBIE_R * a.scale, this.doorOpen);
    }
    this.zombies = this.zombies.filter((z) => z.state !== 'dead' || z.dieT < 4);
  }
  // ---- interaction: repairs, wall buys, perks, door and mystery box ----
  nearBuy() { let best = null, bd = 1.6; for (const b of BUYS) { if (b.area === 'B' && !this.doorOpen) continue; if (b.kind === 'door' && this.doorOpen) continue; const d = Math.hypot(b.x - this.p.x, b.z - this.p.z); if (d < bd) { bd = d; best = b; } } return best; }
  nearWindow() { let best = null, bd = 1.8; for (const w of this.windows) { if (w.area === 'B' && !this.doorOpen) continue; const c = winIn(w, 0.6), d = Math.hypot(c.x - this.p.x, c.z - this.p.z); if (d < bd && w.planks < PLANKS) { bd = d; best = w; } } return best; }
  owns(w) { return this.p.slots.findIndex((s) => s.w === w); }
  give(w) {
    const P = this.p, W = WEAPONS[w], s = { w, mag: W.mag, reserve: W.reserve }, i = this.owns(w);
    if (i >= 0) { P.slots[i] = s; P.cur = i; } else if (P.slots.length < 2) { P.slots.push(s); P.cur = P.slots.length - 1; } else P.slots[P.cur] = s;
    P.reloadT = 0; P.swapT = 0.5; this.ev('weapon', { w });
  }
  prompt() {
    if (this.over) return null; const P = this.p, bx = this.box, b = this.nearBuy();
    if (b) {
      if (b.kind === 'box') {
        if (bx.state === 'spin') return { text: '补给箱开启中…', ok: false };
        if (bx.state === 'offer') return { text: `按 F 拿取 ${WEAPONS[bx.w].name}`, ok: true, b };
        return { text: '按 F 打开神秘补给箱', cost: b.cost, ok: this.points >= b.cost, b };
      }
      if (b.kind === 'weapon') {
        const i = this.owns(b.w), W = WEAPONS[b.w];
        if (i >= 0) { const full = P.slots[i].reserve >= W.reserve && P.slots[i].mag >= W.mag; return { text: full ? `${W.name} 弹药已满` : `按 F 补充 ${W.name} 弹药`, cost: full ? 0 : Math.round(b.cost / 2), ok: !full && this.points >= b.cost / 2, b }; }
        return { text: `按 F 购买 ${W.name}`, cost: b.cost, ok: this.points >= b.cost, b };
      }
      if (b.kind === 'perk') { const K = PERKS[b.perk]; if (P.perks[b.perk]) return { text: `已拥有 ${K.name}`, ok: false, b }; return { text: `按 F 饮用 ${K.name}（${K.desc}）`, cost: b.cost, ok: this.points >= b.cost, b }; }
      if (b.kind === 'door') return { text: '按 F 打开仓库大门', cost: b.cost, ok: this.points >= b.cost, b };
    }
    const w = this.nearWindow(); if (w) return { text: '按住 F 修补木板', ok: true, win: w };
    return null;
  }
  buy(b) {
    const P = this.p;
    if (b.kind === 'box') {
      const bx = this.box;
      if (bx.state === 'offer') { this.give(bx.w); bx.state = 'idle'; bx.w = null; return true; }
      if (bx.state !== 'idle' || this.points < b.cost) return false;
      this.points -= b.cost; bx.state = 'spin'; bx.t = CFG.boxSpin; let w; do { w = BOX_POOL[Math.floor(this.rng() * BOX_POOL.length)]; } while (this.owns(w) >= 0 && this.rng() < 0.8);
      bx.w = w; bx.uses++; this.stats.buys++; this.ev('box', { state: 'spin' }); return true;
    }
    if (b.kind === 'weapon') {
      const i = this.owns(b.w), W = WEAPONS[b.w];
      if (i >= 0) { const c = Math.round(b.cost / 2); if (this.points < c || (P.slots[i].reserve >= W.reserve && P.slots[i].mag >= W.mag)) return false; this.points -= c; P.slots[i].reserve = W.reserve; P.slots[i].mag = W.mag; this.ev('ammo', { w: b.w }); return true; }
      if (this.points < b.cost) return false; this.points -= b.cost; this.give(b.w); this.stats.buys++; return true;
    }
    if (b.kind === 'perk') { if (P.perks[b.perk] || this.points < b.cost) return false; this.points -= b.cost; P.perks[b.perk] = true; if (b.perk === 'jugg') { P.maxHp = CFG.juggHp; P.hp = CFG.juggHp; } this.stats.buys++; this.ev('perk', { perk: b.perk }); return true; }
    if (b.kind === 'door') { if (this.doorOpen || this.points < b.cost) return false; this.points -= b.cost; this.doorOpen = true; this.walk = walkGrid(this.boxes, true); this.fieldCache.clear(); this.fieldT = 0; this.stats.buys++; this.ev('door'); return true; }
    return false;
  }
  // ---- per-step update ----
  step(dt, inp = NEUTRAL) { let rest = Math.min(dt, 0.1), first = true; while (rest > 1e-6) { const h = Math.min(1 / 60, rest); rest -= h; this.tick(h, inp, first); first = false; } }
  tick(h, inp, first) {
    const P = this.p; this.t += h; if (!this.over) this.stats.time += h;
    if (this.phase === 'break') { if ((this.breakT -= h) <= 0) this.startWave(); }
    else if (this.phase === 'wave') {
      const alive = this.zombies.filter((z) => z.state !== 'dead').length;
      if (this.toSpawn > 0 && (this.spawnT -= h) <= 0 && alive < CFG.maxAlive) { this.spawn(); this.toSpawn--; this.spawnT = spawnGap(this.wave) * (0.7 + this.rng() * 0.6); }
      if (this.toSpawn <= 0 && alive === 0) { this.phase = 'break'; this.breakT = CFG.breakT; P.grenades = Math.min(CFG.maxGrenades, P.grenades + 2); this.ev('waveEnd', { n: this.wave }); }
    }
    this.doubleT = Math.max(0, this.doubleT - h); this.instaT = Math.max(0, this.instaT - h);
    if (this.box.state === 'spin' && (this.box.t -= h) <= 0) { this.box.state = 'offer'; this.box.t = CFG.boxOffer; this.ev('box', { state: 'offer', w: this.box.w }); }
    else if (this.box.state === 'offer' && (this.box.t -= h) <= 0) { this.box.state = 'idle'; this.box.w = null; this.ev('box', { state: 'idle' }); }
    if (this.over) { this.updateZombies(h); return; }
    P.yaw = inp.yaw; P.pitch = Math.max(-1.45, Math.min(1.45, inp.pitch)); P.ads = !!inp.ads && P.reloadT <= 0 && P.meleeT <= 0;
    const mv = inp.move || [0, 0], ml = Math.hypot(mv[0], mv[1]) || 1, fx = -Math.sin(P.yaw), fz = -Math.cos(P.yaw), rx = Math.cos(P.yaw), rz = -Math.sin(P.yaw);
    const wantSprint = !!inp.sprint && mv[1] > 0.3 && P.stamina > 0.05 && !P.ads;
    P.sprinting = wantSprint; P.stamina = wantSprint ? Math.max(0, P.stamina - h) : Math.min(CFG.stamina, P.stamina + h * 0.6);
    const spd = (wantSprint ? CFG.sprint : CFG.walk) * (P.ads ? 0.6 : 1) / Math.max(1, ml);
    const tx = (fx * mv[1] + rx * mv[0]) * spd, tz = (fz * mv[1] + rz * mv[0]) * spd, k = Math.min(1, h * 12);
    P.vx += (tx - P.vx) * k; P.vz += (tz - P.vz) * k; P.x += P.vx * h; P.z += P.vz * h; collide(this.boxes, P, PLAYER_R, this.doorOpen);
    if (P.hurtT > CFG.regenDelay) P.hp = Math.min(P.maxHp, P.hp + CFG.regen * h); P.hurtT += h;
    const { s, W } = this.weapon();
    P.fireCd -= h; P.meleeCd -= h; P.meleeT = Math.max(0, P.meleeT - h); P.kick *= Math.exp(-h * 9); if (P.swapT > 0) P.swapT -= h;
    if (P.reloadT > 0 && (P.reloadT -= h) <= 0) { const n = Math.min(W.mag - s.mag, s.reserve); s.mag += n; s.reserve -= n; P.reloadT = 0; this.ev('reloaded', { w: s.w }); }
    if (first && inp.swap && P.slots.length > 1) { P.cur = (P.cur + (inp.swap > 0 ? 1 : P.slots.length - 1)) % P.slots.length; P.reloadT = 0; P.swapT = 0.45; this.ev('swap', { w: P.slots[P.cur].w }); }
    if (first && inp.reload) this.startReload();
    const cur = this.weapon(), trig = inp.fire && (cur.W.auto || !P.lastFire); if (first || !inp.fire) P.lastFire = !!inp.fire;
    if (first && inp.melee && P.meleeCd <= 0) this.melee();
    else if (trig && P.fireCd <= 0 && P.reloadT <= 0 && P.swapT <= 0 && P.meleeT <= 0 && !P.sprinting) { if (cur.s.mag > 0) this.fire(); else { P.fireCd = 0.3; this.ev('empty'); this.startReload(); } }
    if (first && inp.grenade && P.grenades > 0) { P.grenades--; const d = fwdOf(P.yaw, P.pitch + 0.18); this.grenades.push({ x: P.x + d[0] * 0.5, y: EYE - 0.1, z: P.z + d[2] * 0.5, vx: d[0] * 13 + P.vx, vy: d[1] * 13 + 1.5, vz: d[2] * 13 + P.vz, t: CFG.fuse }); this.ev('throw'); }
    const pr = this.prompt();
    if (pr && pr.win && inp.interact) {
      const w = pr.win;
      if ((w.repairT += h) >= CFG.repairT) { w.repairT = 0; w.planks++; this.stats.repairs++; let pts = 0; if (this.repairPts < POINTS.plankCap && this.phase === 'wave') { pts = this.addPts(POINTS.plank); this.repairPts += pts; } this.ev('plank', { win: w.id, n: w.planks, torn: false, pts }); }
    } else if (pr && pr.b && first && inp.interactEdge) { if (this.buy(pr.b)) this.ev('buy', { id: pr.b.id }); else this.ev('deny'); }
    if (!inp.interact) for (const w of this.windows) w.repairT = 0;
    this.updateGrenades(h); this.updateDrops(h); this.updateZombies(h);
  }
  melee() {
    const P = this.p; P.meleeCd = CFG.meleeCd; P.meleeT = 0.35; P.reloadT = 0; const fx = -Math.sin(P.yaw), fz = -Math.cos(P.yaw); let best = null, bd = CFG.meleeRange;
    for (const z of this.zombies) { if (z.state === 'dead' || z.state === 'rise') continue; const dx = z.x - P.x, dz = z.z - P.z, d = Math.hypot(dx, dz); if (d < bd && (dx * fx + dz * fz) / (d || 1) > 0.45) { bd = d; best = z; } }
    this.ev('melee', { hit: !!best });
    if (best) { this.addPts(POINTS.hit); const dead = this.damage(best, CFG.melee * (P.perks.tap ? 1.25 : 1), false, 'melee'); best.stagger = 0.5; this.ev('hit', { x: best.x, y: 1.2, z: best.z, head: false, kill: dead, id: best.id, melee: true }); }
  }
  updateGrenades(h) {
    for (const g of this.grenades) {
      g.vy -= 9.8 * h; const px = g.x, pz = g.z; g.x += g.vx * h; g.y += g.vy * h; g.z += g.vz * h;
      if (g.y < 0.06) { g.y = 0.06; g.vy = Math.abs(g.vy) * 0.35; g.vx *= 0.6; g.vz *= 0.6; }
      for (const b of this.boxes) { if (b.door && this.doorOpen) continue; if (g.x > b.x0 && g.x < b.x1 && g.z > b.z0 && g.z < b.z1 && g.y > b.y0 && g.y < b.y1) { if (px <= b.x0 || px >= b.x1) g.vx *= -0.4; else g.vz *= -0.4; g.x = px; g.z = pz; } }
      if ((g.t -= h) <= 0) { g.dead = true; this.explode(g.x, g.y, g.z, CFG.blast, CFG.blastDmg, 'grenade'); }
    }
    this.grenades = this.grenades.filter((g) => !g.dead);
  }
  updateDrops(h) {
    for (const d of this.drops) {
      d.t -= h; if (Math.hypot(d.x - this.p.x, d.z - this.p.z) > 1.1) continue; d.t = 0; this.ev('pickup', { kind: d.kind });
      if (d.kind === 'ammo') for (const s of this.p.slots) { s.reserve = WEAPONS[s.w].reserve; s.mag = WEAPONS[s.w].mag; }
      else if (d.kind === 'double') this.doubleT = CFG.powerT; else if (d.kind === 'insta') this.instaT = CFG.powerT;
      else if (d.kind === 'nuke') { for (const z of this.zombies) if (z.state !== 'dead' && z.state !== 'rise') this.damage(z, 1e9, false, 'nuke'); this.addPts(POINTS.nuke, false); }
      else if (d.kind === 'carpenter') { for (const w of this.windows) w.planks = PLANKS; this.addPts(POINTS.carpenter, false); }
    }
    this.drops = this.drops.filter((d) => d.t > 0);
  }
  summary() {
    return { wave: this.wave, phase: this.phase, over: this.over, points: this.points, hp: Math.round(this.p.hp), maxHp: this.p.maxHp, kills: this.stats.kills, heads: this.stats.heads,
      alive: this.zombies.filter((z) => z.state !== 'dead').length, toSpawn: this.toSpawn, door: this.doorOpen, perks: Object.keys(this.p.perks), weapons: this.p.slots.map((s) => s.w),
      planks: this.windows.map((w) => w.planks), stats: Object.assign({}, this.stats) };
  }
}

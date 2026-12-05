// Orbit Factory autoplayer: plans production modules (drill lines, machines, belt routes) on a virtual copy of the grid, then builds each module once it can afford it.
import { W, H, HUB, DIRS, PATCHES, BUILD, inside } from './sim.js';

const K = (x, z) => z * W + x;
// Keep a ring around the hub clear so later lines can still reach it.
const nearHub = (x, z, r) => x >= HUB.x - r && x < HUB.x + HUB.size + r && z >= HUB.z - r && z < HUB.z + HUB.size + r;
class Plan {
  constructor(sim) { this.sim = sim; this.occ = new Map(); this.list = []; this.cost = 0; this.pending = []; this.res = new Map(); }
  free(x, z) { return inside(x, z) && !this.sim.rock[K(x, z)] && !this.sim.at(x, z) && !this.occ.has(K(x, z)); }
  // Tiles reserved as a machine's future input side are only open to routes/machines feeding that machine.
  open(x, z, t) { if (!this.free(x, z)) return false; const r = this.res.get(K(x, z)); return !r || r === t; }
  reserve(m, need) { let n = need - 1; for (const [dx, dz] of DIRS) { if (n <= 0) break; const x = m.x + dx, z = m.z + dz; if (x === m.x + DIRS[m.dir][0] && z === m.z + DIRS[m.dir][1]) continue; if (this.open(x, z, m)) { this.res.set(K(x, z), m); n--; } } }
  get(x, z) { return this.occ.get(K(x, z)) || this.sim.at(x, z); }
  add(type, x, z, dir, recipe) { const b = { type, x, z, dir, recipe }; this.occ.set(K(x, z), b); this.list.push(b); this.cost += BUILD[type].cost; return b; }
  // True when the tile at (x,z) only ever receives items from directly behind (safe to turn into a bridge).
  straight(b) {
    if (!b || b.type !== 'belt') return false;
    for (let e = 0; e < 4; e++) {
      const n = this.get(b.x + DIRS[e][0], b.z + DIRS[e][1]); if (!n) continue;
      if (n.type === 'splitter') return false;
      const feeds = n.type !== 'hub' && n.type !== 'bridge' && n.dir === (e + 2) % 4;
      if (feeds && e !== (b.dir + 2) % 4) return false;
    }
    return true;
  }
  crossable(x, z, d) { if (!this.sim.unlocked.has('bridge')) return false; const b = this.get(x, z); return !!b && b.type === 'belt' && b.dir % 2 !== d % 2 && this.straight(b); }
  // Belt route from (sx,sz) into target (hub or a machine, never through its front); crosses straight belts with bridges.
  route(sx, sz, target) {
    if (!this.open(sx, sz, target)) return false;
    const N = W * H * 4, dist = new Float64Array(N).fill(Infinity), prev = new Int32Array(N).fill(-1), open = [];
    for (let d = 0; d < 4; d++) { dist[K(sx, sz) * 4 + d] = 0; open.push([0, K(sx, sz) * 4 + d]); }
    const goal = (x, z) => { for (let d = 0; d < 4; d++) { const u = this.get(x + DIRS[d][0], z + DIRS[d][1]); if (!u) continue; if (target === 'hub' ? u.type === 'hub' : u === target && d !== (target.dir + 2) % 4) return d; } return -1; };
    while (open.length) {
      let bi = 0; for (let i = 1; i < open.length; i++) if (open[i][0] < open[bi][0]) bi = i;
      const [c, st] = open[bi]; open[bi] = open[open.length - 1]; open.pop(); if (c > dist[st]) continue;
      const k = st >> 2, ad = st & 3, x = k % W, z = (k / W) | 0, cross = !this.free(x, z);
      const gd = cross ? -1 : goal(x, z);
      if (gd >= 0) {
        const path = []; let q = st; while (q >= 0) { path.push(q); q = prev[q]; } path.reverse();
        for (let i = 0; i < path.length; i++) {
          const t = path[i] >> 2, px = t % W, pz = (t / W) | 0; let d = gd;
          if (i < path.length - 1) { const n = path[i + 1] >> 2; d = DIRS.findIndex(([a, b]) => a === n % W - px && b === ((n / W) | 0) - pz); }
          if (this.free(px, pz)) this.add('belt', px, pz, d);
          else { const o = this.occ.get(t); if (o) { o.type = 'bridge'; this.cost += BUILD.bridge.cost - BUILD.belt.cost; } else this.add('bridge', px, pz, 0); }
        }
        return true;
      }
      for (let d = 0; d < 4; d++) {
        if (cross && d !== ad) continue;
        const nx = x + DIRS[d][0], nz = z + DIRS[d][1]; let step;
        if (this.open(nx, nz, target)) step = 1 + (this.sim.oreAt(nx, nz) ? 6 : 0) + (target !== 'hub' && nearHub(nx, nz, 2) ? 25 : 0);
        else if (this.crossable(nx, nz, d) && this.open(nx + DIRS[d][0], nz + DIRS[d][1], target)) step = 8; else continue;
        const ns = K(nx, nz) * 4 + d, nc = c + step;
        if (nc < dist[ns]) { dist[ns] = nc; prev[ns] = st; open.push([nc, ns]); }
      }
    }
    return false;
  }
  flush() {
    for (const [ore, k, s] of this.pending.splice(0)) {
      if (this.drillLine(ore, k, s)) continue;
      for (let i = 0; i < k; i++) if (!this.drillLine(ore, 1, s)) return false; // fall back to single drills on scattered ore
    }
    return true;
  }
  snapshot() { return { occ: new Map(this.occ), res: new Map(this.res), n: this.list.length, cost: this.cost, types: this.list.map((b) => b.type) }; }
  restore(s) { this.occ = s.occ; this.res = s.res; this.list.length = s.n; this.cost = s.cost; this.list.forEach((b, i) => { b.type = s.types[i]; }); }
  // k drills on one patch edge facing outward, a collector belt alongside, then a route to target.
  drillLine(item, k, target) {
    const tx = target === 'hub' ? HUB.x + 1 : target.x, tz = target === 'hub' ? HUB.z + 1 : target.z;
    const patches = PATCHES.filter((p) => p[0] === item).sort((a, b) => Math.hypot(a[1] + a[3] / 2 - tx, a[2] + a[4] / 2 - tz) - Math.hypot(b[1] + b[3] / 2 - tx, b[2] + b[4] / 2 - tz));
    // Try each patch edge first, then lines further inside the patch (collectors may sit on ore).
    for (let dep = 0; dep < 3; dep++) for (const [, x0, z0, w, h] of patches) for (const s of [0, 1, 2, 3]) {
      if (dep >= (s % 2 ? w : h) - 1) continue;
      const edge = []; if (s === 0 || s === 2) { const z = s === 0 ? z0 + dep : z0 + h - 1 - dep; for (let x = x0; x < x0 + w; x++) edge.push([x, z]); } else { const x = s === 1 ? x0 + w - 1 - dep : x0 + dep; for (let z = z0; z < z0 + h; z++) edge.push([x, z]); }
      for (const f of s % 2 === 0 ? [1, 3] : [0, 2]) {
        const run = f === 1 || f === 2 ? edge : edge.slice().reverse();
        for (let o = 0; o + k <= run.length; o++) {
          const seg = run.slice(o, o + k);
          if (!seg.every(([x, z]) => this.open(x, z, null) && this.sim.oreAt(x, z) && this.open(x + DIRS[s][0], z + DIRS[s][1], target))) continue;
          const snap = this.snapshot();
          for (const [x, z] of seg) { this.add('drill', x, z, s); this.add('belt', x + DIRS[s][0], z + DIRS[s][1], f); }
          const [lx, lz] = seg[seg.length - 1];
          if (this.route(lx + DIRS[s][0] + DIRS[f][0], lz + DIRS[s][1] + DIRS[f][1], target)) return true;
          this.restore(snap);
        }
      }
    }
    return false;
  }
  // Machine on the nearest free non-ore tile to (nx,nz) whose output can be routed to target.
  // need = sides that must stay open (inputs + output): cores take three inputs, gears/circuits two.
  machine(type, recipe, nx, nz, target, need = recipe === 'core' ? 4 : recipe === 'gear' || recipe === 'circuit' ? 3 : 2) {
    // Feeding another machine: sit right beside it, facing in, with no belts.
    if (target !== 'hub') for (let e = 0; e < 4; e++) { if (e === target.dir) continue; const x = target.x + DIRS[e][0], z = target.z + DIRS[e][1]; if (this.open(x, z, target) && !this.sim.oreAt(x, z)) { let open = 0; for (const [dx, dz] of DIRS) if (this.open(x + dx, z + dz, null)) open++; if (open >= need - 1) { this.res.delete(K(x, z)); const m = this.add(type, x, z, (e + 2) % 4, recipe); this.reserve(m, need); return m; } } }
    const spots = [];
    for (let x = 1; x < W - 1; x++) for (let z = 1; z < H - 1; z++) if (this.open(x, z, null) && !this.sim.oreAt(x, z) && !nearHub(x, z, 1)) { let open = 0; for (const [dx, dz] of DIRS) if (this.open(x + dx, z + dz, null)) open++; if (open >= Math.max(3, need)) spots.push([Math.abs(x - nx) + Math.abs(z - nz), x, z]); }
    spots.sort((a, b) => a[0] - b[0]);
    for (const [, x, z] of spots.slice(0, 40)) {
      let best = null;
      for (let d = 0; d < 4; d++) {
        const snap = this.snapshot(), m = this.add(type, x, z, d, recipe);
        if (this.route(x + DIRS[d][0], z + DIRS[d][1], target) && (!best || this.list.length < best.n)) best = { d, n: this.list.length };
        this.restore(snap);
      }
      if (best) { const m = this.add(type, x, z, best.d, recipe); this.route(x + DIRS[best.d][0], z + DIRS[best.d][1], target); this.reserve(m, need); return m; }
    }
    return null;
  }
}
const HX = HUB.x + 1, HZ = HUB.z + 1;
// Modules in build order: [milestones required, planner]. Each returns true when fully planned.
// Machines are placed first; drill lines are routed afterwards (flush) so belts never steal a machine's input side.
const chainSmelt = (p, ore, k, target, nx, nz) => { const s = p.machine('smelter', null, nx, nz, target); if (s) p.pending.push([ore, k, s]); return !!s; };
const chainGear = (p, target, nx, nz) => { const a = p.machine('assembler', 'gear', nx, nz, target); return !!a && chainSmelt(p, 'iron', 2, a, a.x, a.z) && chainSmelt(p, 'iron', 2, a, a.x, a.z); };
const chainWire = (p, target, nx, nz) => { const a = p.machine('assembler', 'wire', nx, nz, target); return !!a && chainSmelt(p, 'copper', 2, a, a.x, a.z); };
const chainCircuit = (p, target, nx, nz) => { const c = p.machine('assembler', 'circuit', nx, nz, target); return !!c && chainSmelt(p, 'iron', 2, c, c.x, c.z) && chainWire(p, c, c.x, c.z); };
const coreMod = (p, x, z) => { const k = p.machine('assembler', 'core', x, z, 'hub'); return !!k && chainCircuit(p, k, k.x, k.z) && chainSmelt(p, 'crystal', 2, k, k.x, k.z) && chainGear(p, k, k.x, k.z); };
// [milestones required, preferred anchor, planner(plan, anchorX, anchorZ)]
export const MODULES = [
  [0, [HX, HZ], (p) => p.drillLine('iron', 3, 'hub')],
  [1, [HX - 4, HZ], (p, x, z) => chainSmelt(p, 'iron', 2, 'hub', x, z)],
  [2, [HX, HZ - 5], (p, x, z) => chainGear(p, 'hub', x, z)],
  [3, [HX + 5, HZ], (p, x, z) => chainWire(p, 'hub', x, z)],
  [4, [HX, HZ + 5], (p, x, z) => chainCircuit(p, 'hub', x, z)],
  [5, [HX + 8, HZ], (p, x, z) => chainSmelt(p, 'crystal', 2, 'hub', x, z)],
  [6, [HX - 6, HZ + 4], coreMod],
  [7, [HX + 6, HZ - 4], coreMod]
];
const ANCHORS = []; for (let x = 4; x < W - 2; x += 4) for (let z = 3; z < H - 2; z += 4) ANCHORS.push([x, z]);
const UPS = ['machine', 'drill', 'belt'];
export class Bot {
  constructor() { this.next = 0; this.plan = null; this.cd = 0; this.failed = []; }
  // Builds at most one module per call; returns the number of placements made.
  act(sim, dt = 0.5) {
    if ((this.cd -= dt) > 0 || sim.won) return 0;
    this.cd = 1;
    while (sim.points > 0) { const k = UPS.find((u) => sim.up[u] < 5 && UPS.every((v) => sim.up[u] <= sim.up[v])) || UPS.find((u) => sim.up[u] < 5); if (!k || !sim.buyUpgrade(k)) break; }
    const m = MODULES[this.next]; if (!m || sim.ms < m[0]) return 0;
    if (!this.plan) {
      const [ax, az] = m[1], tries = [[ax, az], ...ANCHORS.slice().sort((a, b) => Math.hypot(a[0] - ax, a[1] - az) - Math.hypot(b[0] - ax, b[1] - az))].slice(0, 14);
      for (const [x, z] of tries) { const p = new Plan(sim); if (m[2](p, x, z) && p.flush()) { this.plan = p; break; } }
      if (!this.plan) { this.failed.push(this.next); this.next++; return 0; }
    }
    if (sim.credits < this.plan.cost) return 0;
    let n = 0; for (const b of this.plan.list) if (sim.place(b.type, b.x, b.z, b.dir, b.recipe)) n++;
    this.plan = null; this.next++; return n;
  }
}
export { Plan, chainSmelt, chainGear, chainWire, chainCircuit };

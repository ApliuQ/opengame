// Grid + paths. Paths are tile lists ordered spawn -> core; they grow at the spawn end after every wave.
import { GRID, TILE, CORE } from './data.js';
export const EMPTY = 0, PATH = 1, TOWER = 2, COREC = 3;
export const toWorld = (t) => (t - (GRID - 1) / 2) * TILE;
export const toTile = (w) => Math.round(w / TILE + (GRID - 1) / 2);
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

export class Map {
  constructor(rng) {
    this.rng = rng; this.occ = new Uint8Array(GRID * GRID); this.paths = [];
    this.set(CORE.x, CORE.z, COREC);
  }
  inb(x, z) { return x >= 0 && z >= 0 && x < GRID && z < GRID; }
  get(x, z) { return this.inb(x, z) ? this.occ[z * GRID + x] : -1; }
  set(x, z, v) { this.occ[z * GRID + x] = v; }
  // A tile may join a path when empty and not touching any other path tile except `from`.
  free(x, z, from) {
    if (this.get(x, z) !== EMPTY) return false;
    for (const [dx, dz] of DIRS) {
      const nx = x + dx, nz = z + dz, v = this.get(nx, nz);
      if ((v === PATH || v === COREC) && !(from && nx === from[0] && nz === from[1])) return false;
    }
    return true;
  }
  newPath(len) {
    const starts = DIRS.map(([dx, dz]) => [CORE.x + dx, CORE.z + dz]).filter(([x, z]) => this.get(x, z) === EMPTY && DIRS.every(([a, b]) => { const v = this.get(x + a, z + b); return v !== PATH; }));
    if (!starts.length) return null;
    const s = starts[Math.floor(this.rng() * starts.length)];
    const p = { tiles: [s], dir: [s[0] - CORE.x, s[1] - CORE.z] };
    this.set(s[0], s[1], PATH); this.paths.push(p);
    this.grow(p, len - 1); this.bake(p); return p;
  }
  // Random walk outward from the head; prefers moving away from the core and keeping direction.
  grow(p, n) {
    let added = 0;
    for (let k = 0; k < n; k++) {
      const [hx, hz] = p.tiles[0], opts = [];
      for (const [dx, dz] of DIRS) {
        const x = hx + dx, z = hz + dz;
        if (!this.free(x, z, [hx, hz])) continue;
        const out = Math.max(Math.abs(x - CORE.x), Math.abs(z - CORE.z)) - Math.max(Math.abs(hx - CORE.x), Math.abs(hz - CORE.z));
        const ahead = this.lookahead(x, z, [hx, hz]);
        if (!ahead) continue;
        let w = 1 + out * 1.6 + (dx === p.dir[0] && dz === p.dir[1] ? 1.2 : 0) + Math.min(3, ahead) * 0.4;
        opts.push({ x, z, dx, dz, w: Math.max(0.15, w) });
      }
      if (!opts.length) break;
      let r = this.rng() * opts.reduce((a, o) => a + o.w, 0), o = opts[0];
      for (const c of opts) { r -= c.w; if (r <= 0) { o = c; break; } }
      p.tiles.unshift([o.x, o.z]); p.dir = [o.dx, o.dz]; this.set(o.x, o.z, PATH); added++;
    }
    if (added) this.bake(p);
    return added;
  }
  // Number of free continuations from (x,z): avoids walking into dead ends.
  lookahead(x, z, from) {
    let c = 0;
    for (const [dx, dz] of DIRS) { const nx = x + dx, nz = z + dz; if (!(nx === from[0] && nz === from[1]) && this.inb(nx, nz) && this.get(nx, nz) === EMPTY) c++; }
    return c || (x === 0 || z === 0 || x === GRID - 1 || z === GRID - 1 ? 0 : 0);
  }
  // World polyline + cumulative lengths for O(log n) position lookups.
  bake(p) {
    p.pts = p.tiles.map(([x, z]) => [toWorld(x), toWorld(z)]);
    p.pts.push([toWorld(CORE.x), toWorld(CORE.z)]);
    p.cum = [0];
    for (let i = 1; i < p.pts.length; i++) p.cum.push(p.cum[i - 1] + Math.hypot(p.pts[i][0] - p.pts[i - 1][0], p.pts[i][1] - p.pts[i - 1][1]));
    p.len = p.cum[p.cum.length - 1];
  }
  posAt(p, d, out) {
    const c = p.cum; if (d <= 0) { out.x = p.pts[0][0]; out.z = p.pts[0][1]; out.dx = p.pts[1][0] - p.pts[0][0]; out.dz = p.pts[1][1] - p.pts[0][1]; return out; }
    let lo = 0, hi = c.length - 1; if (d >= p.len) { out.x = p.pts[hi][0]; out.z = p.pts[hi][1]; return out; }
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (c[m] <= d) lo = m; else hi = m; }
    const k = (d - c[lo]) / (c[hi] - c[lo] || 1), a = p.pts[lo], b = p.pts[hi];
    out.x = a[0] + (b[0] - a[0]) * k; out.z = a[1] + (b[1] - a[1]) * k; out.dx = b[0] - a[0]; out.dz = b[1] - a[1]; return out;
  }
  pathTiles() { const s = []; for (const p of this.paths) for (const t of p.tiles) s.push(t); return s; }
}

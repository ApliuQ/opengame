// Autoplay soldier for demos and tests: picks visible threats, turns with a capped rate and aim error, kites, reloads, repairs windows, buys guns/perks and throws grenades into crowds.
import { WEAPONS, BUYS, EYE, PLANKS } from './data.js';
import { winIn, descend } from './sim.js';

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
export class Bot {
  constructor(skill = 0.6, rng = Math.random) { this.skill = skill; this.rng = rng; this.yaw = 0; this.pitch = 0; this.tid = null; this.err = [0, 0]; this.gCd = 0; this.edgeCd = 0; this.stuck = 0; }
  goalDir(sim, x, z) { const d = Math.hypot(x - sim.p.x, z - sim.p.z); if (d < 0.35) return null; const f = sim.fieldTo(x, z), dir = descend(f, sim.p.x, sim.p.z); return dir || [(x - sim.p.x) / d, (z - sim.p.z) / d]; }
  shopping(sim) {
    const P = sim.p, pts = sim.points, has = (w) => sim.owns(w) >= 0, b = (id) => BUYS.find((q) => q.id === id);
    if (!has('smg') && !has('rifle') && !has('lmg') && !has('raygun') && pts >= 1100) return b('smg');
    if (!P.perks.jugg && pts >= 2600 && (has('smg') || has('rifle'))) return b('jugg');
    if (!P.perks.speed && P.perks.jugg && pts >= 2300) return b('speed');
    const s = P.slots[P.cur], W = WEAPONS[s.w], wall = BUYS.find((q) => q.kind === 'weapon' && q.w === s.w && q.area === 'A');
    if (wall && (s.mag + s.reserve) < (W.mag + W.reserve) * 0.3 && pts >= wall.cost / 2 + 100) return wall;
    return null;
  }
  input(sim, dt) {
    const P = sim.p, inp = { move: [0, 0], yaw: this.yaw, pitch: this.pitch, fire: false, ads: false, sprint: false, interact: false, interactEdge: false, reload: false, melee: false, grenade: false, swap: 0 };
    if (sim.over) return inp;
    this.gCd -= dt; this.edgeCd -= dt;
    const live = sim.zombies.filter((z) => z.state !== 'dead' && z.state !== 'rise');
    let near = null, dn = 1e9; for (const z of live) { const d = Math.hypot(z.x - P.x, z.z - P.z); if (d < dn) { dn = d; near = z; } }
    let tgt = null, ts = 1e9;
    for (const z of live) { const d = Math.hypot(z.x - P.x, z.z - P.z); if (d > 32) continue; const sc = d - (z.state === 'chase' ? 4 : 0); if (sc < ts && sim.losTo(z.hx, z.y + 1.5 * z.scale, z.hz)) { ts = sc; tgt = z; } }
    if (tgt && tgt.id !== this.tid) { this.tid = tgt.id; const e = (1 - this.skill) * 0.09; this.err = [(this.rng() - 0.5) * e, (this.rng() - 0.5) * e]; }
    const { s, W } = sim.weapon();
    // Aim.
    let wantYaw = this.yaw, wantPitch = 0;
    if (tgt) {
      const head = dn > 14 && this.skill < 0.5 ? 1.1 : 1.6, dx = tgt.hx - P.x, dz = tgt.hz - P.z, dy = tgt.y + head * tgt.scale - EYE, hd = Math.hypot(dx, dz);
      wantYaw = Math.atan2(-dx, -dz) + this.err[0]; wantPitch = Math.atan2(dy, hd) + this.err[1];
      this.err[0] *= Math.exp(-dt * 2.5 * (0.5 + this.skill)); this.err[1] *= Math.exp(-dt * 2.5 * (0.5 + this.skill));
    }
    // Movement goal: kite when crowded, else shop, repair, collect drops or hold the centre.
    let dir = null, interact = false, buyAt = null, lookGoal = null;
    const dry = P.slots.every((q) => q.mag + q.reserve === 0);
    if (dry && near && !this.shopping(sim)) { dir = this.goalDir(sim, near.x, near.z); }
    else if (near && dn < 2.7) { const ax = P.x - near.x, az = P.z - near.z, l = Math.hypot(ax, az) || 1; const c = this.goalDir(sim, -P.x * 0.2 + ax / l * 3 + P.x, -P.z * 0.2 + az / l * 3 + P.z); dir = c || [ax / l, az / l]; }
    else {
      const shop = this.shopping(sim), threat = live.some((z) => z.state === 'chase' && Math.hypot(z.x - P.x, z.z - P.z) < 9);
      const worst = sim.windows.filter((w) => (w.area === 'A' || sim.doorOpen) && w.planks < PLANKS).sort((a, b) => a.planks - b.planks)[0];
      if (shop && !threat) { buyAt = shop; dir = this.goalDir(sim, shop.x, shop.z); lookGoal = shop; }
      else if (worst && !threat && !live.some((z) => z.state === 'tear' && z.win === worst.id && Math.hypot(z.x - P.x, z.z - P.z) < 3.2 && !tgt)) { const c = winIn(worst, 0.7); dir = this.goalDir(sim, c.x, c.z); interact = !dir || Math.hypot(c.x - P.x, c.z - P.z) < 1.1; lookGoal = worst; }
      else if (sim.drops.length && !threat) { const d = sim.drops[0]; dir = this.goalDir(sim, d.x, d.z); }
      else dir = this.goalDir(sim, 0, 2.5);
      if (buyAt && Math.hypot(buyAt.x - P.x, buyAt.z - P.z) < 1.2 && this.edgeCd <= 0) { inp.interactEdge = true; this.edgeCd = 0.5; }
    }
    if (!tgt && lookGoal) { wantYaw = Math.atan2(-(lookGoal.x - P.x), -(lookGoal.z - P.z)); }
    else if (!tgt && dir) wantYaw = Math.atan2(-dir[0], -dir[1]);
    const rate = (5 + this.skill * 6) * dt, dyaw = wrap(wantYaw - this.yaw);
    this.yaw += Math.max(-rate, Math.min(rate, dyaw)); this.pitch += Math.max(-rate, Math.min(rate, wantPitch - this.pitch));
    inp.yaw = this.yaw; inp.pitch = this.pitch;
    if (dir) { const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw), rx = Math.cos(this.yaw), rz = -Math.sin(this.yaw); inp.move = [dir[0] * rx + dir[1] * rz, dir[0] * fx + dir[1] * fz]; }
    inp.interact = interact;
    // Weapons.
    const aimed = tgt && Math.abs(wrap(wantYaw - this.yaw)) < 0.05 && Math.abs(wantPitch - this.pitch) < 0.05;
    if (tgt && aimed && s.mag > 0 && P.reloadT <= 0) inp.fire = W.auto ? true : !P.lastFire;
    if (s.mag === 0 && s.reserve === 0 && P.slots.length > 1) inp.swap = 1;
    else if (P.reloadT <= 0 && (s.mag === 0 || (s.mag < W.mag * 0.35 && dn > 9))) inp.reload = true;
    if (near && dn < 1.5 && (dry || s.mag === 0 || P.reloadT > 0 || W.pellets === 1 && W.dmg < 50 && sim.wave <= 2)) inp.melee = true;
    if (P.grenades > 0 && this.gCd <= 0 && tgt) { const crowd = live.filter((z) => Math.hypot(z.x - tgt.x, z.z - tgt.z) < 3).length, d = Math.hypot(tgt.x - P.x, tgt.z - P.z); if (crowd >= 4 && d > 5 && d < 13) { inp.grenade = true; this.gCd = 4; } }
    return inp;
  }
}

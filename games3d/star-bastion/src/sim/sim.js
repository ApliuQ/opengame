// Deterministic tower-defense simulation: waves, enemies on growing paths, towers, projectiles, drafts. No rendering.
import { GRID, CFG, TOWERS, TOWER_IDS, ENEMIES, CARDS, CARD_IDS, composeWave, hpMul, upCost, lvMul } from './data.js';
import { Map, EMPTY, TOWER, toWorld } from './map.js';
export { CFG, TOWERS, ENEMIES, CARDS, GRID };
export function mulberry(seed) {
  let a = seed >>> 0;
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export const DIFF = { easy: { hp: 0.8, credits: 80, core: 25 }, normal: { hp: 1, credits: 0, core: 20 }, hard: { hp: 1.5, credits: -40, core: 15 } };
const SPLIT = { splitter: 'crawler', leviathan: 'tank' };
const P = { x: 0, z: 0, dx: 0, dz: 0 };

export class Sim {
  constructor({ seed = 1, difficulty = 'normal' } = {}) {
    this.seed = seed; this.rng = mulberry(seed); this.D = DIFF[difficulty] || DIFF.normal; this.difficulty = difficulty;
    this.map = new Map(mulberry(seed * 7 + 3));
    this.map.newPath(14);
    this.phase = 'build'; this.wave = 0; this.time = 0; this.waveT = 0;
    this.credits = CFG.credits + this.D.credits; this.coreHp = this.D.core; this.coreMax = this.D.core;
    this.towers = []; this.enemies = []; this.shells = []; this.queue = []; this.events = []; this.choices = null;
    this.unlocked = new Set(['pulse', 'frost']); this.taken = {}; this.nextId = 1;
    this.mods = { dmg: {}, rof: {}, range: 1, rofAll: 1, crit: 0, pen: 0, bounty: 1, discount: 1, interest: false, phase: false, phaseUsed: false, strikeCd: 1, strikeDmg: 1, splash: 1, slow: 0, chain: 0, flak: 0, frostDmg: 1 };
    this.strikeCd = 0; this.stats = { kills: 0, leaks: 0, built: 0, dmg: 0, strikes: 0, earned: 0 };
    this.builtThisPhase = new Set();
  }
  emit(type, o = {}) { o.type = type; this.events.push(o); }
  cost(type) { return Math.round(TOWERS[type].cost * this.mods.discount); }
  upgradeCost(t) { return t.lv >= CFG.maxLv ? Infinity : Math.round(upCost(t.type, t.lv) * this.mods.discount); }
  canBuild(tx, tz) { return this.map.get(tx, tz) === EMPTY; }
  build(type, tx, tz) {
    if (this.over() || !this.unlocked.has(type) || !this.canBuild(tx, tz) || this.credits < this.cost(type)) return null;
    const c = this.cost(type); this.credits -= c; this.map.set(tx, tz, TOWER);
    const t = { id: this.nextId++, type, tx, tz, x: toWorld(tx), z: toWorld(tz), lv: 1, cd: 0.2, yaw: 0, spent: c, dmg: 0, kills: 0, mode: type === 'rail' ? 'strong' : 'first', fired: 0 };
    this.towers.push(t); this.stats.built++; if (this.phase === 'build') this.builtThisPhase.add(t.id);
    this.emit('build', { id: t.id, x: t.x, z: t.z, tower: type }); return t;
  }
  upgrade(id) {
    const t = this.towers.find((x) => x.id === id); if (!t || this.over()) return false;
    const c = this.upgradeCost(t); if (this.credits < c) return false;
    this.credits -= c; t.spent += c; t.lv++; this.emit('upgrade', { id, x: t.x, z: t.z, lv: t.lv }); return true;
  }
  sell(id) {
    const i = this.towers.findIndex((x) => x.id === id); if (i < 0 || this.over()) return 0;
    const t = this.towers[i], back = Math.round(t.spent * (this.builtThisPhase.has(id) ? 1 : CFG.sell));
    this.credits += back; this.towers.splice(i, 1); this.map.set(t.tx, t.tz, EMPTY); this.emit('sell', { id, x: t.x, z: t.z, back }); return back;
  }
  setMode(id, mode) { const t = this.towers.find((x) => x.id === id); if (t) t.mode = mode; }
  over() { return this.phase === 'victory' || this.phase === 'defeat'; }
  stat(t) {
    const T = TOWERS[t.type], m = this.mods, lv = t.lv;
    return { dmg: T.dmg * lvMul(lv) * (m.dmg[t.type] || 1) * (t.type === 'frost' ? m.frostDmg : 1), rof: T.rof * (1 + 0.12 * (lv - 1)) * m.rofAll * (m.rof[t.type] || 1),
      range: T.range * (1 + 0.1 * (lv - 1)) * m.range, splash: (T.splash || 0) * (t.type === 'mortar' ? m.splash : 1), chain: (T.chain || 0) + m.chain + (lv - 1), slow: (T.slow || 0) + m.slow };
  }
  startWave() {
    if (this.phase !== 'build') return false;
    this.wave++; this.phase = 'wave'; this.waveT = 0; this.mods.phaseUsed = false; this.builtThisPhase.clear();
    const groups = composeWave(this.wave), np = this.map.paths.length; let k = 0;
    for (const g of groups) for (let i = 0; i < g.n; i++) this.queue.push({ t: g.delay + i * g.gap, kind: g.kind, path: k++ % np });
    this.queue.sort((a, b) => a.t - b.t);
    this.emit('wave', { wave: this.wave, boss: groups.find((g) => ENEMIES[g.kind].boss)?.kind || null }); return true;
  }
  spawn(kind, path, d = 0, hpK = 1) {
    const def = ENEMIES[kind], p = this.map.paths[path], hp = Math.round(def.hp * hpMul(this.wave) * this.D.hp * hpK);
    this.map.posAt(p, d, P);
    const e = { id: this.nextId++, kind, def, hp, maxHp: hp, path, d, x: P.x, z: P.z, fx: P.dx, fz: P.dz, slowT: 0, slowK: 0, shield: 0, dead: false, air: !!def.air, spawnT: 0, age: 0 };
    this.enemies.push(e); if (def.boss) this.emit('boss', { kind, x: e.x, z: e.z }); return e;
  }
  strike(x, z) {
    if (this.phase !== 'wave' || this.strikeCd > 0) return false;
    this.strikeCd = CFG.strikeCd * this.mods.strikeCd; this.stats.strikes++;
    this.shells.push({ kind: 'strike', x, z, t: 0.7, dmg: CFG.strikeDmg * this.mods.strikeDmg * (1 + this.wave * 0.12), r: CFG.strikeR });
    this.emit('strikeCall', { x, z }); return true;
  }
  hurt(e, amt, src, pierce = false) {
    if (e.dead) return 0;
    const arm = pierce ? 0 : Math.max(0, e.def.armor - this.mods.pen);
    let d = Math.max(amt * 0.2, amt - arm);
    if (this.mods.crit && this.rng() < this.mods.crit) d *= 2.5;
    if (e.shield > 0) { const a = Math.min(e.shield, d); e.shield -= a; d -= a; }
    e.hp -= d; this.stats.dmg += d; if (src) src.dmg += d;
    if (e.hp <= 0) this.kill(e, src);
    return d;
  }
  kill(e, src) {
    e.dead = true; this.stats.kills++; if (src) src.kills++;
    const r = Math.round(e.def.reward * this.mods.bounty); this.credits += r; this.stats.earned += r;
    this.emit('kill', { kind: e.kind, x: e.x, z: e.z, air: e.air, reward: r, boss: !!e.def.boss });
    if (e.def.split) for (let i = 0; i < e.def.split; i++) this.spawn(SPLIT[e.kind], e.path, Math.max(0, e.d - 0.6 * i), e.def.boss ? 1.4 : 0.6);
  }
  targets(t, range, air, ground) {
    const r2 = range * range, out = [];
    for (const e of this.enemies) { if (e.dead || (e.air ? !air : !ground)) continue; const dx = e.x - t.x, dz = e.z - t.z; if (dx * dx + dz * dz <= r2) out.push(e); }
    return out;
  }
  pick(t, list) {
    if (!list.length) return null;
    let best = null, bv = -Infinity;
    for (const e of list) {
      const v = t.mode === 'strong' ? e.hp : t.mode === 'near' ? -Math.hypot(e.x - t.x, e.z - t.z) : -(this.map.paths[e.path].len - e.d);
      if (v > bv) { bv = v; best = e; }
    }
    return best;
  }
  fire(t, s) {
    const T = TOWERS[t.type];
    if (t.type === 'frost') {
      const list = this.targets(t, s.range, true, true); if (!list.length) return false;
      for (const e of list) { e.slowT = TOWERS.frost.slowT; e.slowK = Math.max(e.slowK, Math.min(0.75, s.slow)); this.hurt(e, s.dmg, t); }
      this.emit('frost', { id: t.id, x: t.x, z: t.z, r: s.range }); return true;
    }
    let list = this.targets(t, s.range, T.air, T.ground);
    if (t.type === 'mortar') list = list.filter((e) => Math.hypot(e.x - t.x, e.z - t.z) >= T.minRange);
    const e = this.pick(t, list); if (!e) return false;
    t.yaw = Math.atan2(e.x - t.x, e.z - t.z);
    if (t.type === 'pulse') { this.hurt(e, s.dmg, t); this.emit('shot', { id: t.id, x: t.x, z: t.z, tx: e.x, tz: e.z, ty: e.air ? 2.2 : 0.6, lv: t.lv }); }
    else if (t.type === 'rail') {
      const dx = Math.sin(t.yaw), dz = Math.cos(t.yaw), L = s.range;
      for (const o of this.enemies) { if (o.dead) continue; const rx = o.x - t.x, rz = o.z - t.z, along = rx * dx + rz * dz; if (along < 0 || along > L) continue; if (Math.abs(rx * dz - rz * dx) < 0.55 + o.def.r) this.hurt(o, s.dmg, t, true); }
      this.emit('rail', { id: t.id, x: t.x, z: t.z, tx: t.x + dx * L, tz: t.z + dz * L });
    } else if (t.type === 'tesla') {
      const hit = [e], pts = [[e.x, e.z]]; let cur = e;
      for (let i = 0; i < s.chain - 1; i++) {
        let nb = null, nd = 3.6 * 3.6;
        for (const o of this.enemies) { if (o.dead || hit.includes(o)) continue; const d = (o.x - cur.x) ** 2 + (o.z - cur.z) ** 2; if (d < nd) { nd = d; nb = o; } }
        if (!nb) break; hit.push(nb); pts.push([nb.x, nb.z]); cur = nb;
      }
      hit.forEach((o, i) => this.hurt(o, s.dmg * Math.pow(0.85, i), t));
      this.emit('arc', { id: t.id, x: t.x, z: t.z, pts });
    } else if (t.type === 'mortar') {
      const p = this.map.paths[e.path], lead = e.d + e.def.speed * (e.slowT > 0 ? 1 - e.slowK : 1) * 0.9; this.map.posAt(p, Math.min(p.len, lead), P);
      this.shells.push({ kind: 'mortar', src: t, x: P.x, z: P.z, ox: t.x, oz: t.z, t: 0.9, T: 0.9, dmg: s.dmg, r: s.splash });
      this.emit('mortar', { id: t.id, x: t.x, z: t.z });
    } else if (t.type === 'flak') {
      const n = 1 + this.mods.flak;
      for (let i = 0; i < n; i++) { const tg = i === 0 ? e : list[(i * 7) % list.length]; const a = t.yaw + (i - (n - 1) / 2) * 0.6; this.shells.push({ kind: 'missile', src: t, target: tg, x: t.x, y: 1.6, z: t.z, vx: Math.sin(a) * 6, vz: Math.cos(a) * 6, t: 3, dmg: s.dmg, r: s.splash }); }
      this.emit('missile', { id: t.id, x: t.x, z: t.z });
    }
    return true;
  }
  splash(x, z, r, dmg, src, air = true, ground = true) {
    for (const o of this.enemies) { if (o.dead || (o.air ? !air : !ground)) continue; const d = Math.hypot(o.x - x, o.z - z); if (d <= r + o.def.r) this.hurt(o, dmg * (d < r * 0.5 ? 1 : 0.65), src); }
  }
  stepShells(dt) {
    for (const s of this.shells) {
      s.t -= dt;
      if (s.kind === 'missile') {
        const tg = s.target && !s.target.dead ? s.target : null;
        if (tg) { const dx = tg.x - s.x, dz = tg.z - s.z, dy = 2.2 - s.y, d = Math.hypot(dx, dz, dy) || 1; s.vx += (dx / d) * 60 * dt; s.vz += (dz / d) * 60 * dt; s.y += dy * dt * 3; const v = Math.hypot(s.vx, s.vz); if (v > 18) { s.vx *= 18 / v; s.vz *= 18 / v; } if (d < 0.7) s.t = 0; }
        s.x += s.vx * dt; s.z += s.vz * dt;
        if (s.t <= 0) { this.splash(s.x, s.z, s.r, s.dmg, s.src, true, false); this.emit('blast', { x: s.x, y: s.y, z: s.z, r: s.r, kind: 'missile' }); s.done = true; }
      } else if (s.t <= 0) {
        if (s.kind === 'mortar') this.splash(s.x, s.z, s.r, s.dmg, s.src, false, true);
        else this.splash(s.x, s.z, s.r, s.dmg, null, true, true);
        this.emit('blast', { x: s.x, y: 0.3, z: s.z, r: s.r, kind: s.kind }); s.done = true;
      }
    }
    this.shells = this.shells.filter((s) => !s.done);
  }
  step(dt) {
    this.events.length = 0;
    if (this.phase !== 'wave') return;
    this.time += dt; this.waveT += dt; this.strikeCd = Math.max(0, this.strikeCd - dt);
    while (this.queue.length && this.queue[0].t <= this.waveT) { const q = this.queue.shift(); this.spawn(q.kind, Math.min(q.path, this.map.paths.length - 1)); }
    for (const e of this.enemies) {
      if (e.dead) continue;
      e.age += dt;
      if (e.slowT > 0) { e.slowT -= dt; if (e.slowT <= 0) e.slowK = 0; }
      const p = this.map.paths[e.path]; e.d += e.def.speed * (e.slowT > 0 ? 1 - e.slowK : 1) * dt;
      this.map.posAt(p, e.d, P); e.x = P.x; e.z = P.z; if (P.dx || P.dz) { e.fx = P.dx; e.fz = P.dz; }
      if (e.def.shield && (e.spawnT -= dt) <= 0) { e.spawnT = 3; for (const o of this.enemies) if (!o.dead && o !== e && Math.hypot(o.x - e.x, o.z - e.z) < e.def.shield) o.shield = Math.max(o.shield, o.maxHp * 0.3); this.emit('shield', { x: e.x, z: e.z, r: e.def.shield }); }
      if (e.def.spawns && (e.spawnT -= dt) <= 0) { e.spawnT = e.kind === 'hive' ? 4 : 5; for (let i = 0; i < 3; i++) this.spawn(e.def.spawns, e.path, Math.max(0, e.d - i * 0.8), 0.8); }
      if (e.d >= p.len) {
        e.dead = true; e.leaked = true; this.stats.leaks++;
        if (this.mods.phase && !this.mods.phaseUsed) { this.mods.phaseUsed = true; this.emit('phase', {}); }
        else { this.coreHp -= e.def.leak; this.emit('leak', { kind: e.kind, dmg: e.def.leak }); }
        if (this.coreHp <= 0) { this.coreHp = 0; this.phase = 'defeat'; this.emit('defeat', { wave: this.wave }); return; }
      }
    }
    for (const t of this.towers) {
      t.cd -= dt; if (t.cd > 0) continue;
      const s = this.stat(t); if (this.fire(t, s)) { t.cd = 1 / s.rof; t.fired++; } else t.cd = 0.1;
    }
    this.stepShells(dt);
    if (this.enemies.length > 64) this.enemies = this.enemies.filter((e) => !e.dead);
    if (!this.queue.length && this.enemies.every((e) => e.dead)) this.endWave();
  }
  endWave() {
    this.enemies = []; this.shells = [];
    const bonus = CFG.clearBonus + this.wave * 6, interest = this.mods.interest ? Math.min(40, Math.floor(this.credits * 0.08)) : 0;
    this.credits += bonus + interest; this.stats.earned += bonus + interest;
    this.emit('cleared', { wave: this.wave, bonus, interest });
    if (this.wave >= CFG.waves) { this.phase = 'victory'; this.emit('victory', { wave: this.wave }); return; }
    this.phase = 'draft'; this.choices = this.roll();
  }
  roll() {
    const ok = (id) => { const c = CARDS[id]; if (c.kind === 'unlock') return !this.unlocked.has(c.tower); if (c.max && (this.taken[id] || 0) >= c.max) return false; if (c.tower && c.kind === 'buff' && !this.unlocked.has(c.tower)) return false; return true; };
    const pool = CARD_IDS.filter(ok), out = [];
    const unlocks = pool.filter((id) => CARDS[id].kind === 'unlock');
    if (unlocks.length && (this.wave <= 4 || this.wave % 3 === 0)) out.push(unlocks[Math.floor(this.rng() * unlocks.length)]);
    while (out.length < 3 && out.length < pool.length) { const id = pool[Math.floor(this.rng() * pool.length)]; if (!out.includes(id)) out.push(id); }
    return out;
  }
  choose(i) {
    if (this.phase !== 'draft' || !this.choices || !this.choices[i]) return false;
    const id = this.choices[i], c = CARDS[id], m = this.mods; this.taken[id] = (this.taken[id] || 0) + 1;
    if (c.kind === 'unlock') this.unlocked.add(c.tower);
    const mul = (o, k, v) => { o[k] = (o[k] || 1) * v; };
    switch (id) {
      case 'b_pulse': mul(m.dmg, 'pulse', 1.35); break;
      case 'b_frost': m.slow += 0.15; m.frostDmg *= 2; break;
      case 'b_mortar': m.splash *= 1.3; mul(m.dmg, 'mortar', 1.25); break;
      case 'b_rail': mul(m.rof, 'rail', 1.4); break;
      case 'b_tesla': m.chain += 2; mul(m.dmg, 'tesla', 1.2); break;
      case 'b_flak': m.flak++; break;
      case 'g_range': m.range *= 1.12; break;
      case 'g_rof': m.rofAll *= 1.12; break;
      case 'g_crit': m.crit += 0.12; break;
      case 'g_armor': m.pen += 3; break;
      case 'e_cash': this.credits += 160; break;
      case 'e_interest': m.interest = true; break;
      case 'e_bounty': m.bounty *= 1.25; break;
      case 'e_discount': m.discount = 0.85; break;
      case 'c_repair': this.coreHp += 6; break;
      case 'c_shield': m.phase = true; break;
      case 's_strike': m.strikeCd *= 0.7; m.strikeDmg *= 1.5; break;
    }
    this.emit('card', { id }); this.choices = null;
    const next = this.wave + 1, grown = this.map.paths.map((p) => this.map.grow(p, CFG.growPerWave));
    if (CFG.riftsAt.includes(next)) { const np = this.map.newPath(Math.max(8, Math.round(this.map.paths[0].tiles.length * 0.6))); if (np) this.emit('rift', { path: this.map.paths.length - 1 }); }
    this.phase = 'build'; this.emit('grow', { grown }); return true;
  }
  summary() {
    return { phase: this.phase, wave: this.wave, waves: CFG.waves, credits: this.credits, coreHp: this.coreHp, towers: this.towers.length, enemies: this.enemies.filter((e) => !e.dead).length,
      paths: this.map.paths.map((p) => p.tiles.length), unlocked: [...this.unlocked], choices: this.choices, kills: this.stats.kills, leaks: this.stats.leaks, strikeCd: +this.strikeCd.toFixed(1), time: +this.time.toFixed(1) };
  }
}
export { TOWER_IDS };

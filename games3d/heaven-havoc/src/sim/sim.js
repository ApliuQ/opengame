// Deterministic horde-survival simulation: Wukong, auto-casting skills, heavenly hordes and the Erlang Shen boss.
export function mulberry(a) {
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export const EMPTY = { mx: 0, mz: 0, dash: false };
export const CFG = { arenaR: 56, bossAt: 300, speed: 7.2, maxHp: 100, pickR: 3.2, iframe: 0.6, cap: 420, gemCap: 400, dashCd: 2.6, dashTime: 0.22, dashSpeed: 30, maxWeapons: 4 };
export const DIFF = { easy: { hp: 0.75, dmg: 0.6, rate: 0.8 }, normal: { hp: 1, dmg: 1, rate: 1 }, hard: { hp: 1.2, dmg: 1.25, rate: 1.1 } };
export const KINDS = {
  soldier: { name: '天兵', hp: 14, speed: 3.3, dmg: 6, r: 0.55, xp: 1 },
  archer: { name: '神箭手', hp: 10, speed: 2.7, dmg: 7, r: 0.55, xp: 2, range: 15, cd: 2.8 },
  hound: { name: '哮天犬', hp: 8, speed: 6.4, dmg: 6, r: 0.5, xp: 1 },
  giant: { name: '巨灵神', hp: 220, speed: 2.1, dmg: 20, r: 1.5, xp: 20, elite: true },
  boss: { name: '二郎显圣真君', hp: 3600, speed: 4.4, dmg: 24, r: 1.3, xp: 0, boss: true }
};
export const SKILLS = {
  staff: { name: '金箍棒', max: 5, weapon: true, desc: ['自动横扫面前敌人', '伤害 +30%', '横扫范围扩大', '360° 旋风扫', '伤害 +40%，出手更快'] },
  clone: { name: '身外身法', max: 5, weapon: true, desc: ['一根金棍环绕护身', '金棍增至 2 根', '金棍增至 3 根，转速加快', '金棍增至 4 根', '金棍伤害翻倍'] },
  eye: { name: '火眼金睛', max: 5, weapon: true, desc: ['向最近的敌人射出金光', '伤害 +40%', '同时射出 2 道', '冷却缩短', '同时射出 3 道'] },
  fire: { name: '三昧真火', max: 5, weapon: true, desc: ['周身烈焰持续灼烧', '火圈扩大', '伤害 +50%', '火圈再扩大', '伤害翻倍'] },
  freeze: { name: '定身法', max: 5, weapon: true, desc: ['定住周围敌人 2 秒', '范围扩大', '冷却缩短', '定身延长至 3 秒', '被定身的敌人受伤 +50%'] },
  cloud: { name: '筋斗云', max: 5, desc: ['冲刺（空格）撞伤沿途敌人', '冲刺冷却缩短', '冲刺距离增加', '冲刺冷却再缩短', '冲刺伤害翻倍'] },
  might: { name: '力大无穷', max: 5, desc: '所有伤害 +12%' },
  haste: { name: '腾挪自如', max: 5, desc: '技能冷却 -8%' },
  swift: { name: '风驰电掣', max: 3, desc: '移动速度 +10%' },
  vital: { name: '铜头铁臂', max: 5, desc: '生命上限 +20 并回满' },
  magnet: { name: '袖里乾坤', max: 3, desc: '拾取范围 +50%' },
  regen: { name: '蟠桃仙体', max: 3, desc: '每秒回复 0.6 生命' }
};
export const xpNeed = (l) => Math.floor(3 + l * 2.4 + l * l * 0.22);
const TAU = Math.PI * 2, CELL = 3;
const key = (ix, iz) => (ix + 512) * 1024 + (iz + 512);
const angDiff = (a, b) => { let d = (a - b) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };

export class Sim {
  constructor({ seed = 1, difficulty = 'normal' } = {}) {
    this.rnd = mulberry(seed); this.difficulty = DIFF[difficulty] ? difficulty : 'normal'; this.D = DIFF[this.difficulty];
    this.time = 0; this.phase = 'play'; this.events = []; this.nextId = 1; this.grid = new Map();
    this.p = { x: 0, z: 6, face: Math.PI, hp: CFG.maxHp, maxHp: CFG.maxHp, iframe: 0, dashT: 0, dashCd: 0, dx: 0, dz: -1, level: 1, xp: 0, need: xpNeed(1), swingT: 9, swingDir: Math.PI, moving: false, speed: 0 };
    this.skills = { staff: 1 }; this.cds = { staff: 0.6, eye: 0.5, fire: 0, freeze: 2 };
    this.enemies = []; this.shots = []; this.gems = []; this.drops = []; this.kills = 0; this.spawnAcc = 0; this.giantT = 60; this.waveT = 60;
    this.boss = null; this.choices = null; this.pendingLv = 0; this.hitN = 0;
    this.stats = { dmg: 0, taken: 0, gems: 0, peaches: 0, chests: 0 };
  }
  emit(type, o = {}) { this.events.push(Object.assign({ type }, o)); }
  lv(id) { return this.skills[id] || 0; }
  get might() { return 1 + 0.12 * this.lv('might'); }
  get haste() { return Math.max(0.5, 1 - 0.08 * this.lv('haste')); }
  get pickR() { return CFG.pickR * (1 + 0.5 * this.lv('magnet')); }

  step(dt, inp = EMPTY) {
    this.events = []; this.hitN = 0;
    if (this.phase !== 'play') return;
    this.time += dt;
    this.movePlayer(dt, inp);
    this.spawn(dt);
    this.buildGrid();
    this.updateEnemies(dt);
    this.weapons(dt);
    this.updateShots(dt);
    this.updateGems(dt);
    if (this.enemies.some((e) => e.dead)) this.enemies = this.enemies.filter((e) => !e.dead);
    if (this.phase === 'play' && this.p.hp <= 0) { this.p.hp = 0; this.phase = 'dead'; this.emit('death'); }
    if (this.phase === 'play' && this.pendingLv > 0) this.offer();
  }

  // ---- player ----
  movePlayer(dt, inp) {
    const p = this.p, cl = this.lv('cloud'), sp = CFG.speed * (1 + 0.1 * this.lv('swift'));
    let mx = inp.mx || 0, mz = inp.mz || 0; const m = Math.hypot(mx, mz); if (m > 1) { mx /= m; mz /= m; }
    p.dashCd = Math.max(0, p.dashCd - dt); p.iframe = Math.max(0, p.iframe - dt); p.swingT += dt;
    if (inp.dash && p.dashCd <= 0 && p.dashT <= 0) {
      const n = Math.hypot(mx, mz);
      if (n > 0.1) { p.dx = mx / n; p.dz = mz / n; } else { p.dx = Math.sin(p.face); p.dz = Math.cos(p.face); }
      p.dashT = CFG.dashTime * (cl >= 3 ? 1.4 : 1);
      p.dashCd = CFG.dashCd * (cl >= 2 ? 0.8 : 1) * (cl >= 4 ? 0.8 : 1) * this.haste;
      p.iframe = Math.max(p.iframe, p.dashT + 0.12); p.dashHit = new Set(); p.face = Math.atan2(p.dx, p.dz);
      this.emit('dash', { x: p.x, z: p.z });
    }
    if (p.dashT > 0) {
      p.dashT -= dt; p.x += p.dx * CFG.dashSpeed * dt; p.z += p.dz * CFG.dashSpeed * dt; p.speed = CFG.dashSpeed;
      if (cl > 0) this.near(p.x, p.z, 1.4, (e) => { if (!p.dashHit.has(e.id)) { p.dashHit.add(e.id); this.damage(e, 26 * (cl >= 5 ? 2 : 1), 'cloud'); } });
    } else {
      p.x += mx * sp * dt; p.z += mz * sp * dt; p.speed = Math.hypot(mx, mz) * sp;
      if (m > 0.1) p.face = Math.atan2(mx, mz);
    }
    p.moving = m > 0.1 || p.dashT > 0;
    const r = Math.hypot(p.x, p.z), R = CFG.arenaR - 0.6; if (r > R) { p.x *= R / r; p.z *= R / r; }
    p.hp = Math.min(p.maxHp, p.hp + 0.6 * this.lv('regen') * dt);
  }
  hurt(dmg) {
    const p = this.p; if (p.iframe > 0 || this.phase !== 'play') return;
    p.hp -= dmg; p.iframe = CFG.iframe; this.stats.taken += dmg; this.emit('hurt', { dmg: Math.round(dmg) });
  }

  // ---- spawning ----
  spawnEnemy(kind, x, z) {
    const def = KINDS[kind], p = this.p;
    if (x == null) {
      const a = this.rnd() * TAU, d = 23 + this.rnd() * 6; x = p.x + Math.cos(a) * d; z = p.z + Math.sin(a) * d;
      const r = Math.hypot(x, z), R = CFG.arenaR - 1; if (r > R) { x *= R / r; z *= R / r; }
    }
    const scale = def.boss ? this.D.hp : this.D.hp * (1 + this.time / 200);
    const e = { id: this.nextId++, kind, def, x, z, hp: def.hp * scale, maxHp: def.hp * scale, r: def.r, face: 0, frz: 0, flash: 0, cloneCd: 0, atkCd: (def.cd || 1) * this.rnd(), dead: false, speed: 0 };
    if (def.boss) Object.assign(e, { act: null, cdC: 5, cdS: 10, cdB: 6, sweepCd: 0, ph2: false });
    this.enemies.push(e); return e;
  }
  spawn(dt) {
    const t = this.time, bossOn = !!this.boss;
    this.spawnAcc = Math.min(4, this.spawnAcc + (1 + t * 0.03) * this.D.rate * (bossOn ? 0.45 : 1) * dt);
    while (this.spawnAcc >= 1 && this.enemies.length < CFG.cap) {
      this.spawnAcc -= 1; const r = this.rnd();
      this.spawnEnemy(t > 40 && r < 0.2 ? 'archer' : t > 80 && r < 0.42 ? 'hound' : 'soldier');
    }
    if (!bossOn && (this.waveT -= dt) <= 0) {
      this.waveT = 50; const n = Math.min(60, 16 + Math.floor(t / 7)), p = this.p;
      for (let i = 0; i < n && this.enemies.length < CFG.cap; i++) {
        const a = (i / n) * TAU, d = 17; let x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d; const rr = Math.hypot(x, z), R = CFG.arenaR - 1; if (rr > R) { x *= R / rr; z *= R / rr; }
        this.spawnEnemy('soldier', x, z);
      }
      this.emit('wave', { n });
    }
    if (!bossOn && (this.giantT -= dt) <= 0) { this.giantT = Math.max(28, 60 - t * 0.1); this.spawnEnemy('giant'); this.emit('elite'); }
    if (!bossOn && t >= CFG.bossAt) {
      const p = this.p, a = Math.atan2(-p.z, -p.x);
      this.boss = this.spawnEnemy('boss', p.x + Math.cos(a) * 16, p.z + Math.sin(a) * 16);
      this.emit('boss', { name: KINDS.boss.name });
    }
  }

  // ---- spatial hash ----
  buildGrid() {
    for (const a of this.grid.values()) a.length = 0;
    for (const e of this.enemies) {
      if (e.dead) continue;
      const k = key(Math.floor(e.x / CELL), Math.floor(e.z / CELL)); let a = this.grid.get(k);
      if (!a) { a = []; this.grid.set(k, a); } a.push(e);
    }
  }
  near(x, z, r, fn) {
    const x0 = Math.floor((x - r - 1.6) / CELL), x1 = Math.floor((x + r + 1.6) / CELL), z0 = Math.floor((z - r - 1.6) / CELL), z1 = Math.floor((z + r + 1.6) / CELL);
    for (let ix = x0; ix <= x1; ix++) for (let iz = z0; iz <= z1; iz++) {
      const a = this.grid.get(key(ix, iz)); if (!a) continue;
      for (const e of a) if (!e.dead && Math.hypot(e.x - x, e.z - z) < r + e.r) fn(e);
    }
  }

  // ---- enemies ----
  updateEnemies(dt) {
    const p = this.p, dmgK = this.D.dmg * (1 + this.time / 600) * Math.min(1, 0.55 + this.time / 240);
    for (const e of this.enemies) {
      if (e.dead) continue;
      e.flash -= dt; e.cloneCd -= dt;
      if (e.frz > 0) { e.frz -= dt; e.speed = 0; continue; }
      const dx = p.x - e.x, dz = p.z - e.z, d = Math.hypot(dx, dz) || 0.001;
      if (e.def.boss && this.bossAI(e, dt, dx, dz, d)) { this.clampE(e); continue; }
      let spd = e.def.speed; const ux = dx / d, uz = dz / d;
      if (e.kind === 'archer') {
        e.atkCd -= dt;
        if (d < e.def.range) {
          spd = d < 7 ? -e.def.speed * 0.6 : 0;
          if (e.atkCd <= 0) { e.atkCd = e.def.cd; this.shots.push({ x: e.x, z: e.z, vx: ux * 15, vz: uz * 15, life: 2, dmg: e.def.dmg * dmgK }); this.emit('shoot', { x: e.x, z: e.z }); }
        }
      }
      const [sx, sz] = this.separate(e);
      e.x += (ux * spd + sx * 9) * dt; e.z += (uz * spd + sz * 9) * dt; e.speed = Math.abs(spd);
      e.face = Math.atan2(ux, uz);
      this.clampE(e);
      if (d < e.r + 0.55 && p.dashT <= 0) this.hurt(e.def.dmg * dmgK);
    }
  }
  // Push apart from overlapping neighbours in the 3x3 cell block; capped so dense crowds stay O(n).
  separate(e) {
    let sx = 0, sz = 0, n = 0; const cx = Math.floor(e.x / CELL), cz = Math.floor(e.z / CELL);
    for (let ix = cx - 1; ix <= cx + 1 && n < 8; ix++) for (let iz = cz - 1; iz <= cz + 1 && n < 8; iz++) {
      const a = this.grid.get(key(ix, iz)); if (!a) continue;
      for (let i = 0; i < a.length && n < 8; i++) {
        const o = a[i]; if (o === e || o.dead) continue;
        const ox = e.x - o.x, oz = e.z - o.z, rr = e.r + o.r; if (ox > rr || ox < -rr || oz > rr || oz < -rr) continue;
        const od = Math.hypot(ox, oz) || 0.01, ov = rr - od; if (ov <= 0) continue;
        const w = o.def.boss || o.def.elite ? 2 : 1; sx += (ox / od) * ov * w; sz += (oz / od) * ov * w; n++;
      }
    }
    return [sx, sz];
  }
  clampE(e) { const r = Math.hypot(e.x, e.z), R = CFG.arenaR - e.r; if (r > R) { e.x *= R / r; e.z *= R / r; } }
  bossAI(e, dt, dx, dz, d) {
    const dmgK = this.D.dmg;
    if (!e.ph2 && e.hp < e.maxHp * 0.5) {
      e.ph2 = true; this.emit('bossPhase');
      for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU; this.spawnEnemy('hound', e.x + Math.cos(a) * 4, e.z + Math.sin(a) * 4); }
    }
    const k = e.ph2 ? 0.7 : 1, a = e.act;
    if (a) {
      a.t += dt;
      if (a.kind === 'charge') {
        if (a.t < a.wind) { a.dx = dx / d; a.dz = dz / d; e.face = Math.atan2(a.dx, a.dz); }
        else if (a.t < a.wind + 0.55) { e.x += a.dx * 24 * dt; e.z += a.dz * 24 * dt; if (d < e.r + 0.9) this.hurt(30 * dmgK); }
        else e.act = null;
      } else if (a.kind === 'sweep') {
        if (!a.done && a.t >= a.wind) { a.done = true; if (d < 5.2) this.hurt(26 * dmgK); this.emit('bossSweep', { x: e.x, z: e.z, r: 5.2 }); }
        if (a.t > a.wind + 0.35) e.act = null;
      } else if (a.kind === 'beam') {
        if (a.t < a.wind * 0.7) { a.dx = dx / d; a.dz = dz / d; e.face = Math.atan2(a.dx, a.dz); }
        if (!a.done && a.t >= a.wind) {
          a.done = true; const along = dx * a.dx + dz * a.dz, perp = Math.abs(dx * a.dz - dz * a.dx);
          if (along > 0 && along < 34 && perp < 1.5) this.hurt(34 * dmgK);
          this.emit('bossBeam', { x: e.x, z: e.z, dx: a.dx, dz: a.dz, len: 34 });
        }
        if (a.t > a.wind + 0.45) e.act = null;
      } else if (a.kind === 'summon') {
        if (!a.done && a.t >= a.wind) { a.done = true; for (let i = 0; i < 6; i++) { const q = (i / 6) * TAU; this.spawnEnemy('hound', e.x + Math.cos(q) * 3, e.z + Math.sin(q) * 3); } this.emit('summon', { x: e.x, z: e.z }); }
        if (a.t > a.wind + 0.3) e.act = null;
      }
      e.speed = 0; return true;
    }
    e.cdC -= dt; e.cdS -= dt; e.cdB -= dt; e.sweepCd -= dt;
    const start = (kind, wind) => { e.act = { kind, t: 0, wind, dx: dx / d, dz: dz / d, done: false }; e.face = Math.atan2(dx, dz); this.emit('bossTele', { kind }); return true; };
    if (e.cdC <= 0 && d > 7) { e.cdC = 7 * k; return start('charge', 0.9); }
    if (e.ph2 && e.cdB <= 0) { e.cdB = 8; return start('beam', 1.1); }
    if (e.cdS <= 0) { e.cdS = 15 * k; return start('summon', 0.8); }
    if (d < 4.6 && e.sweepCd <= 0) { e.sweepCd = 1.7 * k; return start('sweep', 0.65); }
    return false;
  }
  damage(e, amt, src) {
    if (e.dead) return;
    let dmg = amt * this.might; const crit = this.rnd() < 0.1; if (crit) dmg *= 2;
    if (e.frz > 0 && this.lv('freeze') >= 5) dmg *= 1.5;
    e.hp -= dmg; e.flash = 0.12; this.stats.dmg += dmg; this.hitN++;
    if (e.def.boss || e.def.elite || crit) this.emit('hit', { id: e.id, x: e.x, z: e.z, dmg: Math.round(dmg), crit, big: !!(e.def.boss || e.def.elite), src });
    if (e.hp <= 0) this.kill(e);
  }
  kill(e) {
    e.dead = true; this.kills++;
    if (e.def.boss) { this.phase = 'victory'; this.emit('victory', { x: e.x, z: e.z }); return; }
    if (this.gems.length >= CFG.gemCap) this.gems[Math.floor(this.rnd() * this.gems.length)].v += e.def.xp;
    else this.gems.push({ id: this.nextId++, x: e.x, z: e.z, v: e.def.xp, mag: false });
    if (e.def.elite) { this.drops.push({ id: this.nextId++, kind: 'chest', x: e.x, z: e.z }); this.drops.push({ id: this.nextId++, kind: 'peach', x: e.x + 1.2, z: e.z }); }
    else if (this.rnd() < 0.008) this.drops.push({ id: this.nextId++, kind: 'peach', x: e.x, z: e.z });
    this.emit('kill', { x: e.x, z: e.z, kind: e.kind });
  }

  // ---- skills ----
  nearest(n, maxD) {
    const p = this.p, out = [];
    for (const e of this.enemies) { if (e.dead) continue; const d = Math.hypot(e.x - p.x, e.z - p.z); if (d < maxD) out.push([d, e]); }
    out.sort((a, b) => a[0] - b[0]); return out.slice(0, n).map((x) => x[1]);
  }
  weapons(dt) {
    const p = this.p, H = this.haste;
    const st = this.lv('staff');
    if (st && (this.cds.staff -= dt) <= 0) {
      this.cds.staff = (st >= 5 ? 0.85 : 1.1) * H;
      const R = 3.6 + (st >= 3 ? 1.0 : 0), arc = st >= 4 ? TAU : 3.4, dmg = 16 * (st >= 2 ? 1.3 : 1) * (st >= 5 ? 1.4 : 1);
      const tgt = this.nearest(1, R + 2)[0]; const dir = tgt ? Math.atan2(tgt.x - p.x, tgt.z - p.z) : p.face;
      this.near(p.x, p.z, R, (e) => {
        if (arc < TAU && Math.abs(angDiff(Math.atan2(e.x - p.x, e.z - p.z), dir)) > arc / 2 + 0.2) return;
        this.damage(e, dmg, 'staff');
        if (!e.def.boss && !e.dead) { const dx = e.x - p.x, dz = e.z - p.z, d = Math.hypot(dx, dz) || 1, kb = e.def.elite ? 0.3 : 1.2; e.x += (dx / d) * kb; e.z += (dz / d) * kb; }
      });
      p.swingT = 0; p.swingDir = dir; if (!p.moving) p.face = dir;
      this.emit('swing', { dir, arc, r: R, x: p.x, z: p.z });
    }
    const cl = this.lv('clone');
    if (cl) {
      const n = Math.min(4, cl), w = cl >= 3 ? 4.2 : 3.2, dmg = 11 * (cl >= 5 ? 2 : 1);
      for (let i = 0; i < n; i++) {
        const a = this.time * w + (i * TAU) / n, x = p.x + Math.sin(a) * 3, z = p.z + Math.cos(a) * 3;
        this.near(x, z, 0.9, (e) => { if (e.cloneCd <= 0) { e.cloneCd = 0.45; this.damage(e, dmg, 'clone'); } });
      }
    }
    const ey = this.lv('eye');
    if (ey && (this.cds.eye -= dt) <= 0) {
      const ts = this.nearest(ey >= 5 ? 3 : ey >= 3 ? 2 : 1, 24);
      if (ts.length) {
        this.cds.eye = (ey >= 4 ? 1.3 : 1.8) * H; const dmg = 24 * (ey >= 2 ? 1.4 : 1);
        for (const t of ts) {
          const dx = t.x - p.x, dz = t.z - p.z, d = Math.hypot(dx, dz) || 1, ux = dx / d, uz = dz / d;
          this.near(p.x + ux * 12, p.z + uz * 12, 13, (e) => {
            const ex = e.x - p.x, ez = e.z - p.z, along = ex * ux + ez * uz, perp = Math.abs(ex * uz - ez * ux);
            if (along > -0.5 && along < 24 && perp < 0.9 + e.r) this.damage(e, dmg, 'eye');
          });
          this.emit('beam', { x: p.x, z: p.z, dx: ux, dz: uz, len: 24 });
        }
      } else this.cds.eye = 0.2;
    }
    const fi = this.lv('fire');
    if (fi && (this.cds.fire -= dt) <= 0) {
      this.cds.fire = 0.3; const dmg = 6 * (fi >= 3 ? 1.5 : 1) * (fi >= 5 ? 2 : 1);
      this.near(p.x, p.z, this.fireR(), (e) => this.damage(e, dmg, 'fire'));
    }
    const fz = this.lv('freeze');
    if (fz && (this.cds.freeze -= dt) <= 0) {
      this.cds.freeze = (fz >= 3 ? 5.5 : 7.5) * H; const R = 7 + (fz >= 2 ? 2.5 : 0), dur = fz >= 4 ? 3 : 2;
      this.near(p.x, p.z, R, (e) => { e.frz = e.def.boss ? dur * 0.3 : dur; if (e.def.boss && e.act && e.act.kind === 'charge') e.act = null; this.damage(e, 8, 'freeze'); });
      this.emit('nova', { x: p.x, z: p.z, r: R });
    }
  }
  fireR() { const f = this.lv('fire'); return f ? 2.6 + (f >= 2 ? 0.8 : 0) + (f >= 4 ? 0.8 : 0) : 0; }
  updateShots(dt) {
    const p = this.p;
    for (const s of this.shots) {
      s.x += s.vx * dt; s.z += s.vz * dt; s.life -= dt;
      if (Math.hypot(s.x - p.x, s.z - p.z) < 0.7 && p.dashT <= 0) { this.hurt(s.dmg); s.life = 0; }
    }
    this.shots = this.shots.filter((s) => s.life > 0);
  }
  updateGems(dt) {
    const p = this.p, R = this.pickR;
    for (const g of this.gems) {
      const dx = p.x - g.x, dz = p.z - g.z, d = Math.hypot(dx, dz);
      if (d < R) g.mag = true;
      if (g.mag) { const v = Math.min(d, (16 + p.speed) * dt); g.x += (dx / (d || 1)) * v; g.z += (dz / (d || 1)) * v; }
      if (d < 0.8) { this.gainXp(g.v); g.dead = true; this.stats.gems++; }
    }
    if (this.gems.some((g) => g.dead)) this.gems = this.gems.filter((g) => !g.dead);
    for (const o of this.drops) {
      if (Math.hypot(p.x - o.x, p.z - o.z) > 1.4) continue;
      o.dead = true;
      if (o.kind === 'peach') { p.hp = Math.min(p.maxHp, p.hp + 35); this.stats.peaches++; this.emit('peach', { x: o.x, z: o.z }); }
      else { this.pendingLv++; this.stats.chests++; this.emit('chest', { x: o.x, z: o.z }); }
    }
    if (this.drops.some((o) => o.dead)) this.drops = this.drops.filter((o) => !o.dead);
  }
  gainXp(v) {
    const p = this.p; p.xp += v;
    while (p.xp >= p.need) { p.xp -= p.need; p.level++; p.need = xpNeed(p.level); this.pendingLv++; }
    this.emit('gem');
  }

  // ---- level-up choices ----
  options() {
    const own = Object.keys(this.skills).filter((k) => SKILLS[k].weapon).length, out = [];
    for (const id in SKILLS) {
      const S = SKILLS[id], l = this.lv(id); if (l >= S.max) continue;
      if (S.weapon && !l && own >= CFG.maxWeapons) continue;
      out.push({ id, lv: l + 1, w: l ? 3 : S.weapon ? 2 : 1.4 });
    }
    return out;
  }
  offer() {
    const opts = this.options(), pick = [];
    while (pick.length < 3 && opts.length) {
      const tot = opts.reduce((a, o) => a + o.w, 0); let r = this.rnd() * tot, i = 0;
      while (i < opts.length - 1 && (r -= opts[i].w) > 0) i++;
      pick.push(opts.splice(i, 1)[0]);
    }
    if (!pick.length) { this.pendingLv = 0; this.p.hp = Math.min(this.p.maxHp, this.p.hp + 30); return; }
    this.choices = pick.map(({ id, lv }) => { const S = SKILLS[id]; return { id, lv, name: S.name, desc: Array.isArray(S.desc) ? S.desc[lv - 1] : S.desc, weapon: !!S.weapon, isNew: lv === 1 }; });
    this.phase = 'levelup'; this.emit('levelup', { level: this.p.level });
  }
  choose(i) {
    if (this.phase !== 'levelup' || !this.choices) return false;
    const c = this.choices[Math.max(0, Math.min(this.choices.length - 1, i | 0))];
    this.skills[c.id] = c.lv;
    if (c.id === 'vital') { this.p.maxHp += 20; this.p.hp = this.p.maxHp; }
    this.choices = null; this.pendingLv = Math.max(0, this.pendingLv - 1); this.phase = 'play';
    this.emit('chose', { id: c.id, lv: c.lv });
    if (this.pendingLv > 0) this.offer();
    return true;
  }
  summary() {
    const p = this.p, b = this.boss;
    return { phase: this.phase, time: +this.time.toFixed(2), level: p.level, xp: p.xp, need: p.need, hp: Math.round(p.hp), maxHp: p.maxHp, x: +p.x.toFixed(2), z: +p.z.toFixed(2),
      kills: this.kills, enemies: this.enemies.length, gems: this.gems.length, skills: Object.assign({}, this.skills), choices: this.choices ? this.choices.map((c) => c.id) : null,
      boss: b ? { hp: Math.max(0, Math.round(b.hp)), maxHp: Math.round(b.maxHp), ph2: b.ph2, dead: b.dead, act: b.act && b.act.t < b.act.wind ? b.act.kind : null } : null, difficulty: this.difficulty };
  }
}

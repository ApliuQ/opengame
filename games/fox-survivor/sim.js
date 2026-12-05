// 狐狸法师生存：纯逻辑模拟（英雄、敌人、弹幕、经验、升级），与渲染解耦，便于确定性测试。
export const ENEMY = {
  slime: { hp: 12, speed: 70, r: 30, dmg: 8, xp: 1, size: 70 },
  bat: { hp: 7, speed: 150, r: 26, dmg: 6, xp: 1, size: 66 },
  skull: { hp: 40, speed: 85, r: 34, dmg: 14, xp: 4, size: 84 },
  boss: { hp: 1800, speed: 95, r: 92, dmg: 30, xp: 60, size: 230 },
};

export const UPGRADES = [
  { id: 'multi', name: '多重魔弹', desc: '每次多发射 1 枚魔法弹', max: 5 },
  { id: 'rate', name: '急速咏唱', desc: '攻击间隔 -15%', max: 6 },
  { id: 'power', name: '奥术强化', desc: '所有伤害 +25%', max: 8 },
  { id: 'orb', name: '环绕狐火', desc: '增加 1 颗环绕英雄的火球', max: 5 },
  { id: 'bolt', name: '天雷', desc: '定期劈中随机敌人，等级越高越多', max: 5 },
  { id: 'pierce', name: '穿透', desc: '魔法弹可多穿透 1 个敌人', max: 4 },
  { id: 'speed', name: '疾风步', desc: '移动速度 +12%', max: 4 },
  { id: 'vital', name: '生命之泉', desc: '最大生命 +25 并回满', max: 5 },
  { id: 'magnet', name: '吸星', desc: '拾取范围 +45%', max: 4 },
];

export const FIXED_DT = 1 / 60;

export class Sim {
  constructor(t, seed = 1) {
    this.t = t;
    this.seed = seed >>> 0 || 1;
    this.hero = { x: 0, y: 0, hp: 100, maxHp: 100, inv: 0, lv: 1, xp: 0, next: 5, face: 1 };
    this.ups = {};
    this.enemies = [];
    this.shots = [];
    this.gems = [];
    this.chests = [];
    this.bolts = [];
    this.events = [];
    this.time = 0;
    this.kills = 0;
    this.fireT = 0;
    this.boltT = 0;
    this.spawnT = 0;
    this.orbA = 0;
    this.bossSpawned = false;
    this.bossDead = false;
    this.pendingLevels = 0;
  }
  rnd() {
    this.seed = (this.seed * 1664525 + 1013904223) >>> 0;
    return this.seed / 4294967296;
  }
  lvl(id) { return this.ups[id] || 0; }
  get dmgMul() { return 1 + 0.25 * this.lvl('power'); }
  get speed() { return this.t.moveSpeed * (1 + 0.12 * this.lvl('speed')); }
  get magnet() { return 150 * (1 + 0.45 * this.lvl('magnet')); }
  choices(n = 3) {
    const pool = UPGRADES.filter((u) => this.lvl(u.id) < u.max);
    const out = [];
    while (out.length < n && pool.length) out.push(pool.splice(Math.floor(this.rnd() * pool.length), 1)[0]);
    return out;
  }
  apply(id) {
    this.ups[id] = this.lvl(id) + 1;
    if (id === 'vital') { this.hero.maxHp += 25; this.hero.hp = this.hero.maxHp; }
  }
  spawn(kind, x, y) {
    const d = ENEMY[kind];
    const hpScale = kind === 'boss' ? 1 : 1 + this.time / 70;
    const e = { kind, x, y, hp: d.hp * hpScale, maxHp: d.hp * hpScale, speed: d.speed * (0.9 + this.rnd() * 0.2), r: d.r, dmg: d.dmg, xp: d.xp, flash: 0, kb: 0, kx: 0, ky: 0 };
    this.enemies.push(e);
    return e;
  }
  spawnRing(kind) {
    const a = this.rnd() * Math.PI * 2;
    const dist = 760 + this.rnd() * 120;
    return this.spawn(kind, this.hero.x + Math.cos(a) * dist, this.hero.y + Math.sin(a) * dist * 1.15);
  }
  hurt(e, dmg, kx = 0, ky = 0) {
    e.hp -= dmg;
    e.flash = 0.1;
    if (e.kind !== 'boss') { e.kx = kx; e.ky = ky; e.kb = 0.12; }
    this.events.push({ type: 'hit', x: e.x, y: e.y, dmg: Math.round(dmg) });
    if (e.hp <= 0 && !e.dead) {
      e.dead = true;
      this.kills++;
      this.events.push({ type: 'kill', kind: e.kind, x: e.x, y: e.y });
      this.gems.push({ x: e.x, y: e.y, v: e.xp, pull: false });
      if (e.kind === 'skull' && this.rnd() < 0.12) this.chests.push({ x: e.x, y: e.y });
      if (e.kind === 'boss') { this.bossDead = true; this.events.push({ type: 'bossDead', x: e.x, y: e.y }); }
    }
  }
  nearest(maxD = 900) {
    let best = null;
    let bd = maxD * maxD;
    for (const e of this.enemies) {
      if (e.dead) continue;
      const d = (e.x - this.hero.x) ** 2 + (e.y - this.hero.y) ** 2;
      if (d < bd) { bd = d; best = e; }
    }
    return best;
  }
  // Fixed 60 Hz stepping so results do not depend on the display refresh rate. Stops early (keeping the
  // remainder) when the hero dies or a level-up choice is pending, so the caller can react before continuing.
  advance(dt, mx, my) {
    this.acc = Math.min(0.25, (this.acc || 0) + dt);
    let n = 0;
    while (this.acc >= FIXED_DT - 1e-9 && n < 15) {
      this.acc -= FIXED_DT; n++;
      this.step(FIXED_DT, mx, my);
      if (this.hero.hp <= 0 || this.pendingLevels > 0 || this.bossDead) break;
    }
    return n;
  }
  get boss() { return this.enemies.find((e) => e.kind === 'boss' && !e.dead) || null; }
  step(dt, mx, my) {
    const h = this.hero;
    const t = this.t;
    this.time += dt;
    const len = Math.hypot(mx, my);
    if (len > 0.01) {
      const k = Math.min(1, len);
      h.x += (mx / len) * this.speed * k * dt;
      h.y += (my / len) * this.speed * k * dt;
      if (Math.abs(mx) > 0.1) h.face = mx > 0 ? 1 : -1;
    }
    h.inv = Math.max(0, h.inv - dt);
    // 刷怪：节奏随时间上升，最终 Boss
    const runS = t.runSeconds;
    if (!this.bossSpawned) {
      this.spawnT -= dt;
      const rate = t.enemyRate * (1.2 + this.time / 14);
      if (this.spawnT <= 0 && this.enemies.length < 240) {
        this.spawnT = 1 / rate;
        const r = this.rnd();
        const kind = this.time > 50 && r < 0.12 ? 'skull' : this.time > 20 && r < 0.45 ? 'bat' : 'slime';
        this.spawnRing(kind);
        if (this.time > 30 && this.rnd() < 0.05) for (let i = 0; i < 8; i++) this.spawnRing('bat');
      }
      if (this.time >= runS) {
        this.bossSpawned = true;
        this.spawnRing('boss');
        this.events.push({ type: 'boss' });
      }
    } else if (this.enemies.length < 60 && this.rnd() < dt * 2) this.spawnRing('slime');
    // 自动射击
    this.fireT -= dt;
    const interval = t.fireInterval * Math.pow(0.85, this.lvl('rate'));
    if (this.fireT <= 0) {
      const tg = this.nearest();
      if (tg) {
        this.fireT = interval;
        const base = Math.atan2(tg.y - h.y, tg.x - h.x);
        const n = 1 + this.lvl('multi');
        for (let i = 0; i < n; i++) {
          const a = base + (i - (n - 1) / 2) * 0.16;
          this.shots.push({ x: h.x, y: h.y, vx: Math.cos(a) * 820, vy: Math.sin(a) * 820, dmg: 10 * this.dmgMul, pierce: 1 + this.lvl('pierce'), life: 1.1, hit: new Set() });
        }
        this.events.push({ type: 'shoot' });
      }
    }
    for (let i = this.shots.length - 1; i >= 0; i--) {
      const s = this.shots[i];
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.life -= dt;
      if (s.life <= 0 || s.pierce <= 0) { this.shots.splice(i, 1); continue; }
      for (const e of this.enemies) {
        if (e.dead || s.hit.has(e)) continue;
        if ((e.x - s.x) ** 2 + (e.y - s.y) ** 2 < (e.r + 12) ** 2) {
          s.hit.add(e);
          s.pierce--;
          const l = Math.hypot(s.vx, s.vy);
          this.hurt(e, s.dmg, (s.vx / l) * 260, (s.vy / l) * 260);
          if (s.pierce <= 0) break;
        }
      }
    }
    // 环绕狐火
    const orbs = this.lvl('orb');
    this.orbA += dt * 3.2;
    this.orbPos = [];
    for (let i = 0; i < orbs; i++) {
      const a = this.orbA + (i / orbs) * Math.PI * 2;
      const ox = h.x + Math.cos(a) * 130;
      const oy = h.y + Math.sin(a) * 130;
      this.orbPos.push([ox, oy]);
      for (const e of this.enemies) {
        if (e.dead) continue;
        if ((e.x - ox) ** 2 + (e.y - oy) ** 2 < (e.r + 26) ** 2 && (!e.orbT || this.time - e.orbT > 0.4)) {
          e.orbT = this.time;
          this.hurt(e, 14 * this.dmgMul, (e.x - h.x) * 2, (e.y - h.y) * 2);
        }
      }
    }
    // 天雷
    const bl = this.lvl('bolt');
    if (bl) {
      this.boltT -= dt;
      if (this.boltT <= 0) {
        this.boltT = 2.4 - bl * 0.25;
        const alive = this.enemies.filter((e) => !e.dead && Math.abs(e.x - h.x) < 380 && Math.abs(e.y - h.y) < 640);
        for (let i = 0; i < bl && alive.length; i++) {
          const e = alive.splice(Math.floor(this.rnd() * alive.length), 1)[0];
          this.hurt(e, 45 * this.dmgMul);
          this.bolts.push({ x: e.x, y: e.y, t: 0 });
          this.events.push({ type: 'bolt', x: e.x, y: e.y });
        }
      }
    }
    for (let i = this.bolts.length - 1; i >= 0; i--) { this.bolts[i].t += dt; if (this.bolts[i].t > 0.25) this.bolts.splice(i, 1); }
    // 敌人移动、分离、接触伤害
    const cell = 80;
    const grid = new Map();
    for (const e of this.enemies) {
      const key = Math.floor(e.x / cell) * 65536 + Math.floor(e.y / cell);
      let arr = grid.get(key);
      if (!arr) grid.set(key, (arr = []));
      arr.push(e);
    }
    for (const e of this.enemies) {
      if (e.dead) continue;
      e.flash = Math.max(0, e.flash - dt);
      const dx = h.x - e.x;
      const dy = h.y - e.y;
      const d = Math.hypot(dx, dy) || 1;
      if (e.kb > 0) { e.kb -= dt; e.x += e.kx * dt; e.y += e.ky * dt; } else { e.x += (dx / d) * e.speed * dt; e.y += (dy / d) * e.speed * dt; }
      const cx = Math.floor(e.x / cell);
      const cy = Math.floor(e.y / cell);
      for (let gx = cx - 1; gx <= cx + 1; gx++) for (let gy = cy - 1; gy <= cy + 1; gy++) {
        const arr = grid.get(gx * 65536 + gy);
        if (!arr) continue;
        for (const o of arr) {
          if (o === e || o.dead) continue;
          const ox = e.x - o.x;
          const oy = e.y - o.y;
          const rr = e.r + o.r;
          const dd = ox * ox + oy * oy;
          if (dd < rr * rr && dd > 0.01) {
            const dl = Math.sqrt(dd);
            const push = ((rr - dl) / dl) * 0.25;
            e.x += ox * push; e.y += oy * push;
          }
        }
      }
      if (d < e.r + 34 && h.inv <= 0) {
        h.hp -= e.dmg * t.contactDamage;
        h.inv = 0.6;
        this.events.push({ type: 'hurt', x: h.x, y: h.y });
        if (h.hp <= 0) { h.hp = 0; this.events.push({ type: 'dead' }); }
      }
    }
    // The boss is never culled: if the hero outruns it, it re-enters from the spawn ring at full speed.
    for (const e of this.enemies) if (e.kind === 'boss' && !e.dead && Math.hypot(e.x - h.x, e.y - h.y) > 1300) {
      const a = Math.atan2(e.y - h.y, e.x - h.x);
      e.x = h.x + Math.cos(a) * 780; e.y = h.y + Math.sin(a) * 780;
      this.events.push({ type: 'bossReturn' });
    }
    this.enemies = this.enemies.filter((e) => !e.dead && (e.kind === 'boss' || (Math.abs(e.x - h.x) < 1800 && Math.abs(e.y - h.y) < 1800)));
    // 经验宝石与宝箱
    for (let i = this.gems.length - 1; i >= 0; i--) {
      const g = this.gems[i];
      const dx = h.x - g.x;
      const dy = h.y - g.y;
      const d = Math.hypot(dx, dy);
      if (d < this.magnet) g.pull = true;
      if (g.pull) { const sp = 700 + (this.magnet - Math.min(d, this.magnet)) * 4; g.x += (dx / (d || 1)) * sp * dt; g.y += (dy / (d || 1)) * sp * dt; }
      if (d < 36) {
        this.gems.splice(i, 1);
        h.xp += g.v * t.xpScale;
        this.events.push({ type: 'gem' });
        while (h.xp >= h.next) { h.xp -= h.next; h.lv++; h.next = Math.round(4 + h.lv * 2.2 + h.lv * h.lv * 0.08); this.pendingLevels++; this.events.push({ type: 'levelup' }); }
      }
    }
    if (this.gems.length > 400) this.gems.splice(0, this.gems.length - 400);
    for (let i = this.chests.length - 1; i >= 0; i--) {
      const c = this.chests[i];
      if ((c.x - h.x) ** 2 + (c.y - h.y) ** 2 < 60 * 60) { this.chests.splice(i, 1); this.events.push({ type: 'chest', x: c.x, y: c.y }); }
    }
  }
}

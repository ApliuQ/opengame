// 战斗与关卡的纯逻辑模拟：不依赖渲染，可在 Node 中无头运行（用于机器人自动通关测试）。
import { PLAYER, ENEMIES, SHRINES, SPAWNS, PICKUPS, UPGRADES, upgradeCost } from './data.js';
import { groundY, constrain, ARENA } from './terrain.js';

const TAU = Math.PI * 2;
export const angDiff = (a, b) => { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };
export const angTo = (f, t) => Math.atan2(t.x - f.x, t.z - f.z);
export const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const turnTo = (cur, target, rate, dt) => { const d = angDiff(cur, target); return cur + clamp(d, -rate * dt, rate * dt); };
export function mulberry(seed) {
  let a = seed >>> 0;
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export const EMPTY_INPUT = { mx: 0, mz: 0, sprint: false, light: false, heavy: false, dodge: false, heal: false, spell: false, lock: false, interact: false, camYaw: Math.PI };

export function defaultSave() {
  return { spirit: 0, lv: { vit: 0, str: 0, end: 0 }, pickups: [], killed: [], shrine: 0, deaths: 0, gourdMax: PLAYER.gourd, hpBonus: 0, manaBonus: 0, best: null };
}

export class Sim {
  constructor(opts = {}) {
    this.rnd = mulberry(opts.seed || 1);
    this.save = Object.assign(defaultSave(), opts.save || {});
    this.tune = Object.assign({ enemyDmg: 1, enemyHp: 1, playerDmg: 1 }, opts.tune || {});
    this.events = [];
    this.time = 0;
    this.stats = { kills: 0, dealt: 0, taken: 0, perfect: 0, heals: 0, spells: 0, bossTime: 0, chiefTime: 0 };
    this.hitstop = 0;
    this.slow = 0;
    this.menu = null;
    this.nextId = 1;
    this.respawn(true);
  }

  emit(type, o = {}) { this.events.push(Object.assign({ type }, o)); }

  get maxHp() { return PLAYER.hp + this.save.hpBonus + this.save.lv.vit * 14; }
  get maxSt() { return PLAYER.stamina + this.save.lv.end * 12; }
  get maxMana() { return PLAYER.mana + this.save.manaBonus; }
  get dmgMul() { return (1 + this.save.lv.str * 0.1) * this.tune.playerDmg; }

  respawn(first = false) {
    const s = SHRINES[this.save.shrine] || SHRINES[0];
    const prev = this.player;
    this.player = {
      kind: 'player', team: 0, x: s.x, z: s.z + 2.5, y: groundY(s.x, s.z + 2.5), face: Math.PI, r: PLAYER.radius,
      hp: this.maxHp, st: this.maxSt, mana: prev ? Math.max(prev.mana, 50) : this.maxMana, focus: 0, gourd: this.save.gourdMax,
      state: 'idle', t: 0, atk: null, combo: 0, comboT: 0, buffer: null, bufferT: 0, iframe: 0, inv: false, lock: null,
      stDelay: 0, spellCd: 0, charge: 0, healDone: false, vx: 0, vz: 0, hitSet: null, dodgeDir: 0, perfectUsed: false, speed: 0
    };
    this.projs = [];
    this.hazards = [];
    this.gate = false;
    this.phase = 'explore';
    this.deadT = 0;
    this.spawnEnemies();
    this.pickups = PICKUPS.filter((k) => !this.save.pickups.includes(k.id)).map((k) => Object.assign({}, k));
    if (!first) { this.player.iframe = 2.5; this.emit('respawn'); }
  }

  spawnEnemies() {
    this.enemies = SPAWNS.map((s, i) => ({ s, i })).filter(({ s, i }) => !(s.once && this.save.killed.includes(i))).map(({ s, i }) => this.makeEnemy(s, i));
  }

  makeEnemy(s, idx) {
    const d = ENEMIES[s.kind];
    const hp = Math.round(d.hp * this.tune.enemyHp);
    return {
      id: this.nextId++, idx, kind: s.kind, def: d, team: 1, x: s.x, z: s.z, y: groundY(s.x, s.z), hx: s.x, hz: s.z,
      face: Math.atan2(-s.x, 8 - s.z) + Math.PI, r: d.radius, hp, maxHp: hp, poise: d.poise, state: 'idle', t: 0,
      atk: null, atkCd: 0.5 + this.rnd(), cds: {}, frozen: 0, aggro: false, hitT: 9, phase: 1, strafe: this.rnd() < 0.5 ? 1 : -1,
      leapFrom: null, leapTo: null, hitSet: null, fired: false, vx: 0, vz: 0, once: !!s.once
    };
  }

  rest(shrineId) {
    this.save.shrine = shrineId;
    const p = this.player;
    p.hp = this.maxHp; p.st = this.maxSt; p.gourd = this.save.gourdMax; p.mana = this.maxMana;
    this.spawnEnemies();
    this.projs = []; this.hazards = [];
    p.lock = null;
    this.emit('rest', { shrine: shrineId });
  }

  buyUpgrade(id) {
    const lv = this.save.lv[id];
    const cost = upgradeCost(this.save.lv.vit + this.save.lv.str + this.save.lv.end);
    if (lv == null || this.save.spirit < cost) return false;
    this.save.spirit -= cost;
    this.save.lv[id]++;
    const p = this.player;
    p.hp = this.maxHp; p.st = this.maxSt;
    this.emit('upgrade', { id });
    return true;
  }
  upgradeCost() { return upgradeCost(this.save.lv.vit + this.save.lv.str + this.save.lv.end); }
  static get UPGRADES() { return UPGRADES; }

  get boss() { return this.enemies.find((e) => e.kind === 'tiger'); }
  get alive() { return this.enemies.filter((e) => e.state !== 'dead'); }

  step(dt, inp = EMPTY_INPUT) {
    this.events.length = 0;
    if (this.menu != null || this.phase === 'victory' && this.victoryT > 6) return;
    if (this.hitstop > 0) { this.hitstop -= dt; return; }
    if (this.slow > 0) { this.slow -= dt; dt *= 0.35; }
    this.time += dt;
    if (this.phase === 'boss') this.stats.bossTime += dt;
    this.updatePlayer(dt, inp);
    for (const e of this.enemies) this.updateEnemy(e, dt);
    this.updateProjectiles(dt);
    this.separate();
    this.updateWorld(dt);
  }

  // —— 玩家 ——
  updatePlayer(dt, inp) {
    const p = this.player;
    p.t += dt;
    if (p.state === 'dead') { this.deadT += dt; if (this.deadT > 3.6) this.respawn(); return; }
    p.iframe -= dt; p.spellCd -= dt; p.stDelay -= dt; p.comboT -= dt;
    p.mana = Math.min(this.maxMana, p.mana + PLAYER.manaRegen * dt);
    const busy = p.state === 'dodge' || p.state === 'attack' || p.state === 'heavyAtk' || p.state === 'charge' || p.state === 'sprint';
    if (p.stDelay <= 0 && !busy) p.st = Math.min(this.maxSt, p.st + PLAYER.staminaRegen * dt * (p.state === 'heal' ? 0.5 : 1));
    if (p.lock && (p.lock.state === 'dead' || dist(p, p.lock) > 30)) p.lock = null;
    if (inp.lock) this.toggleLock(inp.camYaw);
    for (const k of ['light', 'dodge', 'heal', 'spell', 'interact']) if (inp[k]) { p.buffer = k; p.bufferT = 0.32; }
    p.bufferT -= dt;
    if (p.bufferT <= 0) p.buffer = null;

    let mx = inp.mx || 0, mz = inp.mz || 0;
    const ml = Math.hypot(mx, mz);
    if (ml > 1) { mx /= ml; mz /= ml; }
    const mlen = Math.min(1, ml);
    const moveAng = mlen > 0.1 ? Math.atan2(mx, mz) : null;

    // 可行动窗口：空闲、攻击后摇（取消窗口）、闪避末段
    const free = p.state === 'idle' || p.state === 'move' || p.state === 'sprint';
    let cancel = free;
    if (p.state === 'attack' && p.atk) cancel = p.t > p.atk.windup + p.atk.active + p.atk.recover * 0.2;
    if (p.state === 'dodge') cancel = p.t > PLAYER.dodge.time * 0.72;
    if (p.state === 'heavyAtk' && p.atk) cancel = p.t > p.atk.windup + p.atk.active + p.atk.recover * 0.45;

    if (p.buffer && cancel) {
      const b = p.buffer;
      if (b === 'dodge' && p.st > 0) { p.buffer = null; return this.startDodge(moveAng); }
      if (b === 'light' && p.st > 0) { p.buffer = null; return this.startLight(moveAng); }
      if (free && b === 'heal' && p.gourd > 0) { p.buffer = null; p.state = 'heal'; p.t = 0; p.healDone = false; this.emit('drink'); return; }
      if (free && b === 'spell') { p.buffer = null; return this.castSpell(); }
      if (free && b === 'interact') { p.buffer = null; this.interact(); }
    }
    if (free && inp.heavy && p.st > 0) { p.state = 'charge'; p.t = 0; p.charge = 0; this.emit('charge'); return; }

    switch (p.state) {
      case 'idle': case 'move': case 'sprint': {
        let speed = 0;
        const sprinting = inp.sprint && p.st > 1 && mlen > 0.5;
        if (mlen > 0.1) {
          speed = sprinting ? PLAYER.sprint : PLAYER.walk * (0.35 + 0.65 * mlen);
          if (sprinting) { p.st -= PLAYER.sprintCost * dt; p.stDelay = PLAYER.staminaDelay * 0.6; }
          const faceTarget = p.lock && !sprinting ? angTo(p, p.lock) : moveAng;
          p.face = turnTo(p.face, faceTarget, sprinting ? 9 : 13, dt);
          p.vx = Math.sin(moveAng) * speed; p.vz = Math.cos(moveAng) * speed;
          p.state = sprinting ? 'sprint' : 'move';
        } else {
          p.vx *= Math.max(0, 1 - dt * 14); p.vz *= Math.max(0, 1 - dt * 14);
          if (p.lock) p.face = turnTo(p.face, angTo(p, p.lock), 10, dt);
          p.state = 'idle';
        }
        if (p.state !== 'sprint' && p.t > 0.01 && p.state !== p._ls) p.t = 0;
        p._ls = p.state;
        p.speed = speed;
        break;
      }
      case 'dodge': {
        const D = PLAYER.dodge;
        const k = p.t / D.time;
        const v = (D.dist / D.time) * 1.6 * Math.max(0, 1 - k) ;
        p.vx = Math.sin(p.dodgeDir) * v; p.vz = Math.cos(p.dodgeDir) * v;
        p.inv = p.t >= D.iStart && p.t <= D.iEnd;
        if (p.t >= D.time) { p.state = 'idle'; p.inv = false; p.t = 0; }
        break;
      }
      case 'attack': case 'heavyAtk': this.playerAttack(dt, inp); break;
      case 'charge': {
        p.charge += dt;
        if (p.lock) p.face = turnTo(p.face, angTo(p, p.lock), 6, dt);
        else if (moveAng != null) p.face = turnTo(p.face, moveAng, 5, dt);
        const s = mlen > 0.1 ? 1.4 : 0;
        p.vx = moveAng != null ? Math.sin(moveAng) * s : 0; p.vz = moveAng != null ? Math.cos(moveAng) * s : 0;
        if (p.buffer === 'dodge') { p.buffer = null; return this.startDodge(moveAng); }
        if (!inp.heavy || p.charge > 3) this.startHeavy();
        break;
      }
      case 'heal': {
        const s = mlen > 0.1 ? 1.6 : 0;
        p.vx = moveAng != null ? Math.sin(moveAng) * s : 0; p.vz = moveAng != null ? Math.cos(moveAng) * s : 0;
        if (!p.healDone && p.t >= PLAYER.healAt) {
          p.healDone = true; p.gourd--; this.stats.heals++;
          const amt = Math.round(this.maxHp * PLAYER.healPct);
          p.hp = Math.min(this.maxHp, p.hp + amt);
          this.emit('heal', { amt, x: p.x, y: p.y, z: p.z });
        }
        if (p.t >= PLAYER.healTime) { p.state = 'idle'; p.t = 0; }
        break;
      }
      case 'cast': p.vx = p.vz = 0; if (p.t >= 0.4) { p.state = 'idle'; p.t = 0; } break;
      case 'hurt': p.vx *= 0.88; p.vz *= 0.88; if (p.t >= 0.4) { p.state = 'idle'; p.t = 0; } break;
      case 'down':
        p.vx *= 0.9; p.vz *= 0.9;
        if (p.t > 0.45) p.iframe = Math.max(p.iframe, 0.35);
        if (p.t >= 1.15) { p.state = 'idle'; p.t = 0; }
        break;
    }
    this.moveBody(p, dt, this.gate);
  }

  moveBody(b, dt, arenaOnly) {
    const nx = b.x + b.vx * dt, nz = b.z + b.vz * dt;
    const [cx, cz] = constrain(nx, nz, b.r, arenaOnly && b.team === 0 || arenaOnly && b.kind === 'tiger');
    b.x = cx; b.z = cz;
    const gy = groundY(b.x, b.z);
    if (b.air) b.y = gy + b.air; else b.y = gy;
  }

  softAim(ang) {
    const p = this.player;
    if (p.lock) return angTo(p, p.lock);
    let base = ang != null ? ang : p.face;
    let best = null, bd = 6;
    for (const e of this.enemies) {
      if (e.state === 'dead') continue;
      const d = dist(p, e) - e.r;
      if (d < bd && Math.abs(angDiff(base, angTo(p, e))) < 1.3) { bd = d; best = e; }
    }
    return best ? angTo(p, best) : base;
  }

  startDodge(ang) {
    const p = this.player;
    p.state = 'dodge'; p.t = 0; p.perfectUsed = false;
    p.dodgeDir = ang != null ? ang : p.face + Math.PI;
    if (ang != null && !p.lock) p.face = ang;
    p.st -= PLAYER.dodge.cost; p.stDelay = PLAYER.staminaDelay;
    this.emit('dodge', { x: p.x, y: p.y, z: p.z });
  }

  startLight(ang) {
    const p = this.player;
    if (p.comboT <= 0 || p.state !== 'attack') p.combo = 0;
    const a = PLAYER.light[p.combo % 4];
    p.combo = (p.combo + 1) % 4;
    p.comboT = 1.1;
    p.atk = a; p.state = 'attack'; p.t = 0; p.hitSet = new Set();
    p.face = this.softAim(ang);
    p.st -= a.cost; p.stDelay = PLAYER.staminaDelay;
    this.emit('swing', { anim: a.anim, heavy: a.knock });
  }

  startHeavy() {
    const p = this.player;
    const H = PLAYER.heavy;
    const pts = Math.floor(p.focus / 100);
    const chargeK = Math.min(p.charge, H.maxCharge) / H.maxCharge;
    p.atk = Object.assign({}, H, {
      dmg: (H.dmg + pts * H.perFocus) * (1 + chargeK * 0.5),
      poise: H.poise * (1 + pts * 0.6),
      range: H.range + (pts >= 3 ? 2.2 : pts * 0.4),
      arc: pts >= 3 ? 360 : H.arc,
      pts
    });
    p.focus -= pts * 100;
    p.state = 'heavyAtk'; p.t = 0; p.hitSet = new Set();
    p.face = this.softAim(null);
    p.st -= H.cost; p.stDelay = PLAYER.staminaDelay;
    this.emit('heavy', { pts, charge: chargeK });
  }

  playerAttack(dt, inp) {
    const p = this.player, a = p.atk;
    const t = p.t;
    if (t < a.windup) {
      const k = t / a.windup;
      const lv = k > 0.5 ? a.lunge : 0;
      p.vx = Math.sin(p.face) * lv; p.vz = Math.cos(p.face) * lv;
      if (p.lock) p.face = turnTo(p.face, angTo(p, p.lock), 8, dt);
      // 贴脸时不再前冲
      if (p.lock && dist(p, p.lock) - p.lock.r < 1.4) { p.vx = p.vz = 0; }
    } else if (t < a.windup + a.active) {
      p.vx *= 0.7; p.vz *= 0.7;
      for (const e of this.enemies) {
        if (e.state === 'dead' || p.hitSet.has(e.id)) continue;
        if (this.inArc(p, e, a.range + e.r, a.arc)) {
          p.hitSet.add(e.id);
          this.damageEnemy(e, a.dmg * this.dmgMul, a.poise, p.state === 'heavyAtk' ? 'heavy' : 'light', a);
        }
      }
      if (!a.fx) { a.fx = true; }
    } else {
      p.vx *= 0.8; p.vz *= 0.8;
      if (t >= a.windup + a.active + a.recover) { p.state = 'idle'; p.t = 0; p.atk = null; }
    }
  }

  inArc(src, tgt, range, arcDeg) {
    const d = dist(src, tgt);
    if (d > range) return false;
    if (arcDeg >= 360 || d < 0.8) return true;
    return Math.abs(angDiff(src.face, angTo(src, tgt))) <= (arcDeg / 2) * Math.PI / 180;
  }

  toggleLock(camYaw) {
    const p = this.player;
    if (p.lock) { p.lock = null; this.emit('unlock'); return; }
    let best = null, bs = Infinity;
    for (const e of this.enemies) {
      if (e.state === 'dead') continue;
      const d = dist(p, e);
      if (d > 24) continue;
      const s = d + Math.abs(angDiff(camYaw, angTo(p, e))) * 8;
      if (s < bs) { bs = s; best = e; }
    }
    p.lock = best;
    if (best) this.emit('lock', { id: best.id });
  }

  castSpell() {
    const p = this.player, S = PLAYER.spell;
    if (p.spellCd > 0 || p.mana < S.cost) { this.emit('fizzle', { reason: p.spellCd > 0 ? 'cd' : 'mana' }); return; }
    let tgt = p.lock && dist(p, p.lock) <= S.range ? p.lock : null;
    if (!tgt) {
      let bd = S.range;
      for (const e of this.enemies) { if (e.state === 'dead') continue; const d = dist(p, e); if (d < bd) { bd = d; tgt = e; } }
    }
    if (!tgt) { this.emit('fizzle', { reason: 'target' }); return; }
    p.mana -= S.cost; p.spellCd = S.cd; p.state = 'cast'; p.t = 0; p.vx = p.vz = 0;
    p.face = angTo(p, tgt);
    tgt.frozen = tgt.def.boss ? S.bossFreeze : S.freeze;
    this.stats.spells++;
    this.emit('spell', { id: tgt.id, x: tgt.x, y: tgt.y, z: tgt.z });
  }

  interact() {
    const p = this.player;
    for (const s of SHRINES) {
      if (Math.hypot(p.x - s.x, p.z - s.z) < 3.2 && this.phase !== 'boss') {
        this.rest(s.id);
        this.menu = s.id;
        this.emit('shrine', { id: s.id });
        return true;
      }
    }
    return false;
  }
  closeMenu() { this.menu = null; }
  nearShrine() {
    const p = this.player;
    return SHRINES.find((s) => Math.hypot(p.x - s.x, p.z - s.z) < 3.2) || null;
  }

  // —— 伤害结算 ——
  damageEnemy(e, dmg, poise, kind, a) {
    if (e.state === 'dead' || e.invuln) return;
    const p = this.player;
    dmg = Math.round(dmg);
    e.hp -= dmg; e.hitT = 0; e.aggro = true;
    this.stats.dealt += dmg;
    if (kind === 'light') p.focus = Math.min(PLAYER.focusMax, p.focus + PLAYER.focusPerHit);
    p.mana = Math.min(this.maxMana, p.mana + PLAYER.manaPerHit);
    this.hitstop = kind === 'heavy' ? 0.09 : 0.045;
    this.emit('hit', { id: e.id, dmg, x: e.x, y: e.y + 1.2, z: e.z, heavy: kind === 'heavy', pts: a && a.pts });
    if (e.hp <= 0) return this.killEnemy(e);
    if (e.kind === 'tiger' && e.phase === 1 && e.hp <= e.maxHp * 0.5) {
      e.phase = 2; e.state = 'phase'; e.t = 0; e.atk = null; e.invuln = true; e.frozen = 0; e.air = 0;
      this.emit('bossPhase', { x: e.x, z: e.z });
      return;
    }
    e.poise -= poise;
    if (e.poise <= 0) {
      e.poise = e.def.poise; e.state = 'stagger'; e.t = 0; e.atk = null; e.air = 0;
      e.staggerDur = e.def.boss ? 1.7 : 1.4;
      this.emit('break', { id: e.id, x: e.x, y: e.y + 1.2, z: e.z });
      return;
    }
    const inActive = e.state === 'atk' && e.atk && e.t >= e.atk.windup;
    if (e.def.flinch && !inActive && e.state !== 'stagger') { e.state = 'hurt'; e.t = 0; e.atk = null; }
    if (e.state === 'idle' || e.state === 'return') { e.state = 'chase'; e.t = 0; }
  }

  killEnemy(e) {
    e.hp = 0; e.state = 'dead'; e.t = 0; e.atk = null; e.frozen = 0; e.air = 0;
    this.stats.kills++;
    this.save.spirit += e.def.spirit;
    if (e.once) this.save.killed.push(e.idx);
    if (this.player.lock === e) this.player.lock = null;
    this.emit('kill', { id: e.id, kind: e.kind, x: e.x, y: e.y, z: e.z, spirit: e.def.spirit });
    if (e.kind === 'tiger') { this.phase = 'victory'; this.victoryT = 0; this.gate = false; this.emit('victory'); }
    if (e.kind === 'chief') this.emit('chiefDown');
  }

  hitPlayer(dmg, knock, src, a) {
    const p = this.player;
    if (p.state === 'dead' || this.phase === 'victory') return false;
    if (p.inv) {
      if (p.state === 'dodge' && p.t <= PLAYER.dodge.iStart + PLAYER.dodge.perfect && !p.perfectUsed) {
        p.perfectUsed = true;
        p.focus = Math.min(PLAYER.focusMax, p.focus + PLAYER.focusPerfect);
        this.slow = 0.45; this.stats.perfect++;
        this.emit('perfect', { x: p.x, y: p.y + 1, z: p.z });
      }
      return false;
    }
    if (p.iframe > 0) return false;
    dmg = Math.round(dmg * this.tune.enemyDmg);
    p.hp -= dmg; this.stats.taken += dmg;
    const ang = src ? Math.atan2(p.x - src.x, p.z - src.z) : p.face + Math.PI;
    const kb = knock ? 9 : 4;
    p.vx = Math.sin(ang) * kb; p.vz = Math.cos(ang) * kb;
    p.atk = null; p.charge = 0; p.inv = false;
    this.hitstop = Math.max(this.hitstop, knock ? 0.08 : 0.05);
    this.emit('hurt', { dmg, x: p.x, y: p.y + 1.2, z: p.z, knock, shake: (a && a.shake) || (knock ? 0.45 : 0.25) });
    if (p.hp <= 0) {
      p.hp = 0; p.state = 'dead'; p.t = 0; this.deadT = 0; this.save.deaths++;
      p.vx = p.vz = 0;
      // Lost spirit stays at the death site until reclaimed; dying again before that forfeits the older drop.
      const lost = Math.floor(this.save.spirit / 2); this.save.spirit -= lost;
      this.save.drop = lost > 0 ? { x: p.x, z: p.z, spirit: lost } : null;
      this.emit('death', { lost });
      return true;
    }
    p.state = knock ? 'down' : 'hurt'; p.t = 0;
    p.iframe = knock ? 0 : 0.32;
    if (knock) p.face = ang + Math.PI;
    return true;
  }

  // —— 敌人 AI ——
  updateEnemy(e, dt) {
    if (e.state === 'dead') { e.t += dt; return; }
    if (e.frozen > 0) { e.frozen -= dt; e.vx = e.vz = 0; if (e.frozen <= 0) this.emit('unfreeze', { id: e.id }); return; }
    const p = this.player, d = e.def;
    e.t += dt; e.hitT += dt; e.atkCd -= dt;
    for (const k in e.cds) e.cds[k] -= dt;
    if (e.hitT > 3.5) e.poise = Math.min(d.poise, e.poise + d.poise * 0.25 * dt);
    const pd = dist(e, p), gap = pd - e.r - p.r, toP = angTo(e, p);
    const pAlive = p.state !== 'dead';
    const tm = e.phase === 2 ? 1.18 : 1;
    switch (e.state) {
      case 'idle': {
        e.vx = e.vz = 0;
        const awake = e.kind === 'tiger' ? this.gate : (pd < d.aggro || e.aggro);
        if (awake && pAlive) { e.state = 'alert'; e.t = 0; this.emit('alert', { id: e.id, kind: e.kind, x: e.x, y: e.y, z: e.z }); }
        break;
      }
      case 'alert':
        e.vx = e.vz = 0; e.face = turnTo(e.face, toP, d.turn, dt);
        if (e.t >= (d.boss ? 1.5 : 0.5)) { e.state = 'chase'; e.t = 0; }
        break;
      case 'chase': {
        if (!pAlive) { e.state = 'return'; break; }
        if (!d.boss && Math.hypot(e.x - e.hx, e.z - e.hz) > 38) { e.state = 'return'; e.aggro = false; break; }
        e.face = turnTo(e.face, toP, d.turn * tm, dt);
        const atk = e.atkCd <= 0 ? this.pickAttack(e, gap) : null;
        if (atk) { this.startEnemyAtk(e, atk); break; }
        let mv = toP, k = 1;
        if (d.keep) {
          if (gap < d.keep[0] && gap > 2) { mv = toP + Math.PI; k = 0.6; } else if (gap <= 2) { k = 0; } else if (gap <= d.keep[1]) { mv = toP + Math.PI / 2 * e.strafe; k = 0.4; }
        } else if (gap < 1.5) { mv = toP + Math.PI / 2 * e.strafe; k = 0.3; }
        else if (gap < 4.5 && e.atkCd > 0) { mv = toP + (Math.PI / 2.3) * e.strafe; k = 0.45; }
        if (this.rnd() < dt * 0.35) e.strafe *= -1;
        e.vx = Math.sin(mv) * d.speed * tm * k; e.vz = Math.cos(mv) * d.speed * tm * k;
        break;
      }
      case 'atk': this.enemyAttack(e, dt, p, toP, gap, tm); break;
      case 'hurt':
        e.vx *= 0.85; e.vz *= 0.85;
        if (e.t >= 0.34) { e.state = 'chase'; e.t = 0; e.atkCd = Math.max(e.atkCd, 0.2); }
        break;
      case 'stagger':
        e.vx = e.vz = 0;
        if (e.t >= e.staggerDur) { e.state = 'chase'; e.t = 0; e.atkCd = 0.25; }
        break;
      case 'phase':
        e.vx = e.vz = 0;
        if (e.t >= 0.7 && e.t - dt < 0.7) { this.emit('roar', { x: e.x, y: e.y, z: e.z, big: true, shake: 0.9 }); if (gap < 6) this.hitPlayer(8, true, e, { shake: 0.9 }); }
        if (e.t >= 2.3) { e.invuln = false; e.state = 'chase'; e.t = 0; e.atkCd = 0.4; }
        break;
      case 'return': {
        const ang = Math.atan2(e.hx - e.x, e.hz - e.z), dd = Math.hypot(e.hx - e.x, e.hz - e.z);
        e.face = turnTo(e.face, ang, d.turn, dt);
        e.vx = Math.sin(ang) * d.speed; e.vz = Math.cos(ang) * d.speed;
        e.hp = Math.min(e.maxHp, e.hp + e.maxHp * 0.3 * dt);
        if (dd < 1) { e.state = 'idle'; e.vx = e.vz = 0; e.hp = e.maxHp; e.aggro = false; }
        else if (pAlive && pd < d.aggro * 0.6 && dd < 22 && e.kind !== 'tiger') { e.state = 'chase'; }
        break;
      }
    }
    this.moveBody(e, dt, this.gate && e.kind === 'tiger');
  }

  pickAttack(e, gap) {
    const list = e.def.attacks.filter((a) => !a.chain && (!a.phase || e.phase >= a.phase) && gap >= a.min && gap <= a.max && !(e.cds[a.id] > 0));
    if (!list.length) return null;
    let tot = list.reduce((s, a) => s + a.w, 0), r = this.rnd() * tot;
    for (const a of list) { r -= a.w; if (r <= 0) return a; }
    return list[list.length - 1];
  }

  startEnemyAtk(e, a) {
    e.atk = a; e.state = 'atk'; e.t = 0; e.hitDone = false; e.fired = false; e.shook = false;
    e.aw = a.windup * (e.phase === 2 ? 0.85 : 1);
    e.cds[a.id] = a.cd || 0;
    e.leapFrom = null;
    this.emit('windup', { id: e.id, atk: a.id, kind: e.kind, x: e.x, y: e.y, z: e.z, big: !!(a.knock || a.leap), boss: !!e.def.boss });
  }

  enemyAttack(e, dt, p, toP, gap, tm) {
    const a = e.atk, w = e.aw, t = e.t;
    if (t < w) {
      e.face = turnTo(e.face, toP, e.def.turn * tm * (t < w * 0.7 ? 1 : 0.25), dt);
      if (a.leap && t / w >= 1 - a.leap) {
        if (!e.leapFrom) {
          const tx = p.x + p.vx * 0.2, tz = p.z + p.vz * 0.2;
          const ang = Math.atan2(tx - e.x, tz - e.z);
          const L = Math.max(0, Math.hypot(tx - e.x, tz - e.z) - e.r * 0.5);
          e.leapFrom = { x: e.x, z: e.z }; e.leapTo = { x: e.x + Math.sin(ang) * L, z: e.z + Math.cos(ang) * L }; e.face = ang;
          this.emit('leap', { id: e.id });
        }
        const k = Math.min(1, (t / w - (1 - a.leap)) / a.leap);
        e.vx = (e.leapTo.x - e.leapFrom.x) / (w * a.leap); e.vz = (e.leapTo.z - e.leapFrom.z) / (w * a.leap);
        e.air = Math.sin(k * Math.PI) * 3.2;
      } else {
        let lv = t > w * 0.6 ? (a.lunge || 0) * 0.5 : 0;
        if (gap < 0.5) lv = 0;
        e.vx = Math.sin(e.face) * lv; e.vz = Math.cos(e.face) * lv;
      }
    } else if (t < w + a.active) {
      if (a.leap && e.air) { e.air = 0; e.vx = e.vz = 0; }
      if (!e.shook && (a.shake || a.leap)) { e.shook = true; this.emit('slam', { x: e.x + Math.sin(e.face) * e.r, y: e.y, z: e.z + Math.cos(e.face) * e.r, shake: a.shake || 0.4 }); }
      if (a.proj && !e.fired) { e.fired = true; this.fireProj(e, a, toP); }
      else if (a.aoe && !e.fired) { e.fired = true; this.spawnHazards(e, a); }
      else if (!a.proj && !a.aoe && !e.hitDone && this.inArc(e, p, a.range + p.r, a.arc)) {
        e.hitDone = this.hitPlayer(a.dmg, a.knock, e, a) || p.inv;
      }
      if (a.id === 'rush' || a.id === 'lunge' || a.id === 'ram') {
        const v = a.lunge * tm * (a.id === 'rush' ? 1 : Math.max(0, 1 - (t - w) / a.active));
        e.vx = Math.sin(e.face) * v; e.vz = Math.cos(e.face) * v;
        if (a.id === 'rush') e.face = turnTo(e.face, toP, 0.8, dt);
      } else { e.vx *= 0.6; e.vz *= 0.6; }
    } else {
      e.vx *= 0.8; e.vz *= 0.8; e.air = 0;
      if (t >= w + a.active + a.recover * (e.phase === 2 ? 0.8 : 1)) {
        const nx = a.next && e.def.attacks.find((x) => x.id === a.next);
        if (nx && p.state !== 'dead' && gap < 6 && this.rnd() < (e.phase === 2 ? 0.9 : 0.7)) return this.startEnemyAtk(e, nx);
        e.state = 'chase'; e.t = 0; e.atk = null;
        e.atkCd = (e.def.boss ? 0.45 : 0.9) + this.rnd() * (e.def.boss ? 0.8 : 1.3);
      }
    }
  }

  fireProj(e, a, toP) {
    const P = a.proj, n = P.fan || 1;
    const p = this.player;
    const lead = P.kind === 'arrow' ? Math.atan2(p.x + p.vx * 0.3 - e.x, p.z + p.vz * 0.3 - e.z) : toP;
    for (let i = 0; i < n; i++) {
      const ang = lead + (i - (n - 1) / 2) * (P.spread || 0);
      this.projs.push({ kind: P.kind, x: e.x + Math.sin(ang) * e.r, z: e.z + Math.cos(ang) * e.r, y: e.y + 1.3, vx: Math.sin(ang) * P.speed, vz: Math.cos(ang) * P.speed, r: P.r, dmg: a.dmg, life: 3, ang });
    }
    this.emit('shoot', { kind: P.kind, x: e.x, y: e.y + 1.3, z: e.z });
  }

  spawnHazards(e, a) {
    const A = a.aoe, p = this.player;
    for (let i = 0; i < A.n; i++) {
      const ang = this.rnd() * Math.PI * 2, r = i === 0 ? 0 : 2 + this.rnd() * A.spread;
      const x = p.x + p.vx * 0.4 + Math.sin(ang) * r, z = p.z + p.vz * 0.4 + Math.cos(ang) * r;
      const [cx, cz] = constrain(x, z, 0.5, this.gate);
      this.hazards.push({ x: cx, z: cz, y: groundY(cx, cz), r: A.r, t: A.delay + i * 0.12, dur: A.delay + i * 0.12, dmg: a.dmg });
    }
    this.emit('warn', { n: A.n });
  }

  updateProjectiles(dt) {
    const p = this.player;
    for (const pr of this.projs) {
      pr.x += pr.vx * dt; pr.z += pr.vz * dt; pr.life -= dt;
      pr.y = groundY(pr.x, pr.z) + 1.2;
      const [cx, cz] = constrain(pr.x, pr.z, 0, false);
      if (Math.hypot(cx - pr.x, cz - pr.z) > 0.6) pr.life = 0;
      if (pr.life > 0 && Math.hypot(pr.x - p.x, pr.z - p.z) < pr.r + p.r) {
        if (this.hitPlayer(pr.dmg, pr.kind === 'fire', pr, { shake: 0.3 })) { pr.life = 0; this.emit('impact', { kind: pr.kind, x: pr.x, y: pr.y, z: pr.z }); }
      }
    }
    this.projs = this.projs.filter((x) => x.life > 0);
    for (const h of this.hazards) {
      h.t -= dt;
      if (h.t <= 0 && !h.done) {
        h.done = true;
        this.emit('boom', { x: h.x, y: h.y, z: h.z, r: h.r });
        if (Math.hypot(h.x - p.x, h.z - p.z) < h.r + p.r) this.hitPlayer(h.dmg, true, h, { shake: 0.5 });
      }
    }
    this.hazards = this.hazards.filter((h) => !h.done);
  }

  separate() {
    const bodies = [this.player, ...this.enemies.filter((e) => e.state !== 'dead')];
    for (let i = 0; i < bodies.length; i++) {
      for (let j = i + 1; j < bodies.length; j++) {
        const a = bodies[i], b = bodies[j];
        if (a.air || b.air) continue;
        const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz), m = a.r + b.r;
        if (d >= m || d < 1e-6) continue;
        const o = (m - d), nx = dx / d, nz = dz / d;
        const wa = b.r * b.r / (a.r * a.r + b.r * b.r);
        a.x -= nx * o * wa; a.z -= nz * o * wa; b.x += nx * o * (1 - wa); b.z += nz * o * (1 - wa);
      }
    }
  }

  updateWorld(dt) {
    const p = this.player;
    for (const k of this.pickups) {
      if (!k.taken && Math.hypot(k.x - p.x, k.z - p.z) < 1.7 && p.state !== 'dead') {
        k.taken = true; this.save.pickups.push(k.id);
        if (k.id === 'peach') { this.save.hpBonus += 15; p.hp += 15; }
        if (k.id === 'gourd') { this.save.gourdMax++; p.gourd++; }
        if (k.id === 'elixir') { this.save.manaBonus += 25; p.mana += 25; }
        this.emit('pickup', { id: k.id, name: k.name, desc: k.desc, x: k.x, y: groundY(k.x, k.z), z: k.z });
      }
    }
    this.pickups = this.pickups.filter((k) => !k.taken);
    const dr = this.save.drop;
    if (dr && p.state !== 'dead' && Math.hypot(dr.x - p.x, dr.z - p.z) < 1.8) {
      this.save.spirit += dr.spirit; this.save.drop = null;
      this.emit('reclaim', { spirit: dr.spirit, x: dr.x, y: groundY(dr.x, dr.z), z: dr.z });
    }
    const boss = this.boss;
    if (!this.gate && boss && boss.state !== 'dead' && p.state !== 'dead' && Math.hypot(p.x - ARENA.x, p.z - ARENA.z) < ARENA.r - 4) {
      this.gate = true; this.phase = 'boss'; this.emit('gate');
    }
    // A sealed arena keeps every other enemy outside its wall.
    if (this.gate && this.phase === 'boss') for (const e of this.enemies) {
      if (e.kind === 'tiger' || e.state === 'dead') continue;
      const dx = e.x - ARENA.x, dz = e.z - ARENA.z, d = Math.hypot(dx, dz) || 1, R = ARENA.r + 1.5;
      if (d < R) { e.x = ARENA.x + (dx / d) * R; e.z = ARENA.z + (dz / d) * R; }
    }
    if (this.phase === 'victory') this.victoryT += dt;
    const chief = this.enemies.find((e) => e.kind === 'chief');
    if (chief && chief.state !== 'dead' && chief.state !== 'idle') this.stats.chiefTime += dt;
  }

  summary() {
    const p = this.player, b = this.boss;
    return {
      phase: this.phase, time: +this.time.toFixed(2), x: +p.x.toFixed(2), z: +p.z.toFixed(2), hp: Math.round(p.hp), maxHp: this.maxHp,
      st: Math.round(p.st), focus: Math.round(p.focus), mana: Math.round(p.mana), gourd: p.gourd, state: p.state,
      lock: p.lock ? p.lock.kind : null, alive: this.alive.length, boss: b ? { hp: Math.round(b.hp), maxHp: b.maxHp, phase: b.phase, state: b.state, x: +b.x.toFixed(1), z: +b.z.toFixed(1) } : null,
      spirit: this.save.spirit, deaths: this.save.deaths, gate: this.gate, stats: Object.assign({}, this.stats)
    };
  }
}

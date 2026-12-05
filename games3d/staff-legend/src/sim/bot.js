// 自动驾驶机器人：用于无头通关测试、OpenGame 自动试玩与标题画面演示。
// skill 0~1：越低反应越慢、闪避失误越多、越贪刀。
import { PATH, ARENA } from './terrain.js';
import { PLAYER } from './data.js';
import { angTo, dist, angDiff } from './sim.js';

export class Bot {
  constructor(skill = 1, rnd = Math.random) {
    this.skill = skill; this.rnd = rnd;
    this.react = 0.06 + (1 - skill) * 0.22;
    this.miss = (1 - skill) * 0.45;
    this.heavyT = 0; this.wp = 0; this.cool = 0; this.prevThreat = new Set();
  }

  waypoint(sim) {
    const p = sim.player;
    const pts = PATH.map((q) => ({ x: q.x, z: q.z })).concat([{ x: ARENA.x, z: ARENA.z }]);
    if (this.wp >= pts.length) this.wp = pts.length - 1;
    while (this.wp < pts.length - 1 && (p.z < pts[this.wp].z + 1 || dist(p, pts[this.wp]) < 2.5)) this.wp++;
    if (this.wp > 0 && p.z > pts[this.wp - 1].z + 4) this.wp--;
    return pts[this.wp];
  }

  input(sim, dt) {
    const p = sim.player;
    const out = { mx: 0, mz: 0, sprint: false, light: false, heavy: false, dodge: false, heal: false, spell: false, lock: false, interact: false, camYaw: p.face };
    if (p.state === 'dead') { this.wp = 0; this.rested = false; return out; }
    this.cool -= dt;
    const move = (ang, k = 1) => { out.mx = Math.sin(ang) * k; out.mz = Math.cos(ang) * k; };
    // 目标：最近的已激活或附近敌人
    let tgt = null, bd = Infinity;
    for (const e of sim.enemies) {
      if (e.state === 'dead' || e.state === 'return') continue;
      if (e.kind === 'tiger' && !sim.gate) continue;
      const d = dist(p, e);
      const range = e.state === 'idle' ? 15 : 26;
      if (d < range && d < bd) { bd = d; tgt = e; }
    }
    // 威胁判断
    let threat = null;
    for (const e of sim.enemies) {
      if (e.state !== 'atk' || !e.atk || e.frozen > 0) continue;
      const a = e.atk;
      const left = e.aw - e.t;
      const gap = dist(p, e) - e.r - p.r;
      if (a.proj || a.aoe) continue;
      const reach = (a.range || 3) + (a.leap ? 5 : 0) + (a.id === 'rush' || a.id === 'lunge' || a.id === 'ram' ? 9 : 1.2);
      if (left < this.react + 0.12 && left > -0.05 && gap < reach && !e.hitDone) threat = e;
    }
    for (const pr of sim.projs) {
      const rel = Math.atan2(p.x - pr.x, p.z - pr.z);
      const d = Math.hypot(p.x - pr.x, p.z - pr.z);
      if (d < 4.5 && Math.abs(angDiff(pr.ang, rel)) < 0.5) threat = threat || pr;
    }
    for (const h of sim.hazards) if (Math.hypot(h.x - p.x, h.z - p.z) < h.r + 1 && h.t < 0.5 + this.react) threat = threat || h;
    if (threat && !this.prevThreat.has(threat) && p.st >= 10) {
      this.prevThreat.add(threat);
      if (this.rnd() > this.miss) {
        const away = Math.atan2(p.x - threat.x, p.z - threat.z);
        const side = away + (this.rnd() < 0.5 ? 1 : -1) * 0.9;
        move(side); out.dodge = true; return out;
      }
    }
    if (this.prevThreat.size > 50) this.prevThreat.clear();
    if (!tgt) {
      const sh = sim.nearShrine();
      // Rest at each new shrine (and once after respawning) to set the checkpoint and spend spirit.
      if (sh && sim.phase !== 'boss' && (sim.save.shrine !== sh.id || !this.rested) && p.state === 'idle') { this.rested = true; out.interact = true; return out; }
      if (p.lock) out.lock = true;
      if (p.hp < sim.maxHp * 0.55 && p.gourd > 1 && p.state === 'idle') { out.heal = true; return out; }
      const w = this.waypoint(sim);
      move(angTo(p, w)); out.sprint = p.st > 40;
      return out;
    }
    if (!p.lock && dist(p, tgt) < 20) { out.lock = true; out.camYaw = angTo(p, tgt); }
    else if (p.lock && p.lock !== tgt && dist(p, tgt) < dist(p, p.lock) - 3) { out.lock = true; }
    const gap = dist(p, tgt) - tgt.r - p.r;
    const ta = angTo(p, tgt);
    const vulnerable = tgt.state === 'stagger' || tgt.frozen > 0 || tgt.state === 'hurt' || tgt.state === 'alert' ||
      (tgt.state === 'atk' && tgt.atk && tgt.t > tgt.aw + tgt.atk.active) || (tgt.state === 'chase' && (tgt.atkCd > 0.25 || !tgt.def.boss)) || (tgt.state === 'atk' && tgt.def.flinch && tgt.t < tgt.aw * 0.5);
    const close = sim.alive.filter((e) => dist(p, e) < 7 && e.state !== 'idle').length;
    // 回血
    if (p.hp < sim.maxHp * (0.32 + this.skill * 0.12) && p.gourd > 0 && (gap > 5.5 || tgt.state === 'stagger' || tgt.frozen > 0.8) && p.state !== 'heal') {
      out.heal = true; move(ta + Math.PI, 0.8); return out;
    }
    if (p.hp < sim.maxHp * 0.35 && p.gourd > 0 && gap < 5.5) { move(ta + Math.PI); out.sprint = p.st > 20; return out; }
    // 定身术：对强敌
    if ((tgt.def.boss || tgt.kind === 'brute') && p.spellCd <= 0 && p.mana >= PLAYER.spell.cost && gap < 6 && tgt.state !== 'stagger' && tgt.state !== 'phase' && !(tgt.frozen > 0)) { out.spell = true; return out; }
    // 蓄力重击
    if (p.state === 'charge') {
      this.heavyT += dt;
      out.heavy = this.heavyT < 0.5 && gap < 3.5 && !threat;
      return out;
    }
    if (gap < 2.4) {
      if (vulnerable && p.focus >= 200 && (tgt.state === 'stagger' || tgt.frozen > 1.2)) { out.heavy = true; this.heavyT = 0; return out; }
      const greedy = this.skill < 0.5 ? 0 : 22;
      if ((vulnerable || this.rnd() < (1 - this.skill) * 0.08 || close > 1 && tgt.state === 'chase') && p.st > greedy) out.light = true;
      else move(ta + Math.PI / 2, 0.4);
      if (gap < 0.6) move(ta + Math.PI, 0.5);
      return out;
    }
    const waitOutside = tgt.state === 'atk' && tgt.t < tgt.aw && gap < 6 && !tgt.atk.proj && !tgt.atk.aoe;
    if (waitOutside) { move(ta + Math.PI / 2, 0.5); return out; }
    move(ta); out.sprint = gap > 8 && p.st > 50;
    return out;
  }
}

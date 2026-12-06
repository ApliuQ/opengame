// 企鹅冲冲冲：跳跃物理与平台生成（纯逻辑）。坐标 y 向下为正，向上跳 y 变小。
export const PW = 128;
export const PH = 30;
export const FIXED_DT = 1 / 60;

export class JumpWorld {
  constructor(t, W, startY, seed = 1) {
    this.t = t;
    this.W = W;
    this.seed = seed >>> 0 || 1;
    this.p = { x: W / 2, y: startY - 60, vx: 0, vy: -t.jumpVelocity, squash: 0, face: 1 };
    this.plats = [];
    this.seen = {};
    this.fish = [];
    this.events = [];
    this.topY = startY;
    this.startY = startY;
    this.maxH = 0;
    this.fishN = 0;
    this.rocket = 0;
    this.plats.push({ x: W / 2, y: startY, type: 'normal', vx: 0, broken: false });
    this.fill(startY - 2000);
  }
  rnd() {
    this.seed = (this.seed * 1664525 + 1013904223) >>> 0;
    return this.seed / 4294967296;
  }
  height() { return Math.max(0, Math.round((this.startY - this.p.y) / 10)); }
  fill(toY) {
    while (this.topY > toY) {
      const h = (this.startY - this.topY) / 10;
      const gap = this.t.platformGap + Math.min(h / 25, 95) + this.rnd() * 40;
      this.topY -= gap;
      const r = this.rnd();
      let type = 'normal';
      if (h > 150 && r < Math.min(0.12 + h / 8000, 0.3)) type = 'break';
      else if (h > 60 && r < 0.45) type = 'move';
      else if (r > 0.92) type = 'spring';
      // Introduce each special ice early so every run meets them: spring by ~45 m, moving by ~60 m, fragile by ~130 m.
      if (!this.seen.spring && h > 45) type = 'spring';
      else if (!this.seen.move && h > 60) type = 'move';
      else if (!this.seen.break && h > 130) type = 'break';
      this.seen[type] = true;
      const x = PW / 2 + 10 + this.rnd() * (this.W - PW - 20);
      this.plats.push({ x, y: this.topY, type, vx: type === 'move' ? (this.rnd() < 0.5 ? -1 : 1) * (110 + Math.min(h / 8, 140)) : 0, broken: false });
      // 易碎冰旁边一定再放一块安全平台，保证可达
      if (type === 'break') {
        const sx = (x + this.W / 2) % (this.W - PW) + PW / 2;
        this.plats.push({ x: sx, y: this.topY - 30, type: 'normal', vx: 0, broken: false });
      }
      if (this.rnd() < 0.3) this.fish.push({ x: 40 + this.rnd() * (this.W - 80), y: this.topY - 70 - this.rnd() * 40, got: false });
    }
  }
  // Fixed 60 Hz stepping so jump height does not depend on the display refresh rate.
  advance(dt, dir) {
    this.acc = Math.min(0.25, (this.acc || 0) + dt);
    while (this.acc >= FIXED_DT - 1e-9) { this.acc -= FIXED_DT; this.step(FIXED_DT, dir); }
  }
  step(dt, dir) {
    const p = this.p;
    const t = this.t;
    const target = dir * t.moveSpeed;
    p.vx += (target - p.vx) * Math.min(1, t.airControl * dt);
    if (Math.abs(dir) > 0.1) p.face = dir > 0 ? 1 : -1;
    const prevY = p.y;
    if (this.rocket > 0) { this.rocket -= dt; p.vy = -t.jumpVelocity * 1.6; }
    else p.vy += t.gravity * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    if (p.x < 0) p.x += this.W;
    if (p.x >= this.W) p.x -= this.W;
    p.squash = Math.max(0, p.squash - dt * 4);
    for (const pl of this.plats) {
      if (pl.type === 'move') { pl.x += pl.vx * dt; if (pl.x < PW / 2 || pl.x > this.W - PW / 2) { pl.vx = -pl.vx; pl.x = Math.max(PW / 2, Math.min(this.W - PW / 2, pl.x)); } }
      if (pl.broken) { pl.fall = (pl.fall || 0) + dt; continue; }
      if (p.vy > 0 && prevY + 40 <= pl.y && p.y + 40 >= pl.y && Math.abs(p.x - pl.x) < PW / 2 + 22) {
        if (pl.type === 'break') { pl.broken = true; this.events.push({ type: 'break', x: pl.x, y: pl.y }); continue; }
        p.y = pl.y - 40;
        p.vy = -t.jumpVelocity * (pl.type === 'spring' ? t.springBoost : 1);
        p.squash = 1;
        this.lastSafe = pl;
        this.events.push({ type: pl.type === 'spring' ? 'spring' : 'bounce', x: pl.x, y: pl.y });
      }
    }
    for (const f of this.fish) {
      if (!f.got && Math.abs(f.x - p.x) < 50 && Math.abs(f.y - p.y) < 56) { f.got = true; this.fishN++; this.events.push({ type: 'fish', x: f.x, y: f.y }); }
    }
    this.maxH = Math.max(this.maxH, this.height());
    this.fill(p.y - 2200);
    const cut = p.y + 2600;
    this.plats = this.plats.filter((pl) => pl.y < cut && (pl.fall || 0) < 1.5);
    this.fish = this.fish.filter((f) => f.y < cut && !f.got);
  }
}

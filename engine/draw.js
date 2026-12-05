// 绘图与动效工具：圆角矩形、描边文字、糖果按钮、缓动、粒子、飘字、震屏、随机数。
export const FONT = '"PingFang SC","Hiragino Sans GB","Microsoft YaHei","Noto Sans CJK SC","Source Han Sans SC",OGSans,sans-serif';

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const rand = (a, b) => a + Math.random() * (b - a);
export const randi = (a, b) => Math.floor(rand(a, b + 1));
export const pick = (arr, r = Math.random) => arr[Math.floor(r() * arr.length)];
export function shuffle(arr, r = Math.random) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const ease = {
  linear: (t) => t,
  outQuad: (t) => 1 - (1 - t) * (1 - t),
  outCubic: (t) => 1 - Math.pow(1 - t, 3),
  inOutSine: (t) => -(Math.cos(Math.PI * t) - 1) / 2,
  outBack: (t) => { const c1 = 1.70158; const c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); },
  outElastic: (t) => (t === 0 || t === 1 ? t : Math.pow(2, -10 * t) * Math.sin((t * 10 - 0.75) * ((2 * Math.PI) / 3)) + 1),
};

export function rr(ctx, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
export function fillRR(ctx, x, y, w, h, r, fill) {
  rr(ctx, x, y, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();
}

export function text(ctx, s, x, y, size = 32, color = '#fff', o = {}) {
  ctx.font = `${o.weight || 'bold'} ${size}px ${FONT}`;
  ctx.textAlign = o.align || 'center';
  ctx.textBaseline = o.baseline || 'middle';
  if (o.stroke) {
    ctx.lineJoin = 'round';
    ctx.lineWidth = o.strokeW || Math.max(4, size * 0.18);
    ctx.strokeStyle = o.stroke;
    ctx.strokeText(s, x, y);
  }
  ctx.fillStyle = color;
  ctx.fillText(s, x, y);
}

export function img(ctx, im, x, y, w, h, rot = 0, alpha = 1) {
  if (!im) return;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.translate(x, y);
  if (rot) ctx.rotate(rot);
  ctx.drawImage(im, -w / 2, -h / 2, w, h);
  ctx.restore();
}

// 糖果风按钮：带底部厚度、按下下沉、可选“广告”角标。
export class Button {
  constructor(o) {
    Object.assign(this, { x: 0, y: 0, w: 240, h: 88, r: 28, label: '', size: 34, color: '#ffb02e', shade: '', textColor: '#fff', visible: true, enabled: true, ad: false, icon: '', pressed: false, pulse: false }, o);
  }
  hit(px, py) {
    return this.visible && this.enabled && px >= this.x && px <= this.x + this.w && py >= this.y - 6 && py <= this.y + this.h + 8;
  }
  draw(ctx, t = 0) {
    if (!this.visible) return;
    const d = this.pressed ? 6 : 0;
    const s = this.pulse && !this.pressed ? 1 + Math.sin(t * 5) * 0.035 : 1;
    ctx.save();
    ctx.translate(this.x + this.w / 2, this.y + this.h / 2);
    ctx.scale(s, s);
    ctx.translate(-this.w / 2, -this.h / 2);
    ctx.globalAlpha *= this.enabled ? 1 : 0.5;
    fillRR(ctx, 0, 8, this.w, this.h, this.r, 'rgba(0,0,0,0.18)');
    fillRR(ctx, 0, 8, this.w, this.h - 2, this.r, this.shade || shadeColor(this.color, -0.28));
    fillRR(ctx, 0, d, this.w, this.h - 6, this.r, this.color);
    ctx.globalAlpha *= 0.35;
    fillRR(ctx, 10, d + 6, this.w - 20, (this.h - 6) * 0.38, this.r * 0.7, '#fff');
    ctx.globalAlpha /= 0.35;
    const label = (this.icon ? this.icon + ' ' : '') + this.label;
    text(ctx, label, this.w / 2, d + (this.h - 6) / 2 + 1, this.size, this.textColor, { stroke: 'rgba(0,0,0,0.22)', strokeW: 5 });
    if (this.ad) {
      fillRR(ctx, this.w - 58, d - 14, 66, 34, 17, '#ff4d6d');
      text(ctx, '▶ 广告', this.w - 25, d + 3, 18, '#fff');
    }
    ctx.restore();
  }
}

export function shadeColor(hex, k) {
  const n = parseInt(hex.slice(1), 16);
  let r = (n >> 16) & 255;
  let g = (n >> 8) & 255;
  let b = n & 255;
  const f = (c) => Math.round(k < 0 ? c * (1 + k) : c + (255 - c) * k);
  r = f(r); g = f(g); b = f(b);
  return `rgb(${r},${g},${b})`;
}

export class Tweens {
  constructor() { this.list = []; }
  add(obj, to, dur = 0.3, fn = ease.outCubic, delay = 0, done = null) {
    const tw = { obj, to, from: null, dur, fn, delay, t: 0, done };
    this.list.push(tw);
    return tw;
  }
  update(dt) {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const tw = this.list[i];
      if (tw.delay > 0) { tw.delay -= dt; continue; }
      if (!tw.from) { tw.from = {}; for (const k in tw.to) tw.from[k] = tw.obj[k]; }
      tw.t += dt;
      const k = Math.min(1, tw.t / tw.dur);
      const e = tw.fn(k);
      for (const p in tw.to) tw.obj[p] = tw.from[p] + (tw.to[p] - tw.from[p]) * e;
      if (k >= 1) { this.list.splice(i, 1); if (tw.done) tw.done(); }
    }
  }
  clear() { this.list.length = 0; }
}

export class Particles {
  constructor() { this.list = []; }
  burst(x, y, o = {}) {
    const n = o.count || 14;
    const colors = o.colors || ['#ffd166', '#ef476f', '#06d6a0', '#118ab2', '#ffffff'];
    for (let i = 0; i < n; i++) {
      const a = (o.angle !== undefined ? o.angle : 0) + (o.spread !== undefined ? (Math.random() - 0.5) * o.spread : Math.random() * Math.PI * 2);
      const sp = (o.speed || 420) * (0.35 + Math.random() * 0.75);
      this.list.push({
        x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: (o.life || 0.7) * (0.6 + Math.random() * 0.6), t: 0,
        size: (o.size || 10) * (0.6 + Math.random() * 0.8), color: colors[i % colors.length], g: o.gravity !== undefined ? o.gravity : 900,
        shape: o.shape || 'circle', rot: Math.random() * 6, vr: (Math.random() - 0.5) * 12, drag: o.drag || 0.9,
      });
    }
    if (this.list.length > 600) this.list.splice(0, this.list.length - 600);
  }
  update(dt) {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const p = this.list[i];
      p.t += dt;
      if (p.t >= p.life) { this.list.splice(i, 1); continue; }
      const dr = Math.pow(p.drag, dt * 10);
      p.vx *= dr; p.vy = p.vy * dr + p.g * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt;
    }
  }
  draw(ctx) {
    for (const p of this.list) {
      const k = 1 - p.t / p.life;
      ctx.globalAlpha = Math.min(1, k * 1.6);
      ctx.fillStyle = p.color;
      const s = p.size * (0.4 + 0.6 * k);
      if (p.shape === 'square') {
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.fillRect(-s / 2, -s / 2, s, s * 0.6); ctx.restore();
      } else if (p.shape === 'star') {
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); star(ctx, 0, 0, s, s * 0.45, 5); ctx.fill(); ctx.restore();
      } else {
        ctx.beginPath(); ctx.arc(p.x, p.y, s / 2, 0, Math.PI * 2); ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }
  clear() { this.list.length = 0; }
}

export function star(ctx, x, y, r1, r2, n) {
  ctx.beginPath();
  for (let i = 0; i < n * 2; i++) {
    const r = i % 2 ? r2 : r1;
    const a = (i / (n * 2)) * Math.PI * 2 - Math.PI / 2;
    ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
  }
  ctx.closePath();
}

export class Floats {
  constructor() { this.list = []; }
  add(x, y, s, color = '#fff', size = 40, life = 0.9) { this.list.push({ x, y, s, color, size, life, t: 0 }); }
  update(dt) {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const f = this.list[i];
      f.t += dt;
      f.y -= 90 * dt;
      if (f.t >= f.life) this.list.splice(i, 1);
    }
  }
  draw(ctx) {
    for (const f of this.list) {
      const k = f.t / f.life;
      const sc = k < 0.15 ? ease.outBack(k / 0.15) : 1;
      ctx.globalAlpha = k > 0.7 ? (1 - k) / 0.3 : 1;
      text(ctx, f.s, f.x, f.y, f.size * sc, f.color, { stroke: 'rgba(40,20,10,0.75)', strokeW: Math.max(5, f.size * 0.16) });
    }
    ctx.globalAlpha = 1;
  }
  clear() { this.list.length = 0; }
}

export function coverImage(ctx, im, W, H) {
  if (!im) return false;
  const s = Math.max(W / im.width, H / im.height);
  const w = im.width * s;
  const h = im.height * s;
  ctx.drawImage(im, (W - w) / 2, (H - h) / 2, w, h);
  return true;
}

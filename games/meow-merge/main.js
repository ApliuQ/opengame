// 喵厨合成：竖屏物理掉落合成。拖动/点击投放点心，相同点心碰撞后合成更高级的点心。
import { createGame } from '../../engine/app.js';
import { text, fillRR, rr, img, coverImage, clamp, ease } from '../../engine/draw.js';
import { World, DISHES, MAX_LEVEL , TRAY_DEPTH, mulberry32 } from './world.js';
import tuningFile from './tuning.json';

const tuning = {};
for (const v of tuningFile.values) tuning[v.id] = v.value;
const BASE_TUNING = Object.assign({}, tuning);
const PRESETS = tuningFile.presets || {};
const DIFFS = ['chill', 'classic', 'hard'];
const diffName = (app) => (PRESETS[app.data.diff || 'classic'] || {}).label || '经典';

const assets = { bg: 'assets/bg.jpg', cat: 'assets/cat.png' };
DISHES.forEach((_, i) => { assets['m' + String(i + 1).padStart(2, '0')] = 'assets/m' + String(i + 1).padStart(2, '0') + '.png'; });
const dishImg = (app, lv) => app.images['m' + String(lv + 1).padStart(2, '0')];

const SONG = {
  bpm: 104, base: 293.66, leadType: 'triangle', leadVol: 0.11,
  lead: [7, null, 9, 7, 4, null, 2, null, 4, 7, 9, null, 12, null, 9, null, 7, null, 4, 2, 0, null, 2, 4, 2, null, null, null, null, null, null, null],
  bass: [0, 7, 5, 7, 0, 4, 2, 7],
};

function drawDish(ctx, app, lv, x, y, r, rot = 0, scale = 1, alpha = 1) {
  const im = dishImg(app, lv);
  const s = r * 2.18 * scale;
  if (im) {
    const k = Math.min(s / im.width, s / im.height);
    img(ctx, im, x, y, im.width * k, im.height * k, rot, alpha);
  } else {
    ctx.globalAlpha = alpha;
    ctx.beginPath(); ctx.arc(x, y, r * scale, 0, Math.PI * 2); ctx.fillStyle = DISHES[lv].color; ctx.fill();
    ctx.globalAlpha = 1;
  }
}

const title = {
  enter(app) {
    app.phase = 'menu';
    app.result = null;
    const H = app.H;
    this.buttons = [
      app.button({ x: 160, y: H * 0.70, w: 400, h: 110, label: '开始烹饪', size: 44, color: '#ff8c42', primary: true, pulse: true, onTap: () => app.go('play') }),
      app.button({ x: 160, y: H * 0.70 + 140, w: 190, h: 84, label: app.audio.isMuted() ? '声音:关' : '声音:开', size: 28, color: '#5bc0be', onTap: () => { app.audio.setMuted(!app.audio.isMuted()); this.buttons[1].label = app.audio.isMuted() ? '声音:关' : '声音:开'; } }),
      app.button({ x: 370, y: H * 0.70 + 140, w: 190, h: 84, label: '分享', size: 28, color: '#9b5de5', onTap: () => app.platform.share() }),
      app.button({ x: 160, y: H * 0.70 + 244, w: 400, h: 76, label: '难度：' + diffName(app), size: 28, color: '#ef476f', onTap: () => { const i = DIFFS.indexOf(app.data.diff || 'classic'); app.data.diff = DIFFS[(i + 1) % DIFFS.length]; app.persist(); this.buttons[3].label = '难度：' + diffName(app); } }),
    ];
    app.audio.playMusic(SONG);
  },
  update() {},
  draw(ctx, app) {
    const W = app.W;
    const H = app.H;
    if (!coverImage(ctx, app.images.bg, W, H)) { ctx.fillStyle = '#ffe8cc'; ctx.fillRect(0, 0, W, H); }
    ctx.fillStyle = 'rgba(255,240,220,0.35)';
    ctx.fillRect(0, 0, W, H);
    const t = app.time;
    const ty = H * 0.17;
    text(ctx, '喵厨合成', W / 2, ty, 110, '#fff', { stroke: '#b5441b', strokeW: 22 });
    text(ctx, '合出满汉全席！', W / 2, ty + 100, 40, '#7a2e0e', { stroke: '#fff', strokeW: 10 });
    const cat = app.images.cat;
    if (cat) {
      const ch = 360;
      const cw = cat.width * ch / cat.height;
      img(ctx, cat, W / 2, H * 0.43 + Math.sin(t * 2.4) * 10, cw, ch, Math.sin(t * 1.7) * 0.04);
    }
    // 图鉴：已解锁的点心亮起
    const best = app.data.maxLevel || 0;
    fillRR(ctx, 40, H * 0.58, W - 80, 104, 30, 'rgba(255,255,255,0.78)');
    for (let i = 0; i <= MAX_LEVEL; i++) {
      const x = 40 + 30 + i * ((W - 140) / MAX_LEVEL);
      const y = H * 0.58 + 52;
      drawDish(ctx, app, i, x, y, 24, 0, 1, i <= best ? 1 : 0.18);
    }
    text(ctx, `最高分 ${app.data.best || 0}　图鉴 ${best + 1}/${DISHES.length}`, W / 2, H * 0.58 - 26, 30, '#7a2e0e', { stroke: '#fff', strokeW: 8 });
    { const y0 = Math.min(H * 0.7, H - 340); this.buttons[0].y = y0; this.buttons[1].y = this.buttons[2].y = y0 + 140; this.buttons[3].y = y0 + 244; }
    app.drawButtons(ctx);
  },
};

const play = {
  enter(app, params = {}) {
    this.app = app;
    app.phase = 'playing';
    this.diff = DIFFS.includes(app.data.diff) ? app.data.diff : 'classic';
    Object.assign(app.tuning, BASE_TUNING, (PRESETS[this.diff] || {}).values || {});
    this.seed = params.seed !== undefined ? params.seed >>> 0 : (Math.random() * 2 ** 32) >>> 0;
    this.rng = mulberry32(this.seed);
    this.queued = 0;
    app.result = null;
    app.toasts.length = 0;
    this.top = app.safeTop;
    this.dangerY = this.top + 250;
    this.floor = Math.min(app.H - app.safeBottom - 150, this.dangerY + TRAY_DEPTH[this.diff]);
    this.world = new World({ left: 40, right: 680, floor: this.floor, gravity: app.tuning.gravity, bounce: app.tuning.bounce });
    this.score = 0;
    this.combo = 0;
    this.comboT = 0;
    this.dropCount = 0;
    this.cur = this.roll();
    this.next = this.roll();
    this.dropX = app.W / 2;
    this.cool = 0;
    this.dragging = false;
    this.overT = 0;
    this.revived = false;
    this.runMax = 0;
    this.tools = { hammer: 1, swap: 1, shake: 1 };
    this.hammerMode = false;
    this.banner = null;
    this.keys = {};
    this.setState('play');
    app.platform.recordStart();
    app.audio.playMusic(SONG);
  },
  onResize(app) {
    const floor = Math.min(app.H - app.safeBottom - 150, this.dangerY + TRAY_DEPTH[this.diff]);
    const dy = floor - this.floor;
    if (dy) {
      for (const body of this.world.bodies) body.y += dy;
      this.floor = this.world.floor = floor;
    }
    this.setState(this.state);
  },
  roll() {
    if (this.dropCount < 3) return this.dropCount % 2;
    const m = Math.round(clamp(this.app.tuning.spawnMaxLevel, 1, 6));
    const w = [30, 26, 20, 14, 10, 6].slice(0, m);
    let r = this.rng() * w.reduce((a, b) => a + b, 0);
    for (let i = 0; i < w.length; i++) { r -= w[i]; if (r <= 0) return i; }
    return 0;
  },
  get dropY() { return this.dangerY - DISHES[this.cur].r - 8; },
  setState(s) {
    const app = this.app;
    this.state = s;
    const W = app.W;
    const H = app.H;
    const B = (o) => app.button(o);
    if (s === 'play') {
      const y = this.floor + 28;
      const tool = (key, x, label, color) => B({ x, y, w: 196, h: 96, size: 30, color, label: `${label} ${this.tools[key] || ''}`, ad: this.tools[key] <= 0, onTap: () => this.useTool(key) });
      this.buttons = [
        B({ x: 24, y: this.top - 4, w: 84, h: 76, r: 24, label: 'Ⅱ', size: 34, color: '#8d6e63', onTap: () => this.setState('pause') }),
        tool('hammer', 36, '锤子', '#ef476f'),
        tool('swap', 262, '换一个', '#118ab2'),
        tool('shake', 488, '摇一摇', '#06a77d'),
      ];
    } else if (s === 'pause') {
      this.buttons = [
        B({ x: 180, y: H * 0.42, w: 360, h: 100, label: '继续', size: 40, color: '#ff8c42', primary: true, onTap: () => this.setState('play') }),
        B({ x: 180, y: H * 0.42 + 130, w: 360, h: 90, label: '重新开始', size: 34, color: '#118ab2', onTap: () => app.go('play') }),
        B({ x: 180, y: H * 0.42 + 250, w: 360, h: 90, label: '返回首页', size: 34, color: '#8d6e63', onTap: () => app.go('title') }),
        B({ x: 180, y: H * 0.42 + 360, w: 170, h: 76, label: app.audio.isMuted() ? '声音:关' : '声音:开', size: 26, color: '#5bc0be', onTap: () => { app.audio.setMuted(!app.audio.isMuted()); this.setState('pause'); } }),
        B({ x: 370, y: H * 0.42 + 360, w: 170, h: 76, label: app.platform.load('vibrate', true) ? '震动:开' : '震动:关', size: 26, color: '#9b5de5', onTap: () => { app.platform.save('vibrate', !app.platform.load('vibrate', true)); this.setState('pause'); } }),
      ];
    } else if (s === 'revive') {
      this.buttons = [
        B({ x: 130, y: H * 0.5, w: 460, h: 110, label: '复活并清理上层', size: 36, color: '#ff4d6d', ad: true, primary: true, pulse: true, onTap: () => app.rewarded('revive').then((ok) => (ok ? this.revive() : this.finish())) }),
        B({ x: 210, y: H * 0.5 + 150, w: 300, h: 84, label: '放弃', size: 32, color: '#9e9e9e', onTap: () => this.finish() }),
      ];
    } else if (s === 'over') {
      const list = [
        B({ x: 160, y: H * 0.56, w: 400, h: 108, label: '再来一局', size: 42, color: '#ff8c42', primary: true, pulse: true, onTap: () => app.go('play') }),
        B({ x: 160, y: H * 0.56 + 136, w: 190, h: 86, label: '炫耀一下', size: 28, color: '#9b5de5', onTap: () => app.platform.share({ title: `我在喵厨合成拿了 ${this.score} 分，你能超过我吗？` }) }),
        B({ x: 370, y: H * 0.56 + 136, w: 190, h: 86, label: '首页', size: 28, color: '#8d6e63', onTap: () => app.go('title') }),
      ];
      if (app.platform.canRecord()) list.push(B({ x: 160, y: H * 0.56 + 246, w: 400, h: 86, label: '发布录屏到抖音', size: 30, color: '#fe2c55', onTap: () => app.platform.shareRecord() }));
      this.buttons = list;
    }
  },
  useTool(key) {
    const app = this.app;
    if (this.tools[key] <= 0) {
      app.rewarded('tool_' + key).then((ok) => { if (ok) { this.tools[key] += 2; app.toast('获得 2 次道具'); this.setState('play'); } });
      return;
    }
    if (key === 'hammer') {
      this.hammerMode = !this.hammerMode;
      if (this.hammerMode) app.toast('点一下要敲掉的点心');
      return;
    }
    this.tools[key]--;
    if (key === 'swap') {
      const old = this.cur;
      for (let i = 0; i < 6 && this.cur === old; i++) this.cur = Math.floor(this.rng() * 4);
      app.audio.sfx.whoosh();
    } else if (key === 'shake') {
      for (const b of this.world.bodies) { b.vy -= 700 + this.rng() * 500; b.vx += (this.rng() - 0.5) * 900; }
      app.shake(18);
      app.audio.sfx.whoosh();
      app.platform.vibrate(true);
    }
    this.setState('play');
  },
  drop() {
    if (this.state !== 'play') return false;
    if (this.cool > 0) { this.queued = Math.min(2, this.queued + 1); return false; }
    const r = DISHES[this.cur].r;
    const x = clamp(this.dropX, 40 + r, 680 - r);
    this.world.add(this.cur, x, this.dropY, 260);
    this.dropCount++;
    this.cur = this.next;
    this.next = this.roll();
    this.cool = this.app.tuning.dropCooldown;
    this.app.audio.sfx.drop();
    return true;
  },
  revive() {
    const app = this.app;
    this.revived = true;
    for (const b of this.world.bodies.slice()) {
      if (b.y - b.r < this.dangerY + 240) {
        app.particles.burst(b.x, b.y, { count: 10, colors: [DISHES[b.level].color, '#fff'] });
        this.world.remove(b);
      }
    }
    this.overT = 0;
    app.audio.sfx.levelup();
    app.phase = 'playing';
    this.setState('play');
  },
  finish() {
    const app = this.app;
    this.overT = 0;
    app.phase = 'over';
    app.result = 'lose';
    this.isNewBest = this.score > (app.data.best || 0);
    app.data.best = Math.max(app.data.best || 0, this.score);
    app.data.games = (app.data.games || 0) + 1;
    app.persist();
    app.audio.sfx.lose();
    app.platform.recordStop();
    if (app.data.games % 2 === 0) app.platform.showInterstitial();
    this.setState('over');
  },
  onHide() { if (this.state === 'play') this.setState('pause'); },
  key(e) {
    if (this.state === 'pause' && e.type === 'down' && (e.key === 'p' || e.key === 'Escape')) { this.setState('play'); return true; }
    if (this.state !== 'play') { this.keys = {}; return false; }
    if (e.type === 'down') this.keys[e.key] = true;
    if (e.type === 'up') this.keys[e.key] = false;
    if (e.type === 'down' && !e.repeat && (e.key === ' ' || e.key === 'ArrowDown' || e.key === 'Enter')) { this.drop(); return true; }
    if (e.type === 'down' && (e.key === 'p' || e.key === 'Escape')) { this.setState('pause'); return true; }
    return true;
  },
  pointer(e) {
    if (this.state !== 'play') return;
    if (e.type === 'down') {
      if (e.y < this.top + 90 || e.y > this.floor + 20) return;
      if (this.hammerMode) {
        const hit = this.world.bodies.find((b) => (b.x - e.x) ** 2 + (b.y - e.y) ** 2 < b.r * b.r * 1.2);
        if (hit) {
          this.tools.hammer--;
          this.hammerMode = false;
          this.app.particles.burst(hit.x, hit.y, { count: 22, colors: [DISHES[hit.level].color, '#fff', '#ffd166'], shape: 'star' });
          this.world.remove(hit);
          this.app.audio.sfx.hit();
          this.app.shake(14);
          this.setState('play');
        }
        return;
      }
      this.dragging = true;
      this.dropX = e.x;
    } else if (e.type === 'move' && this.dragging) {
      this.dropX = e.x;
    } else if (e.type === 'up' && this.dragging) {
      this.dragging = false;
      this.dropX = e.x;
      this.drop();
    }
  },
  update(dt, app) {
    if (this.banner) { this.banner.t += dt; if (this.banner.t > 2.2) this.banner = null; }
    if (this.state !== 'play') return;
    this.cool -= dt;
    if (this.cool <= 0 && this.queued > 0) { this.queued--; this.drop(); }
    this.comboT -= dt;
    if (this.comboT <= 0) this.combo = 0;
    if (this.keys.ArrowLeft || this.keys.a) this.dropX -= 760 * dt;
    if (this.keys.ArrowRight || this.keys.d) this.dropX += 760 * dt;
    this.dropX = clamp(this.dropX, 40, 680);
    const w = this.world;
    w.gravity = app.tuning.gravity;
    w.bounce = app.tuning.bounce;
    w.step(dt);
    for (const ev of w.events.splice(0)) {
      this.combo = this.comboT > 0 ? this.combo + 1 : 1;
      this.comboT = 1.1;
      const gain = Math.round(ev.score * (1 + (this.combo - 1) * 0.25));
      this.score += gain;
      const lv = ev.level;
      app.floats.add(ev.x, ev.y - 30, '+' + gain, '#fff3b0', 36 + lv * 2);
      if (this.combo >= 2) app.floats.add(ev.x, ev.y - 90, '连击 x' + this.combo, '#ff6b9a', 40);
      app.particles.burst(ev.x, ev.y, { count: 12 + lv * 3, colors: [DISHES[lv].color, '#ffffff', '#ffd166'], speed: 360 + lv * 40, shape: lv > 5 ? 'star' : 'circle' });
      app.audio.sfx.merge(lv);
      if (lv >= 5) { app.shake(6 + lv * 2); app.platform.vibrate(lv >= 8); }
      if (ev.body) app.tweens.add(ev.body, { scale: 1 }, 0.38, ease.outBack);
      if (ev.type === 'mega') this.banner = { text: '满汉全席大团圆！', t: 0 };
      this.runMax = Math.max(this.runMax, lv);
      if (lv > (app.data.maxLevel || 0)) {
        app.data.maxLevel = lv;
        app.persist();
        this.banner = { text: '解锁新点心：' + DISHES[lv].name, t: 0 };
        app.audio.sfx.levelup();
      }
    }
    let over = false;
    for (const b of w.bodies) if (b.age > 1.2 && b.y - b.r < this.dangerY) over = true;
    this.overT = over ? this.overT + dt : Math.max(0, this.overT - dt * 2);
    if (this.overT > app.tuning.dangerSeconds) {
      app.audio.sfx.error();
      if (!this.revived) { app.phase = 'over'; this.setState('revive'); } else this.finish();
    }
    app.entities = w.bodies.length;
  },
  draw(ctx, app) {
    const W = app.W;
    const H = app.H;
    const t = app.time;
    if (!coverImage(ctx, app.images.bg, W, H)) { ctx.fillStyle = '#ffe8cc'; ctx.fillRect(0, 0, W, H); }
    ctx.fillStyle = 'rgba(255,236,210,0.25)';
    ctx.fillRect(0, 0, W, H);
    // 托盘
    fillRR(ctx, 28, this.dangerY - 34, W - 56, this.floor - this.dangerY + 50, 34, 'rgba(255,250,240,0.42)');
    fillRR(ctx, 22, this.floor, W - 44, 22, 11, '#a0612d');
    // 警戒线
    const warn = clamp(this.overT / app.tuning.dangerSeconds, 0, 1);
    ctx.save();
    ctx.setLineDash([18, 14]);
    ctx.lineWidth = 5;
    ctx.strokeStyle = warn > 0 ? `rgba(255,40,60,${0.5 + 0.5 * Math.abs(Math.sin(t * 10))})` : 'rgba(220,80,60,0.45)';
    ctx.beginPath(); ctx.moveTo(40, this.dangerY); ctx.lineTo(680, this.dangerY); ctx.stroke();
    ctx.restore();
    // 瞄准线与待投放点心
    if (this.state === 'play') {
      const r = DISHES[this.cur].r;
      const x = clamp(this.dropX, 40 + r, 680 - r);
      ctx.save();
      ctx.setLineDash([10, 12]);
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(255,255,255,0.8)';
      ctx.beginPath(); ctx.moveTo(x, this.dropY + r); ctx.lineTo(x, this.floor); ctx.stroke();
      ctx.restore();
      drawDish(ctx, app, this.cur, x, this.dropY + Math.sin(t * 4) * 3, r, 0, 1, this.cool > 0 ? 0.45 : 1);
    }
    for (const b of this.world.bodies) drawDish(ctx, app, b.level, b.x, b.y, b.r, b.angle, b.scale);
    app.particles.draw(ctx);
    app.floats.draw(ctx);
    // HUD
    text(ctx, String(this.score), W / 2, this.top + 34, 64, '#fff', { stroke: '#b5441b', strokeW: 14 });
    text(ctx, '最高 ' + Math.max(app.data.best || 0, this.score), W / 2, this.top + 92, 26, '#7a2e0e', { stroke: '#fff', strokeW: 7 });
    const cat = app.images.cat;
    if (cat) img(ctx, cat, 92, this.top + 170 + Math.sin(t * 3) * 4, cat.width * 120 / cat.height, 120);
    fillRR(ctx, W - 170, this.top + 112, 140, 112, 26, 'rgba(255,255,255,0.8)');
    text(ctx, '下一个', W - 100, this.top + 136, 22, '#7a2e0e');
    drawDish(ctx, app, this.next, W - 100, this.top + 184, Math.min(30, DISHES[this.next].r));
    if (this.hammerMode) text(ctx, '锤子模式：点击要敲掉的点心', W / 2, this.dangerY + 60, 30, '#ef476f', { stroke: '#fff', strokeW: 8 });
    if (this.banner) {
      const k = this.banner.t;
      const s = k < 0.3 ? ease.outBack(k / 0.3) : 1;
      ctx.globalAlpha = k > 1.8 ? (2.2 - k) / 0.4 : 1;
      ctx.save(); ctx.translate(W / 2, H * 0.36); ctx.scale(s, s);
      fillRR(ctx, -300, -56, 600, 112, 40, 'rgba(255,140,66,0.95)');
      text(ctx, this.banner.text, 0, 0, 40, '#fff', { stroke: '#a23b0e', strokeW: 8 });
      ctx.restore();
      ctx.globalAlpha = 1;
    }
    if (this.state === 'play') { app.drawButtons(ctx); return; }
    ctx.fillStyle = 'rgba(30,14,6,0.62)';
    ctx.fillRect(0, 0, W, H);
    if (this.state === 'pause') {
      fillRR(ctx, 120, H * 0.27, 480, H * 0.5, 40, 'rgba(255,247,236,0.96)');
      text(ctx, '暂停中', W / 2, H * 0.33, 54, '#b5441b');
    } else if (this.state === 'revive') {
      fillRR(ctx, 90, H * 0.28, 540, H * 0.42, 40, 'rgba(255,247,236,0.96)');
      text(ctx, '点心要溢出来啦！', W / 2, H * 0.34, 46, '#b5441b');
      text(ctx, '看一段广告，清理上层点心继续', W / 2, H * 0.34 + 70, 28, '#7a2e0e', { weight: 'normal' });
      text(ctx, '当前得分 ' + this.score, W / 2, H * 0.34 + 130, 34, '#ff8c42');
    } else if (this.state === 'over') {
      fillRR(ctx, 90, H * 0.2, 540, H * 0.62, 40, 'rgba(255,247,236,0.97)');
      text(ctx, this.isNewBest ? '新纪录！' : '本局结束', W / 2, H * 0.26, 56, this.isNewBest ? '#ff4d6d' : '#b5441b');
      text(ctx, String(this.score), W / 2, H * 0.26 + 100, 96, '#ff8c42', { stroke: '#fff', strokeW: 10 });
      text(ctx, '最高分 ' + (app.data.best || 0), W / 2, H * 0.26 + 180, 30, '#7a2e0e', { weight: 'normal' });
      drawDish(ctx, app, this.runMax, W / 2 - 150, H * 0.26 + 250, 36);
      text(ctx, '本局最高：' + DISHES[this.runMax].name, W / 2 + 30, H * 0.26 + 250, 30, '#7a2e0e');
    }
    app.drawButtons(ctx);
  },
};

const game = createGame({
  id: 'meow-merge',
  title: '喵厨合成',
  shareTitle: '喵厨合成：两个一样的点心一碰就升级，你能合出满汉全席吗？',
  accent: '#ff8c42',
  loadingBg: '#3b1d0e',
  fadeColor: '#3b1d0e',
  assets,
  tuning,
  ads: { wechat: { rewarded: '', interstitial: '' }, douyin: { rewarded: '', interstitial: '' } },
  defaultData: { best: 0, maxLevel: 0, games: 0 },
  scenes: { title, play },
  start: 'title',
  hook: {
    state(app) {
      const p = play;
      const inPlay = app.sceneName === 'play';
      return {
        x: inPlay ? p.dropX : 360, y: inPlay ? p.dropY : 0,
        score: inPlay ? p.score : 0, best: app.data.best || 0,
        bodies: inPlay ? p.world.bodies.length : 0, runMax: inPlay ? p.runMax : 0,
        cur: inPlay ? p.cur : null, next: inPlay ? p.next : null, state: inPlay ? p.state : app.sceneName,
        tools: inPlay ? Object.assign({}, p.tools) : null, seed: inPlay ? p.seed : null, diff: inPlay ? p.diff : app.data.diff || 'classic', queued: inPlay ? p.queued : 0, drops: inPlay ? p.dropCount : 0,
      };
    },
    action(a, app) {
      if (a.type === 'start') { if (a.diff) app.data.diff = a.diff; app.go('play', { seed: a.seed }); return { ok: true }; }
      if (app.sceneName !== 'play') return { ok: false, error: 'not playing' };
      const p = play;
      if (a.type === 'drop') { if (a.x !== undefined) p.dropX = a.x; p.cool = 0; return { ok: p.drop() }; }
      if (a.type === 'spawn') { p.world.add(a.level || 0, a.x || 360, a.y || p.dangerY + 80); return { ok: true }; }
      if (a.type === 'tool') { p.useTool(a.name); return { ok: true }; }
      if (a.type === 'pause') { p.setState('pause'); return { ok: true }; }
      if (a.type === 'resume') { p.setState('play'); return { ok: true }; }
      if (a.type === 'gameover') { p.finish(); return { ok: true }; }
      return { ok: false, error: 'unknown action' };
    },
    selfTests(app) {
      const w = new World({ floor: 1000 });
      w.add(0, 300, 970);
      w.add(0, 340, 970);
      for (let i = 0; i < 10; i++) w.step(1 / 60);
      const merged = w.bodies.length === 1 && w.bodies[0].level === 1;
      const imgs = DISHES.every((_, i) => !!dishImg(app, i));
      return [
        { name: 'sameLevelMerge', ok: merged, detail: JSON.stringify(w.bodies.map((b) => b.level)) },
        { name: 'dishImagesLoaded', ok: imgs },
      ];
    },
  },
});
game.start();

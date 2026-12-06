// 企鹅冲冲冲：竖屏无尽跳跃。按住屏幕左/右半边控制方向，踩冰块一路向上，收集小鱼干。
import { createGame } from '../../engine/app.js';
import { text, fillRR, img, coverImage, clamp, lerp } from '../../engine/draw.js';
import { JumpWorld, PW, PH } from './world.js';
import tuningFile from './tuning.json';

const tuning = {};
for (const v of tuningFile.values) tuning[v.id] = v.value;
const assets = { bg: 'assets/bg.jpg', penguin: 'assets/penguin.png' };
const SONG = {
  bpm: 120, base: 329.63, leadType: 'triangle', leadVol: 0.09,
  lead: [0, 4, 7, 12, null, 7, 4, null, 2, 5, 9, 14, null, 9, 5, null, 4, 7, 11, 16, null, 11, 7, null, 12, null, 7, null, 0, null, null, null],
  bass: [0, 0, 5, 5, 7, 7, 0, 0],
};
const PLAT_COLORS = { normal: ['#e8f7ff', '#9ad0ec'], move: ['#bde0fe', '#4895ef'], break: ['#e9d8c4', '#a0785a'], spring: ['#e8f7ff', '#9ad0ec'] };

function drawFish(ctx, x, y, t) {
  ctx.save();
  ctx.translate(x, y + Math.sin(t * 4 + x) * 5);
  ctx.fillStyle = '#ff9f1c';
  ctx.beginPath(); ctx.ellipse(0, 0, 24, 13, 0, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.moveTo(18, 0); ctx.lineTo(36, -13); ctx.lineTo(36, 13); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(-11, -3, 5, 0, 7); ctx.fill();
  ctx.fillStyle = '#222'; ctx.beginPath(); ctx.arc(-12, -3, 2.5, 0, 7); ctx.fill();
  ctx.restore();
}

function drawPlat(ctx, pl, sy, t) {
  const [c1, c2] = PLAT_COLORS[pl.type];
  const y = sy + (pl.fall ? pl.fall * pl.fall * 900 : 0);
  ctx.globalAlpha = pl.fall ? Math.max(0, 1 - pl.fall / 1.2) : 1;
  fillRR(ctx, pl.x - PW / 2, y + 8, PW, PH, 15, c2);
  fillRR(ctx, pl.x - PW / 2, y, PW, PH - 4, 15, c1);
  fillRR(ctx, pl.x - PW / 2 + 12, y + 5, PW * 0.4, 7, 4, 'rgba(255,255,255,0.8)');
  if (pl.type === 'break') {
    ctx.strokeStyle = '#7a5236'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(pl.x - 20, y + 2); ctx.lineTo(pl.x - 5, y + 14); ctx.lineTo(pl.x + 8, y + 6); ctx.lineTo(pl.x + 22, y + 22); ctx.stroke();
  }
  if (pl.type === 'spring') {
    ctx.fillStyle = '#e63946';
    fillRR(ctx, pl.x - 22, y - 22 + Math.sin(t * 12) * 2, 44, 18, 6, '#e63946');
    ctx.strokeStyle = '#adb5bd'; ctx.lineWidth = 4;
    ctx.beginPath(); for (let i = 0; i < 4; i++) { ctx.moveTo(pl.x - 12, y - 4 - i * 4); ctx.lineTo(pl.x + 12, y - 6 - i * 4); } ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

function sky(ctx, app, h) {
  const W = app.W;
  const H = app.H;
  if (!coverImage(ctx, app.images.bg, W, H)) { ctx.fillStyle = '#16233f'; ctx.fillRect(0, 0, W, H); }
  const k = clamp(h / 3000, 0, 0.7);
  ctx.fillStyle = `rgba(8,10,40,${k})`;
  ctx.fillRect(0, 0, W, H);
}

const title = {
  enter(app) {
    app.phase = 'menu';
    app.result = null;
    const H = app.H;
    this.buttons = [
      app.button({ x: 160, y: H * 0.7, w: 400, h: 110, label: '开始跳跃', size: 44, color: '#3a86ff', primary: true, pulse: true, onTap: () => app.go('play') }),
      app.button({ x: 160, y: H * 0.7 + 138, w: 400, h: 84, label: '火箭开局', size: 30, color: '#ff006e', ad: true, onTap: () => app.rewarded('rocket_start').then((ok) => ok && app.go('play', { rocket: true })) }),
    ];
    app.audio.playMusic(SONG);
  },
  update() {},
  draw(ctx, app) {
    const W = app.W;
    const H = app.H;
    const t = app.time;
    sky(ctx, app, 0);
    text(ctx, '企鹅冲冲冲', W / 2, H * 0.16, 100, '#fff', { stroke: '#1d4e89', strokeW: 22 });
    text(ctx, '一路跳上极光！', W / 2, H * 0.16 + 92, 38, '#fff', { stroke: '#1d4e89', strokeW: 10 });
    const by = H * 0.52;
    drawPlat(ctx, { x: W / 2, type: 'normal' }, by, t);
    const jy = by - 90 - Math.abs(Math.sin(t * 3)) * 160;
    const p = app.images.penguin;
    if (p) img(ctx, p, W / 2, jy, (p.width * 160) / p.height, 160);
    drawFish(ctx, W / 2 - 200, H * 0.4, t);
    drawFish(ctx, W / 2 + 200, H * 0.33, t);
    text(ctx, `最高 ${app.data.best || 0} 米　小鱼干 ${app.data.fish || 0}`, W / 2, H * 0.62, 32, '#fff', { stroke: '#000', strokeW: 7 });
    const y0 = Math.min(H * 0.7, H - app.safeBottom - 250);
    this.buttons[0].y = y0;
    this.buttons[1].y = y0 + 138;
    app.drawButtons(ctx);
  },
};

const play = {
  enter(app, params = {}) {
    this.app = app;
    app.phase = 'playing';
    app.result = null;
    this.w = new JumpWorld(app.tuning, app.W, app.H - 260, (Math.random() * 1e9) | 0);
    if (params.rocket) this.w.rocket = 3;
    this.camY = 0;
    this.dir = 0;
    this.keys = {};
    this.hold = null;
    this.revived = false;
    this.playT = 0;
    this.setState('play');
    app.platform.recordStart();
    app.audio.playMusic(SONG);
  },
  setState(s) {
    const app = this.app;
    this.state = s;
    const H = app.H;
    const B = (o) => app.button(o);
    this.hold = null;
    if (s === 'play') this.buttons = [B({ x: 24, y: app.safeTop - 4, w: 84, h: 76, r: 24, label: 'Ⅱ', size: 34, color: '#3a86ff', onTap: () => this.setState('pause') })];
    else if (s === 'pause') {
      const py = this.pauseTop();
      this.buttons = [
        B({ x: 180, y: py + 150, w: 360, h: 100, label: '继续', size: 40, color: '#3a86ff', primary: true, onTap: () => this.setState('play') }),
        B({ x: 180, y: py + 270, w: 360, h: 90, label: '重新开始', size: 34, color: '#8338ec', onTap: () => app.go('play') }),
        B({ x: 180, y: py + 380, w: 360, h: 90, label: '返回首页', size: 34, color: '#6c757d', onTap: () => app.go('title') }),
        B({ x: 180, y: py + 490, w: 360, h: 76, label: app.audio.isMuted() ? '声音：关' : '声音：开', size: 28, color: '#2a9d8f', onTap: () => { app.audio.setMuted(!app.audio.isMuted()); this.setState('pause'); } }),
      ];
    } else if (s === 'revive') {
      this.buttons = [
        B({ x: 130, y: H * 0.52, w: 460, h: 110, label: '火箭复活', size: 40, color: '#ff006e', ad: true, primary: true, pulse: true, onTap: () => app.rewarded('revive').then((ok) => (ok ? this.revive() : this.finish())) }),
        B({ x: 210, y: H * 0.52 + 150, w: 300, h: 84, label: '放弃', size: 32, color: '#9e9e9e', onTap: () => this.finish() }),
      ];
    } else if (s === 'over') {
      this.buttons = [
        B({ x: 160, y: H * 0.6, w: 400, h: 108, label: '再跳一次', size: 42, color: '#3a86ff', primary: true, pulse: true, onTap: () => app.go('play') }),
        B({ x: 160, y: H * 0.6 + 136, w: 190, h: 86, label: '炫耀高度', size: 28, color: '#8338ec', onTap: () => app.platform.share({ title: `我的小企鹅跳到了 ${this.w.maxH} 米，你能跳多高？` }) }),
        B({ x: 370, y: H * 0.6 + 136, w: 190, h: 86, label: '首页', size: 28, color: '#6c757d', onTap: () => app.go('title') }),
      ];
      if (app.platform.canRecord()) this.buttons.push(B({ x: 160, y: H * 0.6 + 246, w: 400, h: 84, label: '发布录屏到抖音', size: 30, color: '#fe2c55', onTap: () => app.platform.shareRecord() }));
    }
  },
  revive() {
    this.revived = true;
    const p = this.w.p;
    p.y = this.camY + this.app.H * 0.7;
    p.vy = 0;
    this.w.rocket = 2.2;
    this.app.audio.sfx.levelup();
    this.app.phase = 'playing';
    this.setState('play');
  },
  finish() {
    const app = this.app;
    app.phase = 'over';
    app.result = 'lose';
    this.isNewBest = this.w.maxH > (app.data.best || 0);
    app.data.best = Math.max(app.data.best || 0, this.w.maxH);
    app.data.fish = (app.data.fish || 0) + this.w.fishN;
    app.data.games = (app.data.games || 0) + 1;
    app.persist();
    app.audio.sfx.lose();
    app.platform.recordStop();
    if (app.data.games % 2 === 0) app.platform.showInterstitial();
    this.setState('over');
  },
  // The pause card is laid out from its own top edge so every button stays inside it at any logical height.
  pauseTop() { return Math.max(this.app.safeTop + 100, Math.round(this.app.H / 2 - 320)); },
  onResize() { if (this.state === 'pause' || this.state === 'revive' || this.state === 'over') this.setState(this.state); },
  onHide() { this.keys = {}; this.hold = null; if (this.state === 'play') this.setState('pause'); },
  key(e) {
    this.keys[e.key.toLowerCase()] = e.type === 'down';
    if (e.type === 'down' && this.state === 'play' && (e.key === 'p' || e.key === 'Escape')) { this.setState('pause'); return true; }
    return this.state === 'play';
  },
  pointer(e) {
    if (this.state !== 'play') return;
    if (e.type === 'down' || (e.type === 'move' && this.hold !== null)) this.hold = e.x < this.app.W / 2 ? -1 : 1;
    else if (e.type === 'up') this.hold = null;
  },
  update(dt, app) {
    if (this.state !== 'play') return;
    this.playT = (this.playT || 0) + dt;
    const k = this.keys;
    let dir = (k.arrowleft || k.a ? -1 : 0) + (k.arrowright || k.d ? 1 : 0);
    if (this.hold !== null) dir = this.hold;
    if (this.forceDir !== undefined && this.forceDir !== null) dir = this.forceDir;
    this.dir = dir;
    const w = this.w;
    w.advance(dt, dir);
    const target = w.p.y - app.H * 0.42;
    if (target < this.camY) this.camY = target;
    for (const ev of w.events.splice(0)) {
      const sy = ev.y - this.camY;
      if (ev.type === 'bounce') { app.audio.sfx.pop(); app.particles.burst(ev.x, sy, { count: 6, colors: ['#ffffff', '#caf0f8'], speed: 200, life: 0.4 }); }
      else if (ev.type === 'spring') { app.audio.sfx.levelup(); app.shake(6 * app.tuning.shakeScale); app.particles.burst(ev.x, sy, { count: 16, colors: ['#ffd166', '#fff'], shape: 'star', speed: 400 }); }
      else if (ev.type === 'break') { app.audio.sfx.hit(); app.particles.burst(ev.x, sy, { count: 12, colors: ['#a0785a', '#e9d8c4'], shape: 'square', speed: 300 }); }
      else if (ev.type === 'fish') { app.audio.sfx.coin(); app.floats.add(ev.x, sy - 30, '+1 小鱼干', '#ffbe0b', 30); }
    }
    if (w.p.y > this.camY + app.H + 120) {
      app.audio.sfx.error();
      if (this.revived) this.finish(); else { app.phase = 'over'; this.setState('revive'); }
    }
    app.entities = w.plats.length + w.fish.length + 1;
  },
  draw(ctx, app) {
    const W = app.W;
    const H = app.H;
    const t = app.time;
    const w = this.w;
    sky(ctx, app, w.maxH);
    for (const pl of w.plats) { const sy = pl.y - this.camY; if (sy > -60 && sy < H + 60) drawPlat(ctx, pl, sy, t); }
    for (const f of w.fish) { const sy = f.y - this.camY; if (sy > -40 && sy < H + 40) drawFish(ctx, f.x, sy, t); }
    const p = w.p;
    const im = app.images.penguin;
    const py = p.y - this.camY;
    const sq = p.squash;
    const hh = 130 * (1 - sq * 0.22);
    const ww = im ? (im.width * 130) / im.height * (1 + sq * 0.2) : 90;
    if (w.rocket > 0) {
      for (let i = 0; i < 3; i++) app.particles.burst(p.x + (Math.random() - 0.5) * 30, py + 60, { count: 1, colors: ['#ff9f1c', '#ffbe0b', '#ff006e'], speed: 200, angle: Math.PI / 2, spread: 0.6, gravity: 0, life: 0.4 });
    }
    // Draw a wrapped copy near the side edges so the penguin is never cut in half.
    for (const ox of [0, p.x < ww / 2 ? W : p.x > W - ww / 2 ? -W : null]) {
      if (ox === null) continue;
      ctx.save();
      ctx.translate(p.x + ox, py + 65 - hh / 2);
      ctx.scale(p.face, 1);
      ctx.rotate(clamp(p.vx / 2400, -0.25, 0.25) * p.face);
      if (im) ctx.drawImage(im, -ww / 2, -hh / 2, ww, hh); else { ctx.fillStyle = '#222'; ctx.fillRect(-30, -50, 60, 100); }
      ctx.restore();
    }
    app.particles.draw(ctx);
    app.floats.draw(ctx);
    const top = app.safeTop;
    text(ctx, w.maxH + ' 米', W / 2, top + 36, 60, '#fff', { stroke: '#1d4e89', strokeW: 13 });
    text(ctx, `最高 ${Math.max(app.data.best || 0, w.maxH)}　小鱼干 ${w.fishN}`, W / 2, top + 90, 26, '#fff', { stroke: '#000', strokeW: 6 });
    // Opening control hint: fully visible for the first 5 s of play (or until 15 m), then fades out over 1 s.
    const hintA = this.state !== 'play' ? 0 : w.maxH < 15 ? 1 : Math.min(1, Math.max(0, 6 - this.playT));
    if (hintA > 0) {
      ctx.globalAlpha = hintA * (0.85 + 0.15 * Math.sin(t * 5));
      text(ctx, '◀ 按住左边', W * 0.25, H * 0.84, 32, '#fff', { stroke: '#000', strokeW: 6 });
      text(ctx, '按住右边 ▶', W * 0.75, H * 0.84, 32, '#fff', { stroke: '#000', strokeW: 6 });
      text(ctx, '键盘：← → 或 A D 移动　P / Esc 暂停', W / 2, H * 0.84 + 52, 24, '#fff', { stroke: '#000', strokeW: 5, weight: 'normal' });
      ctx.globalAlpha = 1;
    }
    if (this.state === 'play') { app.drawButtons(ctx); return; }
    ctx.fillStyle = 'rgba(5,10,30,0.66)';
    ctx.fillRect(0, 0, W, H);
    const panel = (y, h) => fillRR(ctx, 90, y, 540, h, 40, 'rgba(245,250,255,0.96)');
    if (this.state === 'pause') { const py = this.pauseTop(); panel(py, 610); text(ctx, '暂停中', W / 2, py + 80, 54, '#1d4e89'); }
    else if (this.state === 'revive') {
      panel(H * 0.28, H * 0.48);
      text(ctx, '掉下去啦！', W / 2, H * 0.34, 54, '#c0392b');
      text(ctx, '看广告坐火箭飞回来', W / 2, H * 0.34 + 72, 30, '#1d4e89', { weight: 'normal' });
      text(ctx, '当前高度 ' + w.maxH + ' 米', W / 2, H * 0.34 + 130, 34, '#3a86ff');
    } else if (this.state === 'over') {
      panel(H * 0.2, H * 0.66);
      text(ctx, this.isNewBest ? '新纪录！' : '本局结束', W / 2, H * 0.27, 56, this.isNewBest ? '#ff006e' : '#1d4e89');
      text(ctx, w.maxH + ' 米', W / 2, H * 0.27 + 110, 96, '#3a86ff', { stroke: '#fff', strokeW: 10 });
      text(ctx, `小鱼干 +${w.fishN}　最高 ${app.data.best || 0} 米`, W / 2, H * 0.27 + 200, 30, '#1d4e89', { weight: 'normal' });
    }
    app.drawButtons(ctx);
  },
};

const game = createGame({
  id: 'penguin-jump',
  title: '企鹅冲冲冲',
  shareTitle: '企鹅冲冲冲：按住左右就能玩，我跳到了极光上，你呢？',
  accent: '#3a86ff',
  loadingBg: '#16233f',
  fadeColor: '#16233f',
  assets,
  tuning,
  ads: { wechat: { rewarded: '', interstitial: '' }, douyin: { rewarded: '', interstitial: '' } },
  defaultData: { best: 0, fish: 0, games: 0 },
  scenes: { title, play },
  start: 'title',
  hook: {
    state(app) {
      const inPlay = app.sceneName === 'play';
      const w = inPlay ? play.w : null;
      return { x: w ? w.p.x : 360, y: w ? w.p.y : 0, height: w ? w.maxH : 0, fish: w ? w.fishN : 0, vy: w ? Math.round(w.p.vy) : 0, state: inPlay ? play.state : app.sceneName };
    },
    action(a, app) {
      if (a.type === 'start') { app.go('play', { rocket: !!a.rocket }); return { ok: true }; }
      if (app.sceneName !== 'play') return { ok: false, error: 'not playing' };
      const p = play;
      if (a.type === 'hold') { p.forceDir = a.dir === undefined ? null : a.dir; return { ok: true }; }
      if (a.type === 'rocket') { p.w.rocket = a.seconds || 2; return { ok: true }; }
      if (a.type === 'fall') { p.w.p.y = p.camY + app.H + 500; return { ok: true }; }
      if (a.type === 'pause') { p.setState('pause'); return { ok: true }; }
      if (a.type === 'resume') { p.setState('play'); return { ok: true }; }
      return { ok: false, error: 'unknown action' };
    },
    selfTests(app) {
      const w = new JumpWorld(app.tuning, 720, 1000, 9);
      let bounced = false;
      for (let i = 0; i < 180; i++) { w.step(1 / 60, 0); if (w.events.some((e) => e.type === 'bounce')) bounced = true; w.events.length = 0; }
      const gaps = [];
      const ys = w.plats.map((p) => p.y).sort((a, b) => b - a);
      for (let i = 1; i < ys.length; i++) gaps.push(ys[i - 1] - ys[i]);
      const reach = (app.tuning.jumpVelocity ** 2) / (2 * app.tuning.gravity);
      return [
        { name: 'bouncesOnStartPlatform', ok: bounced },
        { name: 'platformsReachable', ok: Math.max(...gaps) < reach * 0.9, detail: `maxGap=${Math.max(...gaps).toFixed(0)} reach=${reach.toFixed(0)}` },
        { name: 'penguinLoaded', ok: !!app.images.penguin },
        // Special ice (moving, spring, fragile) must all appear within the first 300 m of normal generation for any seed.
        ...[3, 7, 11].map((seed) => { const g = new JumpWorld(app.tuning, 720, 1000, seed); g.fill(1000 - 3000 * 10); const types = new Set(g.plats.map((p) => p.type)); return { name: 'specialIceByThreeHundredMeters#' + seed, ok: ['move', 'spring', 'break'].every((k) => types.has(k)), detail: [...types].join(',') }; }),
      ];
    },
  },
});
game.start();

// 挪车大师：停车场解谜。点击车辆沿车头方向驶出，被挡住会撞车消耗耐心值，清空停车场过关。
import { createGame } from '../../engine/app.js';
import { text, fillRR, img, clamp, ease } from '../../engine/draw.js';
import { generate, probe, occupancy, cells, solvable, COLS, ROWS, DIRS, COLORS } from './board.js';
import tuningFile from './tuning.json';

const tuning = {};
for (const v of tuningFile.values) tuning[v.id] = v.value;
const assets = { bus: 'assets/bus.png' };
for (const c of COLORS) assets['car_' + c] = 'assets/car_' + c + '.png';
const SONG = {
  bpm: 112, base: 246.94, leadType: 'triangle', leadVol: 0.1,
  lead: [0, 4, 7, null, 9, null, 7, 4, 2, null, 4, null, 0, null, null, null, 0, 4, 7, null, 12, null, 9, 7, 9, null, 7, null, 4, null, null, null],
  bass: [0, 0, 5, 5, 7, 7, 0, 7],
};

const title = {
  enter(app) {
    app.phase = 'menu';
    app.result = null;
    const H = app.H;
    const lv = app.data.level || 1;
    this.buttons = [
      app.button({ x: 160, y: H * 0.7, w: 400, h: 110, label: lv > 1 ? `第 ${lv} 关` : '开始挪车', size: 44, color: '#f4a261', primary: true, pulse: true, onTap: () => app.go('play', { level: lv }) }),
      app.button({ x: 160, y: H * 0.7 + 138, w: 400, h: 84, label: app.audio.isMuted() ? '声音:关' : '声音:开', size: 28, color: '#457b9d', onTap: () => { app.audio.setMuted(!app.audio.isMuted()); this.buttons[1].label = app.audio.isMuted() ? '声音:关' : '声音:开'; } }),
    ];
    app.audio.playMusic(SONG);
  },
  update() {},
  draw(ctx, app) {
    const W = app.W;
    const H = app.H;
    const t = app.time;
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#2b3a4a');
    g.addColorStop(1, '#14202b');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    for (let i = 0; i < 9; i++) { ctx.fillStyle = 'rgba(255,255,255,0.08)'; ctx.fillRect(W / 2 - 6, ((i * 160 + t * 300) % (H + 160)) - 160, 12, 90); }
    const ks = ['car_red', 'car_blue', 'car_yellow', 'car_green', 'bus', 'car_purple'];
    ks.forEach((k, i) => {
      const im = app.images[k];
      if (!im) return;
      const h = k === 'bus' ? 260 : 170;
      const y = ((i * 260 + t * (90 + i * 25)) % (H + 300)) - 150;
      img(ctx, im, i % 2 ? W * 0.78 : W * 0.22, H - y, (im.width * h) / im.height, h, 0);
    });
    text(ctx, '挪车大师', W / 2, H * 0.2, 112, '#fff', { stroke: '#e76f51', strokeW: 22 });
    text(ctx, '想清楚先挪哪一辆！', W / 2, H * 0.2 + 96, 38, '#ffe8a3', { stroke: '#1d3557', strokeW: 10 });
    text(ctx, `已通关 ${Math.max(0, (app.data.level || 1) - 1)} 关　星星 ${app.data.stars || 0}`, W / 2, H * 0.6, 32, '#fff', { stroke: '#000', strokeW: 7 });
    { const y0 = Math.min(H * 0.7, H - 250); this.buttons[0].y = y0; this.buttons[1].y = y0 + 138; }
    app.drawButtons(ctx);
  },
};

const play = {
  enter(app, params = {}) {
    this.app = app;
    app.phase = 'playing';
    app.result = null;
    this.level = params.level || app.data.level || 1;
    this.cars = generate(this.level);
    for (const c of this.cars) { c.off = 0; c.anim = null; c.wob = 0; }
    this.total = this.cars.length;
    this.timers = [];
    this.layout();
    this.hearts = Math.round(app.tuning.hearts);
    this.bumps = 0;
    this.moves = 0;
    this.cranes = Math.round(app.tuning.freeCranes);
    this.craneMode = false;
    this.hintCar = null;
    this.revived = false;
    this.setState(this.level === 1 && !app.data.tutorial ? 'tutorial' : 'play');
    app.platform.recordStart();
    app.audio.playMusic(SONG);
  },
  layout() {
    const app = this.app;
    this.cell = Math.min(100, Math.floor((app.H - app.safeTop - app.safeBottom - 360) / ROWS));
    this.ox = (app.W - COLS * this.cell) / 2;
    this.oy = app.safeTop + 170;
  },
  onResize() { this.layout(); this.setState(this.state); },
  // Game-time timers: cancelled by enter(); "play" timers only count down while unpaused.
  later(delay, fn, playOnly = false) { this.timers.push({ t: delay, fn, playOnly }); },
  setState(s) {
    const app = this.app;
    const prev = this.state;
    this.state = s;
    if (s === 'pause') app.audio.stopMusic();
    else if (prev === 'pause' && s === 'play') app.audio.playMusic(SONG);
    const H = app.H;
    const B = (o) => app.button(o);
    if (s === 'play') {
      const y = this.oy + ROWS * this.cell + 34;
      this.buttons = [
        B({ x: 24, y: app.safeTop - 4, w: 84, h: 76, r: 24, label: 'Ⅱ', size: 34, color: '#457b9d', onTap: () => this.setState('pause') }),
        B({ x: 60, y, w: 290, h: 92, size: 30, color: '#2a9d8f', label: '提示', onTap: () => this.hint() }),
        B({ x: 370, y, w: 290, h: 92, size: 30, color: '#e76f51', label: `吊车 ${this.cranes || ''}`, ad: this.cranes <= 0, onTap: () => this.crane() }),
      ];
    } else if (s === 'tutorial') {
      this.buttons = [B({ x: 160, y: H * 0.66, w: 400, h: 104, label: '知道了，开始挪车', size: 36, color: '#f4a261', primary: true, pulse: true, onTap: () => { app.data.tutorial = true; app.persist(); this.setState('play'); } })];
    } else if (s === 'pause') {
      this.buttons = [
        B({ x: 180, y: H * 0.42, w: 360, h: 100, label: '继续', size: 40, color: '#f4a261', primary: true, onTap: () => this.setState('play') }),
        B({ x: 180, y: H * 0.42 + 130, w: 360, h: 90, label: '重新开始', size: 34, color: '#457b9d', onTap: () => app.go('play', { level: this.level }) }),
        B({ x: 180, y: H * 0.42 + 250, w: 360, h: 90, label: '返回首页', size: 34, color: '#6c757d', onTap: () => app.go('title') }),
      ];
    } else if (s === 'revive') {
      this.buttons = [
        B({ x: 130, y: H * 0.52, w: 460, h: 110, label: '耐心值 +3', size: 40, color: '#e63946', ad: true, primary: true, pulse: true, onTap: () => app.rewarded('revive').then((ok) => (ok ? this.revive() : this.lose())) }),
        B({ x: 210, y: H * 0.52 + 150, w: 300, h: 84, label: '放弃', size: 32, color: '#9e9e9e', onTap: () => this.lose() }),
      ];
    } else if (s === 'win') {
      this.buttons = [
        B({ x: 160, y: H * 0.6, w: 400, h: 108, label: '下一关', size: 42, color: '#f4a261', primary: true, pulse: true, onTap: () => app.go('play', { level: this.level + 1 }) }),
        B({ x: 160, y: H * 0.6 + 136, w: 400, h: 86, label: '炫耀一下', size: 30, color: '#7b5cff', onTap: () => app.platform.share({ title: `我只用了 ${this.moves} 步就挪完了第 ${this.level} 关的车！` }) }),
      ];
      if (app.platform.canRecord()) this.buttons.push(B({ x: 160, y: H * 0.6 + 246, w: 400, h: 84, label: '发布录屏到抖音', size: 30, color: '#fe2c55', onTap: () => app.platform.shareRecord() }));
    } else if (s === 'over') {
      this.buttons = [
        B({ x: 160, y: H * 0.6, w: 400, h: 108, label: '再试一次', size: 42, color: '#f4a261', primary: true, pulse: true, onTap: () => app.go('play', { level: this.level }) }),
        B({ x: 160, y: H * 0.6 + 136, w: 400, h: 86, label: '返回首页', size: 30, color: '#6c757d', onTap: () => app.go('title') }),
      ];
    }
  },
  active() { return this.cars.filter((c) => !c.out); },
  hint() {
    const live = this.active();
    const occ = occupancy(live);
    this.hintCar = live.find((c) => probe(c, live, occ).free) || null;
    this.hintT = 2.5;
    this.app.audio.sfx.click();
  },
  crane() {
    if (this.hearts <= 0 || this.app.phase !== 'playing') return;
    if (this.cranes <= 0) {
      this.app.rewarded('crane').then((ok) => { if (ok) { this.cranes++; this.setState('play'); this.craneMode = true; this.app.toast('点击要吊走的车'); } });
      return;
    }
    this.craneMode = !this.craneMode;
    if (this.craneMode) this.app.toast('点击要吊走的车');
  },
  tapCar(c) {
    const app = this.app;
    if (this.state !== 'play' || !c || c.out || c.anim) return false;
    if (this.hearts <= 0) return false;
    this.hintCar = null;
    if (this.craneMode) {
      this.craneMode = false;
      this.cranes--;
      c.out = true;
      c.anim = { type: 'lift', t: 0 };
      app.audio.sfx.whoosh();
      this.setState('play');
      this.checkWin();
      return true;
    }
    this.moves++;
    const live = this.active();
    const p = probe(c, live);
    if (p.free) {
      c.out = true;
      c.anim = { type: 'out', t: 0, v: 4 };
      app.audio.sfx.whoosh();
      this.checkWin();
    } else {
      c.anim = { type: 'bump', t: 0, dist: p.dist };
      this.bumps++;
      if (this.level === 1 && !app.data.bumpTip) { app.data.bumpTip = true; app.persist(); app.toast('撞车会扣 1 颗♥，这次不扣！先看车头箭头'); }
      else this.hearts--;
      const b = p.blocker;
      this.later(app.tuning.bumpTime * 0.5, () => { b.wob = 0.35; app.audio.sfx.thud(); app.shake(8 * app.tuning.shakeScale); app.platform.vibrate(false); });
      if (this.hearts <= 0) this.later(0.5, () => { app.phase = 'over'; this.setState(this.revived ? 'over' : 'revive'); if (this.revived) this.lose(); }, true);
    }
    return true;
  },
  checkWin() {
    if (this.active().length) return;
    const app = this.app;
    this.later(0.65, () => {
      this.stars = this.bumps === 0 ? 3 : this.bumps <= 2 ? 2 : 1;
      app.phase = 'over';
      app.result = 'win';
      app.data.level = Math.max(app.data.level || 1, this.level + 1);
      app.data.stars = (app.data.stars || 0) + this.stars;
      app.persist();
      app.audio.sfx.win();
      for (let i = 0; i < 5; i++) app.particles.burst(140 + i * 110, app.H * 0.3, { count: 18, shape: 'star', speed: 520 });
      app.platform.recordStop();
      if (this.level % 2 === 0) app.platform.showInterstitial();
      this.setState('win');
    }, true);
  },
  revive() { this.revived = true; this.hearts = 3; this.app.phase = 'playing'; this.app.audio.sfx.levelup(); this.setState('play'); },
  lose() { const app = this.app; app.phase = 'over'; app.result = 'lose'; app.audio.sfx.lose(); app.platform.recordStop(); this.setState('over'); },
  onHide() { if (this.state === 'play') this.setState('pause'); },
  key(e) {
    if (this.state === 'play' && e.type === 'down' && (e.key === 'h' || e.key === ' ')) { this.hint(); if (e.key === ' ') this.tapCar(this.hintCar); return true; }
    if (this.state === 'play' && e.type === 'down' && (e.key === 'p' || e.key === 'Escape')) { this.setState('pause'); return true; }
    return false;
  },
  pointer(e) {
    if (this.state !== 'play' || e.type !== 'down') return;
    const gx = Math.floor((e.x - this.ox) / this.cell);
    const gy = Math.floor((e.y - this.oy) / this.cell);
    const c = occupancy(this.active()).get(gx + ',' + gy);
    if (c) this.tapCar(c);
  },
  update(dt, app) {
    for (const tm of this.timers.slice()) {
      if (tm.playOnly && this.state !== 'play') continue;
      if ((tm.t -= dt) <= 0) { this.timers.splice(this.timers.indexOf(tm), 1); tm.fn(); }
    }
    if (this.state === 'pause') return;
    this.hintT = Math.max(0, (this.hintT || 0) - dt);
    if (this.hintT <= 0) this.hintCar = null;
    for (const c of this.cars) {
      c.wob = Math.max(0, c.wob - dt);
      const a = c.anim;
      if (!a) continue;
      a.t += dt;
      if (a.type === 'out') {
        a.v = Math.min(app.tuning.driveSpeed, a.v + 40 * dt);
        c.off += a.v * dt;
        if (c.off > 14) { c.anim = null; c.gone = true; }
      } else if (a.type === 'bump') {
        const dur = app.tuning.bumpTime;
        c.off = (a.dist + 0.28) * Math.sin(Math.PI * Math.min(1, a.t / dur));
        if (a.t >= dur) { c.anim = null; c.off = 0; }
      } else if (a.type === 'lift' && a.t > 0.7) { c.anim = null; c.gone = true; }
    }
    app.entities = this.active().length;
  },
  carPose(c) {
    const s = this.cell;
    const vert = c.dir % 2 === 0;
    let cx = this.ox + (vert ? c.x + 0.5 : c.x + c.len / 2) * s;
    let cy = this.oy + (vert ? c.y + c.len / 2 : c.y + 0.5) * s;
    const [dx, dy] = DIRS[c.dir];
    cx += dx * c.off * s;
    cy += dy * c.off * s;
    if (c.wob > 0) { cx += Math.sin(c.wob * 60) * 5; }
    return [cx, cy];
  },
  draw(ctx, app) {
    const W = app.W;
    const H = app.H;
    const s = this.cell;
    ctx.fillStyle = '#1b2733';
    ctx.fillRect(0, 0, W, H);
    // 停车场
    fillRR(ctx, this.ox - 18, this.oy - 18, COLS * s + 36, ROWS * s + 36, 30, '#f2c14e');
    fillRR(ctx, this.ox - 8, this.oy - 8, COLS * s + 16, ROWS * s + 16, 24, '#3d4a57');
    ctx.strokeStyle = 'rgba(255,255,255,0.10)';
    ctx.lineWidth = 3;
    for (let i = 1; i < COLS; i++) { ctx.beginPath(); ctx.moveTo(this.ox + i * s, this.oy); ctx.lineTo(this.ox + i * s, this.oy + ROWS * s); ctx.stroke(); }
    for (let j = 1; j < ROWS; j++) { ctx.beginPath(); ctx.moveTo(this.ox, this.oy + j * s); ctx.lineTo(this.ox + COLS * s, this.oy + j * s); ctx.stroke(); }
    const list = this.cars.filter((c) => !c.gone).sort((a, b) => (a.anim ? 1 : 0) - (b.anim ? 1 : 0));
    for (const c of list) {
      const [cx, cy] = this.carPose(c);
      const im = app.images[c.color === 'bus' ? 'bus' : 'car_' + c.color];
      const len = c.len * s - 12;
      let wd = s * 0.84;
      let alpha = 1;
      let sc = 1;
      if (c.anim && c.anim.type === 'lift') { sc = 1 + c.anim.t * 0.6; alpha = Math.max(0, 1 - c.anim.t / 0.7); }
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate((c.dir * Math.PI) / 2);
      ctx.scale(sc, sc);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = 'rgba(0,0,0,0.3)';
      fillRR(ctx, -wd / 2 + 4, -len / 2 + 8, wd, len, 18, 'rgba(0,0,0,0.3)');
      if (im) { const k = Math.min(wd / im.width, len / im.height); ctx.drawImage(im, (-im.width * k) / 2, (-im.height * k) / 2, im.width * k, im.height * k); }
      else fillRR(ctx, -wd / 2, -len / 2, wd, len, 18, '#e63946');
      // 车头方向箭头
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.beginPath(); ctx.moveTo(0, -len / 2 - 14); ctx.lineTo(13, -len / 2 + 2); ctx.lineTo(-13, -len / 2 + 2); ctx.closePath(); ctx.fill();
      ctx.restore();
      ctx.globalAlpha = 1;
      if (this.hintCar === c) { ctx.strokeStyle = `rgba(255,230,0,${0.5 + 0.5 * Math.sin(app.time * 10)})`; ctx.lineWidth = 6; ctx.beginPath(); ctx.arc(cx, cy, (c.len * s) / 2, 0, 7); ctx.stroke(); }
    }
    app.particles.draw(ctx);
    app.floats.draw(ctx);
    // HUD
    const top = app.safeTop;
    text(ctx, `第 ${this.level} 关`, W / 2, top + 32, 46, '#fff', { stroke: '#e76f51', strokeW: 10 });
    text(ctx, `剩余车辆 ${this.active().length}/${this.total}`, W / 2, top + 84, 26, '#ffe8a3');
    for (let i = 0; i < Math.max(this.hearts, 0) && i < 10; i++) text(ctx, '♥', W / 2 - ((Math.min(this.hearts, 10) - 1) * 40) / 2 + i * 40, top + 126, 36, '#ff4d6d');
    if (this.craneMode) text(ctx, '吊车模式：点击任意一辆车吊走', W / 2, this.oy + ROWS * s + 10, 26, '#f4a261', { stroke: '#000', strokeW: 6 });
    if (this.state === 'play') { app.drawButtons(ctx); return; }
    ctx.fillStyle = 'rgba(5,10,20,0.66)';
    ctx.fillRect(0, 0, W, H);
    const panel = (y, hh) => fillRR(ctx, 90, y, 540, hh, 40, 'rgba(255,250,240,0.96)');
    if (this.state === 'pause') { panel(H * 0.28, H * 0.48); text(ctx, '暂停中', W / 2, H * 0.34, 54, '#1d3557'); }
    else if (this.state === 'tutorial') {
      panel(H * 0.2, H * 0.6);
      text(ctx, '怎么玩', W / 2, H * 0.27, 54, '#e76f51');
      ['点击车辆，它会沿白色箭头方向开走', '前方有车挡路就会撞车，扣 1 颗 ♥', '♥ 用完就失败，可看广告补充', '卡住了？点「提示」或用「吊车」吊走一辆'].forEach((l, i) => text(ctx, l, W / 2, H * 0.36 + i * 70, 28, '#1d3557', { weight: 'normal' }));
    }
    else if (this.state === 'revive') {
      panel(H * 0.28, H * 0.48);
      text(ctx, '司机们不耐烦了！', W / 2, H * 0.34, 48, '#c0392b');
      text(ctx, `还剩 ${this.active().length} 辆车`, W / 2, H * 0.34 + 72, 30, '#1d3557', { weight: 'normal' });
    } else if (this.state === 'win') {
      panel(H * 0.22, H * 0.62);
      text(ctx, '停车场清空！', W / 2, H * 0.29, 58, '#2a9d8f');
      for (let i = 0; i < 3; i++) text(ctx, '★', W / 2 + (i - 1) * 110, H * 0.29 + 130, 110, i < this.stars ? '#ffc300' : '#d9d9d9', { stroke: '#a0522d', strokeW: 6 });
      text(ctx, `步数 ${this.moves}　撞车 ${this.bumps}`, W / 2, H * 0.29 + 250, 32, '#1d3557');
    } else if (this.state === 'over') {
      panel(H * 0.28, H * 0.48);
      text(ctx, '挪车失败', W / 2, H * 0.35, 56, '#c0392b');
    }
    app.drawButtons(ctx);
  },
};

const game = createGame({
  id: 'parking-jam',
  title: '挪车大师',
  shareTitle: '挪车大师：停车场堵死了，只有聪明人能把车全挪出去！',
  accent: '#f4a261',
  loadingBg: '#1b2733',
  fadeColor: '#1b2733',
  assets,
  tuning,
  ads: { wechat: { rewarded: '', interstitial: '' }, douyin: { rewarded: '', interstitial: '' } },
  defaultData: { level: 1, stars: 0 },
  scenes: { title, play },
  start: 'title',
  hook: {
    state(app) {
      const inPlay = app.sceneName === 'play';
      const p = play;
      return { x: 360, y: 0, level: inPlay ? p.level : app.data.level || 1, left: inPlay ? p.active().length : 0, hearts: inPlay ? p.hearts : 0, moves: inPlay ? p.moves : 0, state: inPlay ? p.state : app.sceneName };
    },
    action(a, app) {
      if (a.type === 'start') { app.go('play', { level: a.level || app.data.level || 1 }); return { ok: true }; }
      if (app.sceneName !== 'play') return { ok: false, error: 'not playing' };
      const p = play;
      if (a.type === 'dismissTutorial' || (p.state === 'tutorial' && a.type !== 'pause')) { if (p.state === 'tutorial') p.setState('play'); if (a.type === 'dismissTutorial') return { ok: true }; }
      const live = p.active();
      const occ = occupancy(live);
      if (a.type === 'tapFree') return { ok: p.tapCar(live.find((c) => !c.anim && probe(c, live, occ).free)) };
      if (a.type === 'tapBlocked') return { ok: p.tapCar(live.find((c) => !c.anim && !probe(c, live, occ).free)) };
      if (a.type === 'tap') return { ok: p.tapCar(p.cars.find((c) => c.id === a.id)) };
      if (a.type === 'hint') { p.hint(); return { ok: !!p.hintCar }; }
      if (a.type === 'pause') { p.setState('pause'); return { ok: true }; }
      if (a.type === 'resume') { p.setState('play'); return { ok: true }; }
      return { ok: false, error: 'unknown action' };
    },
    selfTests(app) {
      const ok = [1, 4, 9].every((l) => solvable(generate(l)));
      const cars = [{ id: 0, x: 0, y: 0, dir: 2, len: 2 }, { id: 1, x: 0, y: 3, dir: 0, len: 2 }];
      const pr = probe(cars[0], cars);
      return [
        { name: 'levelsSolvable', ok },
        { name: 'probeBlocked', ok: !pr.free && pr.dist === 1 && pr.blocker === cars[1], detail: JSON.stringify({ free: pr.free, dist: pr.dist }) },
        { name: 'carCells', ok: cells(cars[0]).length === 2 },
        { name: 'carImagesLoaded', ok: COLORS.every((c) => !!app.images['car_' + c]) && !!app.images.bus },
      ];
    },
  },
});
game.start();

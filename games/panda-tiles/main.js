// 熊猫茶馆：多层堆叠三消。点击未被遮挡的牌放入底部 7 格茶盘，凑齐 3 张相同即消除，清空牌堆过关。
import { createGame } from '../../engine/app.js';
import { text, fillRR, img, coverImage, clamp, lerp, ease } from '../../engine/draw.js';
import { generate, isBlocked, insertSlot, shuffleSolvable, solveMove, hint, freeTiles, TW, TH, SLOTS, TYPES } from './board.js';
import tuningFile from './tuning.json';

// Daily challenge day number in the player's local time zone.
const localDay = () => Math.floor((Date.now() - new Date().getTimezoneOffset() * 6e4) / 864e5);

const tuning = {};
for (const v of tuningFile.values) tuning[v.id] = v.value;
const assets = { bg: 'assets/bg.jpg', panda: 'assets/panda.png' };
for (let i = 1; i <= TYPES; i++) assets['t' + String(i).padStart(2, '0')] = 'assets/t' + String(i).padStart(2, '0') + '.png';
const tileImg = (app, type) => app.images['t' + String(type + 1).padStart(2, '0')];
const SONG = {
  bpm: 84, base: 261.63, leadType: 'sine', leadVol: 0.1,
  lead: [9, null, 7, 9, 12, null, 9, null, 7, null, 4, 7, 2, null, null, null, 4, null, 7, 9, 7, null, 4, null, 2, null, 0, 2, 0, null, null, null],
  bass: [0, 9, 7, 4, 2, 7, 0, 7],
};
const TOOL_NAMES = { out: '移出', undo: '撤回', shuffle: '洗牌' };

function drawTile(ctx, app, type, x, y, scale = 1, dim = 0, alpha = 1) {
  const w = TW * scale;
  const h = TH * scale;
  ctx.globalAlpha = alpha;
  fillRR(ctx, x - w / 2, y - h / 2 + 7 * scale, w - 2, h - 2, 14 * scale, '#5f8f6b');
  fillRR(ctx, x - w / 2, y - h / 2, w - 2, h - 4, 14 * scale, '#fffaf0');
  fillRR(ctx, x - w / 2 + 5 * scale, y - h / 2 + 5 * scale, w - 12 * scale, h - 16 * scale, 10 * scale, '#f3ecd8');
  const im = tileImg(app, type);
  if (im) {
    const s = 62 * scale;
    const k = Math.min(s / im.width, s / im.height);
    img(ctx, im, x - 1, y - 4 * scale, im.width * k, im.height * k);
  } else {
    text(ctx, String(type + 1), x, y, 36 * scale, '#333');
  }
  if (dim > 0) fillRR(ctx, x - w / 2, y - h / 2, w - 2, h + 3 * scale, 14 * scale, `rgba(40,50,40,${0.5 * dim})`);
  ctx.globalAlpha = 1;
}

const title = {
  enter(app) {
    app.phase = 'menu';
    app.result = null;
    const H = app.H;
    const lv = app.data.level || 1;
    this.buttons = [
      app.button({ x: 160, y: H * 0.68, w: 400, h: 110, label: lv > 1 ? `继续 第 ${lv} 关` : '开始游戏', size: 42, color: '#3aa76d', primary: true, pulse: true, onTap: () => app.go('play', { level: lv }) }),
      app.button({ x: 160, y: H * 0.68 + 138, w: 190, h: 84, label: app.audio.isMuted() ? '声音:关' : '声音:开', size: 28, color: '#5b8cbe', onTap: () => { app.audio.setMuted(!app.audio.isMuted()); this.buttons[1].label = app.audio.isMuted() ? '声音:关' : '声音:开'; } }),
      app.button({ x: 370, y: H * 0.68 + 138, w: 190, h: 84, label: '每日挑战', size: 28, color: '#d1495b', onTap: () => app.go('play', { level: 6 + (localDay() % 6), daily: true }) }),
    ];
    app.audio.playMusic(SONG);
  },
  update() {},
  draw(ctx, app) {
    const W = app.W;
    const H = app.H;
    if (!coverImage(ctx, app.images.bg, W, H)) { ctx.fillStyle = '#dff0e0'; ctx.fillRect(0, 0, W, H); }
    ctx.fillStyle = 'rgba(240,250,240,0.25)';
    ctx.fillRect(0, 0, W, H);
    text(ctx, '熊猫茶馆', W / 2, H * 0.16, 108, '#fff', { stroke: '#2f6b47', strokeW: 22 });
    text(ctx, '三张一样就消除', W / 2, H * 0.16 + 96, 38, '#24543a', { stroke: '#fff', strokeW: 10 });
    const p = app.images.panda;
    if (p) img(ctx, p, W / 2, H * 0.43 + Math.sin(app.time * 2) * 8, p.width * 380 / p.height, 380, Math.sin(app.time * 1.3) * 0.03);
    for (let i = 0; i < 5; i++) drawTile(ctx, app, i * 3, W / 2 + (i - 2) * 96, H * 0.6 + Math.sin(app.time * 3 + i) * 6, 0.95);
    text(ctx, `已通关 ${Math.max(0, (app.data.level || 1) - 1)} 关　每日挑战 ${app.data.dailyWins || 0} 次`, W / 2, H * 0.6 + 80, 28, '#24543a', { stroke: '#fff', strokeW: 7 });
    { const y0 = Math.min(H * 0.68, H - 260); this.buttons[0].y = y0; this.buttons[1].y = this.buttons[2].y = y0 + 138; }
    app.drawButtons(ctx);
  },
};

const play = {
  enter(app, params = {}) {
    this.app = app;
    app.phase = 'playing';
    app.result = null;
    this.level = params.level || app.data.level || 1;
    this.daily = !!params.daily;
    this.tiles = generate(this.level, this.daily ? localDay() : undefined);
    this.total = this.tiles.length;
    this.layout();
    this.tray = [];
    this.buffer = [];
    this.history = [];
    this.revived = false;
    this.shareRevived = false;
    this.idle = 0;
    const n = Math.round(app.tuning.freeTools);
    this.tools = { out: n, undo: n, shuffle: n };
    this.setState('play');
    app.platform.recordStart();
    app.audio.playMusic(SONG);
  },
  layout() {
    const app = this.app;
    this.bx = (app.W - 8 * TW) / 2;
    this.trayY = app.H - app.safeBottom - 250;
    this.bufY = this.trayY - 112;
    const maxY = Math.max(...this.tiles.map((t) => t.y + TH / 2));
    const room = this.bufY - 70 - (app.safeTop + 116);
    this.by = app.safeTop + 116 + Math.max(0, (room - maxY) / 2);
  },
  onResize() { this.layout(); this.setState(this.state); },
  setState(s) {
    const app = this.app;
    const prev = this.state;
    this.state = s;
    if (s === 'pause') app.audio.stopMusic();
    else if (prev === 'pause' && s === 'play') app.audio.playMusic(SONG);
    const H = app.H;
    const B = (o) => app.button(o);
    if (s === 'play') {
      const y = this.trayY + 84;
      const tool = (k, x, color) => B({ x, y, w: 196, h: 92, size: 30, color, label: `${TOOL_NAMES[k]} ${this.tools[k] || ''}`, ad: this.tools[k] <= 0, onTap: () => this.useTool(k) });
      this.buttons = [
        B({ x: 24, y: app.safeTop - 4, w: 84, h: 76, r: 24, label: 'Ⅱ', size: 34, color: '#5f8f6b', onTap: () => this.setState('pause') }),
        tool('out', 36, '#e07a5f'), tool('undo', 262, '#3d85c6'), tool('shuffle', 488, '#8e6ccf'),
      ];
      this.buttons[2].enabled = this.history.length > 0 || this.tools.undo <= 0;
    } else if (s === 'pause') {
      this.buttons = [
        B({ x: 180, y: H * 0.42, w: 360, h: 100, label: '继续', size: 40, color: '#3aa76d', primary: true, onTap: () => this.setState('play') }),
        B({ x: 180, y: H * 0.42 + 130, w: 360, h: 90, label: '重新开始', size: 34, color: '#3d85c6', onTap: () => { app.platform.recordStop(); app.go('play', { level: this.level, daily: this.daily }); } }),
        B({ x: 180, y: H * 0.42 + 250, w: 360, h: 90, label: '返回首页', size: 34, color: '#8d6e63', onTap: () => { app.platform.recordStop(); app.go('title'); } }),
      ];
    } else if (s === 'revive') {
      this.buttons = [
        B({ x: 130, y: H * 0.52, w: 460, h: 110, label: '移出 3 张继续', size: 38, color: '#e07a5f', ad: true, primary: true, pulse: true, onTap: () => app.rewarded('revive').then((ok) => (ok ? this.revive() : this.lose())) }),
        B({ x: 130, y: H * 0.52 + 140, w: 460, h: 84, label: '分享求助好友', size: 30, color: '#8e6ccf', visible: !this.shareRevived, onTap: () => app.platform.share({ title: `熊猫茶馆第 ${this.level} 关太难了，快来帮我！` }).then((ok) => { if (ok && this.state === 'revive' && !this.shareRevived) { this.shareRevived = true; this.revive(); } else if (!ok && this.state === 'revive') app.toast('没有完成分享，可以看广告移出 3 张'); }) }),
        B({ x: 210, y: H * 0.52 + 250, w: 300, h: 80, label: '放弃', size: 30, color: '#9e9e9e', onTap: () => this.lose() }),
      ];
    } else if (s === 'win') {
      this.buttons = [
        B({ x: 160, y: H * 0.58, w: 400, h: 108, label: this.daily ? '返回首页' : '下一关', size: 42, color: '#3aa76d', primary: true, pulse: true, onTap: () => (this.daily ? app.go('title') : app.go('play', { level: this.level + 1 })) }),
        B({ x: 160, y: H * 0.58 + 136, w: 400, h: 86, label: '炫耀一下', size: 30, color: '#8e6ccf', onTap: () => app.platform.share({ title: `我通过了熊猫茶馆第 ${this.level} 关！` }) }),
      ];
      if (app.platform.canRecord()) this.buttons.push(B({ x: 160, y: H * 0.58 + 246, w: 400, h: 84, label: '发布录屏到抖音', size: 30, color: '#fe2c55', onTap: () => app.platform.shareRecord() }));
    } else if (s === 'over') {
      this.buttons = [
        B({ x: 160, y: H * 0.58, w: 400, h: 108, label: '再试一次', size: 42, color: '#3aa76d', primary: true, pulse: true, onTap: () => app.go('play', { level: this.level, daily: this.daily }) }),
        B({ x: 160, y: H * 0.58 + 136, w: 400, h: 86, label: '返回首页', size: 30, color: '#8d6e63', onTap: () => app.go('title') }),
      ];
    }
  },
  slotX(i) { return this.app.W / 2 + (i - (SLOTS - 1) / 2) * (TW + 6); },
  remaining() { return this.tiles.filter((t) => !t.gone).length; },
  moveToTray(entry, from) {
    const app = this.app;
    const same = this.tray.filter((e) => e.type === entry.type);
    const matched = insertSlot(this.tray, entry);
    this.idle = 0;
    app.audio.sfx.pop();
    if (this.buttons[2] && this.state === 'play') this.buttons[2].enabled = true;
    if (matched >= 0) {
      const pts = same.map((e) => [e.x, e.y]).concat([[this.slotX(this.tray.length), this.trayY]]);
      for (const [x, y] of pts) app.particles.burst(x, y, { count: 14, colors: ['#ffd166', '#8ed081', '#ffffff'], shape: 'star', speed: 380 });
      app.floats.add(app.W / 2, this.trayY - 70, '消除！', '#ffd166', 40);
      app.audio.sfx.merge(3);
      app.platform.vibrate(false);
    }
    if (!this.remaining() && !this.buffer.length && !this.tray.length) this.win();
    else if (this.tray.length >= SLOTS) { app.audio.sfx.error(); app.shake(10 * app.tuning.shakeScale); this.setState(this.revived ? 'over' : 'revive'); if (this.revived) this.lose(); }
  },
  pick(t) {
    if (this.state !== 'play' || !t || t.gone || this.tray.length >= SLOTS) return false;
    this.pushHistory();
    t.gone = true;
    this.moveToTray({ type: t.type, src: t, x: this.bx + t.x, y: this.by + t.y }, 'board');
    return true;
  },
  pickBuffer(i) {
    if (this.state !== 'play' || this.tray.length >= SLOTS) return;
    if (!this.buffer[i]) return;
    this.pushHistory();
    const e = this.buffer.splice(i, 1)[0];
    this.moveToTray(e, 'buffer');
  },
  moveOut(force) {
    if (!this.tray.length || (!force && this.buffer.length + 3 > 9)) return false;
    if (force) this.history = [];
    this.buffer.push(...this.tray.splice(0, 3));
    this.app.audio.sfx.whoosh();
    return true;
  },
  useTool(k) {
    const app = this.app;
    if (this.tools[k] <= 0) {
      app.rewarded('tool_' + k).then((ok) => { if (ok) { this.tools[k] += 1; app.toast('获得 1 次' + TOOL_NAMES[k]); this.setState('play'); } });
      return;
    }
    let ok = false;
    if (k === 'out') { this.pushHistory('out'); ok = this.moveOut(false); if (!ok) this.history.pop(); }
    else if (k === 'undo') {
      const h = this.history.pop();
      if (h) {
        this.tiles.forEach((t, i) => { t.gone = h.gone[i]; t.type = h.types[i]; });
        this.tray = h.tray;
        this.buffer = h.buffer;
        if (h.refund) this.tools[h.refund]++;
        ok = true;
        app.audio.sfx.whoosh();
      }
    } else if (k === 'shuffle') { this.pushHistory('shuffle'); shuffleSolvable(this.tiles, this.tray, this.buffer); ok = true; app.audio.sfx.whoosh(); app.shake(6); }
    if (!ok) { app.toast(k === 'undo' ? '没有可以撤回的步骤' : '现在用不了'); return; }
    this.idle = 0;
    this.tools[k]--;
    this.setState('play');
  },
  // Undo snapshots cover picks, matches, move-out and shuffle; undoing a tool refunds it.
  pushHistory(refund) {
    this.history.push({ gone: this.tiles.map((t) => t.gone), types: this.tiles.map((t) => t.type), tray: this.tray.slice(), buffer: this.buffer.slice(), refund });
    if (this.history.length > 40) this.history.shift();
  },
  bestMove() {
    const m = solveMove(this.tiles, this.tray, this.buffer);
    if (m) return m;
    const t = hint(this.tiles, this.tray);
    return t ? { tile: t } : this.buffer.length ? { buffer: 0 } : null;
  },
  playHint() {
    const m = this.bestMove();
    if (!m) return false;
    if (m.tile) return this.pick(m.tile);
    this.pickBuffer(m.buffer);
    return true;
  },
  revive() {
    this.revived = true;
    this.moveOut(true);
    this.app.phase = 'playing';
    this.app.audio.sfx.levelup();
    this.setState('play');
  },
  win() {
    const app = this.app;
    app.phase = 'over';
    app.result = 'win';
    const today = localDay();
    if (this.daily) { if (app.data.dailyDay !== today) { app.data.dailyWins = (app.data.dailyWins || 0) + 1; app.data.dailyDay = today; } }
    else app.data.level = Math.max(app.data.level || 1, this.level + 1);
    app.persist();
    app.audio.sfx.win();
    for (let i = 0; i < 6; i++) app.particles.burst(120 + i * 96, app.H * 0.3, { count: 18, colors: ['#ffd166', '#ef476f', '#06d6a0', '#ffffff'], shape: 'star', speed: 520 });
    app.platform.recordStop();
    if (this.level >= 3 && this.level % 2 === 1) app.platform.showInterstitial();
    this.setState('win');
  },
  lose() {
    const app = this.app;
    app.phase = 'over';
    app.result = 'lose';
    app.audio.sfx.lose();
    app.platform.recordStop();
    this.setState('over');
  },
  onHide() { if (this.state === 'play') this.setState('pause'); },
  key(e) {
    if (this.state === 'play' && e.type === 'down' && (e.key === 'h' || e.key === ' ')) { this.playHint(); return true; }
    if (this.state === 'play' && e.type === 'down' && (e.key === 'p' || e.key === 'Escape')) { this.setState('pause'); return true; }
    return false;
  },
  pointer(e) {
    if (this.state !== 'play' || e.type !== 'down') return;
    for (let i = 0; i < this.buffer.length; i++) {
      if (Math.abs(e.x - this.bufX(i)) < TW * 0.4 && Math.abs(e.y - this.bufY) < TH * 0.4) { this.pickBuffer(i); return; }
    }
    const lx = e.x - this.bx;
    const ly = e.y - this.by;
    const hits = this.tiles.filter((t) => !t.gone && Math.abs(t.x - lx) < TW / 2 && Math.abs(t.y - t.layer * 3 - ly) < TH / 2).sort((a, b) => b.layer - a.layer);
    if (!hits.length) return;
    if (isBlocked(hits[0], this.tiles)) { this.app.audio.sfx.tick(); return; }
    this.pick(hits[0]);
  },
  bufX(i) { return this.app.W / 2 + (i - (this.buffer.length - 1) / 2) * (TW * 0.78); },
  update(dt, app) {
    if (this.state === 'pause') return;
    const k = 1 - Math.exp(-app.tuning.flySpeed * dt);
    this.tray.forEach((e, i) => { e.x = lerp(e.x, this.slotX(i), k); e.y = lerp(e.y, this.trayY, k); });
    this.buffer.forEach((e, i) => { e.x = lerp(e.x, this.bufX(i), k); e.y = lerp(e.y, this.bufY, k); });
    if (this.state !== 'play') return;
    this.idle += dt;
    if (this.idle > app.tuning.hintDelay) { if (this.hintMove === undefined) this.hintMove = this.bestMove(); this.hintTile = (this.hintMove && this.hintMove.tile) || null; } else { this.hintMove = undefined; this.hintTile = null; }
    app.entities = this.remaining() + this.tray.length + this.buffer.length;
  },
  draw(ctx, app) {
    const W = app.W;
    const H = app.H;
    if (!coverImage(ctx, app.images.bg, W, H)) { ctx.fillStyle = '#dff0e0'; ctx.fillRect(0, 0, W, H); }
    ctx.fillStyle = 'rgba(20,40,28,0.18)';
    ctx.fillRect(0, 0, W, H);
    text(ctx, this.daily ? '每日挑战' : `第 ${this.level} 关`, W / 2, app.safeTop + 30, 44, '#fff', { stroke: '#2f6b47', strokeW: 12 });
    const left = this.remaining();
    const prog = 1 - left / this.total;
    fillRR(ctx, 200, app.safeTop + 72, 320, 22, 11, 'rgba(0,0,0,0.3)');
    fillRR(ctx, 200, app.safeTop + 72, Math.max(22, 320 * prog), 22, 11, '#8ed081');
    text(ctx, `剩余 ${left}`, W / 2, app.safeTop + 84, 18, '#fff');
    const order = this.tiles.filter((t) => !t.gone).sort((a, b) => a.layer - b.layer || a.y - b.y);
    for (const t of order) {
      const blocked = isBlocked(t, this.tiles);
      const hl = this.hintTile === t;
      const s = hl ? 1 + 0.06 * Math.sin(app.time * 10) : 1;
      drawTile(ctx, app, t.type, this.bx + t.x, this.by + t.y - t.layer * 3, s, blocked ? 1 : 0);
    }
    // 茶盘
    fillRR(ctx, 22, this.trayY - TH / 2 - 14, W - 44, TH + 28, 26, 'rgba(92,58,33,0.92)');
    for (let i = 0; i < SLOTS; i++) fillRR(ctx, this.slotX(i) - TW / 2, this.trayY - TH / 2, TW - 2, TH, 14, 'rgba(255,255,255,0.12)');
    if (this.buffer.length) fillRR(ctx, 60, this.bufY - TH / 2 - 10, W - 120, TH + 16, 22, 'rgba(255,255,255,0.35)');
    for (const e of this.buffer) drawTile(ctx, app, e.type, e.x, e.y, 0.86);
    for (const e of this.tray) drawTile(ctx, app, e.type, e.x, e.y, 0.98);
    const p = app.images.panda;
    if (p) img(ctx, p, W - 80, app.safeTop + 50 + Math.sin(app.time * 2.5) * 4, p.width * 110 / p.height, 110);
    app.particles.draw(ctx);
    app.floats.draw(ctx);
    if (this.state === 'play') { app.drawButtons(ctx); return; }
    ctx.fillStyle = 'rgba(10,24,16,0.62)';
    ctx.fillRect(0, 0, W, H);
    const panel = (y, h) => fillRR(ctx, 90, y, 540, h, 40, 'rgba(250,255,248,0.96)');
    if (this.state === 'pause') { panel(H * 0.28, H * 0.48); text(ctx, '暂停中', W / 2, H * 0.34, 54, '#2f6b47'); }
    else if (this.state === 'revive') {
      panel(H * 0.28, H * 0.5);
      text(ctx, '茶盘满啦！', W / 2, H * 0.34, 52, '#c0392b');
      text(ctx, `还差 ${left + this.tray.length + this.buffer.length} 张就通关了`, W / 2, H * 0.34 + 74, 30, '#24543a', { weight: 'normal' });
    } else if (this.state === 'win') {
      panel(H * 0.22, H * 0.6);
      text(ctx, '通关成功！', W / 2, H * 0.29, 60, '#2f6b47');
      if (p) img(ctx, p, W / 2, H * 0.43, p.width * 200 / p.height, 200);
    } else if (this.state === 'over') {
      panel(H * 0.28, H * 0.48);
      text(ctx, '挑战失败', W / 2, H * 0.35, 56, '#c0392b');
      text(ctx, `完成度 ${Math.round(prog * 100)}%`, W / 2, H * 0.35 + 80, 34, '#24543a');
    }
    app.drawButtons(ctx);
  },
};

const game = createGame({
  id: 'panda-tiles',
  title: '熊猫茶馆',
  shareTitle: '熊猫茶馆：三张一样就消除，第二关 99% 的人过不去！',
  accent: '#3aa76d',
  loadingBg: '#1f3b2b',
  fadeColor: '#1f3b2b',
  assets,
  tuning,
  ads: { wechat: { rewarded: '', interstitial: '' }, douyin: { rewarded: '', interstitial: '' } },
  defaultData: { level: 1, dailyWins: 0 },
  scenes: { title, play },
  start: 'title',
  hook: {
    state(app) {
      const inPlay = app.sceneName === 'play';
      const p = play;
      return {
        x: 360, y: 0,
        level: inPlay ? p.level : app.data.level || 1,
        remaining: inPlay ? p.remaining() : 0,
        free: inPlay ? freeTiles(p.tiles).length : 0,
        tray: inPlay ? p.tray.map((e) => e.type) : [],
        buffer: inPlay ? p.buffer.length : 0,
        state: inPlay ? p.state : app.sceneName,
        tools: inPlay ? Object.assign({}, p.tools) : null,
      };
    },
    action(a, app) {
      if (a.type === 'start') { app.go('play', { level: a.level || app.data.level || 1, daily: !!a.daily }); return { ok: true }; }
      if (app.sceneName !== 'play') return { ok: false, error: 'not playing' };
      const p = play;
      if (a.type === 'raisedTile') {
        const t = p.tiles.filter((x) => !x.gone && x.layer > 0 && !isBlocked(x, p.tiles)).sort((x, y) => y.layer - x.layer)[0];
        return t ? { ok: true, id: t.id, layer: t.layer, x: p.bx + t.x, y: p.by + t.y - t.layer * 3 - TH / 2 + 6 } : { ok: false };
      }
      if (a.type === 'tileGone') return { ok: true, gone: !!(p.tiles.find((t) => t.id === a.id) || {}).gone };
      if (a.type === 'counts') return { ok: true, remaining: p.remaining(), tray: p.tray.length, buffer: p.buffer.length, tools: Object.assign({}, p.tools) };
      if (a.type === 'pickHint') return { ok: p.playHint() };
      if (a.type === 'pick') return { ok: p.pick(p.tiles.find((t) => t.id === a.id && !isBlocked(t, p.tiles))) };
      if (a.type === 'solve') { let n = 0; while (p.state === 'play' && p.remaining() && n < (a.steps || 999)) { p.playHint(); n++; } return { ok: true, steps: n }; }
      if (a.type === 'tool') { p.useTool(a.name); return { ok: true }; }
      if (a.type === 'pause') { p.setState('pause'); return { ok: true }; }
      if (a.type === 'resume') { p.setState('play'); return { ok: true }; }
      return { ok: false, error: 'unknown action' };
    },
    selfTests(app) {
      const tiles = generate(2);
      const counts = {};
      for (const t of tiles) counts[t.type] = (counts[t.type] || 0) + 1;
      const tray = [{ type: 1 }, { type: 2 }, { type: 1 }];
      const m = insertSlot(tray, { type: 1 });
      return [
        { name: 'tripleCounts', ok: Object.values(counts).every((c) => c % 3 === 0), detail: tiles.length + ' tiles' },
        { name: 'trayMatch', ok: m === 1 && tray.length === 1 },
        { name: 'freeTilesExist', ok: freeTiles(tiles).length > 0 },
        { name: 'tileImagesLoaded', ok: Array.from({ length: TYPES }, (_, i) => tileImg(app, i)).every(Boolean) },
      ];
    },
  },
});
game.start();

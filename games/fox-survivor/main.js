// 狐火法师：竖屏割草生存。虚拟摇杆走位，自动攻击，升级三选一，坚持到 Boss 并击败它。
import { createGame } from '../../engine/app.js';
import { text, fillRR, img, clamp, ease } from '../../engine/draw.js';
import { Sim, UPGRADES, ENEMY } from './sim.js';
import tuningFile from './tuning.json';

const tuning = {};
for (const v of tuningFile.values) tuning[v.id] = v.value;
const assets = { bg: 'assets/bg.jpg', hero: 'assets/hero.png', slime: 'assets/slime.png', bat: 'assets/bat.png', skull: 'assets/skull.png', boss: 'assets/boss.png', chest: 'assets/chest.png' };
const SONG = {
  bpm: 132, base: 220, leadType: 'square', leadVol: 0.06,
  lead: [0, null, 3, 5, 7, null, 5, 3, 0, null, 3, null, 10, 7, null, null, 0, null, 3, 5, 7, null, 10, 12, 10, null, 7, null, 5, 3, 0, null],
  bass: [0, 0, 8, 8, 5, 5, 7, 7],
};
const UPG_COLOR = { multi: '#7b5cff', rate: '#ff9f1c', power: '#e63946', orb: '#ff6d00', bolt: '#4cc9f0', pierce: '#2a9d8f', speed: '#90be6d', vital: '#f15bb5', magnet: '#4361ee' };

function sprite(ctx, im, x, y, h, flip = 1, rot = 0, alpha = 1) {
  if (!im) { ctx.fillStyle = '#f80'; ctx.beginPath(); ctx.arc(x, y, h / 3, 0, 7); ctx.fill(); return; }
  const w = (im.width * h) / im.height;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(flip, 1);
  img(ctx, im, 0, 0, w, h, rot, alpha);
  ctx.restore();
}

function drawGround(ctx, app, cx, cy) {
  const bg = app.images.bg;
  const W = app.W;
  const H = app.H;
  if (!bg) { ctx.fillStyle = '#3f6b35'; ctx.fillRect(0, 0, W, H); return; }
  const tw = bg.width;
  const th = bg.height;
  const ox = (((-cx + W / 2) % tw) + tw) % tw - tw;
  const oy = (((-cy + H / 2) % th) + th) % th - th;
  for (let x = ox; x < W; x += tw) for (let y = oy; y < H; y += th) ctx.drawImage(bg, x, y, tw, th);
}

const title = {
  enter(app) {
    app.phase = 'menu';
    app.result = null;
    const H = app.H;
    this.buttons = [
      app.button({ x: 160, y: H * 0.7, w: 400, h: 110, label: '开始冒险', size: 44, color: '#ff7b00', primary: true, pulse: true, onTap: () => app.go('play') }),
      app.button({ x: 160, y: H * 0.7 + 138, w: 400, h: 84, label: app.audio.isMuted() ? '声音:关' : '声音:开', size: 28, color: '#4a7c59', onTap: () => { app.audio.setMuted(!app.audio.isMuted()); this.buttons[1].label = app.audio.isMuted() ? '声音:关' : '声音:开'; } }),
    ];
    app.audio.playMusic(SONG);
  },
  update() {},
  draw(ctx, app) {
    const W = app.W;
    const H = app.H;
    const t = app.time;
    drawGround(ctx, app, t * 40, t * 60);
    ctx.fillStyle = 'rgba(10,20,10,0.35)';
    ctx.fillRect(0, 0, W, H);
    text(ctx, '狐火法师', W / 2, H * 0.15, 112, '#ffe08a', { stroke: '#5a1e00', strokeW: 22 });
    text(ctx, '在怪潮中活下去！', W / 2, H * 0.15 + 96, 38, '#fff', { stroke: '#5a1e00', strokeW: 10 });
    for (let i = 0; i < 10; i++) {
      const a = t * 0.6 + (i / 10) * Math.PI * 2;
      const k = ['slime', 'bat', 'skull'][i % 3];
      sprite(ctx, app.images[k], W / 2 + Math.cos(a) * 250, H * 0.43 + Math.sin(a) * 170, 80, Math.cos(a) > 0 ? -1 : 1);
    }
    sprite(ctx, app.images.hero, W / 2, H * 0.43 + Math.sin(t * 4) * 6, 220);
    text(ctx, `最佳存活 ${Math.floor(app.data.bestTime || 0)} 秒　击败 Boss ${app.data.wins || 0} 次`, W / 2, H * 0.63, 30, '#fff', { stroke: '#000', strokeW: 7 });
    const y0 = Math.min(H * 0.7, H - 250);
    this.buttons[0].y = y0; this.buttons[1].y = y0 + 138;
    app.drawButtons(ctx);
  },
};

const play = {
  enter(app) {
    this.app = app;
    app.phase = 'playing';
    app.result = null;
    this.sim = new Sim(app.tuning, (Math.random() * 1e9) | 0);
    this.joy = null;
    this.keys = {};
    this.choices = [];
    this.revived = false;
    this.bossWarn = 0;
    this.hurtFlash = 0;
    this.lastShotSfx = 0;
    this.winT = 0;
    this.chestBonus = 0;
    this.setState('play');
    app.platform.recordStart();
    app.audio.playMusic(SONG);
  },
  setState(s) {
    const app = this.app;
    const prev = this.state;
    this.state = s;
    const H = app.H;
    if (s !== 'play') this.keys = {};
    if (s === 'pause') app.audio.stopMusic();
    else if (prev === 'pause' && s === 'play') app.audio.playMusic(SONG);
    const B = (o) => app.button(o);
    this.joy = null;
    if (s === 'play') {
      this.buttons = [B({ x: 24, y: app.safeTop + 50, w: 84, h: 76, r: 24, label: 'Ⅱ', size: 34, color: '#4a7c59', onTap: () => this.setState('pause') })];
    } else if (s === 'levelup') {
      this.choices = this.sim.choices(3);
      this.buttons = this.choices.map((u, i) => B({ x: 80, y: H * 0.3 + i * 170, w: 560, h: 140, label: '', color: UPG_COLOR[u.id], onTap: () => this.pickUpgrade(i) }));
      this.buttons.push(B({ x: 200, y: H * 0.3 + 3 * 170 + 10, w: 320, h: 84, label: '刷新选项', size: 30, color: '#6c757d', ad: true, onTap: () => app.rewarded('reroll').then((ok) => ok && this.setState('levelup')) }));
      if (this.chestBonus > 0) this.buttons.push(B({ x: 160, y: H * 0.3 + 3 * 170 + 110, w: 400, h: 84, label: '宝箱双倍：再选一次', size: 30, color: '#d4a017', ad: true, onTap: () => app.rewarded('chest').then((ok) => { if (!ok) return; this.chestBonus--; this.sim.pendingLevels++; app.toast('宝箱双倍！额外获得一次升级'); this.setState('levelup'); }) }));
    } else if (s === 'pause') {
      this.buttons = [
        B({ x: 180, y: H * 0.42, w: 360, h: 100, label: '继续', size: 40, color: '#ff7b00', primary: true, onTap: () => this.setState('play') }),
        B({ x: 180, y: H * 0.42 + 130, w: 360, h: 90, label: '重新开始', size: 34, color: '#4a7c59', onTap: () => app.go('play') }),
        B({ x: 180, y: H * 0.42 + 250, w: 360, h: 90, label: '返回首页', size: 34, color: '#6c757d', onTap: () => app.go('title') }),
      ];
    } else if (s === 'revive') {
      this.buttons = [
        B({ x: 130, y: H * 0.52, w: 460, h: 110, label: '满血复活', size: 40, color: '#e63946', ad: true, primary: true, pulse: true, onTap: () => app.rewarded('revive').then((ok) => (ok ? this.revive() : this.finish(false))) }),
        B({ x: 210, y: H * 0.52 + 150, w: 300, h: 84, label: '放弃', size: 32, color: '#9e9e9e', onTap: () => this.finish(false) }),
      ];
    } else if (s === 'over') {
      this.buttons = [
        B({ x: 160, y: H * 0.6, w: 400, h: 108, label: '再战一局', size: 42, color: '#ff7b00', primary: true, pulse: true, onTap: () => app.go('play') }),
        B({ x: 160, y: H * 0.6 + 136, w: 190, h: 86, label: '分享战绩', size: 28, color: '#7b5cff', onTap: () => app.platform.share({ title: `我在狐火法师里坚持了 ${Math.floor(this.sim.time)} 秒，击败 ${this.sim.kills} 只怪物！` }) }),
        B({ x: 370, y: H * 0.6 + 136, w: 190, h: 86, label: '首页', size: 28, color: '#6c757d', onTap: () => app.go('title') }),
      ];
      if (app.platform.canRecord()) this.buttons.push(B({ x: 160, y: H * 0.6 + 246, w: 400, h: 84, label: '发布录屏到抖音', size: 30, color: '#fe2c55', onTap: () => app.platform.shareRecord() }));
    }
  },
  pickUpgrade(i) {
    const u = this.choices[i];
    if (!u) return;
    this.sim.apply(u.id);
    this.sim.pendingLevels = Math.max(0, this.sim.pendingLevels - 1);
    this.app.audio.sfx.levelup();
    this.app.floats.add(this.sim.hero.x, this.sim.hero.y - 110, u.name + ' Lv' + this.sim.lvl(u.id), '#ffe08a', 44);
    this.setState(this.sim.pendingLevels > 0 ? 'levelup' : 'play');
  },
  revive() {
    const s = this.sim;
    this.revived = true;
    s.hero.hp = s.hero.maxHp;
    s.hero.inv = 2.5;
    for (const e of s.enemies) {
      const dx = e.x - s.hero.x;
      const dy = e.y - s.hero.y;
      const d = Math.hypot(dx, dy) || 1;
      if (d < 420 && e.kind !== 'boss') s.hurt(e, 9999);
      else { e.kx = (dx / d) * 900; e.ky = (dy / d) * 900; e.kb = 0.4; }
    }
    this.app.particles.burst(s.hero.x, s.hero.y, { count: 40, colors: ['#ffe08a', '#fff', '#ff7b00'], speed: 900, gravity: 0, shape: 'star' });
    this.app.audio.sfx.levelup();
    this.app.phase = 'playing';
    this.setState('play');
  },
  finish(win) {
    const app = this.app;
    const s = this.sim;
    this.win = win;
    app.phase = 'over';
    app.result = win ? 'win' : 'lose';
    this.isNewBest = s.time > (app.data.bestTime || 0);
    app.data.bestTime = Math.max(app.data.bestTime || 0, s.time);
    app.data.bestKills = Math.max(app.data.bestKills || 0, s.kills);
    if (win) app.data.wins = (app.data.wins || 0) + 1;
    app.data.games = (app.data.games || 0) + 1;
    app.persist();
    app.audio.sfx[win ? 'win' : 'lose']();
    app.platform.recordStop();
    if (app.data.games % 2 === 0) app.platform.showInterstitial();
    this.setState('over');
  },
  onHide() { this.keys = {}; this.joy = null; if (this.state === 'play') this.setState('pause'); },
  onResize() { if (this.state === 'levelup') { const H = this.app.H; this.buttons.forEach((b, i) => { b.y = H * 0.3 + i * 170 + (i === 3 ? 10 : i === 4 ? 110 : 0); }); } else if (this.state !== 'play') this.setState(this.state); },
  key(e) {
    this.keys[e.key.toLowerCase()] = e.type === 'down';
    if (e.type === 'down' && this.state === 'levelup' && '123'.includes(e.key)) { this.pickUpgrade(Number(e.key) - 1); return true; }
    if (e.type === 'down' && this.state === 'play' && (e.key === 'p' || e.key === 'Escape')) { this.setState('pause'); return true; }
    return this.state === 'play';
  },
  pointer(e) {
    if (this.state !== 'play') return;
    if (e.type === 'down') { if (!this.joy) this.joy = { id: e.id, ox: e.x, oy: e.y, x: e.x, y: e.y }; return; }
    if (!this.joy || e.id !== this.joy.id) return;
    if (e.type === 'move') {
      const R = this.app.tuning.joystickRadius;
      const dx = e.x - this.joy.ox;
      const dy = e.y - this.joy.oy;
      const d = Math.hypot(dx, dy);
      if (d > R * 1.6) { this.joy.ox = e.x - (dx / d) * R * 1.6; this.joy.oy = e.y - (dy / d) * R * 1.6; }
      this.joy.x = e.x;
      this.joy.y = e.y;
    } else if (e.type === 'up') this.joy = null;
  },
  input() {
    let mx = 0;
    let my = 0;
    const k = this.keys;
    if (k.arrowleft || k.a) mx -= 1;
    if (k.arrowright || k.d) mx += 1;
    if (k.arrowup || k.w) my -= 1;
    if (k.arrowdown || k.s) my += 1;
    if (this.joy) {
      const R = this.app.tuning.joystickRadius;
      const dx = (this.joy.x - this.joy.ox) / R;
      const dy = (this.joy.y - this.joy.oy) / R;
      const d = Math.hypot(dx, dy);
      if (d > 0.12) { mx += dx / Math.max(1, d); my += dy / Math.max(1, d); }
    }
    if (this.forceMove) { mx += this.forceMove[0]; my += this.forceMove[1]; }
    return [mx, my];
  },
  update(dt, app) {
    this.hurtFlash = Math.max(0, this.hurtFlash - dt);
    this.bossWarn = Math.max(0, this.bossWarn - dt);
    if (this.state !== 'play') return;
    const s = this.sim;
    if (this.winT > 0 && (this.winT -= dt) <= 0) { this.finish(true); return; }
    const [mx, my] = this.input();
    s.advance(dt, mx, my);
    for (const ev of s.events.splice(0)) {
      if (ev.type === 'hit') { if (Math.random() < 0.35) app.floats.add(ev.x, ev.y - 30, String(ev.dmg), '#fff', 26, 0.5); }
      else if (ev.type === 'kill') {
        app.particles.burst(ev.x, ev.y, { count: ev.kind === 'boss' ? 60 : 7, colors: ev.kind === 'bat' ? ['#b388ff', '#fff'] : ev.kind === 'skull' ? ['#eee', '#999'] : ['#8bc34a', '#dcedc8'], speed: ev.kind === 'boss' ? 900 : 300, gravity: 0, life: 0.45 });
        if (Math.random() < 0.5) app.audio.sfx.pop();
      } else if (ev.type === 'shoot') {
        if (app.time - this.lastShotSfx > 0.12) { this.lastShotSfx = app.time; app.audio.sfx.shoot(); }
      } else if (ev.type === 'bolt') { app.audio.sfx.hit(); app.shake(4 * app.tuning.shakeScale); }
      else if (ev.type === 'hurt') { this.hurtFlash = 0.3; app.audio.sfx.thud(); app.shake(10 * app.tuning.shakeScale); app.platform.vibrate(false); }
      else if (ev.type === 'gem') { if (Math.random() < 0.3) app.audio.sfx.coin(); }
      else if (ev.type === 'chest') {
        app.audio.sfx.win();
        app.particles.burst(ev.x, ev.y, { count: 30, colors: ['#ffd700', '#fff'], shape: 'star', gravity: 0, speed: 600 });
        s.pendingLevels++;
        this.chestBonus++;
        app.toast('打开宝箱：获得一次升级');
      } else if (ev.type === 'boss') { this.bossWarn = 3; app.audio.sfx.charge(); app.shake(16 * app.tuning.shakeScale); }
      else if (ev.type === 'bossDead') { app.shake(30 * app.tuning.shakeScale); this.winT = 1.2; }
      else if (ev.type === 'bossReturn') { if (app.time - (this.bossReturnT || -9) > 4) { this.bossReturnT = app.time; app.toast('蘑菇王追上来了！'); } }
      else if (ev.type === 'dead') { app.audio.sfx.error(); if (this.revived) this.finish(false); else { app.phase = 'over'; this.setState('revive'); } return; }
    }
    if (s.pendingLevels > 0 && this.state === 'play' && !this.winT) this.setState('levelup');
    app.entities = s.enemies.length + s.shots.length + s.gems.length + 1;
  },
  draw(ctx, app) {
    const W = app.W;
    const H = app.H;
    const s = this.sim;
    const h = s.hero;
    const t = app.time;
    drawGround(ctx, app, h.x, h.y);
    ctx.save();
    ctx.translate(W / 2 - h.x, H / 2 - h.y);
    const vis = (x, y, m = 140) => Math.abs(x - h.x) < W / 2 + m && Math.abs(y - h.y) < H / 2 + m;
    for (const g of s.gems) if (vis(g.x, g.y)) {
      ctx.fillStyle = g.v > 1 ? '#ff4d9d' : '#4cc9f0';
      ctx.beginPath(); ctx.moveTo(g.x, g.y - 12); ctx.lineTo(g.x + 9, g.y); ctx.lineTo(g.x, g.y + 12); ctx.lineTo(g.x - 9, g.y); ctx.closePath(); ctx.fill();
    }
    for (const c of s.chests) sprite(ctx, app.images.chest, c.x, c.y + Math.sin(t * 5) * 4, 80);
    const list = s.enemies.slice().sort((a, b) => a.y - b.y);
    for (const e of list) {
      if (!vis(e.x, e.y, 260)) continue;
      const sz = ENEMY[e.kind].size;
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      ctx.beginPath(); ctx.ellipse(e.x, e.y + sz * 0.4, sz * 0.35, sz * 0.12, 0, 0, 7); ctx.fill();
      const bob = e.kind === 'bat' ? Math.sin(t * 14 + e.x) * 6 : Math.abs(Math.sin(t * 8 + e.y)) * -5;
      sprite(ctx, app.images[e.kind], e.x, e.y + bob, sz, e.x < h.x ? 1 : -1, 0, e.kind !== 'boss' && Math.abs(e.x - h.x) < 70 && Math.abs(e.y - h.y) < 90 ? 0.5 : 1);
      if (e.flash > 0) { ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.beginPath(); ctx.arc(e.x, e.y + bob, e.r, 0, 7); ctx.fill(); }
      if (e.kind === 'boss') { fillRR(ctx, e.x - 110, e.y - sz * 0.62, 220, 16, 8, 'rgba(0,0,0,0.6)'); fillRR(ctx, e.x - 110, e.y - sz * 0.62, 220 * clamp(e.hp / e.maxHp, 0, 1), 16, 8, '#e63946'); }
    }
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath(); ctx.ellipse(h.x, h.y + 52, 40, 13, 0, 0, 7); ctx.fill();
    ctx.strokeStyle = `rgba(255,224,138,${0.55 + Math.sin(t * 6) * 0.25})`; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.ellipse(h.x, h.y + 52, 54, 18, 0, 0, 7); ctx.stroke();
    const blink = h.inv > 0 && Math.floor(t * 20) % 2 === 0;
    sprite(ctx, app.images.hero, h.x, h.y + Math.sin(t * 10) * (this.joy || Object.values(this.keys).some(Boolean) ? 4 : 1.5), 130, -h.face, 0, blink ? 0.45 : 1);
    for (const sh of s.shots) {
      ctx.fillStyle = 'rgba(180,120,255,0.35)';
      ctx.beginPath(); ctx.arc(sh.x, sh.y, 18, 0, 7); ctx.fill();
      ctx.fillStyle = '#f3e8ff';
      ctx.beginPath(); ctx.arc(sh.x, sh.y, 8, 0, 7); ctx.fill();
    }
    for (const [ox, oy] of s.orbPos || []) {
      ctx.fillStyle = 'rgba(255,120,0,0.4)';
      ctx.beginPath(); ctx.arc(ox, oy, 30, 0, 7); ctx.fill();
      ctx.fillStyle = '#ffd166';
      ctx.beginPath(); ctx.arc(ox, oy, 15, 0, 7); ctx.fill();
    }
    for (const b of s.bolts) {
      ctx.strokeStyle = `rgba(180,240,255,${1 - b.t * 4})`;
      ctx.lineWidth = 8;
      ctx.beginPath(); ctx.moveTo(b.x + 20, b.y - 600);
      for (let i = 1; i <= 6; i++) ctx.lineTo(b.x + (i % 2 ? -22 : 22) * (1 - i / 6), b.y - 600 + i * 100);
      ctx.stroke();
    }
    app.particles.draw(ctx);
    app.floats.draw(ctx);
    ctx.restore();
    if (this.hurtFlash > 0) { ctx.fillStyle = `rgba(255,0,40,${this.hurtFlash * 0.6})`; ctx.fillRect(0, 0, W, H); }
    // HUD
    const top = app.safeTop;
    fillRR(ctx, 0, 0, W, top + 44, 0, 'rgba(0,0,0,0.35)');
    fillRR(ctx, 20, top + 6, W - 40, 26, 13, 'rgba(0,0,0,0.5)');
    fillRR(ctx, 20, top + 6, Math.max(26, (W - 40) * (h.xp / h.next)), 26, 13, '#4cc9f0');
    text(ctx, 'Lv ' + h.lv, W / 2, top + 19, 22, '#fff', { stroke: '#000', strokeW: 5 });
    const remain = Math.max(0, app.tuning.runSeconds - s.time);
    const mm = Math.floor(s.time / 60);
    const ss = String(Math.floor(s.time % 60)).padStart(2, '0');
    text(ctx, `${mm}:${ss}`, W / 2, top + 80, 44, '#fff', { stroke: '#000', strokeW: 9 });
    text(ctx, s.bossSpawned ? '击败蘑菇王！' : `Boss 倒计时 ${Math.ceil(remain)}s`, W / 2, top + 122, 24, s.bossSpawned ? '#ff6b6b' : '#ffe08a', { stroke: '#000', strokeW: 6 });
    text(ctx, '击败 ' + s.kills, W - 100, top + 80, 28, '#fff', { stroke: '#000', strokeW: 6 });
    fillRR(ctx, 130, top + 62, 150, 22, 11, 'rgba(0,0,0,0.55)');
    fillRR(ctx, 130, top + 62, 150 * clamp(h.hp / h.maxHp, 0, 1), 22, 11, h.hp / h.maxHp < 0.3 ? '#ff4d4d' : '#57cc99');
    text(ctx, Math.ceil(h.hp) + '/' + h.maxHp, 205, top + 73, 18, '#fff', { stroke: '#000', strokeW: 4 });
    const boss = s.boss;
    if (boss) {
      fillRR(ctx, 160, top + 140, W - 320, 18, 9, 'rgba(0,0,0,0.6)');
      fillRR(ctx, 160, top + 140, (W - 320) * clamp(boss.hp / boss.maxHp, 0, 1), 18, 9, '#e63946');
      const bx = boss.x - h.x, by = boss.y - h.y;
      if (Math.abs(bx) > W / 2 - 60 || Math.abs(by) > H / 2 - 60) {
        const a = Math.atan2(by, bx), k = Math.min((W / 2 - 70) / Math.abs(Math.cos(a) || 1e-6), (H / 2 - 170) / Math.abs(Math.sin(a) || 1e-6));
        const ax = W / 2 + Math.cos(a) * k, ay = H / 2 + Math.sin(a) * k;
        ctx.save(); ctx.translate(ax, ay); ctx.rotate(a); ctx.fillStyle = '#ff3b3b'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 5;
        ctx.beginPath(); ctx.moveTo(34, 0); ctx.lineTo(-18, -26); ctx.lineTo(-8, 0); ctx.lineTo(-18, 26); ctx.closePath(); ctx.stroke(); ctx.fill(); ctx.restore();
        text(ctx, 'Boss', ax - Math.cos(a) * 58, ay - Math.sin(a) * 50, 24, '#fff', { stroke: '#600', strokeW: 6 });
      }
    }
    if (this.bossWarn > 0) {
      ctx.globalAlpha = Math.min(1, this.bossWarn);
      fillRR(ctx, 0, H * 0.32, W, 120, 0, 'rgba(120,0,0,0.6)');
      text(ctx, '⚠ 蘑菇王来袭 ⚠', W / 2, H * 0.32 + 60, 56, '#fff', { stroke: '#600', strokeW: 10 });
      ctx.globalAlpha = 1;
    }
    if (this.joy) {
      const R = app.tuning.joystickRadius;
      ctx.fillStyle = 'rgba(255,255,255,0.15)';
      ctx.beginPath(); ctx.arc(this.joy.ox, this.joy.oy, R, 0, 7); ctx.fill();
      const dx = this.joy.x - this.joy.ox;
      const dy = this.joy.y - this.joy.oy;
      const d = Math.hypot(dx, dy) || 1;
      const k = Math.min(1, R / d);
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.beginPath(); ctx.arc(this.joy.ox + dx * k, this.joy.oy + dy * k, R * 0.45, 0, 7); ctx.fill();
    } else if (this.state === 'play' && s.time < 4) {
      text(ctx, '按住屏幕拖动来移动，攻击是自动的', W / 2, H * 0.78, 30, '#fff', { stroke: '#000', strokeW: 7 });
    }
    if (this.state === 'play') { app.drawButtons(ctx); return; }
    ctx.fillStyle = 'rgba(5,10,5,0.66)';
    ctx.fillRect(0, 0, W, H);
    if (this.state === 'levelup') {
      text(ctx, '升级！选择一项能力', W / 2, H * 0.24, 50, '#ffe08a', { stroke: '#5a1e00', strokeW: 10 });
      app.drawButtons(ctx);
      this.choices.forEach((u, i) => {
        const y = H * 0.3 + i * 170;
        const lv = s.lvl(u.id);
        text(ctx, u.name, W / 2, y + 46, 40, '#fff', { stroke: 'rgba(0,0,0,0.4)', strokeW: 6 });
        text(ctx, `${u.desc}（Lv${lv}→${lv + 1}）`, W / 2, y + 98, 25, '#fff', { weight: 'normal' });
      });
      return;
    }
    const panel = (y, hh) => fillRR(ctx, 90, y, 540, hh, 40, 'rgba(255,250,240,0.96)');
    if (this.state === 'pause') { panel(H * 0.28, H * 0.48); text(ctx, '暂停中', W / 2, H * 0.34, 54, '#5a1e00'); }
    else if (this.state === 'revive') {
      panel(H * 0.28, H * 0.48);
      text(ctx, '小狐狸倒下了…', W / 2, H * 0.34, 50, '#c0392b');
      text(ctx, '看广告满血复活，并清空周围怪物', W / 2, H * 0.34 + 72, 28, '#5a1e00', { weight: 'normal' });
    } else if (this.state === 'over') {
      panel(H * 0.2, H * 0.66);
      text(ctx, this.win ? '击败蘑菇王！' : this.isNewBest ? '新纪录！' : '冒险结束', W / 2, H * 0.27, 56, this.win ? '#2a9d8f' : '#c0392b');
      sprite(ctx, app.images[this.win ? 'boss' : 'hero'], W / 2, H * 0.27 + 150, 170);
      text(ctx, `存活 ${mm}:${ss}　击败 ${s.kills}　等级 ${h.lv}`, W / 2, H * 0.27 + 280, 32, '#5a1e00');
      text(ctx, `最佳存活 ${Math.floor(app.data.bestTime || 0)} 秒`, W / 2, H * 0.27 + 330, 26, '#7a4a2a', { weight: 'normal' });
    }
    app.drawButtons(ctx);
  },
};

const game = createGame({
  id: 'fox-survivor',
  title: '狐火法师',
  shareTitle: '狐火法师：一只小狐狸 VS 一千只怪物，你能活几秒？',
  accent: '#ff7b00',
  loadingBg: '#1d2b1a',
  fadeColor: '#1d2b1a',
  assets,
  tuning,
  ads: { wechat: { rewarded: '', interstitial: '' }, douyin: { rewarded: '', interstitial: '' } },
  defaultData: { bestTime: 0, bestKills: 0, wins: 0, games: 0 },
  scenes: { title, play },
  start: 'title',
  hook: {
    state(app) {
      const inPlay = app.sceneName === 'play';
      const s = inPlay ? play.sim : null;
      return {
        x: s ? s.hero.x : 0, y: s ? s.hero.y : 0,
        hp: s ? s.hero.hp : 0, level: s ? s.hero.lv : 0, kills: s ? s.kills : 0, time: s ? +s.time.toFixed(2) : 0,
        enemies: s ? s.enemies.length : 0, boss: s ? s.bossSpawned : false, state: inPlay ? play.state : app.sceneName,
        upgrades: s ? Object.assign({}, s.ups) : {},
      };
    },
    action(a, app) {
      if (a.type === 'start') { app.go('play'); return { ok: true }; }
      if (app.sceneName !== 'play') return { ok: false, error: 'not playing' };
      const p = play;
      const s = p.sim;
      if (a.type === 'move') { p.forceMove = a.dx || a.dy ? [a.dx || 0, a.dy || 0] : null; return { ok: true }; }
      if (a.type === 'pickUpgrade') { p.pickUpgrade(a.index || 0); return { ok: true }; }
      if (a.type === 'grantLevels') { s.pendingLevels += a.n || 1; return { ok: true }; }
      if (a.type === 'skipTime') { s.time += a.seconds || 30; return { ok: true }; }
      if (a.type === 'spawnBoss') { s.time = app.tuning.runSeconds; return { ok: true }; }
      if (a.type === 'damage') { s.hero.hp = Math.max(1, s.hero.hp - (a.amount || 50)); return { ok: true }; }
      if (a.type === 'kill') { s.hero.hp = 0; s.events.push({ type: 'dead' }); return { ok: true }; }
      if (a.type === 'pause') { p.setState('pause'); return { ok: true }; }
      if (a.type === 'resume') { p.setState('play'); return { ok: true }; }
      return { ok: false, error: 'unknown action' };
    },
    selfTests(app) {
      const s = new Sim(app.tuning, 3);
      s.spawn('slime', 200, 0);
      for (let i = 0; i < 120; i++) s.step(1 / 60, 0, 0);
      const s2 = new Sim(app.tuning, 4);
      s2.step(1 / 60, 1, 0);
      return [
        { name: 'autoAttackKills', ok: s.kills >= 1, detail: 'kills=' + s.kills },
        { name: 'heroMoves', ok: s2.hero.x > 0, detail: 'x=' + s2.hero.x.toFixed(2) },
        { name: 'upgradeChoices', ok: s.choices(3).length === 3 && UPGRADES.length >= 8 },
        { name: 'spritesLoaded', ok: ['hero', 'slime', 'bat', 'skull', 'boss'].every((k) => !!app.images[k]) },
      ];
    },
  },
});
game.start();

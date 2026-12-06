// 游戏框架：资源加载、场景切换、主循环、按钮命中、Toast、模拟广告、存档、调参、OpenGame 测试钩子。
import { createPlatform, ENV } from './platform.js';
import { createAudio } from './audio.js';
import { Button, Tweens, Particles, Floats, text, fillRR, rr, FONT } from './draw.js';

export function createGame(def) {
  const platform = createPlatform({
    ads: (def.ads && def.ads[ENV]) || {},
    shareTitle: def.shareTitle || def.title,
    shareImage: def.shareImage || '',
    storagePrefix: def.id + '_',
  });
  const audio = createAudio(platform);
  const app = {
    def, platform, audio, env: ENV, ctx: platform.ctx, W: 720,
    get H() { return platform.H; },
    get safeTop() { return platform.safeTop; },
    get safeBottom() { return platform.safeBottom; },
    images: {}, scene: null, sceneName: '', phase: 'loading', result: null,
    time: 0, tick: 0, fps: 60, entities: 0, hidden: false,
    tweens: new Tweens(), particles: new Particles(), floats: new Floats(),
    shakeAmp: 0, toasts: [], mockAd: null, fade: 0, activeBtn: null,
    tuning: Object.assign({}, def.tuning || {}),
    data: Object.assign({}, def.defaultData || {}, platform.load('data', {})),
  };
  app.persist = () => platform.save('data', app.data);
  app.button = (o) => new Button(o);
  app.toast = (msg) => { app.toasts.push({ msg, t: 0 }); if (app.toasts.length > 3) app.toasts.shift(); };
  app.shake = (amp) => { app.shakeAmp = Math.max(app.shakeAmp, amp * (app.tuning.shakeScale === undefined ? 1 : app.tuning.shakeScale)); };
  app.go = (name, params = {}) => {
    if (app.scene && app.scene.exit) app.scene.exit(app);
    app.scene = def.scenes[name];
    app.sceneName = name;
    app.activeBtn = null;
    app.focusBtn = null;
    app.scene.buttons = app.scene.buttons || [];
    if (app.scene.enter) app.scene.enter(app, params);
    app.fade = 1;
  };
  app.drawButtons = (ctx, list) => {
    for (const b of list || app.scene.buttons) {
      b.draw(ctx, app.time);
      if (b === app.focusBtn && b.visible) {
        ctx.save(); rr(ctx, b.x - 7, b.y - 7, b.w + 14, b.h + 20, b.r + 7);
        ctx.lineWidth = 6; ctx.strokeStyle = '#ffd166'; ctx.stroke(); ctx.restore();
      }
    }
  };
  // Keyboard focus for canvas buttons: Tab / Shift+Tab cycles, Enter / Space activates the focused button.
  const focusables = () => (app.scene.buttons || []).filter((b) => b.visible && b.enabled && b.onTap);
  app.rewarded = (placement) => platform.showRewarded(placement);

  platform.on('toast', (m) => app.toast(m));
  platform.on('mockAd', ({ placement, resolve }) => { app.mockAd = { t: 0, dur: 2.2, placement, resolve }; app.adBlurred = false; });
  platform.on('hide', () => { app.hidden = true; if (app.mockAd) app.adBlurred = true; if (app.scene && app.scene.onHide) app.scene.onHide(app); });
  platform.on('show', () => { app.hidden = false; });
  platform.on('blur', () => { if (app.mockAd) app.adBlurred = true; if (app.scene && app.scene.onHide) app.scene.onHide(app); });
  platform.on('resize', () => { if (app.scene && app.scene.onResize) app.scene.onResize(app); });

  platform.on('pointer', (e) => {
    if (e.type === 'down') audio.unlock();
    if (app.mockAd || !app.scene) return;
    const btns = (app.scene.buttons || []).concat(app.ctaBtn ? [app.ctaBtn] : []);
    if (e.type === 'down') {
      for (let i = btns.length - 1; i >= 0; i--) {
        if (btns[i].hit(e.x, e.y)) { app.activeBtn = btns[i]; app.activeBtnId = e.id; btns[i].pressed = true; audio.sfx.click(); return; }
      }
    }
    // Only the finger that pressed a button drives it; other fingers keep reaching the scene (e.g. a joystick release).
    if (app.activeBtn && (e.id === undefined || app.activeBtnId === undefined || e.id === app.activeBtnId)) {
      const b = app.activeBtn;
      if (e.type === 'move') { b.pressed = b.hit(e.x, e.y); return; }
      if (e.type === 'up') {
        b.pressed = false;
        app.activeBtn = null;
        if (b.hit(e.x, e.y) && b.onTap) { platform.vibrate(); b.onTap(); }
      }
      return;
    }
    if (app.scene.pointer) app.scene.pointer(e, app);
  });

  platform.on('key', (e) => {
    audio.unlock();
    if (app.mockAd || !app.scene) return;
    if (e.type === 'down' && e.key === 'Tab') {
      const list = focusables();
      if (list.length) { const i = list.indexOf(app.focusBtn); app.focusBtn = list[i < 0 ? (e.shift ? list.length - 1 : 0) : (i + (e.shift ? -1 : 1) + list.length) % list.length]; }
      return;
    }
    if (e.type === 'down' && !e.repeat && (e.key === 'Enter' || e.key === ' ') && app.focusBtn && focusables().includes(app.focusBtn)) {
      audio.sfx.click(); app.focusBtn.onTap(); return;
    }
    if (app.scene.key && app.scene.key(e, app)) return;
    if (e.type === 'down' && !e.repeat && (e.key === 'Enter' || e.key === ' ')) {
      const b = (app.scene.buttons || []).slice().reverse().find((x) => x.primary && x.visible && x.enabled);
      if (b && b.onTap) { audio.sfx.click(); b.onTap(); }
    }
  });

  function update(dt) {
    app.time += dt;
    app.tick++;
    app.tweens.update(dt);
    app.particles.update(dt);
    app.floats.update(dt);
    app.shakeAmp *= Math.pow(0.0015, dt);
    if (app.shakeAmp < 0.3) app.shakeAmp = 0;
    app.fade = Math.max(0, app.fade - dt * 3.5);
    for (let i = app.toasts.length - 1; i >= 0; i--) { app.toasts[i].t += dt; if (app.toasts[i].t > 2.2) app.toasts.splice(i, 1); }
    if (app.mockAd) {
      app.mockAd.t += dt;
      if (app.mockAd.t >= app.mockAd.dur) {
        const r = app.mockAd.resolve; app.mockAd = null; audio.sfx.coin(); r(true);
        // If focus was lost while the ad ran, pause again after the reward callback resumes the scene.
        if (app.adBlurred) { app.adBlurred = false; setTimeout(() => { if (app.scene && app.scene.onHide) app.scene.onHide(app); }, 0); }
      }
      return;
    }
    if (app.scene && app.scene.update) app.scene.update(dt, app);
  }

  function draw() {
    const ctx = platform.ctx;
    const W = app.W;
    const H = app.H;
    ctx.setTransform(platform.scale, 0, 0, platform.scale, 0, 0);
    ctx.globalAlpha = 1;
    if (app.phase === 'loading') return drawLoading(ctx);
    ctx.save();
    if (app.shakeAmp) ctx.translate((Math.random() - 0.5) * app.shakeAmp, (Math.random() - 0.5) * app.shakeAmp);
    if (app.scene && app.scene.draw) app.scene.draw(ctx, app);
    if (platform.playable) {
      if (!app.ctaBtn) app.ctaBtn = new Button({ x: app.W - 216, y: app.safeTop - 4, w: 196, h: 72, r: 24, label: '下载完整版', size: 26, color: '#ff2d55', pulse: true, onTap: () => platform.cta() });
      app.ctaBtn.draw(ctx, app.time);
    }
    ctx.restore();
    let y = H * 0.42;
    for (const t of app.toasts) {
      const a = Math.min(1, t.t * 6, (2.2 - t.t) * 3);
      ctx.globalAlpha = a;
      ctx.font = `bold 30px ${FONT}`;
      const tw = ctx.measureText(t.msg).width, size = tw > 580 ? Math.max(18, Math.floor((30 * 580) / tw)) : 30;
      const w = Math.min(660, (tw * size) / 30 + 70);
      fillRR(ctx, W / 2 - w / 2, y - 34, w, 68, 34, 'rgba(20,16,32,0.86)');
      text(ctx, t.msg, W / 2, y, size, '#fff');
      y += 84;
    }
    ctx.globalAlpha = 1;
    if (app.mockAd) drawMockAd(ctx);
    if (app.fade > 0) { ctx.globalAlpha = app.fade; ctx.fillStyle = def.fadeColor || '#1b1030'; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1; }
  }

  let loaded = 0;
  let total = 1;
  function drawLoading(ctx) {
    const W = app.W;
    const H = app.H;
    ctx.fillStyle = def.loadingBg || '#1b1030';
    ctx.fillRect(0, 0, W, H);
    text(ctx, def.title, W / 2, H * 0.42, 64, '#fff', { stroke: 'rgba(0,0,0,0.3)' });
    fillRR(ctx, 140, H * 0.52, 440, 26, 13, 'rgba(255,255,255,0.18)');
    fillRR(ctx, 140, H * 0.52, 440 * Math.max(0.06, loaded / total), 26, 13, def.accent || '#ffb02e');
    text(ctx, '加载中… ' + Math.round((loaded / total) * 100) + '%', W / 2, H * 0.52 + 70, 28, 'rgba(255,255,255,0.8)', { weight: 'normal' });
  }

  function drawMockAd(ctx) {
    const W = app.W;
    const H = app.H;
    const m = app.mockAd;
    ctx.fillStyle = 'rgba(8,6,16,0.88)';
    ctx.fillRect(0, 0, W, H);
    const pw = 560;
    const ph = 420;
    const x = (W - pw) / 2;
    const y = (H - ph) / 2;
    fillRR(ctx, x, y, pw, ph, 36, '#fff');
    text(ctx, '激励视频广告位', W / 2, y + 80, 40, '#222');
    text(ctx, '（开发模式模拟，接入广告位 ID 后播放真实广告）', W / 2, y + 140, 22, '#888', { weight: 'normal' });
    rr(ctx, x + 60, y + 220, pw - 120, 28, 14);
    ctx.fillStyle = '#eee';
    ctx.fill();
    fillRR(ctx, x + 60, y + 220, (pw - 120) * Math.min(1, m.t / m.dur), 28, 14, '#ff4d6d');
    text(ctx, Math.max(0, Math.ceil(m.dur - m.t)) + ' 秒后发放奖励', W / 2, y + 320, 32, '#ff4d6d');
  }

  // —— OpenGame 测试钩子：Web 下供 playtest / capture_cover / tune 使用；小游戏下仅在 mock 测试环境（GameGlobal.__OG_MOCK__）安装。——
  function installHook() {
    const isWeb = ENV === 'web' && typeof window !== 'undefined';
    const target = isWeb ? window : typeof GameGlobal !== 'undefined' && GameGlobal.__OG_MOCK__ ? GameGlobal : null;
    if (!target) return;
    const hook = def.hook || {};
    // Mutating automation (sendAction, tuning.set) is only installed in mini-game mock tests or Web pages opened with ?test / ?debug.
    const testMode = !isWeb || /[?&](test|debug)(=|&|$)/.test(window.location.search);
    const omHook = {
      getState() {
        const s = (hook.state && hook.state(app)) || {};
        return Object.assign({
          selfId: 'player-1',
          players: { 'player-1': { connected: true, x: s.x || 0, y: s.y || 0, z: 0 } },
          phase: app.phase,
          result: app.result,
          scene: app.sceneName,
          movementThreshold: 0,
        }, s);
      },
      getStats() {
        return { fps: Math.round(app.fps), drawCalls: 0, triangles: 0, entities: app.entities + app.particles.list.length, tick: app.tick, audio: audio.getStats() };
      },
      sendAction: testMode ? undefined : () => ({ ok: false, error: 'test mode only: open the page with ?test' }),
      _sendAction(a) {
        if (!a || typeof a !== 'object') return { ok: false, error: 'action must be an object' };
        if (a.type === 'scene' && def.scenes[a.name]) { app.go(a.name, a.params || {}); return { ok: true }; }
        return hook.action ? hook.action(a, app) : { ok: false, error: 'unsupported' };
      },
      runSelfTests() {
        const results = [];
        const check = (name, ok, detail) => results.push({ name, ok: !!ok, detail: detail || '' });
        check('canvas', platform.canvas && platform.canvas.width > 0, platform.canvas.width + 'x' + platform.canvas.height);
        if (isWeb) check('noHorizontalOverflow', document.documentElement.scrollWidth <= window.innerWidth + 1, String(document.documentElement.scrollWidth));
        check('assetsLoaded', loaded === total, loaded + '/' + total);
        if (hook.selfTests) for (const r of hook.selfTests(app) || []) results.push(r);
        for (const r of results) r.passed = r.ok;
        return { ok: results.every((r) => r.ok), passed: results.every((r) => r.ok), checks: results };
      },
      ui: () => ({ H: app.H, scene: app.sceneName, focus: app.focusBtn && app.focusBtn.visible ? app.focusBtn.label : null, toasts: app.toasts.map((t) => t.msg), music: app.audio.musicPlaying ? app.audio.musicPlaying() : null, buttons: ((app.scene && app.scene.buttons) || []).filter((b) => b.visible).map((b) => ({ label: b.label, x: b.x, y: b.y, w: b.w, h: b.h, enabled: b.enabled })) }),
      tuning: {
        get: () => Object.assign({}, app.tuning),
        set: (id, value) => { if (!testMode) return false; if (id in app.tuning) { app.tuning[id] = value; if (def.onTune) def.onTune(app, id, value); return true; } return false; },
      },
    };
    if (testMode) omHook.sendAction = omHook._sendAction;
    delete omHook._sendAction;
    // Expose the automation hook read-only so page scripts cannot replace or patch it.
    try { Object.defineProperty(target, '__omGame', { value: Object.freeze(omHook), writable: false, configurable: true, enumerable: false }); } catch (e) { target.__omGame = omHook; }
    if (!isWeb || platform.playable) return;
    try {
      fetch('./tuning.json').then((r) => (r.ok ? r.json() : null)).then((j) => {
        if (j && Array.isArray(j.values)) for (const v of j.values) if (v.id in app.tuning) app.tuning[v.id] = v.value;
      }).catch(() => {});
    } catch (e) { /* ignore */ }
  }

  app.start = () => {
    installHook();
    const entries = Object.entries(def.assets || {});
    total = Math.max(1, entries.length);
    loaded = 0;
    let last = platform.now();
    const frame = () => {
      const now = platform.now();
      let dt = (now - last) / 1000;
      last = now;
      if (dt > 0.1) dt = 0.1;
      if (dt > 0) app.fps = app.fps * 0.95 + (1 / dt) * 0.05;
      if (!app.hidden) {
        try { update(dt); draw(); } catch (err) { if (typeof console !== 'undefined') console.error(err); }
      }
      platform.raf(frame);
    };
    platform.raf(frame);
    if (!entries.length) total = loaded = 1;
    const loads = entries.map(([k, src]) => platform.loadImage(src).then((im) => { app.images[k] = im; loaded++; }));
    if (def.font !== false) loads.push(platform.loadFont(def.font || 'assets/font.woff2'));
    Promise.all(loads).then(() => {
      loaded = total;
      app.phase = 'menu';
      if (def.onReady) def.onReady(app);
      app.go(def.start || 'title');
    });
    return app;
  };
  return app;
}

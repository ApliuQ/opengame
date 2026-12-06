// 平台适配层：把 Web、微信小游戏(wx)、抖音小游戏(tt) 的画布、触控、存储、广告、分享、震动、录屏统一成一套接口。
// 游戏逻辑只依赖本文件导出的 platform 对象，因此同一份代码可以直接打包到三个平台。
/* global wx, tt */

const hasTT = typeof tt !== 'undefined' && tt && typeof tt.createCanvas === 'function';
const hasWX = !hasTT && typeof wx !== 'undefined' && wx && typeof wx.createCanvas === 'function';
export const ENV = hasTT ? 'douyin' : hasWX ? 'wechat' : 'web';
const mini = hasTT ? tt : hasWX ? wx : null;

export const DESIGN_W = 720;
// 构建期常量：试玩广告包为 true（打包时由 esbuild define 注入），其余产物为 false，未注入时按 false 处理。
/* global __OG_PLAYABLE_BUILD__ */
const memStore = {};

function safeCall(fn, fallback) {
  try { return fn(); } catch (e) { return fallback; }
}

function createWebCanvas() {
  const root = document.getElementById('game') || document.body;
  let canvas = document.getElementById('game-canvas');
  if (!canvas) {
    canvas = document.createElement('canvas');
    canvas.id = 'game-canvas';
    root.appendChild(canvas);
  }
  canvas.style.touchAction = 'none';
  return canvas;
}

export function createPlatform(options = {}) {
  const cfg = Object.assign({ ads: {}, shareTitle: '', shareImage: '', storagePrefix: 'og_' }, options);
  const p = {
    env: ENV,
    canvas: null,
    ctx: null,
    W: DESIGN_W,
    H: 1280,
    scale: 1,
    dpr: 1,
    safeTop: 24,
    safeBottom: 16,
    capsuleLeft: DESIGN_W,
    listeners: { pointer: [], key: [], hide: [], show: [], resize: [], blur: [] },
    on(type, fn) { (this.listeners[type] || (this.listeners[type] = [])).push(fn); },
    emit(type, e) { for (const fn of this.listeners[type] || []) fn(e); },
  };

  if (mini) {
    const canvas = mini.createCanvas();
    const info = safeCall(() => (mini.getWindowInfo ? mini.getWindowInfo() : mini.getSystemInfoSync()), {}) || {};
    const sw = info.windowWidth || info.screenWidth || 375;
    const sh = info.windowHeight || info.screenHeight || 667;
    p.dpr = Math.min(info.pixelRatio || 2, 3);
    canvas.width = Math.round(sw * p.dpr);
    canvas.height = Math.round(sh * p.dpr);
    p.canvas = canvas;
    p.ctx = canvas.getContext('2d');
    p.scale = canvas.width / DESIGN_W;
    p.H = Math.round(sh * DESIGN_W / sw);
    const k = DESIGN_W / sw;
    const safe = info.safeArea || null;
    const statusTop = safe ? safe.top : (info.statusBarHeight || 20);
    const menu = safeCall(() => mini.getMenuButtonBoundingClientRect && mini.getMenuButtonBoundingClientRect(), null);
    p.safeTop = Math.round(Math.max(statusTop, menu && menu.bottom ? menu.bottom : statusTop + 32) * k) + 10;
    p.capsuleLeft = menu && menu.left ? Math.round(menu.left * k) - 8 : DESIGN_W - 200;
    p.safeBottom = safe ? Math.max(12, Math.round((sh - safe.bottom) * k) + 12) : 16;
    const toLogical = (t) => ({ x: t.clientX * k, y: t.clientY * k, id: t.identifier });
    const bind = (name, type) => mini[name] && mini[name]((e) => {
      for (const t of e.changedTouches || []) p.emit('pointer', Object.assign({ type }, toLogical(t)));
    });
    bind('onTouchStart', 'down');
    bind('onTouchMove', 'move');
    bind('onTouchEnd', 'up');
    bind('onTouchCancel', 'up');
    mini.onHide && mini.onHide(() => p.emit('hide'));
    mini.onShow && mini.onShow(() => p.emit('show'));
    safeCall(() => mini.showShareMenu && mini.showShareMenu({ withShareTicket: true, menus: ['shareAppMessage', 'shareTimeline'] }));
    safeCall(() => mini.onShareAppMessage && mini.onShareAppMessage(() => ({ title: cfg.shareTitle, imageUrl: cfg.shareImage })));
    safeCall(() => mini.onShareTimeline && mini.onShareTimeline(() => ({ title: cfg.shareTitle, imageUrl: cfg.shareImage })));
  } else {
    const canvas = createWebCanvas();
    p.canvas = canvas;
    p.ctx = canvas.getContext('2d');
    const layout = () => {
      const vw = window.innerWidth || 390;
      const vh = window.innerHeight || 844;
      // 宽屏时按 9:16 居中留边；手机竖屏时铺满，逻辑宽度固定 720。
      let cw = vw;
      let ch = vh;
      if (vh / vw < 1.5) cw = Math.round(vh / 1.7778);
      if (ch / cw > 2.3) ch = Math.round(cw * 2.3);
      p.dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.style.width = cw + 'px';
      canvas.style.height = ch + 'px';
      canvas.width = Math.round(cw * p.dpr);
      canvas.height = Math.round(ch * p.dpr);
      p.scale = canvas.width / DESIGN_W;
      p.H = Math.round(ch * DESIGN_W / cw);
      p.cssScale = cw / DESIGN_W;
      p.safeTop = 24;
      p.capsuleLeft = DESIGN_W - 190;
      p.emit('resize');
    };
    layout();
    window.addEventListener('resize', layout);
    const toLogical = (e) => {
      const r = canvas.getBoundingClientRect();
      return { x: (e.clientX - r.left) * DESIGN_W / r.width, y: (e.clientY - r.top) * DESIGN_W / r.width, id: e.pointerId || 0 };
    };
    canvas.addEventListener('pointerdown', (e) => { e.preventDefault(); safeCall(() => canvas.setPointerCapture(e.pointerId)); p.emit('pointer', Object.assign({ type: 'down' }, toLogical(e))); });
    canvas.addEventListener('pointermove', (e) => { p.emit('pointer', Object.assign({ type: 'move' }, toLogical(e))); });
    canvas.addEventListener('pointerup', (e) => { p.emit('pointer', Object.assign({ type: 'up' }, toLogical(e))); });
    canvas.addEventListener('pointercancel', (e) => { p.emit('pointer', Object.assign({ type: 'up' }, toLogical(e))); });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('keydown', (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' ', 'Space', 'Tab'].includes(e.key)) e.preventDefault();
      p.emit('key', { type: 'down', key: e.key, code: e.code, repeat: e.repeat, shift: e.shiftKey });
    });
    window.addEventListener('keyup', (e) => p.emit('key', { type: 'up', key: e.key, code: e.code }));
    document.addEventListener('visibilitychange', () => p.emit(document.hidden ? 'hide' : 'show'));
    // Key-up events are lost while the window is unfocused, so scenes must drop held input on blur.
    window.addEventListener('blur', () => p.emit('blur'));
  }

  p.raf = (fn) => (typeof requestAnimationFrame === 'function' ? requestAnimationFrame(fn) : (p.canvas.requestAnimationFrame ? p.canvas.requestAnimationFrame(fn) : setTimeout(() => fn(Date.now()), 16)));
  // 试玩广告（Playable Ad）CTA：按各投放渠道的约定依次尝试跳转应用商店，渠道 SDK 由投放平台在运行时注入。
  p.playable = __OG_PLAYABLE_BUILD__;
  p.openStore = p.cta = () => {
    if (!__OG_PLAYABLE_BUILD__) return null;
    const w = typeof window !== 'undefined' ? window : {};
    const url = w.__OG_STORE_URL__ || '';
    p.emit('cta');
    return safeCall(() => {
      if (w.playableSDK && w.playableSDK.openAppStore) return w.playableSDK.openAppStore();
      if (typeof w.openAppStore === 'function') return w.openAppStore();
      if (w.FbPlayableAd && w.FbPlayableAd.onCTAClick) return w.FbPlayableAd.onCTAClick();
      if (w.ExitApi && w.ExitApi.exit) return w.ExitApi.exit();
      if (w.mraid && w.mraid.open) return w.mraid.open(url);
      if (url && w.open) return w.open(url, '_blank');
      return null;
    }, null);
  };
  p.now = () => (typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now());

  p.loadImage = (src) => new Promise((resolve) => {
    const img = mini ? mini.createImage() : new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    const inline = !mini && typeof window !== 'undefined' && window.__OG_ASSET_MAP__;
    img.src = inline && inline[src] ? inline[src] : src;
  });

  // —— 存储 ——
  p.load = (key, fallback) => {
    const k = cfg.storagePrefix + key;
    const raw = safeCall(() => (mini ? mini.getStorageSync(k) : (__OG_PLAYABLE_BUILD__ ? memStore[k] : window.localStorage.getItem(k))), null);
    if (raw === null || raw === undefined || raw === '') return fallback;
    return safeCall(() => JSON.parse(raw), fallback);
  };
  p.save = (key, value) => {
    const k = cfg.storagePrefix + key;
    const raw = JSON.stringify(value);
    safeCall(() => (mini ? mini.setStorageSync(k, raw) : (__OG_PLAYABLE_BUILD__ ? (memStore[k] = raw) : window.localStorage.setItem(k, raw))));
  };

  p.vibrate = (strong) => {
    if (!p.load('vibrate', true)) return;
    if (mini) safeCall(() => (strong ? mini.vibrateLong && mini.vibrateLong({}) : mini.vibrateShort && mini.vibrateShort({ type: 'light' })));
    else safeCall(() => navigator.vibrate && navigator.vibrate(strong ? 40 : 12));
  };

  p.toast = (title) => {
    if (mini && mini.showToast) safeCall(() => mini.showToast({ title, icon: 'none' }));
    else p.emit('toast', title);
  };
  p.listeners.toast = [];

  p.share = (extra = {}) => {
    const title = extra.title || cfg.shareTitle;
    if (mini && mini.shareAppMessage) {
      safeCall(() => mini.shareAppMessage({ title, imageUrl: cfg.shareImage, query: extra.query || '' }));
      return Promise.resolve(true);
    }
    if (typeof navigator !== 'undefined' && navigator.share) {
      return navigator.share({ title, text: title, url: location.href }).then(() => true, () => false);
    }
    const msg = title + (typeof location !== 'undefined' ? ' ' + location.href : '');
    if (typeof navigator !== 'undefined' && navigator.clipboard && navigator.clipboard.writeText) {
      // Copying is not a confirmed share, so it resolves false and share-gated rewards stay locked.
      return navigator.clipboard.writeText(msg).then(() => { p.toast('战绩已复制到剪贴板，去粘贴分享吧'); return false; }, () => { p.toast('当前浏览器不支持分享'); return false; });
    }
    p.toast('当前浏览器不支持分享');
    return Promise.resolve(false);
  };
  // Bundled CJK fallback font for systems without Chinese fonts; resolves even on failure so loading never blocks.
  p.loadFont = (src) => new Promise((resolve) => {
    const done = () => resolve();
    setTimeout(done, 2500);
    try {
      if (mini && mini.loadFont) { mini.loadFont(src); return done(); }
      if (typeof FontFace === 'undefined' || typeof document === 'undefined') return done();
      new FontFace('OGSans', `url(${(window.__OG_ASSET_MAP__ && window.__OG_ASSET_MAP__[src]) || src})`).load().then((f) => { document.fonts.add(f); done(); }, done);
    } catch (e) { done(); }
  });

  // —— 广告：激励视频 / 插屏。广告位 ID 为空时走开发模式模拟，保证流程可测。——
  const adCache = {};
  p.adsConfigured = () => !!(cfg.ads && cfg.ads.rewarded);
  p.showRewarded = (placement = 'default') => {
    const unit = cfg.ads && cfg.ads.rewarded;
    if (mini && unit && mini.createRewardedVideoAd) {
      return new Promise((resolve) => {
        let ad = adCache.rewarded;
        if (!ad) {
          ad = adCache.rewarded = mini.createRewardedVideoAd({ adUnitId: unit });
        }
        let done = false;
        const finish = (ok) => { if (done) return; done = true; safeCall(() => ad.offClose(onClose)); safeCall(() => ad.offError(onError)); resolve(ok); };
        const onClose = (res) => finish(!res || res.isEnded !== false);
        const onError = () => { p.toast('广告暂时无法播放'); finish(false); };
        ad.onClose(onClose);
        ad.onError(onError);
        ad.show().catch(() => ad.load().then(() => ad.show()).catch(onError));
      });
    }
    if (!mini && typeof window !== 'undefined' && typeof window.__OG_AD_PROVIDER__ === 'function') {
      return Promise.resolve(window.__OG_AD_PROVIDER__('rewarded', placement)).then(Boolean, () => false);
    }
    // 开发/试玩模式：由引擎绘制约 2 秒的模拟广告覆盖层。
    return new Promise((resolve) => p.emit('mockAd', { placement, resolve }));
  };
  p.listeners.mockAd = [];
  let lastInterstitial = Date.now();
  p.showInterstitial = () => {
    const unit = cfg.ads && cfg.ads.interstitial;
    const now = Date.now();
    if (now - lastInterstitial < 90000) return;
    lastInterstitial = now;
    if (mini && unit && mini.createInterstitialAd) {
      safeCall(() => {
        const ad = adCache.inter || (adCache.inter = mini.createInterstitialAd({ adUnitId: unit }));
        ad.show().catch(() => {});
      });
    } else if (!mini && typeof window !== 'undefined' && typeof window.__OG_AD_PROVIDER__ === 'function') {
      safeCall(() => window.__OG_AD_PROVIDER__('interstitial', 'break'));
    }
  };

  // —— 抖音录屏分享：开局开始录制，结算时可一键发布视频。——
  let recorder = null;
  let videoPath = '';
  p.canRecord = () => hasTT && !!tt.getGameRecorderManager;
  p.recordStart = () => {
    if (!p.canRecord()) return;
    safeCall(() => {
      if (!recorder) {
        recorder = tt.getGameRecorderManager();
        recorder.onStop((res) => { videoPath = res.videoPath; });
      }
      videoPath = '';
      recorder.start({ duration: 60 });
    });
  };
  p.recordStop = () => { if (recorder) safeCall(() => recorder.stop()); };
  p.hasRecord = () => !!videoPath;
  p.shareRecord = () => {
    if (!hasTT || !videoPath) return Promise.resolve(false);
    return new Promise((resolve) => {
      const ok = safeCall(() => {
        tt.shareAppMessage({
          channel: 'video', title: cfg.shareTitle, extra: { videoPath, videoTopics: [cfg.shareTitle] },
          success: () => resolve(true), fail: () => resolve(false),
        });
        return true;
      }, false);
      if (!ok) resolve(false);
    });
  };

  p.createAudioContext = () => {
    if (mini) return safeCall(() => (mini.createWebAudioContext ? mini.createWebAudioContext() : null), null);
    const AC = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
    return AC ? safeCall(() => new AC(), null) : null;
  };

  return p;
}

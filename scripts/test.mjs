// 自动化测试：1) 纯逻辑确定性测试；2) 用 mock wx / tt 在 Node vm 中运行打包后的小游戏 game.js（冒烟 + 自检 + 前后台切换）；
// 3) 包体与外链检查。结果写入 dist/port-report.json。
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { generate as tilesGen, greedySolvable, verifySolution, solveMove, shuffleSolvable, freeTiles as tilesFree, insertSlot as tilesInsert, SLOTS as TILE_SLOTS } from '../games/panda-tiles/board.js';
import { generate as parkGen, solvable } from '../games/parking-jam/board.js';
import { World, DISHES, TRAY_DEPTH, mulberry32 } from '../games/meow-merge/world.js';
import { Sim } from '../games/fox-survivor/sim.js';
import { JumpWorld } from '../games/penguin-jump/world.js';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const DIST = path.join(ROOT, 'dist');
const games = fs.readdirSync(path.join(ROOT, 'games')).filter((g) => fs.existsSync(path.join(ROOT, 'games', g, 'main.js')));
const tuningOf = (id) => Object.fromEntries(JSON.parse(fs.readFileSync(path.join(ROOT, 'games', id, 'tuning.json'), 'utf8')).values.map((v) => [v.id, v.value]));
let failed = 0;
const results = [];
const check = (group, name, ok, detail = '') => {
  results.push({ group, name, ok: !!ok, detail });
  if (!ok) failed++;
  console.log(`${ok ? '✔' : '✘'} [${group}] ${name}${detail ? ' — ' + detail : ''}`);
};

// —— 1. 逻辑测试 ——
{
  const w = new World({ floor: 1000 });
  w.add(0, 300, 970);
  w.add(0, 340, 970);
  for (let i = 0; i < 10; i++) w.step(1 / 60);
  check('meow-merge', '同级合成', w.bodies.length === 1 && w.bodies[0].level === 1);
}
{
  let okAll = true;
  let solved = 0;
  for (let lv = 1; lv <= 20; lv++) {
    const tiles = tilesGen(lv);
    const cnt = {};
    for (const t of tiles) cnt[t.type] = (cnt[t.type] || 0) + 1;
    if (!Object.values(cnt).every((n) => n % 3 === 0)) okAll = false;
    if (greedySolvable(tiles) || (tiles.solution && verifySolution(tiles, tiles.solution))) solved++;
  }
  check('panda-tiles', '1-20 关牌数均为 3 的倍数', okAll);
  check('panda-tiles', '1-20 关均存在解', solved === 20, `${solved}/20`);
}
{
  let ok = 0;
  for (let lv = 1; lv <= 40; lv++) if (solvable(parkGen(lv))) ok++;
  check('parking-jam', '1-40 关全部可解', ok === 40, `${ok}/40`);
}
{
  // Always dropping in the centre must overflow the classic tray well before 300 drops.
  const t = tuningOf('meow-merge');
  const runs = [1, 2, 3].map((seed) => {
    const rng = mulberry32(seed), danger = 274, w = new World({ left: 40, right: 680, floor: danger + TRAY_DEPTH.classic, gravity: t.gravity, bounce: t.bounce });
    const wts = [30, 26, 20, 14, 10];
    let over = 0;
    for (let d = 0; d < 300; d++) {
      let r = rng() * 100, lv = 0; for (let i = 0; i < wts.length; i++) { r -= wts[i]; if (r <= 0) { lv = i; break; } }
      w.add(d < 3 ? d % 2 : lv, 360 + (rng() - 0.5) * 4, danger - DISHES[lv].r - 8, 260);
      for (let k = 0; k < Math.round(t.dropCooldown * 60); k++) {
        w.step(1 / 60); w.events.length = 0;
        over = w.bodies.some((b) => b.age > 1.2 && b.y - b.r < danger) ? over + 1 / 60 : Math.max(0, over - 2 / 60);
        if (over > t.dangerSeconds) return d;
      }
    }
    return 999;
  });
  check('meow-merge', 'centre-spam overflows the classic tray within 300 drops', runs.every((d) => d < 300), 'drops=' + runs.join(','));
}
{
  const t = tuningOf('fox-survivor');
  const s = new Sim(t, 7);
  for (let i = 0; i < 60 * 60; i++) {
    while (s.pendingLevels > 0) { s.pendingLevels--; const c = s.choices(1)[0]; if (c) s.apply(c.id || c); }
    s.step(1 / 60, Math.sin(i / 90), Math.cos(i / 130));
  }
  check('fox-survivor', '60 秒模拟：自动攻击有击杀', s.kills > 20, 'kills=' + s.kills);
}
{
  const t = tuningOf('fox-survivor');
  const run = (hz) => {
    const s = new Sim(t, 11);
    const frames = Math.round(90 * hz);
    for (let i = 0; i < frames && s.hero.hp > 0; i++) {
      while (s.pendingLevels > 0) { s.pendingLevels--; const c = s.choices(1)[0]; if (c) s.apply(c.id || c); }
      const seg = Math.floor(i / hz * 2);
      s.advance(1 / hz, Math.sin(seg * 1.7), Math.cos(seg * 2.3));
    }
    return `${s.kills}/${s.hero.lv}/${Math.round(s.hero.hp)}/${s.time.toFixed(3)}`;
  };
  const a = run(30), b = run(60), c = run(120);
  check('fox-survivor', 'fixed step: identical results at 30/60/120 Hz', a === b && b === c, `${a} | ${b} | ${c}`);
}
{
  const t = tuningOf('fox-survivor');
  const s = new Sim(t, 5);
  s.time = t.runSeconds;
  s.hero.hp = s.hero.maxHp = 1e9;
  s.advance(1 / 60, 0, 0);
  const spawned = s.bossSpawned && !!s.boss;
  for (let i = 0; i < 60 * 25; i++) s.advance(1 / 60, 1, 0);
  const b = s.boss;
  const d = b ? Math.hypot(b.x - s.hero.x, b.y - s.hero.y) : -1;
  check('fox-survivor', 'boss survives kiting and stays within re-engage range', spawned && !!b && d < 1400 && !s.bossDead, `heroX=${s.hero.x.toFixed(0)} dist=${d.toFixed(0)}`);
  b.hp = 1;
  for (let i = 0; i < 60 * 30 && !s.bossDead; i++) {
    while (s.pendingLevels > 0) { s.pendingLevels--; const c = s.choices(1)[0]; if (c) s.apply(c.id || c); }
    const bb = s.boss; const dx = bb ? bb.x - s.hero.x : 0, dy = bb ? bb.y - s.hero.y : 0, dl = Math.hypot(dx, dy) || 1;
    s.advance(1 / 60, dl > 260 ? dx / dl : 0, dl > 260 ? dy / dl : 0);
  }
  check('fox-survivor', 'boss can be re-engaged and killed after kiting', s.bossDead);
}
{
  // A kiting bot with default tuning, full boss HP, normal three-card level-ups and no revive must win.
  const t = tuningOf('fox-survivor');
  const PRI = ['multi', 'power', 'rate', 'orb', 'vital', 'pierce', 'bolt', 'speed', 'magnet'];
  const runs = [1, 2, 3, 4, 5, 6].map((seed) => {
    const s = new Sim(t, seed);
    let a = 0;
    for (let i = 0; i < 60 * 600 && s.hero.hp > 0 && !s.bossDead; i++) {
      while (s.pendingLevels > 0) { s.pendingLevels--; const c = s.choices(3).sort((x, y) => PRI.indexOf(x.id) - PRI.indexOf(y.id))[0]; if (c) s.apply(c.id); }
      const h = s.hero; let mx = 0, my = 0;
      for (const e of s.enemies) {
        if (e.dead) continue;
        const dx = h.x - e.x, dy = h.y - e.y, d = Math.hypot(dx, dy) || 1, R = e.kind === 'boss' ? 520 : 260;
        if (d < R) { const w = ((R - d) / R) * (e.kind === 'boss' ? 3 : 1); mx += (dx / d) * w; my += (dy / d) * w; }
      }
      let g = null, gd = 1e9;
      for (const q of s.gems) { const d = Math.hypot(q.x - h.x, q.y - h.y); if (d < gd) { gd = d; g = q; } }
      if (g && gd < 700) { mx += ((g.x - h.x) / gd) * 0.35; my += ((g.y - h.y) / gd) * 0.35; }
      a += 0.4 / 60; mx += Math.cos(a) * 0.15; my += Math.sin(a) * 0.15;
      const l = Math.hypot(mx, my); if (l > 1) { mx /= l; my /= l; }
      s.advance(1 / 60, mx, my);
    }
    return { win: s.bossDead && s.hero.hp > 0, time: s.time };
  });
  const wins = runs.filter((r) => r.win).length;
  check('fox-survivor', 'normal run: full-HP boss is beatable without revive', wins >= 5, `${wins}/6 wins, times ${runs.map((r) => r.time.toFixed(0)).join(',')}`);
}
{
  const t = tuningOf('penguin-jump');
  const reach = (t.jumpVelocity ** 2) / (2 * t.gravity);
  let worst = 0;
  for (let seed = 1; seed <= 20; seed++) {
    const w = new JumpWorld(t, 720, 1000, seed);
    w.fill(-60000);
    const ys = w.plats.map((p) => p.y).sort((a, b) => b - a);
    for (let i = 1; i < ys.length; i++) worst = Math.max(worst, ys[i - 1] - ys[i]);
  }
  check('penguin-jump', '6000 米内所有平台间距小于跳跃高度', worst < reach * 0.9, `maxGap=${worst.toFixed(0)} reach=${reach.toFixed(0)}`);
}
{
  const t = tuningOf('penguin-jump');
  const apex = (hz) => {
    const w = new JumpWorld(t, 720, 1000, 3);
    w.plats = [];
    const y0 = w.p.y;
    for (let i = 0; i < hz * 0.5; i++) w.advance(1 / hz, 0);
    return y0 - w.p.y;
  };
  const a30 = apex(30), a60 = apex(60), a144 = apex(144);
  check('penguin-jump', 'fixed step: rise after 0.5 s identical at 30/60/144 Hz', Math.abs(a30 - a60) < 1e-6 && Math.abs(a144 - a60) < 1e-6, `${a30.toFixed(1)} / ${a60.toFixed(1)} / ${a144.toFixed(1)}`);
  // With edge wrapping the farthest horizontal target is half the width; one jump must cover it.
  const w = new JumpWorld(t, 720, 1000, 3);
  w.plats = [];
  const x0 = w.p.x; let dx = 0, px = x0;
  for (let i = 0; i < 60 * (2 * t.jumpVelocity / t.gravity); i++) { w.advance(1 / 60, 1); let d = w.p.x - px; if (d < -360) d += 720; dx += d; px = w.p.x; }
  check('penguin-jump', 'one jump covers half the screen horizontally', dx >= 360, 'dx=' + dx.toFixed(0));
}

// —— 2. 小游戏 mock 运行 ——
function mockCtx() {
  const store = {};
  const grad = { addColorStop() {} };
  return new Proxy(store, {
    get(o, k) {
      if (k in o) return o[k];
      if (k === 'measureText') return (s) => ({ width: String(s).length * 20 });
      if (k === 'getImageData') return () => ({ data: new Uint8ClampedArray(4) });
      return () => grad;
    },
    set(o, k, v) { o[k] = v; return true; },
  });
}

async function runMini(plat, id) {
  const dir = path.join(DIST, plat, id);
  const code = fs.readFileSync(path.join(dir, 'game.js'), 'utf8');
  const handlers = {};
  const errors = [];
  let raf = [];
  const storage = {};
  const calls = [];
  const on = (n) => (fn) => { (handlers[n] = handlers[n] || []).push(fn); };
  const adObj = () => ({ onLoad() {}, onError() {}, onClose(fn) { this._c = fn; }, offClose() {}, load: () => Promise.resolve(), show() { calls.push('ad.show'); if (this._c) setTimeout(() => this._c({ isEnded: true }), 0); return Promise.resolve(); } });
  const api = {
    createCanvas: () => ({ width: 390, height: 844, getContext: () => mockCtx() }),
    createImage: () => { const im = { width: 0, height: 0, onload: null, onerror: null }; let s = ''; Object.defineProperty(im, 'src', { get: () => s, set: (v) => { s = v; const ok = fs.existsSync(path.join(dir, v)); setTimeout(() => { if (ok) { im.width = 256; im.height = 256; im.onload && im.onload(); } else im.onerror && im.onerror(new Error('missing ' + v)); }, 0); } }); return im; },
    getWindowInfo: () => ({ windowWidth: 390, windowHeight: 844, screenWidth: 390, screenHeight: 844, pixelRatio: 3, statusBarHeight: 47, safeArea: { top: 47, bottom: 810, left: 0, right: 390, width: 390, height: 763 } }),
    getSystemInfoSync: () => api.getWindowInfo(),
    getMenuButtonBoundingClientRect: () => ({ top: 51, bottom: 83, left: 296, right: 383, width: 87, height: 32 }),
    onTouchStart: on('touchstart'), onTouchMove: on('touchmove'), onTouchEnd: on('touchend'), onTouchCancel: on('touchcancel'),
    onShow: on('show'), onHide: on('hide'),
    onShareAppMessage: () => {}, onShareTimeline: () => {}, showShareMenu: () => {}, shareAppMessage: () => calls.push('share'),
    getStorageSync: (k) => storage[k] || '', setStorageSync: (k, v) => { storage[k] = v; },
    vibrateShort: () => calls.push('vibrate'), vibrateLong: () => calls.push('vibrate'),
    showToast: () => {}, createWebAudioContext: () => null,
    createRewardedVideoAd: adObj, createInterstitialAd: adObj,
    getGameRecorderManager: () => ({ start() { calls.push('rec.start'); }, stop() {}, onStart() {}, onStop() {}, onError() {} }),
  };
  const sandbox = { console: { log() {}, warn() {}, info() {}, error: (...a) => errors.push(a.join(' ')) }, setTimeout, clearTimeout, setInterval, clearInterval, Promise, performance: { now: () => now }, requestAnimationFrame: (fn) => raf.push(fn), __OG_MOCK__: true };
  sandbox[plat === 'wechat' ? 'wx' : 'tt'] = api;
  sandbox.GameGlobal = sandbox;
  let now = 0;
  const pump = async (n) => {
    for (let i = 0; i < n; i++) {
      now += 1000 / 60;
      const q = raf; raf = [];
      for (const fn of q) { try { fn(now); } catch (e) { errors.push(String(e && e.stack || e)); } }
      if (i % 20 === 0) await new Promise((r) => setTimeout(r, 0));
    }
  };
  const touch = (type, x, y) => (handlers[type] || []).forEach((f) => f({ touches: [{ clientX: x, clientY: y, identifier: 0 }], changedTouches: [{ clientX: x, clientY: y, identifier: 0 }] }));
  vm.createContext(sandbox);
  try { vm.runInContext(code, sandbox, { filename: `${plat}/${id}/game.js` }); } catch (e) { errors.push('boot: ' + e.message); }
  await pump(90);
  const hook = sandbox.__omGame;
  const g = `${plat}:${id}`;
  check(g, '启动并安装测试钩子', !!hook && raf.length > 0, errors[0] || '');
  if (!hook) return;
  check(g, '进入标题场景', hook.getState().scene === 'title', hook.getState().scene);
  touch('touchstart', 195, 640); touch('touchend', 195, 640);
  await pump(60);
  hook.sendAction({ type: 'scene', name: 'play' });
  await pump(120);
  check(g, '进入游戏场景', hook.getState().scene === 'play', hook.getState().scene);
  for (let i = 0; i < 6; i++) { touch('touchstart', 60 + i * 50, 500); await pump(8); touch('touchmove', 80 + i * 50, 520); touch('touchend', 80 + i * 50, 520); await pump(20); }
  (handlers.hide || []).forEach((f) => f()); await pump(10);
  (handlers.show || []).forEach((f) => f()); await pump(10);
  const st = hook.runSelfTests();
  check(g, '运行时自检', st.ok, st.checks.filter((c) => !c.ok).map((c) => c.name).join(',') || `${st.checks.length} 项通过`);
  check(g, '无运行时异常', errors.length === 0, errors.slice(0, 2).join(' | '));
}

const dirSize = (d) => fs.readdirSync(d).reduce((n, f) => { const p = path.join(d, f); return n + (fs.statSync(p).isDirectory() ? dirSize(p) : fs.statSync(p).size); }, 0);
const packages = {};
for (const id of games) {
  for (const plat of ['wechat', 'douyin']) {
    const dir = path.join(DIST, plat, id);
    const g = `${plat}:${id}`;
    if (!fs.existsSync(path.join(dir, 'game.js'))) { check(g, '产物存在', false, '请先 npm run build'); continue; }
    await runMini(plat, id);
    const size = dirSize(dir);
    const js = fs.readFileSync(path.join(dir, 'game.js'), 'utf8');
    const ext = (js.match(/https?:\/\/[^\s'"`)]+/g) || []).filter((u) => !u.includes('w3.org'));
    check(g, '主包 ≤ 4MB', size <= 4 * 1024 * 1024, (size / 1024).toFixed(0) + ' KB');
    check(g, '无外部网络资源引用', ext.length === 0, ext.slice(0, 3).join(' '));
    for (const f of ['game.js', 'game.json', 'project.config.json']) check(g, `包含 ${f}`, fs.existsSync(path.join(dir, f)));
    (packages[id] = packages[id] || {})[plat] = { bytes: size, path: `dist/${plat}/${id}` };
  }
  const pf = path.join(DIST, 'playable', id + '.html');
  if (fs.existsSync(pf)) {
    const html = fs.readFileSync(pf, 'utf8');
    const size = fs.statSync(pf).size;
    check(`playable:${id}`, '单文件 ≤ 5MB', size <= 5 * 1024 * 1024, (size / 1024).toFixed(0) + ' KB');
    check(`playable:${id}`, '资源全部内联', !/src=["']assets\//.test(html));
    check(`playable:${id}`, '包含 CTA 接口', html.includes('__OG_PLAYABLE__') && html.includes('openAppStore'));
    (packages[id] = packages[id] || {}).playable = { bytes: size, path: `dist/playable/${id}.html` };
  }
}

fs.mkdirSync(DIST, { recursive: true });
{
  // Panda Tiles: after a few picks and a shuffle, following the solver hint clears the level without overflow.
  const rnd = mulberry32(99);
  for (const [level, seed] of [[2], [9], [12], [9, 20400]]) {
    const tiles = tilesGen(level, seed);
    const tray = [], buffer = [];
    for (let i = 0; i < 2; i++) { const f = tilesFree(tiles); const t = f[Math.floor(rnd() * f.length)]; t.gone = true; tilesInsert(tray, { type: t.type, src: t }); }
    const shuffled = shuffleSolvable(tiles, tray, buffer, rnd);
    let steps = 0, overflow = false;
    for (let m = solveMove(tiles, tray, buffer); m && steps < 400; m = solveMove(tiles, tray, buffer), steps++) {
      m.tile.gone = true;
      tilesInsert(tray, { type: m.tile.type, src: m.tile });
      if (tray.length >= TILE_SLOTS) { overflow = true; break; }
    }
    const clear = tiles.every((t) => t.gone) && !tray.length;
    check('panda-tiles', `level ${level}${seed ? ' daily' : ''}: shuffle stays solvable and hints clear the board`, shuffled && clear && !overflow, `steps=${steps}`);
  }
}
fs.writeFileSync(path.join(DIST, 'port-report.json'), JSON.stringify({ generatedAt: new Date().toISOString(), passed: failed === 0, failed, packages, results }, null, 2) + '\n');
console.log(`\n${results.length - failed}/${results.length} 通过${failed ? '，失败 ' + failed : ''}。报告：dist/port-report.json`);
process.exit(failed ? 1 : 0);

// Entry point: renderer, archipelago scene, chase camera, boat controls, fishing/dock flow, menus and the OpenGame automation hook.
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { Sim, CFG, FISH, RELICS, UPGRADES, DOCKS, MAP, DIFF } from './sim/sim.js';
import { botAct } from './sim/bot.js';
import { makeOcean, waveHeight } from './render/ocean.js';
import { buildWorld } from './render/world.js';
import { makeBoat, makeStalker } from './render/boat.js';
import { Audio } from '../../staff-legend/src/audio.js';
import { HarborUI } from './ui.js';

const params = new URLSearchParams(location.search);
const store = {
  get(k, d) { try { const v = localStorage.getItem('fogHarbor.' + k); return v ? JSON.parse(v) : d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem('fogHarbor.' + k, JSON.stringify(v)); } catch { /* storage unavailable */ } }
};
const canvas = document.getElementById('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
const gl = renderer.getContext(), dbg = gl.getExtension('WEBGL_debug_renderer_info');
const GPU = dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
const software = /swiftshader|llvmpipe|software|basic render/i.test(GPU);
const settings = Object.assign({ quality: software ? 'low' : 'high', master: 0.8, music: 0.5, sfx: 0.9, bloom: true, fps: false, difficulty: 'normal' }, store.get('settings', {}));
renderer.setPixelRatio(Math.min(devicePixelRatio, settings.quality === 'low' ? 0.75 : 1.25)); renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0; renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.info.autoReset = false;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(55, innerWidth / innerHeight, 0.5, 2000);
const world = buildWorld(scene, settings.quality), ocean = makeOcean(scene, settings.quality), boat = makeBoat(scene), stalker = makeStalker(scene);
const composer = new EffectComposer(renderer); composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.5, 0.5, 0.9); composer.addPass(bloom); composer.addPass(new OutputPass());
addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); composer.setSize(innerWidth, innerHeight); });
const audio = new Audio();
const ZONE_OF = Object.fromEntries(Object.entries(FISH).map(([k, f]) => [k, f.zone]));

const G = { mode: 'title', sim: null, demo: null, auto: params.has('autoplay'), frames: 0, fps: 60, errors: [], best: store.get('best', null), time: 0, hurt: 0, attackT: 0, prompt: '', zoneOf: (sp) => ZONE_OF[sp] || 'shallows',
  cam: { yaw: 0, pitch: 0.32, dist: 22, drag: false }, endT: 0, shake: 0 };
addEventListener('error', (e) => G.errors.push(String(e.message)));
addEventListener('unhandledrejection', (e) => G.errors.push(String(e.reason)));
const keys = new Set(), edge = new Set();
addEventListener('keydown', (e) => { if (!keys.has(e.code)) edge.add(e.code); keys.add(e.code); if (['Space', 'Tab', 'ArrowUp', 'ArrowDown'].includes(e.code)) e.preventDefault(); });
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('blur', () => keys.clear());
const NAV = { up: ['ArrowUp'], down: ['ArrowDown'], left: ['ArrowLeft'], right: ['ArrowRight'], confirm: ['Enter', 'NumpadEnter'], pause: ['Escape'] };
const nav = { lastDevice: 'kbm', pressed: (n) => (NAV[n] || []).some((k) => edge.has(k)) };
const act = (fn) => () => { const s = G.sim; if (!s || G.mode !== 'play') return false; const r = fn(s); consume(s); return r; };
const ui = new HarborUI(document.getElementById('ui'), {
  sellAll: act((s) => s.sellAll()), repair: act((s) => s.repair()), deliver: act((s) => s.deliver()), leave: act((s) => s.leave()),
  buy: (id) => act((s) => s.buy(id))(), item: (id) => act((s) => (s.phase === 'dock' ? s.sell(id) || s.discard(id) : s.discard(id)))()
});
ui.menu.onSound = () => audio.play('ui');
function applySettings() {
  audio.vol.master = settings.master; audio.vol.music = settings.music; audio.vol.sfx = settings.sfx; audio.apply();
  bloom.enabled = settings.bloom; ui.el.fps.style.display = settings.fps ? 'block' : 'none'; store.set('settings', settings);
}
applySettings();

function consume(s) {
  const title = G.mode === 'title';
  for (const e of s.events) {
    if (title) continue;
    switch (e.type) {
      case 'dawn': ui.center(`第 ${e.day} 天`, 2.2, '#ffe8b0'); audio.play('shrine'); break;
      case 'crash': ui.toast('撞上礁石！船体受损'); G.hurt = 0.7; G.shake = 0.6; audio.play('hitHeavy'); break;
      case 'stalk': ui.toast('…有东西在雾里盯着你。快回到灯光下！', 3); audio.play('roar'); break;
      case 'stalkLost': ui.toast('它沉回了深处。'); break;
      case 'attack': G.attackT = 1.6; G.hurt = 1; G.shake = 1.2; ui.toast('深渊之物撞击了船体！'); audio.play('hitHeavy'); break;
      case 'sink': ui.center('船沉了', 2.5, '#ff6a5a'); ui.toast(`货物全失，被拖回雾港，罚金 $${e.fine}`, 3.5); audio.play('death'); break;
      case 'cast': audio.play('swing'); break;
      case 'hit': audio.play('perfect'); break;
      case 'miss': audio.play('clang'); break;
      case 'escape': ui.toast(`${e.name || '鱼'} 挣脱了`); break;
      case 'catch': ui.toast(`钓到 ${e.name}！价值 $${e.value}${e.aberrant ? ' · 异化品种' : ''}`); audio.play('pickup'); break;
      case 'relicFound': ui.center(e.name, 2.4, '#7affd0'); ui.toast('打捞到沉船遗物！带回雾港交给守灯人'); audio.play('victory'); break;
      case 'full': ui.toast('货舱放不下了——靠岸卖鱼或丢弃货物（Tab）'); break;
      case 'needRod': ui.toast('这里的鱼需要更好的钓竿'); break;
      case 'needDredge': ui.toast(`需要 ${e.need} 级打捞吊臂`); break;
      case 'dock': audio.play('shrine'); ui.story(''); break;
      case 'sell': audio.play('pickup', 0.6); break;
      case 'upgrade': ui.toast(`${UPGRADES[e.id].name} 升到 Lv${e.lv + 1}`); audio.play('focus'); break;
      case 'repair': ui.toast('船体修好了'); audio.play('focus'); break;
      case 'relic': ui.story(`「${e.name}」${e.story}`); ui.toast(`交付遗物 ${e.n} / ${CFG.relics}`); break;
      case 'victory': G.endT = 4; ui.center('雾散了', 3.5, '#ffe8b0'); audio.play('victory'); break;
    }
  }
  s.events.length = 0;
}

function startRun(seed) {
  G.sim = new Sim({ seed: seed ?? ((Date.now() % 100000) | 0), difficulty: settings.difficulty });
  Object.assign(G, { mode: 'play', endT: 0, attackT: 0, hurt: 0 }); ui.menu.close(); ui.showHud(true); ui.sig = '';
  ui.center('雾 港', 2.2, '#e8fff8'); ui.toast('W/S 油门 · A/D 转向 · 驶向水花处按 F 下钩', 5);
}
const DIFFS = ['easy', 'normal', 'hard'], DN = { easy: '休闲', normal: '渔夫', hard: '深渊' }, QUAL = ['low', 'medium', 'high'], QN = { low: '低', medium: '中', high: '高' };
const pct = (v) => Math.round(v * 100) + '%';
function cycle(list, k, d) { settings[k] = list[(list.indexOf(settings[k]) + d + list.length) % list.length]; applySettings(); }
function settingsMenu(back) {
  const vol = (k) => (d) => { settings[k] = Math.round(Math.max(0, Math.min(1, settings[k] + d * 0.1)) * 10) / 10; applySettings(); };
  ui.menu.open({ title: '设置', back, hint: '← → 调整 · Esc 返回', items: [
    { label: '画质（重启生效）', value: () => QN[settings.quality], adjust: (d) => cycle(QUAL, 'quality', d) },
    { label: '主音量', value: () => pct(settings.master), adjust: vol('master') }, { label: '音乐', value: () => pct(settings.music), adjust: vol('music') }, { label: '音效', value: () => pct(settings.sfx), adjust: vol('sfx') },
    { label: '泛光', value: () => (settings.bloom ? '开' : '关'), adjust: () => { settings.bloom = !settings.bloom; applySettings(); } },
    { label: '显示帧率', value: () => (settings.fps ? '开' : '关'), adjust: () => { settings.fps = !settings.fps; applySettings(); } },
    { label: '返回', act: back }] });
}
function rulesMenu(back) {
  ui.menu.open({ title: '航海手册', back, html: `<div class="info">W / S：油门与倒车　A / D：转向　鼠标拖动：环视　滚轮：缩放<br>驶近水花减速后按 F 下钩；指针扫过亮区时按空格收线，达到次数即上钩，失误三次鱼会逃走（Q 放弃）。<br>鱼会自动装入货舱（Tab 查看，点击丢弃）。在码头按 E 靠岸：卖鱼、修船、升级引擎 / 船体 / 钓竿 / 货舱 / 船灯 / 打捞吊臂。<br>入夜后起雾下雨，远离灯光恐慌会上升；恐慌过高时深渊之物会出现，几秒内不回到灯光下就会撞船。<br>四片海域：浅湾、珊瑚礁、红树沼泽、寒鸦深渊。用打捞吊臂打捞 5 件沉船遗物交给雾港守灯人即可通关。</div>`, items: [{ label: '返回', act: back }] });
}
function titleMenu() {
  G.mode = 'title'; ui.showHud(false); G.sim = null; G.demo = new Sim({ seed: 3, difficulty: 'easy' }); G.demo.t = 0.5;
  ui.menu.open({ title: '雾港渔夫', big: true, sub: '深 海 秘 闻', hint: '↑ ↓ 选择 · ← → 调整 · Enter 确认', items: [
    { label: '出海', act: () => startRun() },
    { label: '难度', value: () => DN[settings.difficulty], adjust: (d) => cycle(DIFFS, 'difficulty', d) },
    { label: '设置', act: () => settingsMenu(titleMenu) }, { label: '航海手册', act: () => rulesMenu(titleMenu) },
    ...(window.desktop ? [{ label: '退出游戏', act: () => window.desktop.quit() }] : [])],
    info: G.best ? `最佳：${G.best.days} 天揭开谜底 · 钓获 ${G.best.caught} 条` : '' });
}
function pauseMenu() {
  G.mode = 'pause'; audio.suspend(true);
  ui.menu.open({ title: '暂停', back: resume, items: [
    { label: '继续', act: resume }, { label: '重新开始', act: () => { audio.suspend(false); startRun(); } },
    { label: '设置', act: () => settingsMenu(pauseMenu) }, { label: '航海手册', act: () => rulesMenu(pauseMenu) },
    { label: G.auto ? '关闭自动驾驶' : '开启自动驾驶', act: () => { G.auto = !G.auto; pauseMenu(); } }, { label: '返回标题', act: () => { audio.suspend(false); titleMenu(); } }] });
}
function resume() { G.mode = 'play'; audio.suspend(false); ui.menu.close(); }
function resultsMenu() {
  const s = G.sim; G.mode = 'results'; ui.showHud(false);
  if (!G.best || s.day < G.best.days) { G.best = { days: s.day, caught: s.stats.caught }; store.set('best', G.best); }
  const kinds = Object.keys(s.stats.journal).length;
  ui.menu.open({ title: '雾散了', sub: `${DN[settings.difficulty]} · 第 ${s.day} 天 · 5 件遗物全部归位`,
    html: `<div class="info">钓获 ${s.stats.caught} 条（图鉴 ${kinds} / ${Object.keys(FISH).length} 种，异化 ${s.stats.aberrant}）· 收入 $${s.stats.earned}<br>最值钱的一条：${s.stats.best ? `${s.stats.best.name} $${s.stats.best.value}` : '—'} · 触礁 ${s.stats.crashes} · 遇袭 ${s.stats.attacks} · 沉船 ${s.stats.sinks}<br>守灯人重新点亮了晨星号的航灯。深处的东西，暂时睡去了。</div>`,
    items: [{ label: '再次出海', act: () => startRun() }, { label: '返回标题', act: titleMenu }] });
}
canvas.addEventListener('pointerdown', (e) => { audio.unlock(); if (e.button === 0 || e.button === 2) G.cam.drag = { x: e.clientX, y: e.clientY }; });
addEventListener('pointerup', () => (G.cam.drag = false));
addEventListener('pointermove', (e) => { const d = G.cam.drag; if (!d) return; G.cam.yaw -= (e.clientX - d.x) * 0.005; G.cam.pitch = Math.max(0.08, Math.min(1.2, G.cam.pitch + (e.clientY - d.y) * 0.004)); d.x = e.clientX; d.y = e.clientY; });
canvas.addEventListener('wheel', (e) => { G.cam.dist = Math.max(10, Math.min(60, G.cam.dist + Math.sign(e.deltaY) * 2.5)); }, { passive: true });
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
function input(s) {
  if (nav.pressed('pause')) { if (s.phase === 'dock') s.leave(); else pauseMenu(); return {}; }
  if (edge.has('Tab')) ui.cargoOpen = !ui.cargoOpen;
  if (s.phase === 'fish') { if (edge.has('Space')) s.press(); if (edge.has('KeyQ')) s.cancelFish(); return {}; }
  if (s.phase === 'dock') { if (edge.has('KeyE')) s.leave(); return {}; }
  if (edge.has('KeyF')) s.startFish();
  if (edge.has('KeyE')) s.enterDock();
  const k = (c) => keys.has(c);
  return { throttle: (k('KeyW') || k('ArrowUp') ? 1 : 0) - (k('KeyS') || k('ArrowDown') ? 1 : 0), steer: (k('KeyA') || k('ArrowLeft') ? 1 : 0) - (k('KeyD') || k('ArrowRight') ? 1 : 0) };
}
function promptFor(s) {
  if (s.phase !== 'sail') return '';
  const r = s.relicNear(); if (r) return s.dredge() >= r.dredge ? `<kbd>F</kbd>打捞 ${r.name}` : `${r.name} · 需要 ${r.dredge} 级打捞吊臂`;
  if (s.spotNear()) return Math.abs(s.boat.v) > CFG.fishMaxSpeed ? '减速后下钩' : '<kbd>F</kbd>下钩';
  const d = s.dockNear(); if (d) return `<kbd>E</kbd>靠岸 ${d.name}`;
  return '';
}
const STEP = 1 / 30, camPos = new THREE.Vector3(), look = new THREE.Vector3(), cast = new THREE.Vector3();
let last = performance.now(), acc = 0, fpsT = 0, fpsN = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000); last = now; G.time += dt; G.frames++;
  fpsT += dt; fpsN++; if (fpsT > 0.5) { G.fps = Math.round(fpsN / fpsT); fpsT = 0; fpsN = 0; if (settings.fps) ui.el.fps.textContent = `${G.fps} FPS · ${renderer.info.render.calls} draws · ${GPU}`; }
  const s = G.mode === 'title' ? G.demo : G.sim;
  let inp = {};
  if (G.mode === 'play' && s) { if (G.auto) { if (nav.pressed('pause')) pauseMenu(); } else inp = input(s); }
  else ui.menu.nav(nav);
  edge.clear();
  if (s && (G.mode === 'play' || G.mode === 'title')) {
    acc += dt * (params.has('fast') && G.auto ? 8 : 1);
    while (acc >= STEP && (G.mode === 'play' || G.mode === 'title')) { acc -= STEP; const i = G.mode === 'title' || G.auto ? botAct(s, STEP) : inp; s.step(STEP, i); consume(s); }
    G.prompt = promptFor(s);
    if (G.endT > 0 && (G.endT -= dt) <= 0) resultsMenu();
  } else acc = 0;
  G.hurt = Math.max(0, G.hurt - dt); G.attackT = Math.max(0, G.attackT - dt); G.shake = Math.max(0, G.shake - dt);
  if (s) {
    const b = s.boat, y = waveHeight(b.x, b.z, G.time);
    const roll = (waveHeight(b.x + Math.cos(b.h), b.z - Math.sin(b.h), G.time) - y) * 0.5, pitch = -(waveHeight(b.x + Math.sin(b.h) * 2, b.z + Math.cos(b.h) * 2, G.time) - y) * 0.25;
    const title = G.mode === 'title', dock = s.phase === 'dock', yaw = b.h + Math.PI + G.cam.yaw + (title ? G.time * 0.05 : dock ? -1.9 : 0), dist = title ? 34 : dock ? 26 : G.cam.dist, p = title ? 0.22 : dock ? 0.3 : G.cam.pitch;
    camPos.set(b.x + Math.sin(yaw) * Math.cos(p) * dist, Math.max(2.5, y + 3 + Math.sin(p) * dist), b.z + Math.cos(yaw) * Math.cos(p) * dist);
    camera.position.lerp(camPos, 1 - Math.exp(-dt * 4)); if (G.shake > 0) camera.position.y += Math.sin(G.time * 60) * G.shake * 0.4;
    look.set(b.x, y + 2, b.z); camera.lookAt(look);
    const fx = b.x + Math.sin(b.h) * 6 + Math.cos(b.h) * 2, fz = b.z + Math.cos(b.h) * 6 - Math.sin(b.h) * 2; cast.set(fx, waveHeight(fx, fz, G.time), fz);
    const night = world.update(dt, G.time, s, camera.position, s.panic);
    ocean.update(G.time, camera.position, night, 1 + night * 0.5);
    boat.update(dt, b, y, roll, pitch, s.phase === 'fish', cast, night, s.up.lamp);
    stalker.update(dt, b, s.warn > 0, G.attackT, G.time);
    if (!title) ui.update(dt, s, G);
  }
  audio.setMusic(s && s.warn > 0 ? 'boss' : 'calm'); audio.update();
  renderer.info.reset(); if (settings.bloom) composer.render(); else renderer.render(scene, camera);
}
window.__omGame = {
  tuning: { CFG, FISH, RELICS, UPGRADES, DOCKS, DIFF },
  getState() { const s = G.sim; return Object.assign({ mode: G.mode, gpu: GPU, software, fps: G.fps, draws: renderer.info.render.calls, errors: G.errors.slice(), auto: G.auto, menu: ui.menu.cur ? ui.menu.cur.title : null }, s ? s.summary() : {}); },
  getStats() { return Object.assign({ fps: G.fps, drawCalls: renderer.info.render.calls, errors: G.errors.slice() }, G.sim ? G.sim.stats : {}); },
  sendAction(a = {}) {
    if (a.type === 'start') { startRun(a.seed); return true; }
    if (a.type === 'auto') { G.auto = !!a.on; return true; }
    if (a.type === 'title') { titleMenu(); return true; }
    const s = G.sim; if (!s) return false;
    if (a.type === 'teleport') { Object.assign(s.boat, { x: a.x, z: a.z, v: 0 }); if (a.h != null) s.boat.h = a.h; return true; }
    if (a.type === 'time') { s.t = a.t; return true; }
    if (a.type === 'money') { s.money = a.v; return true; }
    if (a.type === 'panic') { s.panic = a.v; return true; }
    const fn = { fish: 'startFish', press: 'press', cancel: 'cancelFish', dock: 'enterDock', leave: 'leave', sellAll: 'sellAll', repair: 'repair', deliver: 'deliver' }[a.type];
    if (fn) { const r = s[fn](); consume(s); return r; }
    if (a.type === 'buy') { const r = s.buy(a.id); consume(s); return r; }
    return false;
  },
  spots() { return MAP.spots.map((p) => ({ id: p.id, x: p.x, z: p.z, zone: p.zone, stock: G.sim ? G.sim.stock[p.id] : 0 })); },
  runSelfTests() {
    const r = []; const ok = (n, c) => r.push({ name: n, pass: !!c });
    const a = new Sim({ seed: 7 }), b = new Sim({ seed: 7 }); for (let i = 0; i < 900; i++) { a.step(STEP, botAct(a, STEP)); b.step(STEP, botAct(b, STEP)); }
    ok('deterministic', JSON.stringify(a.summary()) === JSON.stringify(b.summary()));
    ok('moved', Math.hypot(a.boat.x, a.boat.z - 34) > 5); ok('finite', Number.isFinite(a.boat.x + a.boat.z + a.money));
    ok('gpu', !software); ok('noErrors', G.errors.length === 0);
    const pass = r.every((x) => x.pass); return { pass, ok: pass, results: r };
  }
};
titleMenu();
if (G.auto) startRun(params.has('seed') ? +params.get('seed') : undefined);
requestAnimationFrame(frame);

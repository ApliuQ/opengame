// Orbit Factory entry: renderer, orbit camera, mouse/keyboard building (drag-to-lay belts, erase, rotate, pipette), menus, autosave, autoplay bot and the OpenGame automation hook.
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { Sim, W, H, HUB, DIRS, ITEMS, BUILD, RECIPES, RECIPE_ORDER, MILESTONES, SMELT, DIFF, CFG } from './sim/sim.js';
import { Bot } from './sim/bot.js';
import { buildWorld, wx, wz } from './render/world.js';
import { Factory } from './render/factory.js';
import { Audio } from '../../staff-legend/src/audio.js';
import { FactoryUI, sw } from './ui.js';

const params = new URLSearchParams(location.search);
const store = { get(k, d) { try { const v = localStorage.getItem('orbitFactory.' + k); return v ? JSON.parse(v) : d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('orbitFactory.' + k, JSON.stringify(v)); } catch { /* storage unavailable */ } }, del(k) { try { localStorage.removeItem('orbitFactory.' + k); } catch { /* ignore */ } } };
const canvas = document.getElementById('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
const gl = renderer.getContext(), dbg = gl.getExtension('WEBGL_debug_renderer_info');
const GPU = dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
const software = /swiftshader|llvmpipe|software|basic render/i.test(GPU);
const settings = Object.assign({ quality: software ? 'low' : 'high', master: 0.8, music: 0.5, sfx: 0.9, bloom: true, fps: false, difficulty: 'normal', pops: true }, store.get('settings', {}));
renderer.setPixelRatio(Math.min(devicePixelRatio, settings.quality === 'low' ? 0.75 : 1.5)); renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05; renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.info.autoReset = false;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(42, innerWidth / innerHeight, 0.1, 900);
const world = buildWorld(scene, settings.quality), fac = new Factory(scene);
const composer = new EffectComposer(renderer); composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.55, 0.5, 0.82); composer.addPass(bloom); composer.addPass(new OutputPass());
addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); composer.setSize(innerWidth, innerHeight); });
const audio = new Audio(), ui = new FactoryUI(document.getElementById('ui'));
ui.menu.onSound = () => audio.play('ui');
const G = { mode: 'title', sim: null, demo: null, demoBot: null, bot: new Bot(), auto: params.has('autoplay'), fps: 60, errors: [], time: 0, endT: 0, saveT: 20, tool: 'belt', dir: 1, recipe: 'gear', hover: null, drag: null, warnT: 0,
  cam: { tx: 0, tz: 2, yaw: 0, pitch: 1.0, dist: 30, ttx: 0, ttz: 2, tdist: 30 }, mouse: { x: innerWidth / 2, y: innerHeight / 2 }, hist: [], rates: [], gain: 0, gainT: 0, lastCredits: 0 };
addEventListener('error', (e) => G.errors.push(String(e.message)));
addEventListener('unhandledrejection', (e) => G.errors.push(String(e.reason)));
function applySettings() { audio.vol.master = settings.master; audio.vol.music = settings.music; audio.vol.sfx = settings.sfx; audio.apply(); bloom.enabled = settings.bloom; ui.el.fps.style.display = settings.fps ? 'block' : 'none'; store.set('settings', settings); }
applySettings();
const keys = new Set(), edge = new Set();
addEventListener('keydown', (e) => { if (!keys.has(e.code)) edge.add(e.code); keys.add(e.code); if (e.code === 'Space' || e.code === 'Tab' || e.code.startsWith('Arrow')) e.preventDefault(); });
addEventListener('keyup', (e) => keys.delete(e.code)); addEventListener('blur', () => { keys.clear(); G.drag = null; });
const NAV = { up: ['ArrowUp'], down: ['ArrowDown'], left: ['ArrowLeft'], right: ['ArrowRight'], confirm: ['Enter', 'NumpadEnter'], pause: ['Escape'] };
const nav = { lastDevice: 'kbm', pressed: (n) => (NAV[n] || []).some((k) => edge.has(k)) };
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), tmp = new THREE.Vector3();
function screenOf(x, z, y = 0.5) { tmp.set(wx(x), y, wz(z)).project(camera); return { x: (tmp.x * 0.5 + 0.5) * innerWidth, y: (-tmp.y * 0.5 + 0.5) * innerHeight }; }
function tileAt(px, py) { ndc.set((px / innerWidth) * 2 - 1, -(py / innerHeight) * 2 + 1); ray.setFromCamera(ndc, camera); return fac.pick(ray.ray); }
const playing = () => G.mode === 'play' && G.sim;
function warn(t) { if (G.warnT > 0) return; G.warnT = 0.8; ui.toast(t, 1.6); audio.play('clang', 0.5); }
function selectTool(t) {
  const s = G.sim; if (!s || !BUILD[t]) return;
  if (!s.unlocked.has(t)) { warn(`${BUILD[t].name}尚未解锁`); return; }
  G.tool = t; if (t === 'assembler' && !s.hasRecipe(G.recipe)) G.recipe = s.recipes()[0] || 'gear'; audio.play('ui');
}
function placeAt(x, z, quiet) {
  const s = G.sim; if (!playing()) return false;
  if (G.tool === 'erase') return s.remove(x, z);
  const c = s.canPlace(G.tool, x, z, G.dir);
  if (!c.ok) { if (!quiet && c.why) warn(c.why); return false; }
  return s.place(G.tool, x, z, G.dir, G.recipe);
}
// Lay belts along the drag path; each step re-aims the previous belt so corners join up.
function dragTo(t) {
  const d = G.drag, s = G.sim; if (!d.last) { d.last = t; placeAt(t.x, t.z); return; }
  let { x, z } = d.last;
  while (x !== t.x || z !== t.z) {
    const dx = Math.sign(t.x - x), dz = Math.sign(t.z - z), dir = Math.abs(t.x - x) >= Math.abs(t.z - z) ? (dx > 0 ? 1 : 3) : (dz > 0 ? 2 : 0);
    if (G.tool === 'belt') { G.dir = dir; const b = s.at(x, z); if (b && b.type === 'belt' && b.dir !== dir) s.place('belt', x, z, dir); }
    x += DIRS[dir][0]; z += DIRS[dir][1];
    if (G.tool === 'erase') s.remove(x, z); else placeAt(x, z, true);
  }
  d.last = t;
}
canvas.addEventListener('pointerdown', (e) => {
  audio.unlock(); const t = tileAt(e.clientX, e.clientY);
  G.drag = { b: e.button, x: e.clientX, y: e.clientY, last: null, tool: G.tool };
  if (!playing()) return;
  if (e.button === 0 && t) { G.drag.last = t; placeAt(t.x, t.z); }
  else if (e.button === 2 && t) { G.drag.tool = 'erase'; G.sim.remove(t.x, t.z); G.drag.last = t; }
});
addEventListener('pointermove', (e) => {
  G.mouse.x = e.clientX; G.mouse.y = e.clientY; const d = G.drag; if (!d || !playing()) return;
  if (d.b === 1) { const k = G.cam.dist * 0.0018, c = Math.cos(G.cam.yaw), sn = Math.sin(G.cam.yaw), dx = e.clientX - d.x, dy = e.clientY - d.y; G.cam.ttx -= (c * dx + sn * dy) * k; G.cam.ttz -= (-sn * dx + c * dy) * k; d.x = e.clientX; d.y = e.clientY; return; }
  const t = tileAt(e.clientX, e.clientY); if (!t || (d.last && t.x === d.last.x && t.z === d.last.z)) return;
  if (d.b === 2) { const keep = G.tool; G.tool = 'erase'; if (d.last) dragTo(t); else { G.sim.remove(t.x, t.z); d.last = t; } G.tool = keep; }
  else if (d.b === 0) dragTo(t);
});
addEventListener('pointerup', () => { G.drag = null; });
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener('wheel', (e) => { G.cam.tdist = Math.max(10, Math.min(58, G.cam.tdist * (e.deltaY > 0 ? 1.1 : 0.9))); }, { passive: true });
ui.onTool = (t) => selectTool(t);
ui.onRecipe = (r) => { G.recipe = r; audio.play('ui'); };
ui.onUpgrade = (k) => { if (G.sim && !G.sim.buyUpgrade(k)) warn(G.sim.points < 1 ? '没有可用的升级点（完成里程碑获得）' : '已升到满级'); };
function consume(s, live) {
  for (const e of s.events) {
    if (!live) continue;
    if (e.type === 'place') audio.play(e.b === 'belt' ? 'step' : 'clang', e.b === 'belt' ? 0.6 : 0.35);
    else if (e.type === 'remove') audio.play('swing', 0.4);
    else if (e.type === 'rotate') audio.play('step', 0.5);
    else if (e.type === 'milestone') { ui.center('里程碑达成', `${e.text} · +1 升级点 · +${e.bonus} ¢`, 3); audio.play('victory'); world.pulse(); }
    else if (e.type === 'contractNew') { ui.toast(`加急订单：${ITEMS[e.item].name} ×${e.n}`, 3); audio.play('focus'); }
    else if (e.type === 'contract') { ui.toast(`订单完成！+${e.reward} ¢`, 3); audio.play('pickup'); }
    else if (e.type === 'contractFail') ui.toast(`订单超时：${ITEMS[e.item].name}`, 2.4);
    else if (e.type === 'upgrade') audio.play('spell');
    else if (e.type === 'recipe') audio.play('ui');
    else if (e.type === 'win') { G.endT = 3.5; ui.center('星门点亮', '跃迁核心全部就位', 3.4); audio.play('shrine'); }
  }
  s.events.length = 0;
}
const NAMES = { belt: '传送带', drill: '钻机', smelter: '熔炉', assembler: '组装机', splitter: '分流器', bridge: '立交桥', hub: '中央枢纽' };
function infoHtml(s, t) {
  if (!t) return '';
  const b = s.at(t.x, t.z), ore = s.oreAt(t.x, t.z), dn = ['北', '东', '南', '西'];
  if (!b) return ore ? `<h3>${ITEMS[ore].name}矿脉</h3>可在此建造钻机，输出${sw(ore)}` : s.rock[t.z * W + t.x] ? '<h3>岩石</h3>无法建造' : '';
  if (b.type === 'hub') return `<h3>中央枢纽</h3>接收任意方向送来的物品并换成信用点<br>累计交付 ${Object.values(s.delivered).reduce((a, n) => a + n, 0)} 件`;
  let h = `<h3>${NAMES[b.type]}</h3>朝向 ${dn[b.dir]}`;
  const st = (txt, cls) => `<br>状态：<span class="st ${cls}">${txt}</span>`;
  if (b.type === 'drill') h += `<br>开采 ${sw(b.ore)}` + (b.out.length ? st('输出堵塞（前方无法接收）', 'bad') : st('开采中', 'ok'));
  else if (b.type === 'smelter') { const nx = b.q[0]; h += `<br>队列 ${b.q.length}/4` + (b.out.length ? st('输出堵塞', 'bad') : nx ? st(`冶炼 ${ITEMS[nx].name} → ${ITEMS[SMELT[nx]].name}`, 'ok') : st('等待矿石', '')); }
  else if (b.type === 'assembler') { const R = RECIPES[b.recipe]; h += `<br>配方 ${sw(R.out)}（E 切换）<br>` + Object.entries(R.in).map(([k, n]) => `${ITEMS[k].name} ${b.buf[k] || 0}/${n}`).join(' · ') + (b.out.length ? st('输出堵塞', 'bad') : b.work ? st(`组装中 ${Math.round(b.t * 100)}%`, 'ok') : st('缺少原料', '')); }
  else if (b.type === 'belt') h += b.item ? `<br>运送 ${sw(b.item)}` : '<br>空闲';
  else if (b.type === 'bridge') h += '<br>两条传送带在此交叉，互不干扰';
  else if (b.type === 'splitter') h += '<br>把物品轮流分到另外三个方向';
  return h + '<br><span style="color:#8aa0c8">右键拆除 · Q 吸取</span>';
}
function startRun(opts = {}) {
  fac.clear(); G.sim = opts.load ? Sim.load(opts.load) : new Sim({ diff: opts.diff || settings.difficulty, seed: opts.seed ?? ((Date.now() % 100000) | 0) });
  G.bot = new Bot(); if (opts.load) G.bot.next = 99;
  Object.assign(G, { mode: 'play', endT: 0, tool: 'belt', dir: 1, recipe: 'gear', hist: [], rates: [], saveT: 20, lastCredits: G.sim.credits }); Object.assign(G.cam, { ttx: 0, ttz: 2, tdist: 30, yaw: 0, pitch: 1.0 });
  ui.menu.close(); ui.showHud(true); ui.sig = '';
  if (!opts.load) ui.toast('在矿脉上放钻机（2），用传送带（1）把矿石送进中央枢纽', 6);
}
function save() { if (G.sim && !G.auto) store.set('save', G.sim.save()); }
const DIFFS = ['easy', 'normal', 'hard'], QUAL = ['low', 'medium', 'high'], QN = { low: '低', medium: '中', high: '高' };
const pct = (v) => Math.round(v * 100) + '%';
function cycle(list, k, d) { settings[k] = list[(list.indexOf(settings[k]) + d + list.length) % list.length]; applySettings(); }
function settingsMenu(back) {
  const vol = (k) => (d) => { settings[k] = Math.round(Math.max(0, Math.min(1, settings[k] + d * 0.1)) * 10) / 10; applySettings(); };
  ui.menu.open({ title: '设置', back, hint: '← → 调整 · Esc 返回', items: [
    { label: '画质（重启生效）', value: () => QN[settings.quality], adjust: (d) => cycle(QUAL, 'quality', d) },
    { label: '主音量', value: () => pct(settings.master), adjust: vol('master') }, { label: '音乐', value: () => pct(settings.music), adjust: vol('music') }, { label: '音效', value: () => pct(settings.sfx), adjust: vol('sfx') },
    { label: '泛光', value: () => (settings.bloom ? '开' : '关'), adjust: () => { settings.bloom = !settings.bloom; applySettings(); } },
    { label: '交付飘字', value: () => (settings.pops ? '开' : '关'), adjust: () => { settings.pops = !settings.pops; applySettings(); } },
    { label: '显示帧率', value: () => (settings.fps ? '开' : '关'), adjust: () => { settings.fps = !settings.fps; applySettings(); } }, { label: '返回', act: back }] });
}
function rulesMenu(back) {
  ui.menu.open({ title: '玩法说明', back, html: `<div class="info">目标：一步步完成 ${MILESTONES.length} 个里程碑，量产跃迁核心点亮星门。<br>
    <b>开采</b>：钻机只能建在矿脉上，从箭头方向吐出矿石。<b>运输</b>：按住左键拖动连续铺设传送带，拐弯会自动接好；物品只能从机器的背面或侧面进入，从箭头一侧出来。<br>
    <b>加工</b>：熔炉把铁矿 / 铜矿炼成锭，星晶磨成透镜；组装机按配方生产齿轮（2 铁锭）、铜线（1 铜锭 → 2 铜线）、电路板（1 铁锭 + 3 铜线）、跃迁核心（2 电路板 + 1 透镜 + 2 齿轮）。<br>
    <b>物流</b>：分流器把物品轮流分到三个方向；立交桥可直接建在直行传送带上，让另一条带子横穿过去。<br>
    <b>经济</b>：送进中央枢纽的物品换成信用点；完成里程碑解锁新建筑、获得升级点。中期会出现加急订单，限时交付拿高额奖励。<br>
    <b>操作</b>：1-7 选择建筑 · 左键放置 / 拖动 · 右键拆除（可拖动） · R 旋转（Shift+R 反转） · E 切换组装机配方 · Q 吸取悬停建筑 · WASD / 中键拖动平移 · 滚轮缩放 · 空格暂停 · F 切换 1×/2×/3× · Esc 菜单。游戏每 20 秒自动存档。</div>`, items: [{ label: '返回', act: back }] });
}
function titleDemo() { fac.clear(); G.demo = new Sim({ diff: 'easy', seed: 7 }); G.demoBot = new Bot(); G.demo.speed = 3; }
function titleMenu() {
  if (G.mode === 'play' || G.mode === 'pause') save();
  G.mode = 'title'; ui.showHud(false); G.sim = null; titleDemo(); const sv = store.get('save', null);
  ui.menu.open({ title: '轨道工厂', big: true, sub: '星 环 流 水 线', hint: '↑ ↓ 选择 · ← → 调整 · Enter 确认', items: [
    ...(sv ? [{ label: '继续工厂', act: () => startRun({ load: sv }) }] : []),
    { label: '新建工厂', act: () => startRun() }, { label: '难度', value: () => DIFF[settings.difficulty].name, adjust: (d) => cycle(DIFFS, 'difficulty', d) },
    { label: '设置', act: () => settingsMenu(titleMenu) }, { label: '玩法说明', act: () => rulesMenu(titleMenu) },
    ...(window.desktop ? [{ label: '退出游戏', act: () => window.desktop.quit() }] : [])], info: sv ? `存档：${DIFF[sv.diff].name} · 里程碑 ${Math.min(sv.ms + 1, MILESTONES.length)}/${MILESTONES.length} · ${Math.floor(sv.time / 60)} 分钟` : '' });
}
function pauseMenu() {
  G.mode = 'pause'; save();
  ui.menu.open({ title: '暂停', back: resume, items: [{ label: '继续', act: resume }, { label: '设置', act: () => settingsMenu(pauseMenu) }, { label: '玩法说明', act: () => rulesMenu(pauseMenu) },
    { label: G.auto ? '关闭自动建造' : '开启自动建造（AI 演示）', act: () => { G.auto = !G.auto; if (G.auto) G.bot = new Bot(); pauseMenu(); } },
    { label: '重新开始', act: () => { store.del('save'); startRun(); } }, { label: '保存并返回标题', act: titleMenu }] });
}
function resume() { G.mode = 'play'; ui.menu.close(); ui.showHud(true); }
function resultsMenu() {
  const s = G.sim; G.mode = 'results'; save(); ui.showHud(false); const best = store.get('best', {}), k = s.diffId, rec = !best[k] || s.time < best[k]; if (rec) { best[k] = Math.round(s.time); store.set('best', best); }
  const tot = Object.values(s.delivered).reduce((a, n) => a + n, 0);
  ui.menu.open({ title: rec ? '新纪录！星门点亮' : '星门点亮', sub: `${DIFF[k].name} · 用时 ${Math.floor(s.time / 60)} 分 ${Math.floor(s.time % 60)} 秒`,
    html: `<div class="info" style="text-align:center">建筑 ${s.buildings.length} 座 · 交付 ${tot} 件 · 跃迁核心 ${s.delivered.core} · 电路板 ${s.delivered.circuit}<br>完成订单 ${s.contractsDone} · 总收入 ${s.earned.toLocaleString()} ¢ · 最快 ${Math.floor(best[k] / 60)} 分 ${best[k] % 60} 秒</div>`,
    items: [{ label: '继续自由建造', act: resume }, { label: '新建工厂', act: () => { store.del('save'); startRun(); } }, { label: '返回标题', act: titleMenu }] });
}
function keysStep(dt) {
  const s = G.sim, h = G.hover, k = (c) => keys.has(c);
  if (nav.pressed('pause')) { if (G.tool !== 'belt' && G.tool !== 'erase' && false) G.tool = 'belt'; pauseMenu(); return; }
  ['belt', 'drill', 'smelter', 'assembler', 'splitter', 'bridge', 'erase'].forEach((t, i) => { if (edge.has('Digit' + (i + 1)) || edge.has('Numpad' + (i + 1))) selectTool(t); });
  if (edge.has('KeyR')) { G.dir = (G.dir + (k('ShiftLeft') || k('ShiftRight') ? 3 : 1)) % 4; audio.play('step', 0.5); }
  if (edge.has('KeyE')) { const b = h && s.at(h.x, h.z); if (b && b.type === 'assembler') s.cycleRecipe(h.x, h.z); else if (G.tool === 'assembler') { const rs = s.recipes(); G.recipe = rs[(rs.indexOf(G.recipe) + 1) % rs.length] || G.recipe; audio.play('ui'); } }
  if (edge.has('KeyQ') && h) { const b = s.at(h.x, h.z); if (b && b.type !== 'hub') { G.tool = b.type; G.dir = b.dir; if (b.recipe) G.recipe = b.recipe; audio.play('ui'); } }
  if (edge.has('Space')) { s.paused = !s.paused; audio.play('ui'); }
  if (edge.has('KeyF')) { s.speed = s.speed >= 3 ? 1 : s.speed + 1; audio.play('ui'); }
  const c = Math.cos(G.cam.yaw), sn = Math.sin(G.cam.yaw), sp = dt * G.cam.dist * 0.8;
  const fx = (k('KeyD') || k('ArrowRight') ? 1 : 0) - (k('KeyA') || k('ArrowLeft') ? 1 : 0), fz = (k('KeyS') || k('ArrowDown') ? 1 : 0) - (k('KeyW') || k('ArrowUp') ? 1 : 0);
  G.cam.ttx += (c * fx + sn * fz) * sp; G.cam.ttz += (-sn * fx + c * fz) * sp;
  G.cam.ttx = Math.max(-W / 2, Math.min(W / 2, G.cam.ttx)); G.cam.ttz = Math.max(-H / 2 - 6, Math.min(H / 2, G.cam.ttz));
}
function rateStep(s) {
  const t = s.time; if (G.hist.length && t - G.hist[G.hist.length - 1].t < 2) return;
  G.hist.push({ t, d: Object.assign({}, s.delivered) }); while (G.hist.length > 2 && t - G.hist[1].t > 60) G.hist.shift();
  const a = G.hist[0], span = Math.max(1, t - a.t);
  G.rates = Object.keys(ITEMS).map((k) => [k, Math.round(((s.delivered[k] - a.d[k]) / span) * 60)]).filter(([, n]) => n > 0).sort((x, y) => ITEMS[y[0]].value * y[1] - ITEMS[x[0]].value * x[1]).slice(0, 6);
}
let last = performance.now(), fpsT = 0, fpsN = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000); last = now; G.time += dt; G.warnT -= dt;
  fpsT += dt; fpsN++; if (fpsT > 0.5) { G.fps = Math.round(fpsN / fpsT); fpsT = 0; fpsN = 0; if (settings.fps) ui.el.fps.textContent = `${G.fps} FPS · ${renderer.info.render.calls} draws · ${GPU}`; }
  const title = G.mode === 'title', s = title ? G.demo : G.sim;
  if (G.mode === 'play' && s) keysStep(dt); else if (G.mode !== 'play') ui.menu.nav(nav);
  edge.clear();
  if (s && (title || G.mode === 'play')) {
    s.step(dt);
    if (title || G.auto) { (title ? G.demoBot : G.bot).act(s, dt * s.speed); }
    consume(s, !title);
    if (title && (s.won || s.time > 900)) titleDemo();
  }
  if (G.mode === 'play' && s) {
    rateStep(s); G.gainT += dt;
    if (G.gainT > 1) { const g = s.credits - G.lastCredits; G.gainT = 0; if (g > 0 && settings.pops && !s.paused) { const p = screenOf(HUB.x + 1, HUB.z + 1, 3.2); ui.pop(p.x, p.y, '+' + g + ' ¢'); if (g >= 20) world.pulse(); } G.lastCredits = s.credits; }
    if ((G.saveT -= dt) <= 0) { G.saveT = 20; save(); }
  }
  if (G.endT > 0 && (G.endT -= dt) <= 0) resultsMenu();
  // Hover, ghost and info.
  G.hover = G.mode === 'play' && !G.auto ? tileAt(G.mouse.x, G.mouse.y) : null;
  if (G.mode === 'play' && G.hover && s) {
    const h = G.hover;
    if (G.tool === 'erase') { fac.setGhost(null); const b = s.at(h.x, h.z); fac.setHover(h, b && b.type !== 'hub' ? 0xff5a5a : 0x8a8a8a); }
    else { const c = s.canPlace(G.tool, h.x, h.z, G.dir), b = s.at(h.x, h.z); fac.setHover(h, 0x80e8ff); if (b && b.type !== 'belt') fac.setGhost(null); else fac.setGhost(G.tool, h.x, h.z, G.dir, c.ok, G.recipe); }
    ui.setInfo(infoHtml(s, h));
  } else { fac.setGhost(null); fac.setHover(null); ui.setInfo(''); }
  const cam = G.cam;
  if (title) { cam.yaw += dt * 0.05; cam.tdist = 34; cam.ttx = 0; cam.ttz = 2; cam.pitch = 0.82; }
  cam.tx += (cam.ttx - cam.tx) * Math.min(1, dt * 8); cam.tz += (cam.ttz - cam.tz) * Math.min(1, dt * 8); cam.dist += (cam.tdist - cam.dist) * Math.min(1, dt * 8);
  camera.position.set(cam.tx + Math.sin(cam.yaw) * Math.cos(cam.pitch) * cam.dist, Math.sin(cam.pitch) * cam.dist, cam.tz + Math.cos(cam.yaw) * Math.cos(cam.pitch) * cam.dist);
  tmp.set(cam.tx, 0, cam.tz); camera.lookAt(tmp);
  if (title || G.mode === 'results') camera.setViewOffset(innerWidth, innerHeight, -innerWidth * 0.18, 0, innerWidth, innerHeight); else camera.clearViewOffset();
  if (s) { fac.sync(s, dt, G.time); world.update(dt, G.time, s.ms, s.won); }
  if (G.mode === 'play' && s) ui.update(dt, s, { tool: G.tool, recipe: G.recipe, rates: G.rates });
  audio.setMusic('calm'); audio.update();
  renderer.info.reset(); if (settings.bloom) composer.render(); else renderer.render(scene, camera);
}
window.__omGame = {
  tuning: { BUILD, RECIPES, MILESTONES, DIFF, CFG },
  getState() { const s = G.sim; return Object.assign({ mode: G.mode, gpu: GPU, software, fps: G.fps, draws: renderer.info.render.calls, errors: G.errors.slice(), auto: G.auto, menu: ui.menu.cur ? ui.menu.cur.title : null, tool: G.tool, dir: G.dir, recipe: G.recipe, hover: G.hover, paused: s ? s.paused : false, speed: s ? s.speed : 1, items: s ? s.itemCount() : 0, rates: G.rates }, s ? s.summary() : {}); },
  getStats() { return Object.assign({ fps: G.fps, drawCalls: renderer.info.render.calls, errors: G.errors.slice() }, G.sim ? G.sim.summary() : {}); },
  tileScreen(x, z) { return screenOf(x, z, 0.1); },
  canPlace(b, x, z, dir = 0) { return G.sim ? G.sim.canPlace(b, x, z, dir).ok : false; },
  ore(x, z) { return G.sim ? G.sim.oreAt(x, z) : null; },
  at(x, z) { const b = G.sim && G.sim.at(x, z); return b ? { type: b.type, dir: b.dir, recipe: b.recipe || null, item: b.item || null, buf: Object.assign({}, b.buf), out: b.out ? b.out.length : 0 } : null; },
  sendAction(a = {}) {
    const s = G.sim;
    if (a.type === 'start') { if (a.fresh) store.del('save'); startRun({ diff: a.diff, seed: a.seed }); return true; }
    if (a.type === 'auto') { G.auto = !!a.on; if (G.auto) G.bot = new Bot(); return true; } if (a.type === 'title') { titleMenu(); return true; }
    if (!s) return false;
    if (a.type === 'place') return s.place(a.b, a.x, a.z, a.dir ?? 0, a.recipe);
    if (a.type === 'remove') return s.remove(a.x, a.z);
    if (a.type === 'credits') { s.credits += a.n ?? 10000; return true; }
    if (a.type === 'unlockAll') { for (const m of MILESTONES) for (const u of m.unlock) s.unlocked.add(u); return true; }
    if (a.type === 'milestone') { s.ms = a.i; s.msGot = 0; for (const m of MILESTONES.slice(0, a.i)) for (const u of m.unlock) s.unlocked.add(u); return true; }
    if (a.type === 'speed') { s.speed = a.n; return true; }
    if (a.type === 'points') { s.points += a.n ?? 1; return true; }
    if (a.type === 'run') { for (let i = 0; i < (a.sec ?? 10) * 30; i++) { s.tick(1 / 30); if (G.auto && i % 15 === 0) G.bot.act(s, 0.5); } consume(s, true); return true; }
    if (a.type === 'cam') { Object.assign(G.cam, a.cam); return true; }
    return false;
  },
  runSelfTests() {
    const r = [], ok = (n, c) => r.push({ name: n, pass: !!c }), mk = () => { const s = new Sim({ seed: 5 }), b = new Bot(); for (let i = 0; i < 30 * 120; i++) { s.tick(1 / 30); if (i % 15 === 0) b.act(s, 0.5); } return s; };
    const a = mk(), b = mk(); ok('deterministic', JSON.stringify(a.summary()) === JSON.stringify(b.summary())); ok('botProgress', a.ms >= 2); ok('saveLoad', Sim.load(JSON.parse(JSON.stringify(a.save()))).buildings.length === a.buildings.length);
    ok('gpu', !software); ok('noErrors', G.errors.length === 0); const pass = r.every((x) => x.pass); return { pass, ok: pass, results: r };
  }
};
titleMenu();
if (G.auto) startRun({ seed: params.has('seed') ? +params.get('seed') : 1 });
requestAnimationFrame(frame);

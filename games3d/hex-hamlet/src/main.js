// Entry point: renderer, diorama camera (pan/zoom/orbit), tile placement with ghost preview, menus and the OpenGame automation hook.
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { Sim, TER, CFG, DIFF, key } from './sim/sim.js';
import { bestMove } from './sim/bot.js';
import { Board, world as hexWorld, H } from './render/tiles.js';
import { buildWorld } from './render/world.js';
import { Audio } from '../../staff-legend/src/audio.js';
import { HexUI } from './ui.js';

const params = new URLSearchParams(location.search);
const store = { get(k, d) { try { const v = localStorage.getItem('hexHamlet.' + k); return v ? JSON.parse(v) : d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('hexHamlet.' + k, JSON.stringify(v)); } catch { /* storage unavailable */ } } };
const canvas = document.getElementById('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
const gl = renderer.getContext(), dbg = gl.getExtension('WEBGL_debug_renderer_info');
const GPU = dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
const software = /swiftshader|llvmpipe|software|basic render/i.test(GPU);
const settings = Object.assign({ quality: software ? 'low' : 'high', master: 0.8, music: 0.5, sfx: 0.9, bloom: true, fps: false, difficulty: 'normal' }, store.get('settings', {}));
renderer.setPixelRatio(Math.min(devicePixelRatio, settings.quality === 'low' ? 0.75 : 1.5)); renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0; renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.info.autoReset = false;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 0.1, 600);
const world = buildWorld(scene, settings.quality), board = new Board(scene, settings.quality);
const composer = new EffectComposer(renderer); composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.25, 0.4, 0.95); composer.addPass(bloom); composer.addPass(new OutputPass());
addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); composer.setSize(innerWidth, innerHeight); });
const audio = new Audio(), ui = new HexUI(document.getElementById('ui'));
ui.menu.onSound = () => audio.play('ui');
const G = { mode: 'title', sim: null, demo: null, auto: params.has('autoplay'), fps: 60, frames: 0, errors: [], best: store.get('best', 0), time: 0, hover: null, endT: 0, botT: 0,
  cam: { tx: 0, tz: 0, yaw: 0.6, pitch: 0.95, dist: 16, ttx: 0, ttz: 0, tdist: 16 }, drag: null, mouse: { x: innerWidth / 2, y: innerHeight / 2 } };
addEventListener('error', (e) => G.errors.push(String(e.message)));
addEventListener('unhandledrejection', (e) => G.errors.push(String(e.reason)));
function applySettings() { audio.vol.master = settings.master; audio.vol.music = settings.music; audio.vol.sfx = settings.sfx; audio.apply(); bloom.enabled = settings.bloom; ui.el.fps.style.display = settings.fps ? 'block' : 'none'; store.set('settings', settings); }
applySettings();
const keys = new Set(), edge = new Set();
addEventListener('keydown', (e) => { if (!keys.has(e.code)) edge.add(e.code); keys.add(e.code); if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault(); });
addEventListener('keyup', (e) => keys.delete(e.code)); addEventListener('blur', () => keys.clear());
const NAV = { up: ['ArrowUp'], down: ['ArrowDown'], left: ['ArrowLeft'], right: ['ArrowRight'], confirm: ['Enter', 'NumpadEnter'], pause: ['Escape'] };
const nav = { lastDevice: 'kbm', pressed: (n) => (NAV[n] || []).some((k) => edge.has(k)) };
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), tmp = new THREE.Vector3();
function screenOf(q, r, y = 0.4) { hexWorld(q, r, tmp); tmp.y = y; tmp.project(camera); return { x: (tmp.x * 0.5 + 0.5) * innerWidth, y: (-tmp.y * 0.5 + 0.5) * innerHeight }; }
function cellAt(x, y) { ndc.set((x / innerWidth) * 2 - 1, -(y / innerHeight) * 2 + 1); ray.setFromCamera(ndc, camera); return board.pick(ray.ray); }
function tryPlace(q, r) {
  const s = G.sim; if (!s || G.mode !== 'play' || s.phase !== 'play') return false;
  const t = s.cur, ok = s.place(q, r); if (ok) board.addTile(t); consume(s); return ok;
}
function rotate(d) { const s = G.sim; if (s && G.mode === 'play' && s.phase === 'play') { s.rotateCur(d); consume(s); } }
canvas.addEventListener('pointerdown', (e) => { audio.unlock(); G.drag = { x: e.clientX, y: e.clientY, b: e.button, moved: 0 }; });
addEventListener('pointermove', (e) => {
  G.mouse.x = e.clientX; G.mouse.y = e.clientY; const d = G.drag; if (!d) return;
  const dx = e.clientX - d.x, dy = e.clientY - d.y; d.moved += Math.abs(dx) + Math.abs(dy); d.x = e.clientX; d.y = e.clientY;
  if (d.b === 1 || (d.b === 2 && d.moved > 6) || e.shiftKey) { G.cam.yaw -= dx * 0.006; G.cam.pitch = Math.max(0.45, Math.min(1.35, G.cam.pitch + dy * 0.004)); }
  else if (d.b === 0 && d.moved > 6) { const k = G.cam.dist * 0.0016, c = Math.cos(G.cam.yaw), sn = Math.sin(G.cam.yaw); G.cam.ttx += (-c * dx - sn * dy) * k; G.cam.ttz += (sn * dx - c * dy) * k; }
});
addEventListener('pointerup', (e) => {
  const d = G.drag; G.drag = null; if (!d || d.moved > 6 || G.mode !== 'play') return;
  if (d.b === 0) { const c = cellAt(e.clientX, e.clientY); if (c) tryPlace(c.q, c.r); } else if (d.b === 2) rotate(1);
});
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener('wheel', (e) => { if (e.ctrlKey || e.altKey || G.mode !== 'play') { G.cam.tdist = Math.max(7, Math.min(40, G.cam.tdist * (e.deltaY > 0 ? 1.12 : 0.89))); return; } if (e.shiftKey) G.cam.tdist = Math.max(7, Math.min(40, G.cam.tdist * (e.deltaY > 0 ? 1.12 : 0.89))); else rotate(e.deltaY > 0 ? 1 : -1); }, { passive: true });
function consume(s) {
  for (const e of s.events) {
    if (G.mode === 'title') continue;
    if (e.type === 'place') { const p = screenOf(e.q, e.r, 0.6); if (e.pts) ui.pop(p.x, p.y, '+' + e.pts, e.match >= 4 ? '#fff6a0' : '#fff'); audio.play(e.match >= 3 ? 'perfect' : 'step', 0.7); }
    else if (e.type === 'perfect') { board.pulse(e.q, e.r); const p = screenOf(e.q, e.r, 0.8); ui.pop(p.x, p.y - 26, '完美 +1 地块', '#ffe070'); audio.play('pickup'); }
    else if (e.type === 'questNew') ui.toast(`新任务：${TER[e.ter].name}连成 ${e.target} 块`);
    else if (e.type === 'questDone') { board.pulse(e.q, e.r, 0x7aff7a); ui.toast(`任务完成：${TER[e.ter].name} ${e.target}！+${CFG.questTiles} 地块`, 2.6); audio.play('victory'); }
    else if (e.type === 'invalid') { ui.toast('这里放不下：河流和铁路必须首尾相接'); audio.play('clang', 0.6); }
    else if (e.type === 'rotate') audio.play('swing', 0.35);
    else if (e.type === 'skip') ui.toast('这块地块无处可放，已跳过');
    else if (e.type === 'over') { G.endT = 1.6; ui.center('地块用完了'); audio.play('shrine'); }
  }
  s.events.length = 0;
}
function startRun(seed) {
  board.clear(); G.sim = new Sim({ seed: seed ?? ((Date.now() % 100000) | 0), difficulty: settings.difficulty });
  for (const t of G.sim.grid.values()) board.addTile(t, false);
  Object.assign(G.cam, { ttx: 0, ttz: 0, tdist: 16 }); Object.assign(G, { mode: 'play', endT: 0 }); ui.menu.close(); ui.showHud(true); ui.sig = '';
  ui.toast('移动鼠标预览，左键放置，右键 / 滚轮旋转', 4);
}
const DIFFS = ['easy', 'normal', 'hard'], DN = { easy: '悠闲', normal: '标准', hard: '紧凑' }, QUAL = ['low', 'medium', 'high'], QN = { low: '低', medium: '中', high: '高' };
const pct = (v) => Math.round(v * 100) + '%';
function cycle(list, k, d) { settings[k] = list[(list.indexOf(settings[k]) + d + list.length) % list.length]; applySettings(); }
function settingsMenu(back) {
  const vol = (k) => (d) => { settings[k] = Math.round(Math.max(0, Math.min(1, settings[k] + d * 0.1)) * 10) / 10; applySettings(); };
  ui.menu.open({ title: '设置', back, hint: '← → 调整 · Esc 返回', items: [
    { label: '画质（重启生效）', value: () => QN[settings.quality], adjust: (d) => cycle(QUAL, 'quality', d) },
    { label: '主音量', value: () => pct(settings.master), adjust: vol('master') }, { label: '音乐', value: () => pct(settings.music), adjust: vol('music') }, { label: '音效', value: () => pct(settings.sfx), adjust: vol('sfx') },
    { label: '泛光', value: () => (settings.bloom ? '开' : '关'), adjust: () => { settings.bloom = !settings.bloom; applySettings(); } },
    { label: '显示帧率', value: () => (settings.fps ? '开' : '关'), adjust: () => { settings.fps = !settings.fps; applySettings(); } }, { label: '返回', act: back }] });
}
function rulesMenu(back) {
  ui.menu.open({ title: '玩法说明', back, html: `<div class="info">每块六边形地块有六条边：草地、森林、麦田、村庄、河流、铁路。<br>放在已有地块旁边，每条相同地形的相接边 +${CFG.match} 分；河流与铁路必须首尾相接才能放下。<br>一块地块六边全部吻合即为完美地块：+${CFG.perfect} 分并奖励 1 块地块。<br>带彩色边框的地块会开启任务：让该地形连成指定块数，完成奖励 ${CFG.questTiles} 块地块。<br>地块用完时游戏结束。左键放置，右键 / R / 滚轮旋转，左键拖动或 WASD 平移，中键或 Shift 拖动转视角，Ctrl+滚轮缩放。</div>`, items: [{ label: '返回', act: back }] });
}
function titleMenu() {
  G.mode = 'title'; ui.showHud(false); board.clear(); G.sim = null; G.demo = new Sim({ seed: 11, difficulty: 'easy' }); for (const t of G.demo.grid.values()) board.addTile(t, false);
  ui.menu.open({ title: '六边小镇', big: true, sub: '田 园 拼 图', hint: '↑ ↓ 选择 · ← → 调整 · Enter 确认', items: [
    { label: '开始拼图', act: () => startRun() }, { label: '难度', value: () => DN[settings.difficulty], adjust: (d) => cycle(DIFFS, 'difficulty', d) },
    { label: '设置', act: () => settingsMenu(titleMenu) }, { label: '玩法说明', act: () => rulesMenu(titleMenu) },
    ...(window.desktop ? [{ label: '退出游戏', act: () => window.desktop.quit() }] : [])], info: G.best ? `最高分 ${G.best}` : '' });
}
function pauseMenu() {
  G.mode = 'pause';
  ui.menu.open({ title: '暂停', back: resume, items: [{ label: '继续', act: resume }, { label: '重新开始', act: () => startRun() }, { label: '设置', act: () => settingsMenu(pauseMenu) }, { label: '玩法说明', act: () => rulesMenu(pauseMenu) },
    { label: G.auto ? '关闭自动拼图' : '开启自动拼图', act: () => { G.auto = !G.auto; pauseMenu(); } }, { label: '返回标题', act: titleMenu }] });
}
function resume() { G.mode = 'play'; ui.menu.close(); }
function resultsMenu() {
  const s = G.sim; G.mode = 'results'; ui.showHud(false); const rec = s.score > G.best; if (rec) { G.best = s.score; store.set('best', s.score); }
  ui.menu.open({ title: rec ? '新纪录！' : '小镇落成', sub: `${DN[settings.difficulty]} · ${s.score} 分`, html: `<div class="info">放置 ${s.stats.placed} 块 · 完美地块 ${s.stats.perfect} · 完成任务 ${s.stats.questsDone} · 吻合边 ${s.stats.matched}<br>单次最高 +${s.stats.best} · 历史最高 ${G.best}</div>`,
    items: [{ label: '再拼一局', act: () => startRun() }, { label: '返回标题', act: titleMenu }] });
}
let last = performance.now(), fpsT = 0, fpsN = 0;
function botStep(s) {
  const m = bestMove(s); if (m) { if (m.k) s.rotateCur(m.k); const t = s.cur; if (s.place(m.q, m.r)) board.addTile(t); } consume(s);
}
function hoverStep(s) {
  let hover = null;
  if (G.mode === 'play' && s && s.phase === 'play') {
    const f = s.frontier(), valid = new Set(f.filter((c) => s.check(c.q, c.r)).map((c) => key(c.q, c.r))); board.setFrontier(f, valid);
    const c = G.auto ? null : cellAt(G.mouse.x, G.mouse.y);
    if (c && f.some((x) => x.q === c.q && x.r === c.r)) {
      hover = c; const chk = s.check(c.q, c.r); board.setGhost(c.q, c.r, s.cur.e, chk, G.time);
      const p = screenOf(c.q, c.r, 1.1); ui.preview(p.x, p.y, chk ? `+${chk.match * CFG.match}${chk.perfect ? ' 完美' : ''}` : '放不下');
    }
  } else board.setFrontier([], new Set());
  if (!hover) { board.hideGhost(); ui.preview(0, 0, null); }
  G.hover = hover;
}
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000); last = now; G.time += dt; G.frames++;
  fpsT += dt; fpsN++; if (fpsT > 0.5) { G.fps = Math.round(fpsN / fpsT); fpsT = 0; fpsN = 0; if (settings.fps) ui.el.fps.textContent = `${G.fps} FPS · ${renderer.info.render.calls} draws · ${GPU}`; }
  const s = G.mode === 'title' ? G.demo : G.sim;
  if (G.mode === 'play' && s) {
    if (nav.pressed('pause')) pauseMenu();
    if (edge.has('KeyR') || edge.has('KeyE')) rotate(1); if (edge.has('KeyQ')) rotate(-1);
    const c = Math.cos(G.cam.yaw), sn = Math.sin(G.cam.yaw), sp = dt * G.cam.dist * 0.55, k = (x) => keys.has(x);
    const fx = (k('KeyD') ? 1 : 0) - (k('KeyA') ? 1 : 0), fz = (k('KeyS') ? 1 : 0) - (k('KeyW') ? 1 : 0);
    G.cam.ttx += (c * fx + sn * fz) * sp; G.cam.ttz += (-sn * fx + c * fz) * sp;
  } else if (G.mode !== 'play') ui.menu.nav(nav);
  edge.clear();
  if (s && s.phase === 'play' && (G.mode === 'title' || (G.mode === 'play' && G.auto))) { G.botT -= dt; if (G.botT <= 0) { G.botT = G.mode === 'title' ? 0.7 : params.has('fast') ? 0.05 : 0.45; botStep(s); } }
  if (G.mode === 'title' && G.demo.phase !== 'play') titleMenu();
  if (G.endT > 0 && (G.endT -= dt) <= 0) resultsMenu();
  hoverStep(s);
  const cam = G.cam; if (G.mode === 'title') { cam.yaw += dt * 0.08; cam.tdist = 18; }
  cam.tx += (cam.ttx - cam.tx) * Math.min(1, dt * 8); cam.tz += (cam.ttz - cam.tz) * Math.min(1, dt * 8); cam.dist += (cam.tdist - cam.dist) * Math.min(1, dt * 8);
  camera.position.set(cam.tx + Math.sin(cam.yaw) * Math.cos(cam.pitch) * cam.dist, Math.sin(cam.pitch) * cam.dist, cam.tz + Math.cos(cam.yaw) * Math.cos(cam.pitch) * cam.dist);
  tmp.set(cam.tx, 0, cam.tz); camera.lookAt(tmp);
  if (G.mode === 'title' || G.mode === 'results') camera.setViewOffset(innerWidth, innerHeight, -innerWidth * 0.2, -innerHeight * 0.04, innerWidth, innerHeight); else camera.clearViewOffset();
  world.update(dt, G.time, tmp.clone()); board.update(dt);
  if (G.mode === 'play' && s) { ui.update(dt, Object.assign(s.summary(), { cur: s.cur, queue: s.queue })); ui.tags(s.quests.filter((q) => !q.done).map((q) => Object.assign(screenOf(q.q, q.r, 1.2), { ter: q.ter, size: q.size, target: q.target }))); } else ui.tags([]);
  audio.setMusic('calm'); audio.update();
  renderer.info.reset(); if (settings.bloom) composer.render(); else renderer.render(scene, camera);
}
window.__omGame = {
  tuning: { CFG, DIFF, TER },
  getState() { const s = G.sim; return Object.assign({ mode: G.mode, gpu: GPU, software, fps: G.fps, draws: renderer.info.render.calls, errors: G.errors.slice(), auto: G.auto, menu: ui.menu.cur ? ui.menu.cur.title : null, hover: G.hover }, s ? s.summary() : {}); },
  getStats() { return Object.assign({ fps: G.fps, drawCalls: renderer.info.render.calls, errors: G.errors.slice() }, G.sim ? G.sim.stats : {}); },
  cellScreen(q, r) { return screenOf(q, r, H / 2); },
  best() { return G.sim ? bestMove(G.sim) : null; },
  sendAction(a = {}) {
    if (a.type === 'start') { startRun(a.seed); return true; } if (a.type === 'auto') { G.auto = !!a.on; return true; } if (a.type === 'title') { titleMenu(); return true; }
    if (a.type === 'place') return tryPlace(a.q, a.r); if (a.type === 'rotate') { rotate(a.d || 1); return true; }
    if (a.type === 'left' && G.sim) { G.sim.left = a.v; return true; }
    if (a.type === 'cam') { Object.assign(G.cam, a.cam); return true; }
    return false;
  },
  runSelfTests() {
    const r = [], ok = (n, c) => r.push({ name: n, pass: !!c }), a = new Sim({ seed: 3 }), b = new Sim({ seed: 3 });
    for (let i = 0; i < 25; i++) for (const s of [a, b]) { const m = bestMove(s); if (m) { if (m.k) s.rotateCur(m.k); s.place(m.q, m.r); } }
    ok('deterministic', JSON.stringify(a.summary()) === JSON.stringify(b.summary())); ok('placed', a.stats.placed === 25); ok('gpu', !software); ok('noErrors', G.errors.length === 0);
    const pass = r.every((x) => x.pass); return { pass, ok: pass, results: r };
  }
};
titleMenu();
if (G.auto) startRun(params.has('seed') ? +params.get('seed') : undefined);
requestAnimationFrame(frame);

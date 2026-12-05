// Entry point: renderer, fixed diorama camera, turn input (keys / click), undo and hints, menus, save data and the OpenGame automation hook.
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { Sim, DIRS, DIR_KEYS, GUARD_TYPES } from './sim/sim.js';
import { LEVELS } from './sim/levels.js';
import { solveFrom } from './sim/solver.js';
import { HeistBoard } from './render/board.js';
import { Audio } from '../../staff-legend/src/audio.js';
import { HeistUI } from './ui.js';

const params = new URLSearchParams(location.search);
const store = { get(k, d) { try { const v = localStorage.getItem('shadowHeist.' + k); return v ? JSON.parse(v) : d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('shadowHeist.' + k, JSON.stringify(v)); } catch { /* storage unavailable */ } } };
const canvas = document.getElementById('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
const gl = renderer.getContext(), dbg = gl.getExtension('WEBGL_debug_renderer_info');
const GPU = dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
const software = /swiftshader|llvmpipe|software|basic render/i.test(GPU);
const settings = Object.assign({ master: 0.8, music: 0.5, sfx: 0.9, bloom: true, fps: false, sight: true }, store.get('settings', {}));
renderer.setPixelRatio(Math.min(devicePixelRatio, software ? 0.75 : 1.5)); renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05; renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.info.autoReset = false;
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x0b0d18); scene.fog = new THREE.Fog(0x0b0d18, 18, 40);
const camera = new THREE.PerspectiveCamera(38, innerWidth / innerHeight, 0.1, 200);
scene.add(new THREE.HemisphereLight(0x8090ff, 0x202030, 1.1));
const moon = new THREE.DirectionalLight(0xb8c4ff, 1.6); moon.position.set(-6, 14, 8); moon.castShadow = true; moon.shadow.mapSize.set(2048, 2048);
Object.assign(moon.shadow.camera, { left: -12, right: 12, top: 12, bottom: -12 }); scene.add(moon);
const lamp = new THREE.PointLight(0xffb070, 2.2, 6); lamp.position.y = 1.6; scene.add(lamp);
const board = new HeistBoard(scene);
const composer = new EffectComposer(renderer); composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.45, 0.5, 0.82); composer.addPass(bloom); composer.addPass(new OutputPass());
addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); composer.setSize(innerWidth, innerHeight); });
const audio = new Audio(), ui = new HeistUI(document.getElementById('ui'));
ui.menu.onSound = () => audio.play('ui');
const G = { mode: 'title', sim: null, history: [], level: 0, aim: false, busy: false, endT: 0, fps: 60, frames: 0, time: 0, errors: [], hints: 0,
  progress: store.get('progress', {}), cam: { yaw: 0, pitch: 1.02, dist: 14, tdist: 14 }, drag: null, mouse: { x: 0, y: 0 }, demoT: 0 };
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
function cellAt(x, y) { ndc.set((x / innerWidth) * 2 - 1, -(y / innerHeight) * 2 + 1); ray.setFromCamera(ndc, camera); return board.pick(ray.ray); }
function screenOf(x, y) { board.pos(x, y, tmp); tmp.y = 0.3; tmp.project(camera); return { x: (tmp.x * 0.5 + 0.5) * innerWidth, y: (-tmp.y * 0.5 + 0.5) * innerHeight }; }
const unlocked = (i) => i === 0 || !!(G.progress[i - 1] && G.progress[i - 1].won);
const starCount = () => Object.values(G.progress).reduce((a, p) => a + (p.stars || 0), 0);
const DN = { N: '上', E: '右', S: '下', W: '左' };
function refresh() {
  const s = G.sim; if (!s) return;
  const live = s.phase === 'play' && G.mode === 'play';
  board.setSight(settings.sight ? s.guards.filter((g) => g.alive).flatMap((g) => s.sight(g)) : []);
  if (!live) board.setMarks([], 'move');
  else if (G.aim) board.setMarks(s.throwTargets(), 'throw');
  else board.setMarks(DIR_KEYS.filter((d) => s.canMove(d)).map((d) => ({ x: s.p.x + DIRS[d][0], y: s.p.y + DIRS[d][1] })), 'move');
}
function startLevel(i) {
  G.level = i; G.sim = new Sim(i); G.history = []; G.aim = false; G.endT = 0; G.hints = 0;
  board.build(G.sim); G.mode = 'play'; ui.menu.close(); ui.showHud(true); ui.tip(G.sim.tip); ui.center(`第 ${i + 1} 层 · ${G.sim.name}`);
  G.cam.yaw = 0; G.cam.tdist = Math.max(11, Math.max(G.sim.w, G.sim.h) * 1.35); refresh();
}
function consume(s) {
  for (const e of s.events) {
    if (e.type === 'move') audio.play('step', 1.4);
    else if (e.type === 'takedown') { audio.play('hit'); ui.toast(`击倒${GUARD_TYPES[s.guards[e.id].t].name}`); }
    else if (e.type === 'pickup') { board.removeProp(e.x, e.y); audio.play('pickup'); ui.toast({ rock: '捡到石子：按 R 投掷', key: '拿到钥匙：可以打开锁着的门', gem: '宝石到手！' }[e.item]); }
    else if (e.type === 'door') { board.removeProp(e.x, e.y); audio.play('clang'); }
    else if (e.type === 'vent') audio.play('swing');
    else if (e.type === 'throw') { audio.play('clang', 0.6); }
    else if (e.type === 'alert') ui.toast('守卫听到动静，过去查看了');
    else if (e.type === 'bark') { audio.play('growl'); ui.toast('猎犬闻到了你的气味！'); }
    else if (e.type === 'caught') { audio.play('death'); ui.center('被发现了！'); G.endT = 1.3; }
    else if (e.type === 'win') { audio.play('victory'); ui.center('成功逃脱'); G.endT = 1.3; saveWin(s); }
  }
  s.events.length = 0;
}
function saveWin(s) {
  const st = s.stars(), n = st.filter(Boolean).length, old = G.progress[s.index] || {};
  G.progress[s.index] = { won: true, stars: Math.max(old.stars || 0, n), best: Math.min(old.best || 999, s.moves), gem: old.gem || s.gem, par: old.par || st[2] };
  store.set('progress', G.progress);
}
function doAct(a) {
  const s = G.sim; if (!s || G.mode !== 'play' || s.phase !== 'play') return false;
  const before = s.clone();
  if (!s.act(a)) { if (a.type === 'move') audio.play('clang', 0.3); return false; }
  G.history.push(before); G.aim = false; consume(s); refresh(); return true;
}
function undo() {
  if (!G.history.length || G.mode !== 'play') return false;
  G.sim = G.history.pop(); G.endT = 0; G.aim = false; board.build(G.sim); refresh(); audio.play('swing', 0.5); ui.toast('撤销一步'); return true;
}
function hint() {
  const s = G.sim; if (!s || s.phase !== 'play') return null;
  const r = solveFrom(s.clone(), { gem: s.hasGem && !s.gem, limit: 60000 }) || solveFrom(s.clone(), { limit: 60000 });
  G.hints++;
  if (!r) { ui.toast('从这里很难脱身，试试 Z 撤销'); return null; }
  const a = r.path[0];
  ui.toast(a.type === 'move' ? `提示：向${DN[a.d]}走` : a.type === 'wait' ? '提示：原地等一回合' : `提示：把石子扔到 (${a.x + 1}, ${a.y + 1})`, 2.6);
  if (a.type === 'throw') board.setMarks([a], 'throw'); else if (a.type === 'move') board.setMarks([{ x: s.p.x + DIRS[a.d][0], y: s.p.y + DIRS[a.d][1] }], 'move');
  return a;
}
const pct = (v) => Math.round(v * 100) + '%';
function settingsMenu(back) {
  const vol = (k) => (d) => { settings[k] = Math.round(Math.max(0, Math.min(1, settings[k] + d * 0.1)) * 10) / 10; applySettings(); };
  const tog = (k) => () => { settings[k] = !settings[k]; applySettings(); refresh(); };
  ui.menu.open({ title: '设置', back, hint: '← → 调整 · Esc 返回', items: [
    { label: '主音量', value: () => pct(settings.master), adjust: vol('master') }, { label: '音乐', value: () => pct(settings.music), adjust: vol('music') }, { label: '音效', value: () => pct(settings.sfx), adjust: vol('sfx') },
    { label: '显示视线', value: () => (settings.sight ? '开' : '关'), adjust: tog('sight') }, { label: '泛光', value: () => (settings.bloom ? '开' : '关'), adjust: tog('bloom') },
    { label: '显示帧率', value: () => (settings.fps ? '开' : '关'), adjust: tog('fps') }, { label: '返回', act: back }] });
}
function rulesMenu(back) {
  ui.menu.open({ title: '潜入守则', back, html: `<div class="info">回合制：你走一步（或原地等待、投掷石子），所有守卫随后行动一次。<br>红色格子是守卫的视线，回合结束时站在里面就会被发现；灌木丛里不会被看见。<br>从侧面或背后走到守卫身上即可击倒。巡逻兵来回走动，哨兵每回合顺时针转向，狙击手看得见整条直线，猎犬会追踪三格内的你。<br>石子可扔到两格内，三格内的守卫会过去查看；钥匙开门，通风口成对相连。<br>每层三颗星：逃脱、偷走宝石、步数不超过标准。随时可以按 Z 撤销、按 H 看提示。</div>`, items: [{ label: '返回', act: back }] });
}
function levelMenu() {
  G.mode = 'levels';
  ui.menu.open({ title: '选择楼层', back: titleMenu, info: `已获得 ${starCount()} / ${LEVELS.length * 3} 颗星`, items: LEVELS.map((L, i) => {
    const p = G.progress[i] || {}, ok = unlocked(i);
    return { label: `${i + 1}. ${L.name}`, value: () => (ok ? '★'.repeat(p.stars || 0) + '☆'.repeat(3 - (p.stars || 0)) : '未解锁'), act: () => { if (ok) startLevel(i); else ui.toast('先通过上一层'); } };
  }).concat([{ label: '返回', act: titleMenu }]) });
}
function titleMenu() {
  G.mode = 'title'; ui.showHud(false); G.sim = new Sim(3); board.build(G.sim); refresh(); G.demoT = 0;
  const next = LEVELS.findIndex((_, i) => !(G.progress[i] && G.progress[i].won));
  ui.menu.open({ title: '暗影大盗', big: true, sub: '午 夜 潜 入', hint: '↑ ↓ 选择 · Enter 确认', info: starCount() ? `已获得 ${starCount()} 颗星` : '', items: [
    { label: next > 0 ? `继续潜入（第 ${next + 1} 层）` : '开始潜入', act: () => startLevel(Math.max(0, next === -1 ? LEVELS.length - 1 : next)) },
    { label: '选择楼层', act: levelMenu }, { label: '潜入守则', act: () => rulesMenu(titleMenu) }, { label: '设置', act: () => settingsMenu(titleMenu) },
    ...(window.desktop ? [{ label: '退出游戏', act: () => window.desktop.quit() }] : [])] });
}
function pauseMenu() {
  G.mode = 'pause'; refresh();
  ui.menu.open({ title: '暂停', back: resume, items: [{ label: '继续', act: resume }, { label: '撤销一步', act: () => { resume(); undo(); } }, { label: '重新开始本层', act: () => startLevel(G.level) },
    { label: '潜入守则', act: () => rulesMenu(pauseMenu) }, { label: '设置', act: () => settingsMenu(pauseMenu) }, { label: '选择楼层', act: levelMenu }, { label: '返回标题', act: titleMenu }] });
}
function resume() { G.mode = 'play'; ui.menu.close(); refresh(); }
function resultMenu() {
  const s = G.sim; G.mode = 'result'; refresh();
  if (s.phase === 'caught') {
    ui.menu.open({ title: '被发现了', sub: `${GUARD_TYPES[s.guards[s.caughtBy].t].name}看见了你`, items: [{ label: '撤销一步', act: () => { G.mode = 'play'; ui.menu.close(); undo(); } }, { label: '重新开始本层', act: () => startLevel(G.level) }, { label: '选择楼层', act: levelMenu }] });
    return;
  }
  const st = s.stars(), last = G.level === LEVELS.length - 1;
  ui.menu.open({ title: last ? '全部楼层通关！' : '成功逃脱', sub: '★'.repeat(st.filter(Boolean).length) + '☆'.repeat(3 - st.filter(Boolean).length),
    html: `<div class="info">${st[0] ? '✔' : '○'} 逃脱　${st[1] ? '✔' : '○'} ${s.hasGem ? '偷走宝石' : '本层无宝石'}　${st[2] ? '✔' : '○'} 步数 ${s.moves} / ${s.par}<br>击倒守卫 ${s.takedowns} · 使用提示 ${G.hints} 次 · 总星数 ${starCount()} / ${LEVELS.length * 3}</div>`,
    items: [...(last ? [] : [{ label: '下一层', act: () => startLevel(G.level + 1) }]), { label: '再玩一次', act: () => startLevel(G.level) }, { label: '选择楼层', act: levelMenu }, { label: '返回标题', act: titleMenu }] });
}
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener('pointerdown', (e) => {
  audio.resume?.(); nav.lastDevice = 'kbm';
  if (e.button === 2) { G.drag = { x: e.clientX, y: e.clientY }; return; }
  if (e.button !== 0 || G.mode !== 'play') return;
  const c = cellAt(e.clientX, e.clientY), s = G.sim; if (!c || !s) return;
  if (G.aim) { if (!doAct({ type: 'throw', x: c.x, y: c.y })) { G.aim = false; refresh(); ui.toast('石子只能扔到两格内的空地上'); } return; }
  const dx = c.x - s.p.x, dy = c.y - s.p.y;
  if (dx === 0 && dy === 0) { doAct({ type: 'wait' }); return; }
  const d = DIR_KEYS.find((k) => DIRS[k][0] === dx && DIRS[k][1] === dy);
  if (d) doAct({ type: 'move', d }); else ui.toast('每回合只能走到相邻的一格');
});
addEventListener('pointermove', (e) => { G.mouse.x = e.clientX; G.mouse.y = e.clientY; if (!G.drag) return; G.cam.yaw -= (e.clientX - G.drag.x) * 0.006; G.cam.pitch = Math.max(0.6, Math.min(1.35, G.cam.pitch + (e.clientY - G.drag.y) * 0.004)); G.drag.x = e.clientX; G.drag.y = e.clientY; });
addEventListener('pointerup', () => { G.drag = null; });
canvas.addEventListener('wheel', (e) => { G.cam.tdist = Math.max(7, Math.min(26, G.cam.tdist * (e.deltaY > 0 ? 1.1 : 0.9))); }, { passive: true });
const KEYDIR = { KeyW: 'N', ArrowUp: 'N', KeyD: 'E', ArrowRight: 'E', KeyS: 'S', ArrowDown: 'S', KeyA: 'W', ArrowLeft: 'W' };
// Screen-relative movement: rotate the pressed direction by the camera yaw so "up" always moves away from the viewer.
function camDir(d) { const q = ((Math.round(G.cam.yaw / (Math.PI / 2)) % 4) + 4) % 4; return DIR_KEYS[(DIR_KEYS.indexOf(d) + q) % 4]; }
function playInput() {
  if (edge.has('Escape')) { if (G.aim) { G.aim = false; refresh(); } else pauseMenu(); return; }
  if (G.sim.phase !== 'play') return;
  for (const [k, d] of Object.entries(KEYDIR)) if (edge.has(k)) { if (G.aim) { G.aim = false; refresh(); } doAct({ type: 'move', d: camDir(d) }); return; }
  if (edge.has('Space')) doAct({ type: 'wait' });
  else if (edge.has('KeyR')) { if (G.sim.rocks > 0) { G.aim = !G.aim; refresh(); } else ui.toast('没有石子'); }
  else if (edge.has('KeyZ')) undo();
  else if (edge.has('KeyH')) hint();
}
// Attract / smoke-test mode (?autoplay=1): the solver plays every floor with its gem route, one turn every 0.35 s.
G.autoplay = params.get('autoplay') === '1'; G.autoT = 0; G.plan = null;
function autoplayStep(dt) {
  if ((G.autoT -= dt) > 0) return;
  G.autoT = 0.35;
  if (G.mode === 'result') { G.plan = null; startLevel(G.sim.phase === 'won' ? (G.level + 1) % LEVELS.length : G.level); return; }
  if (G.mode !== 'play' || G.busy || G.sim.phase !== 'play') return;
  if (!G.plan || !G.plan.length) { const r = solveFrom(G.sim.clone(), { gem: G.sim.hasGem && !G.sim.gem, limit: 200000 }) || solveFrom(G.sim.clone(), { limit: 200000 }); G.plan = r ? r.path.slice() : null; }
  if (G.plan && G.plan.length) doAct(G.plan.shift());
}
let last = performance.now(), fpsT = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000); last = now; G.time += dt;
  G.frames++; fpsT += dt; if (fpsT >= 0.5) { G.fps = Math.round(G.frames / fpsT); G.frames = 0; fpsT = 0; ui.el.fps.textContent = `${G.fps} FPS · ${GPU}`; }
  if (G.mode === 'play') {
    if (edge.has('Escape') || G.sim.phase === 'play') playInput();
    if (G.endT > 0 && (G.endT -= dt) <= 0) resultMenu();
  } else ui.menu.nav(nav);
  edge.clear();
  if (G.mode === 'title' && G.sim) { G.cam.yaw += dt * 0.08; }
  if (G.autoplay) autoplayStep(dt);
  const s = G.sim;
  if (s) { G.busy = board.update(s, dt, G.time); board.pos(s.p.x, s.p.y, tmp); lamp.position.set(tmp.x, 1.6, tmp.z); }
  const c = G.cam; c.dist += (c.tdist - c.dist) * Math.min(1, dt * 6);
  camera.position.set(Math.sin(c.yaw) * Math.cos(c.pitch) * c.dist, Math.sin(c.pitch) * c.dist, Math.cos(c.yaw) * Math.cos(c.pitch) * c.dist); camera.lookAt(0, 0, 0.4);
  ui.update(dt, G.mode === 'play' || G.mode === 'pause' || G.mode === 'result' ? s.summary() : null, { aim: G.aim });
  renderer.info.reset(); if (bloom.enabled) composer.render(); else renderer.render(scene, camera);
}
const hook = {
  getState: () => ({ mode: G.mode, level: G.level, busy: G.busy, aim: G.aim, fps: G.fps, gpu: GPU, software, errors: G.errors.slice(), menu: ui.menu.cur ? { title: ui.menu.cur.title, items: ui.menu.cur.items.map((i) => (typeof i.label === 'function' ? i.label() : i.label)), sel: ui.menu.sel } : null,
    sim: G.sim ? G.sim.summary() : null, progress: JSON.parse(JSON.stringify(G.progress)), stars: starCount(), draws: renderer.info.render.calls, cam: { ...G.cam } }),
  cellScreen: (x, y) => screenOf(x, y),
  sightCount: () => (G.sim ? G.sim.guards.filter((g) => g.alive).reduce((a, g) => a + G.sim.sight(g).length, 0) : 0),
  getStats: () => ({ fps: G.fps, drawCalls: renderer.info.render.calls, errors: G.errors.slice() }),
  runSelfTests: () => {
    const checks = { gpu: !software, scene: board.root.children.length > 10, sim: !!G.sim && G.sim.phase !== undefined, solvable: !!solveFrom(new Sim(0), { limit: 20000 }), errors: !G.errors.length };
    return { ok: Object.values(checks).every(Boolean), checks };
  },
  solution: (gem = false) => { const r = G.sim && solveFrom(G.sim.clone(), { gem, limit: 400000 }); return r ? r.path : null; },
};
if (params.has('test') || params.has('debug')) Object.assign(hook, { start: (i) => startLevel(i), act: (a) => doAct(a), undo, hint, reset: () => { G.progress = {}; store.set('progress', {}); } });
window.__omGame = Object.freeze(hook);
if (G.autoplay) startLevel(0); else titleMenu();
requestAnimationFrame(frame);

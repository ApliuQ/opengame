// Entry point: renderer, chase/overview camera, aiming (keyboard charge or mouse pull-back), AI turns, menus and the OpenGame automation hook.
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { Game, NAMES, cap } from './sim/game.js';
import { HOLES, COURSE_PAR } from './sim/holes.js';
import { stepBall, BALL_R, DT } from './sim/physics.js';
import { planShot, planNow, blur } from './sim/bot.js';
import { HoleView } from './render/course.js';
import { buildWorld } from './render/world.js';
import { Audio } from './audio.js';
import { GolfUI, scorecard, callout, toParText } from './ui.js';

const params = new URLSearchParams(location.search);
const store = { get(k, d) { try { const v = localStorage.getItem('wonderGolf.' + k); return v ? JSON.parse(v) : d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('wonderGolf.' + k, JSON.stringify(v)); } catch { /* storage unavailable */ } } };
const canvas = document.getElementById('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
const gl = renderer.getContext(), dbg = gl.getExtension('WEBGL_debug_renderer_info');
const GPU = dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
const software = /swiftshader|llvmpipe|software|basic render/i.test(GPU);
const settings = Object.assign({ quality: software ? 'low' : 'high', master: 0.8, music: 0.5, sfx: 0.8, bloom: true, fps: false, guide: true, humans: 1, ai: 1, aiSkill: 'normal' }, store.get('settings', {}));
renderer.setPixelRatio(Math.min(devicePixelRatio, settings.quality === 'low' ? 0.75 : 1.5)); renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.info.autoReset = false;
renderer.shadowMap.enabled = settings.quality !== 'low'; renderer.shadowMap.type = THREE.PCFShadowMap;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(55, innerWidth / innerHeight, 0.05, 900);
const world = buildWorld(scene, settings.quality);
const composer = new EffectComposer(renderer); composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.3, 0.4, 0.92); composer.addPass(bloom); composer.addPass(new OutputPass());
addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); composer.setSize(innerWidth, innerHeight); });
const audio = new Audio(), ui = new GolfUI(document.getElementById('ui')); ui.menu.onSound = () => audio.ui();
const SKILL = { easy: 0.9, normal: 0.55, hard: 0.3 }, SKILLN = { easy: '休闲', normal: '标准', hard: '职业' };
const G = { mode: 'title', g: null, view: null, auto: params.has('autoplay'), fps: 60, errors: [], best: store.get('best', {}), time: 0, last: performance.now(), cardT: 0, practice: null,
  aim: { angle: Math.PI / 2, power: 0, charging: false, chT: 0 }, drag: null, bot: null, cam: { yaw: Math.PI / 2, pitch: 0.42, dist: 5.5, overview: false, pos: new THREE.Vector3(0, 4, -6), look: new THREE.Vector3() } };
addEventListener('error', (e) => G.errors.push(String(e.message)));
addEventListener('unhandledrejection', (e) => G.errors.push(String(e.reason)));
function applySettings() { audio.vol.master = settings.master; audio.vol.music = settings.music; audio.vol.sfx = settings.sfx; audio.apply(); bloom.enabled = settings.bloom; ui.el.fps.style.display = settings.fps ? 'block' : 'none'; store.set('settings', settings); }
applySettings();
// Balls, aim arrow, guide line and confetti.
const ballGeo = new THREE.SphereGeometry(BALL_R, 24, 16), balls = [];
function makeBalls(g) {
  for (const b of balls) { scene.remove(b.mesh, b.ring, b.trail); b.trail.geometry.dispose(); } balls.length = 0;
  g.players.forEach((p) => {
    const mesh = new THREE.Mesh(ballGeo, new THREE.MeshStandardMaterial({ color: p.color, roughness: 0.25, emissive: p.color, emissiveIntensity: 0.15 })); mesh.castShadow = true;
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.2, 0.26, 32), new THREE.MeshBasicMaterial({ color: p.color, transparent: true, opacity: 0.8, toneMapped: false })); ring.rotation.x = -Math.PI / 2;
    const tg = new THREE.BufferGeometry(); tg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(40 * 3), 3));
    const trail = new THREE.Line(tg, new THREE.LineBasicMaterial({ color: p.color, transparent: true, opacity: 0.55 })); trail.frustumCulled = false;
    scene.add(mesh, ring, trail); balls.push({ mesh, ring, trail, pts: [], sink: 0 });
  });
}
const arrow = new THREE.Group(), arrowMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, toneMapped: false });
const shaft = new THREE.Mesh(new THREE.BoxGeometry(1, 0.02, 0.06), arrowMat), head = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.22, 3), arrowMat);
head.rotation.z = -Math.PI / 2; arrow.add(shaft, head); scene.add(arrow);
const guideGeo = new THREE.BufferGeometry(); guideGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(300 * 3), 3));
const guide = new THREE.Line(guideGeo, new THREE.LineDashedMaterial({ color: 0xffffff, dashSize: 0.12, gapSize: 0.08, transparent: true, opacity: 0.85 })); guide.frustumCulled = false; scene.add(guide);
const CONF = 240, confPos = new Float32Array(CONF * 3), confVel = new Float32Array(CONF * 3), confCol = new Float32Array(CONF * 3), confLife = new Float32Array(CONF);
const confGeo = new THREE.BufferGeometry(); confGeo.setAttribute('position', new THREE.BufferAttribute(confPos, 3)); confGeo.setAttribute('color', new THREE.BufferAttribute(confCol, 3));
const confetti = new THREE.Points(confGeo, new THREE.PointsMaterial({ size: 0.09, vertexColors: true, toneMapped: false })); confetti.frustumCulled = false; scene.add(confetti);
function burstConfetti(x, y, z, n = 160) { const c = new THREE.Color(); for (let i = 0; i < CONF && n > 0; i++) { if (confLife[i] > 0) continue; n--; confLife[i] = 1.5 + Math.random(); confPos.set([x, y, z], i * 3); const a = Math.random() * Math.PI * 2, s = 1 + Math.random() * 2.5; confVel.set([Math.cos(a) * s, 3 + Math.random() * 3, Math.sin(a) * s], i * 3); c.setHSL(Math.random(), 0.9, 0.6); confCol.set([c.r, c.g, c.b], i * 3); } }
// Input and turn logic.
const keys = new Set(), edge = new Set();
const NAV = { up: ['ArrowUp', 'KeyW'], down: ['ArrowDown', 'KeyS'], left: ['ArrowLeft', 'KeyA'], right: ['ArrowRight', 'KeyD'], confirm: ['Enter', 'NumpadEnter', 'Space'], pause: ['Escape'] };
const nav = { lastDevice: 'kbm', pressed: (n) => (NAV[n] || []).some((k) => edge.has(k)) };
const humanAim = () => G.mode === 'play' && G.g && G.g.phase === 'aim' && G.g.players[G.g.cur].bot == null && !G.auto;
function shoot(angle, power) { if (!G.g.shoot(angle, power)) return false; G.aim.charging = false; G.drag = null; G.cam.overview = false; return true; }
addEventListener('keydown', (e) => {
  audio.unlock(); if (['Space', 'Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault(); if (e.repeat) return; keys.add(e.code); edge.add(e.code);
  if (G.mode !== 'play') return;
  if (e.code === 'Escape') { pauseMenu(); return; }
  if (e.code === 'Tab') G.cam.overview = !G.cam.overview;
  if (e.code === 'Space' && humanAim()) { G.aim.charging = true; G.aim.chT = 0; G.aim.power = 0; }
});
addEventListener('keyup', (e) => { keys.delete(e.code); if (e.code === 'Space' && G.aim.charging) { G.aim.charging = false; if (humanAim() && G.aim.power > 0.03) shoot(G.aim.angle, G.aim.power); } });
addEventListener('blur', () => { keys.clear(); G.aim.charging = false; G.drag = null; });
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hitP = new THREE.Vector3();
function groundAt(x, y, h) { ndc.set((x / innerWidth) * 2 - 1, -(y / innerHeight) * 2 + 1); ray.setFromCamera(ndc, camera); plane.constant = -h; return ray.ray.intersectPlane(plane, hitP) ? hitP : null; }
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener('pointerdown', (e) => {
  audio.unlock(); if (G.mode !== 'play') return;
  if (e.button === 2) { G.drag = { orbit: true, x: e.clientX, y: e.clientY }; return; }
  if (e.button === 0 && humanAim()) { G.drag = { shot: true, x: e.clientX, y: e.clientY }; G.cam.overview = false; }
});
addEventListener('pointermove', (e) => {
  const d = G.drag; if (!d) return;
  if (d.orbit) { if (humanAim()) G.aim.angle += (e.clientX - d.x) * 0.006; else G.cam.yaw += (e.clientX - d.x) * 0.006; G.cam.pitch = Math.max(0.12, Math.min(1.3, G.cam.pitch + (e.clientY - d.y) * 0.004)); d.x = e.clientX; d.y = e.clientY; return; }
  if (d.shot && humanAim()) { const b = G.g.ball(), p = groundAt(e.clientX, e.clientY, G.g.C.height(b.x, b.z)); if (!p) return; const dx = b.x - p.x, dz = b.z - p.z, L = Math.hypot(dx, dz); d.moved = Math.hypot(e.clientX - d.x, e.clientY - d.y) > 6; if (d.moved && L > 0.05) { G.aim.angle = Math.atan2(dz, dx); G.aim.power = Math.min(1, L / 3); } }
});
addEventListener('pointerup', () => { const d = G.drag; G.drag = null; if (d && d.shot && d.moved && humanAim() && G.aim.power > 0.03) shoot(G.aim.angle, G.aim.power); });
canvas.addEventListener('wheel', (e) => { G.cam.dist = Math.max(2.5, Math.min(14, G.cam.dist * (e.deltaY > 0 ? 1.1 : 0.9))); }, { passive: true });
function resetAim() { const g = G.g, b = g.ball(); G.aim.angle = Math.atan2(g.hole.cup[1] - b.z, g.hole.cup[0] - b.x); G.aim.power = 0; G.aim.charging = false; G.bot = null; G.cam.yaw = G.aim.angle; }
function updateAim(dt) {
  const g = G.g; if (g.phase !== 'aim') return;
  const p = g.players[g.cur];
  if (p.bot == null && !G.auto) {
    const r = (keys.has('ShiftLeft') || keys.has('ShiftRight') ? 0.25 : 1.2) * dt;
    if (keys.has('KeyA') || keys.has('ArrowLeft')) G.aim.angle -= r; if (keys.has('KeyD') || keys.has('ArrowRight')) G.aim.angle += r;
    if (keys.has('KeyW') || keys.has('ArrowUp')) G.cam.pitch = Math.min(1.3, G.cam.pitch + dt); if (keys.has('KeyS') || keys.has('ArrowDown')) G.cam.pitch = Math.max(0.12, G.cam.pitch - dt);
    if (G.aim.charging) { G.aim.chT += dt; const k = (G.aim.chT / 1.4) % 2; G.aim.power = k < 1 ? k : 2 - k; }
    return;
  }
  if (!G.bot) { const tShot = g.t + 1.4; G.bot = { tShot, gen: planShot(g.C, g.ball(), tShot), plan: null }; }
  const B = G.bot;
  if (!B.plan) { const t0 = performance.now(); let r; while (performance.now() - t0 < 7) { r = B.gen.next(); if (r.done) { B.plan = blur(r.value, p.bot == null ? 0 : p.bot, g.rng); break; } } }
  if (B.plan) {
    let da = B.plan.angle - G.aim.angle; da = Math.atan2(Math.sin(da), Math.cos(da)); G.aim.angle += da * Math.min(1, dt * 6); G.aim.power += (B.plan.power - G.aim.power) * Math.min(1, dt * 5);
    if (g.t >= B.tShot) { shoot(B.plan.angle, B.plan.power); G.bot = null; }
  } else G.aim.angle += dt * 0.6 * Math.sin(G.time * 2);
}
function preview() {
  const g = G.g, show = settings.guide && g.phase === 'aim' && G.aim.power > 0.01 && (g.players[g.cur].bot == null || G.auto); guide.visible = show; if (!show) return;
  const b0 = g.ball(), b = { x: b0.x, z: b0.z, vx: Math.cos(G.aim.angle) * G.aim.power * 9, vz: Math.sin(G.aim.angle) * G.aim.power * 9, holed: false, restT: 0, pcd: 0 }, ev = [], P = guideGeo.attributes.position.array;
  let n = 0, t = g.t, after = -1;
  for (let s = 0; s < 600 && n < 300; s++) { t += DT; ev.length = 0; stepBall(g.C, b, t, DT, ev); if (ev.includes('water') || b.holed || b.restT > 0) break; if (after < 0 && ev.length) after = 70; if (after >= 0 && after-- === 0) break; if (s % 2 === 0) { P[n * 3] = b.x; P[n * 3 + 1] = g.C.height(b.x, b.z) + 0.03; P[n * 3 + 2] = b.z; n++; } }
  guideGeo.setDrawRange(0, n); guideGeo.attributes.position.needsUpdate = true; guide.computeLineDistances();
}
// Events, menus, frame loop.
function consume() {
  const g = G.g;
  for (const e of g.events) {
    const p = e.p != null ? g.players[e.p] : null;
    if (e.type === 'shot') audio.putt(e.power);
    else if (e.type === 'hit') audio.knock(e.v);
    else if (e.type === 'bump') { audio.boing(); G.view.pulseBumper(e.x, e.z); }
    else if (e.type === 'portal') { audio.portal(); ui.toast('传送！', 1); }
    else if (e.type === 'water') { audio.splash(); ui.toast(`${p.name} 落水，罚一杆`, 2); }
    else if (e.type === 'holed') { audio.cup(); const c = callout(e.strokes, e.par); ui.big(c); if (e.strokes < e.par) audio.fanfare(); const [x, z] = g.hole.cup; burstConfetti(x, g.C.height(x, z) + 0.1, z, e.strokes < e.par ? 200 : 90); }
    else if (e.type === 'pickup') ui.toast(`${p.name} 达到 ${cap(g.hole.par)} 杆上限，捡球`, 2.2);
    else if (e.type === 'turn') { resetAim(); if (g.players.length > 1) ui.toast(`轮到 ${p.name}`, 1.4); }
    else if (e.type === 'holeDone') G.cardT = 1.8;
    else if (e.type === 'hole') loadHole();
    else if (e.type === 'done') resultsMenu();
  }
  g.events.length = 0;
}
function loadHole() {
  const g = G.g; if (G.view) G.view.dispose(); G.view = new HoleView(scene, g.C, g.hole.theme); makeBalls(g); ui.setHole(g); resetAim();
  const [tx, tz] = g.hole.tee; world.focus(tx, tz); G.cam.pos.set(tx - Math.cos(G.aim.angle) * 12, 9, tz - Math.sin(G.aim.angle) * 12);
  ui.toast(`第 ${g.ids[g.hi] + 1} 洞 · 标准杆 ${g.hole.par}`, 2);
}
const DIFFS = ['easy', 'normal', 'hard'], QUAL = ['low', 'medium', 'high'], QN = { low: '低', medium: '中', high: '高' }, pct = (v) => Math.round(v * 100) + '%', onoff = (v) => (v ? '开' : '关');
function startRound({ humans = settings.humans, ai = settings.ai, skill = settings.aiSkill, holes = null, seed = (Math.random() * 1e9) | 0 } = {}) {
  const players = []; for (let i = 0; i < humans; i++) players.push({ name: humans > 1 ? `玩家${i + 1}` : NAMES[0], bot: null });
  for (let i = 0; i < ai; i++) players.push({ name: NAMES[1 + i], bot: SKILL[skill] });
  G.practice = holes && holes.length === 1 ? holes[0] : null; G.g = new Game({ players, holes, seed }); G.mode = 'play'; G.cardT = 0; ui.menu.close(); ui.showHud(true); consume();
}
function settingsMenu(back) {
  const vol = (k) => (d) => { settings[k] = Math.round(Math.max(0, Math.min(1, settings[k] + d * 0.1)) * 10) / 10; applySettings(); };
  ui.menu.open({ title: '设置', back, hint: '← → 调整 · Esc 返回', items: [
    { label: '主音量', value: () => pct(settings.master), adjust: vol('master') }, { label: '音乐与环境', value: () => pct(settings.music), adjust: vol('music') }, { label: '音效', value: () => pct(settings.sfx), adjust: vol('sfx') },
    { label: '辅助瞄准线', value: () => onoff(settings.guide), adjust: () => { settings.guide = !settings.guide; applySettings(); } },
    { label: '画质（重启生效）', value: () => QN[settings.quality], adjust: (d) => { settings.quality = QUAL[(QUAL.indexOf(settings.quality) + d + 3) % 3]; applySettings(); } },
    { label: '泛光', value: () => onoff(settings.bloom), adjust: () => { settings.bloom = !settings.bloom; applySettings(); } }, { label: '显示帧率', value: () => onoff(settings.fps), adjust: () => { settings.fps = !settings.fps; applySettings(); } }, { label: '返回', act: back }] });
}
function rulesMenu(back) {
  ui.menu.open({ title: '玩法说明', back, html: `<div class="info">用尽量少的杆数把球打进洞。<b>A/D</b> 或 <b>←/→</b> 瞄准（按住 Shift 微调），<b>按住空格</b>蓄力，力度条来回摆动，松开即击球；<br>也可以用<b>鼠标左键在球后方拖拽</b>，像弹弓一样拉得越远力度越大。右键拖动转动瞄准方向（镜头跟随），滚轮缩放，Tab 俯瞰整洞。<br>沙坑减速，冰面几乎无摩擦，掉进水里或飞出场地罚一杆并回到上一杆位置；风车与移动城墙会挡球，弹球会把球加速弹开，传送门可以抄近路，加速板会推着球冲刺。<br>每洞杆数上限为标准杆 +4（最多 8 杆）。多人同屏轮流击球，九洞总杆数最少者获胜。</div>`, items: [{ label: '返回', act: back }] });
}
function setupMenu() {
  const fix = () => { settings.ai = Math.min(settings.ai, 4 - settings.humans); applySettings(); };
  ui.menu.open({ title: '比赛设置', back: titleMenu, hint: '← → 调整 · Enter 开始', items: [
    { label: '人类玩家（同屏轮流）', value: () => settings.humans, adjust: (d) => { settings.humans = Math.max(1, Math.min(4, settings.humans + d)); fix(); } },
    { label: 'AI 对手', value: () => settings.ai, adjust: (d) => { settings.ai = Math.max(0, Math.min(4 - settings.humans, settings.ai + d)); fix(); } },
    { label: 'AI 水平', value: () => SKILLN[settings.aiSkill], adjust: (d) => { settings.aiSkill = DIFFS[(DIFFS.indexOf(settings.aiSkill) + d + 3) % 3]; applySettings(); } },
    { label: '开始九洞比赛', act: () => startRound() }, { label: '返回', act: titleMenu }] });
}
function practiceMenu() {
  ui.menu.open({ title: '单洞练习', back: titleMenu, items: [...HOLES.map((h, i) => ({ label: `${i + 1}. ${h.name}  标准杆 ${h.par}`, value: () => (G.best['h' + i] ? `最佳 ${G.best['h' + i]} 杆` : '—'), act: () => startRound({ humans: 1, ai: 0, holes: [i] }) })), { label: '返回', act: titleMenu }] });
}
function titleMenu() {
  G.mode = 'title'; ui.showHud(false); if (G.view) { G.view.dispose(); G.view = null; } G.g = null; makeBalls({ players: [] }); arrow.visible = guide.visible = false;
  G.view = new HoleView(scene, new Game({ holes: [8] }).C, HOLES[8].theme); G.titleC = G.view.C;
  ui.menu.open({ title: '奇境高尔夫', big: true, sub: '天 空 群 岛', hint: `↑ ↓ 选择 · Enter 确认${G.best.round ? ` · 最佳成绩 ${G.best.round} 杆（${toParText(G.best.round - COURSE_PAR)}）` : ''}`, items: [
    { label: '九洞比赛', act: setupMenu }, { label: '单洞练习', act: practiceMenu }, { label: '设置', act: () => settingsMenu(titleMenu) }, { label: '玩法说明', act: () => rulesMenu(titleMenu) },
    ...(window.desktop ? [{ label: '退出游戏', act: () => window.desktop.quit() }] : [])] });
}
function pauseMenu() {
  G.mode = 'pause';
  ui.menu.open({ title: '暂停', back: resume, html: scorecard(G.g), items: [{ label: '继续', act: resume }, { label: G.auto ? '关闭自动击球' : '开启自动击球', act: () => { G.auto = !G.auto; G.bot = null; pauseMenu(); } },
    { label: '设置', act: () => settingsMenu(pauseMenu) }, { label: '返回标题', act: titleMenu }] });
}
function resume() { G.mode = 'play'; ui.menu.close(); }
function cardMenu() {
  const g = G.g, last = g.hi >= g.holes.length - 1; G.mode = 'card'; ui.bigT = 0; ui.el.big.style.opacity = 0;
  if (G.practice != null) { const s = g.players[0].card[0], k = 'h' + G.practice; if (!G.best[k] || s < G.best[k]) { G.best[k] = s; store.set('best', G.best); } }
  ui.menu.open({ title: `第 ${g.ids[g.hi] + 1} 洞 · ${g.hole.name}`, sub: g.players.map((p, i) => `${p.name} ${callout(p.card[g.hi], g.hole.par, g.balls[i].picked)}`).join(' · '), html: scorecard(g),
    items: G.practice != null ? [{ label: '再来一次', act: () => startRound({ humans: 1, ai: 0, holes: [G.practice] }) }, { label: '选择其他洞', act: practiceMenu }, { label: '返回标题', act: titleMenu }]
      : [{ label: last ? '查看总成绩' : '下一洞', act: () => { G.mode = 'play'; ui.menu.close(); g.nextHole(); consume(); } }, { label: '返回标题', act: titleMenu }] });
}
function resultsMenu() {
  const g = G.g, st = g.standings(), win = st[0]; G.mode = 'results'; ui.showHud(false); ui.bigT = 0; ui.el.big.style.opacity = 0; audio.fanfare();
  const me = g.total(0); if (g.players[0].bot == null && (!G.best.round || me < G.best.round)) { G.best.round = me; store.set('best', G.best); }
  ui.menu.open({ title: g.players.length > 1 ? `${win.name} 获胜！` : '九洞完成！', sub: st.map((s, k) => `${k + 1}. ${s.name} ${s.total} 杆（${toParText(s.toPar)}）`).join(' · '), html: scorecard(g),
    items: [{ label: '再来一局', act: () => startRound() }, { label: '返回标题', act: titleMenu }] });
}
let fpsT = 0, fpsN = 0; const tv = new THREE.Vector3(), lv = new THREE.Vector3(), axis = new THREE.Vector3(), qr = new THREE.Quaternion(), arrowCol = new THREE.Color();
function bounds(C) { const xs = C.h.shape.map((p) => p[0]), zs = C.h.shape.map((p) => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs); return { cx: (x0 + x1) / 2, cz: (z0 + z1) / 2, size: Math.max(x1 - x0, z1 - z0) }; }
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - G.last) / 1000); G.last = now; G.time += dt;
  fpsT += dt; fpsN++; if (fpsT > 0.5) { G.fps = Math.round(fpsN / fpsT); fpsT = 0; fpsN = 0; if (settings.fps) ui.el.fps.textContent = `${G.fps} FPS · ${renderer.info.render.calls} draws · ${GPU}`; }
  const g = G.g;
  if (G.mode === 'play' && g) {
    updateAim(dt); g.step(dt); consume();
    if (G.cardT > 0 && (G.cardT -= dt) <= 0) cardMenu();
  } else ui.menu.nav(nav);
  edge.clear();
  const k = 1 - Math.exp(-dt * 4);
  if (g && G.g === g) {
    const C = g.C;
    g.balls.forEach((b, i) => {
      const R = balls[i]; if (!R) return; const y = C.height(b.x, b.z) + BALL_R, m = R.mesh;
      if (b.holed && !b.picked) R.sink = Math.min(1, R.sink + dt * 3); else if (!b.holed) R.sink = 0;
      m.visible = !(b.picked || R.sink >= 1) && (b.strokes > 0 || b.holed || i === g.cur); m.position.set(b.x, y - R.sink * 0.3, b.z);
      const sp = Math.hypot(b.vx, b.vz); if (sp > 0.01) { axis.set(b.vz, 0, -b.vx).normalize(); qr.setFromAxisAngle(axis, (sp * dt) / BALL_R); m.quaternion.premultiply(qr); }
      const cur = i === g.cur && g.phase === 'aim'; R.ring.visible = cur && m.visible; R.ring.position.set(b.x, C.height(b.x, b.z) + 0.01, b.z); R.ring.scale.setScalar(1 + Math.sin(G.time * 5) * 0.12);
      if (sp > 0.3) { R.pts.push(b.x, y, b.z); if (R.pts.length > 120) R.pts.splice(0, 3); } else if (R.pts.length) R.pts.splice(0, 6);
      const P = R.trail.geometry.attributes.position; P.array.set(R.pts); R.trail.geometry.setDrawRange(0, R.pts.length / 3); P.needsUpdate = true;
    });
    const b = g.ball(), by = C.height(b.x, b.z) + BALL_R, showArrow = g.phase === 'aim' && G.mode === 'play';
    arrow.visible = showArrow; if (showArrow) { const L = 0.8 + G.aim.power * 2.2; arrow.position.set(b.x, by, b.z); arrow.rotation.y = -G.aim.angle; shaft.scale.x = L; shaft.position.x = L / 2 + 0.15; head.position.x = L + 0.25; arrowCol.setHex(g.players[g.cur].color).lerp(new THREE.Color(0xff3020), G.aim.power * 0.8); arrowMat.color.copy(arrowCol); }
    preview();
    if (!(G.drag && G.drag.shot)) { let d = G.aim.angle - G.cam.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); if (g.phase === 'aim') G.cam.yaw += d * Math.min(1, dt * 5); }
    if (G.cam.overview) { const o = bounds(C); tv.set(o.cx, o.size * 0.95 + 3, o.cz - o.size * 0.5); lv.set(o.cx, 0, o.cz); }
    else { const yaw = G.cam.yaw, ds = G.cam.dist * (g.phase === 'roll' ? 1.25 : 1); tv.set(b.x - Math.cos(yaw) * ds * Math.cos(G.cam.pitch), by + ds * Math.sin(G.cam.pitch), b.z - Math.sin(yaw) * ds * Math.cos(G.cam.pitch)); lv.set(b.x + Math.cos(yaw) * 1.2, by, b.z + Math.sin(yaw) * 1.2); }
    G.cam.pos.lerp(tv, k); G.cam.look.lerp(lv, k); world.focus(b.x, b.z); G.view.update(dt, g.t);
  } else if (G.view) {
    const o = bounds(G.view.C), a = G.time * 0.08; tv.set(o.cx + Math.cos(a) * 16 + 6, 9, o.cz + Math.sin(a) * 16); lv.set(o.cx + 4, 0, o.cz);
    G.cam.pos.lerp(tv, k); G.cam.look.lerp(lv, k); world.focus(o.cx, o.cz); G.view.update(dt, G.time);
  }
  camera.position.copy(G.cam.pos); camera.lookAt(G.cam.look);
  for (let i = 0; i < CONF; i++) { if (confLife[i] <= 0) { confPos[i * 3 + 1] = -999; continue; } confLife[i] -= dt; confVel[i * 3 + 1] -= 6 * dt; for (let j = 0; j < 3; j++) { confVel[i * 3 + j] *= 0.99; confPos[i * 3 + j] += confVel[i * 3 + j] * dt; } }
  confGeo.attributes.position.needsUpdate = true;
  world.update(dt, G.time); audio.update();
  if (G.g && G.mode !== 'title') ui.update(dt, G.g, { power: G.aim.power, auto: G.auto });
  renderer.info.reset(); if (settings.bloom) composer.render(); else renderer.render(scene, camera);
}
window.__omGame = {
  tuning: { HOLES, SKILL },
  getState() { const g = G.g; return Object.assign({ mode: G.mode, gpu: GPU, software, fps: G.fps, draws: renderer.info.render.calls, errors: G.errors.slice(), auto: G.auto, menu: ui.menu.cur ? ui.menu.cur.title : null, aim: { angle: G.aim.angle, power: G.aim.power, charging: G.aim.charging }, overview: G.cam.overview, audio: audio.running() },
    g ? Object.assign(g.summary(), { holeName: g.hole.name, players: g.players.map((p) => ({ name: p.name, bot: p.bot })), totals: g.players.map((_, i) => g.total(i)) }) : {}); },
  getStats() { return { fps: G.fps, drawCalls: renderer.info.render.calls, errors: G.errors.slice() }; },
  ballScreen(i) { const g = G.g; if (!g) return null; const b = g.balls[i ?? g.cur]; tv.set(b.x, g.C.height(b.x, b.z) + BALL_R, b.z).project(camera); return { x: (tv.x * 0.5 + 0.5) * innerWidth, y: (-tv.y * 0.5 + 0.5) * innerHeight }; },
  worldScreen(x, z) { const g = G.g; tv.set(x, g ? g.C.height(x, z) : 0, z).project(camera); return { x: (tv.x * 0.5 + 0.5) * innerWidth, y: (-tv.y * 0.5 + 0.5) * innerHeight }; },
  plan() { const g = G.g; return g ? planNow(g.C, g.ball(), g.t) : null; },
  sendAction(a = {}) {
    if (a.type === 'start') { startRound({ humans: a.humans ?? 1, ai: a.ai ?? 0, skill: a.skill || 'normal', holes: a.holes || null, seed: a.seed ?? 1 }); return true; }
    if (a.type === 'auto') { G.auto = !!a.on; G.bot = null; return true; } if (a.type === 'title') { titleMenu(); return true; }
    if (a.type === 'shoot' && G.g) return shoot(a.angle, a.power);
    return false;
  },
  runSelfTests() {
    const r = [], ok = (n, c) => r.push({ name: n, pass: !!c });
    const run = () => { const g = new Game({ players: [{ bot: 0 }], holes: [0], seed: 1 }); let n = 0; while (g.phase !== 'holeDone' && n++ < 20000) { if (g.phase === 'aim') { const p = planNow(g.C, g.ball(), g.t, { angles: 24, powers: [0.3, 0.5, 0.7, 0.9] }); g.shoot(p.angle, p.power); } else g.step(1 / 60); } return g; };
    const a = run(), b = run(); ok('deterministic', JSON.stringify(a.summary()) === JSON.stringify(b.summary())); ok('botHoles', a.phase === 'holeDone' && a.players[0].card[0] <= 3); ok('gpu', !software); ok('noErrors', G.errors.length === 0);
    const pass = r.every((x) => x.pass); return { pass, ok: pass, results: r };
  }
};
titleMenu();
if (G.auto) startRound({ humans: 1, ai: Number(params.get('ai') ?? 1), seed: 1 });
requestAnimationFrame(frame);

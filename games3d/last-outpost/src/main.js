// Last Outpost: first-person zombie wave survival. Wires the deterministic sim to Three.js rendering, pointer-lock input, procedural audio, HUD/menus and the automation contract.
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { Sim, NEUTRAL, mulberry } from './sim/sim.js';
import { Bot } from './sim/bot.js';
import { WEAPONS, DIFF, EYE, PERKS, POWERUPS } from './sim/data.js';
import { buildWorld } from './render/world.js';
import { Horde } from './render/zombies.js';
import { FX } from './render/fx.js';
import { Audio } from './audio.js';
import { OutpostUI } from './ui.js';

const params = new URLSearchParams(location.search);
const store = { get(k, d) { try { const v = localStorage.getItem('lastOutpost.' + k); return v ? JSON.parse(v) : d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('lastOutpost.' + k, JSON.stringify(v)); } catch { /* storage unavailable */ } } };
const canvas = document.getElementById('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
const gl = renderer.getContext(), dbg = gl.getExtension('WEBGL_debug_renderer_info');
const GPU = dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
const software = /swiftshader|llvmpipe|software|basic render/i.test(GPU);
const settings = Object.assign({ quality: software ? 'low' : 'high', master: 0.8, music: 0.5, sfx: 0.8, bloom: true, fps: false, sens: 1, fov: 75, diff: 'normal' }, store.get('settings', {}));
renderer.setPixelRatio(Math.min(devicePixelRatio, settings.quality === 'low' ? 0.75 : 1.25)); renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.15; renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.info.autoReset = false;
renderer.shadowMap.enabled = settings.quality !== 'low'; renderer.shadowMap.type = THREE.PCFShadowMap;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(settings.fov, innerWidth / innerHeight, 0.03, 400); scene.add(camera);
const world = buildWorld(scene, settings.quality, new Sim().boxes), horde = new Horde(scene), fx = new FX(scene, camera);
const composer = new EffectComposer(renderer); composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.55, 0.5, 0.82); composer.addPass(bloom); composer.addPass(new OutputPass());
addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); composer.setSize(innerWidth, innerHeight); });
const audio = new Audio(), ui = new OutpostUI(document.getElementById('ui')); ui.menu.onSound = () => audio.ui();
const G = { mode: 'title', sim: null, bot: null, auto: params.has('autoplay'), fps: 60, errors: [], best: store.get('best', {}), time: 0, last: performance.now(), yaw: 0, pitch: 0, shake: 0, locked: false, wasLocked: false, deadT: 0, overShown: false };
addEventListener('error', (e) => G.errors.push(String(e.message)));
addEventListener('unhandledrejection', (e) => G.errors.push(String(e.reason)));
function applySettings() { audio.vol.master = settings.master; audio.vol.music = settings.music; audio.vol.sfx = settings.sfx; audio.apply(); bloom.enabled = settings.bloom; ui.el.fps.style.display = settings.fps ? 'block' : 'none'; camera.fov = settings.fov; camera.updateProjectionMatrix(); store.set('settings', settings); }
applySettings();
// ---- input ----
const keys = new Set(), edge = new Set(), btn = { l: false, r: false }; let wheel = 0;
const lockHint = document.createElement('div'); lockHint.className = 'lockhint'; lockHint.textContent = '已暂停 · 点击画面锁定鼠标开始坚守'; lockHint.style.display = 'none'; ui.el.hud.appendChild(lockHint);
addEventListener('keydown', (e) => {
  audio.unlock(); if (['Tab', 'Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault(); if (!e.repeat) edge.add(e.code); keys.add(e.code);
  if (e.code === 'Escape' && G.mode === 'play' && !G.sim?.over) { pauseMenu(); e.preventDefault(); }
});
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('blur', () => { keys.clear(); btn.l = btn.r = false; });
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener('mousedown', (e) => { audio.unlock(); if (G.mode !== 'play') return; // The click that (re)captures the mouse never fires; without pointer lock support clicks fire directly.
  if (!G.locked && canvas.requestPointerLock && !G.lockFailed) { try { const p = canvas.requestPointerLock(); if (p && p.catch) p.catch(() => { G.lockFailed = true; }); } catch { G.lockFailed = true; } return; } if (e.button === 0) { btn.l = true; btn.tap = true; } if (e.button === 2) btn.r = true; });
addEventListener('mouseup', (e) => { if (e.button === 0) btn.l = false; if (e.button === 2) btn.r = false; });
addEventListener('mousemove', (e) => { if (G.mode !== 'play' || G.auto) return; const k = 0.0022 * settings.sens * (G.sim && G.sim.p.ads ? 0.55 : 1); G.yaw -= e.movementX * k; G.pitch = Math.max(-1.45, Math.min(1.45, G.pitch - e.movementY * k)); });
canvas.addEventListener('wheel', (e) => { if (G.mode === 'play') wheel = e.deltaY > 0 ? 1 : -1; }, { passive: true });
document.addEventListener('pointerlockerror', () => { G.lockFailed = true; });
document.addEventListener('pointerlockchange', () => { G.locked = document.pointerLockElement === canvas; if (G.locked) G.wasLocked = true; else if (G.wasLocked && G.mode === 'play' && !G.sim?.over) { G.wasLocked = false; pauseMenu(); } });
function exitLock() { G.wasLocked = false; if (document.pointerLockElement) document.exitPointerLock(); }
function humanInput() {
  const k = (c) => keys.has(c), e = (c) => edge.has(c), sw = wheel || (e('KeyQ') ? 1 : 0); wheel = 0;
  // A click shorter than one frame still fires once.
  const tapped = btn.tap; btn.tap = false;
  return { move: [(k('KeyD') ? 1 : 0) - (k('KeyA') ? 1 : 0), (k('KeyW') ? 1 : 0) - (k('KeyS') ? 1 : 0)], yaw: G.yaw, pitch: G.pitch, fire: btn.l || tapped, ads: btn.r, sprint: k('ShiftLeft') || k('ShiftRight'),
    interact: k('KeyF'), interactEdge: e('KeyF'), reload: e('KeyR'), melee: e('KeyV'), grenade: e('KeyG'), swap: sw };
}
// ---- game flow ----
function startGame({ diff = settings.diff, seed = (Math.random() * 1e9) | 0, auto = G.auto } = {}) {
  G.sim = new Sim({ diff, seed }); G.bot = new Bot(0.65, mulberry(seed ^ 0x5bd1)); G.auto = auto; G.yaw = 0; G.pitch = 0; G.deadT = 0; G.overShown = false; G.mode = 'play';
  ui.menu.close(); ui.showHud(true); ui.banner('第 1 波', '守住窗口，别让它们进来', 3.5); keys.clear(); edge.clear(); btn.l = btn.r = false;
}
const muzzle = new THREE.Vector3();
function consume() {
  const sim = G.sim; if (!sim) return;
  for (const e of sim.events) {
    switch (e.type) {
      case 'shot': fx.shoot(e.w); audio.shot(e.w); fx.flash.getWorldPosition(muzzle); for (const p of e.tr) fx.tracer([muzzle.x, muzzle.y, muzzle.z], p); G.shake = Math.max(G.shake, WEAPONS[e.w].kick * 3); break;
      case 'hit': ui.hit(e.head, e.kill); audio.hit(e.head); fx.burst(e.x, e.y, e.z, e.head ? 18 : 9, e.head ? 0xa0101a : 0x701010, 2.6, 0.45); break;
      case 'kill': if (e.pts) ui.gain(e.pts); audio.kill(); break;
      case 'hurt': audio.hurt(); G.shake = Math.max(G.shake, 0.06); break;
      case 'plank': audio.plank(e.torn); if (e.pts) ui.gain(e.pts); { const w = sim.windows[e.win]; fx.burst(w.x, 1.4, w.z, e.torn ? 14 : 5, 0x9a7448, 2.5, 0.6); } break;
      case 'swing': audio.swing(); break;
      case 'wave': audio.wave(true); ui.banner(`第 ${e.n} 波`, e.n === 1 ? '守住窗口，别让它们进来' : `${e.count} 只丧尸来袭`, 3.5); break;
      case 'waveEnd': audio.wave(false); ui.toast(`第 ${e.n} 波已清除 · 手雷 +2`, 3); break;
      case 'buy': audio.buy(); break;
      case 'deny': audio.deny(); ui.toast('积分不足', 1.2); break;
      case 'perk': ui.toast(`获得 <b>${PERKS[e.perk].name}</b>：${PERKS[e.perk].desc}`, 3); break;
      case 'door': ui.toast('仓库大门已打开：新的武器和补给箱', 3); break;
      case 'box': if (e.state === 'spin') audio.boxSpin(); else if (e.state === 'offer') ui.toast(`补给箱：<b>${WEAPONS[e.w].name}</b> · 按 F 拿取`, 3); break;
      case 'weapon': ui.toast(`获得 <b>${WEAPONS[e.w].name}</b>`, 2); break;
      case 'ammo': ui.toast('弹药已补满', 1.5); break;
      case 'pickup': audio.pickup(); ui.banner(POWERUPS[e.kind].name, POWERUPS[e.kind].desc || '', 2.2); break;
      case 'explode': audio.boom(); fx.boom(e.x, e.y, e.z, e.r, e.how === 'bolt' ? 0x40ff9a : 0xff8a30); { const d = Math.hypot(e.x - sim.p.x, e.z - sim.p.z); G.shake = Math.max(G.shake, Math.max(0, 0.25 - d * 0.02)); } break;
      case 'reload': audio.reload(); break;
      case 'empty': audio.empty(); break;
      case 'melee': audio.melee(); break;
      case 'over': G.deadT = 0; exitLock(); break;
    }
  }
  sim.events.length = 0;
}
const pct = (v) => Math.round(v * 100) + '%', onoff = (v) => (v ? '开' : '关'), QUAL = ['low', 'medium', 'high'], QN = { low: '低', medium: '中', high: '高' }, DIFFS = ['easy', 'normal', 'hard'];
function settingsMenu(back) {
  const vol = (k) => (d) => { settings[k] = Math.round(Math.max(0, Math.min(1, settings[k] + d * 0.1)) * 10) / 10; applySettings(); };
  ui.menu.open({ title: '设置', back, hint: '← → 调整 · Esc 返回', items: [
    { label: '主音量', value: () => pct(settings.master), adjust: vol('master') }, { label: '音乐与环境', value: () => pct(settings.music), adjust: vol('music') }, { label: '音效', value: () => pct(settings.sfx), adjust: vol('sfx') },
    { label: '鼠标灵敏度', value: () => settings.sens.toFixed(1), adjust: (d) => { settings.sens = Math.round(Math.max(0.2, Math.min(3, settings.sens + d * 0.1)) * 10) / 10; applySettings(); } },
    { label: '视野 FOV', value: () => settings.fov, adjust: (d) => { settings.fov = Math.max(60, Math.min(100, settings.fov + d * 5)); applySettings(); } },
    { label: '画质（重启生效）', value: () => QN[settings.quality], adjust: (d) => { settings.quality = QUAL[(QUAL.indexOf(settings.quality) + d + 3) % 3]; applySettings(); } },
    { label: '泛光', value: () => onoff(settings.bloom), adjust: () => { settings.bloom = !settings.bloom; applySettings(); } }, { label: '显示帧率', value: () => onoff(settings.fps), adjust: () => { settings.fps = !settings.fps; applySettings(); } }, { label: '返回', act: back }] });
}
function rulesMenu(back) {
  ui.menu.open({ title: '生存手册', back, html: `<div class="info"><b>WASD</b> 移动，<b>鼠标</b>瞄准（点击画面锁定视角），<b>左键</b>射击，<b>右键</b>开镜，<b>R</b> 换弹，<b>V</b> 近战，<b>G</b> 手雷，<b>Q/滚轮</b> 换枪，<b>Shift</b> 冲刺，<b>Esc</b> 暂停。<br>丧尸会撕开窗户上的木板爬进来：站在窗边<b>按住 F</b> 修补木板（波次中修补会得积分）。命中 +10，击杀 +60，<b>爆头 +100</b>，刀杀 +130。<br>用积分买墙上的粉笔武器（再次购买补弹药）、喝强化饮料（铁壁：生命 250；快手：换弹 ×2；连击：射速与伤害提升），花 750 打开仓库大门，里面有更强的枪和<b>神秘补给箱</b>。<br>击杀有几率掉落道具：弹药补满、双倍积分、一击必杀、全屏核爆、木匠（修好所有窗户）。停止受伤 3.5 秒后会回血。撑得越久越好。</div>`, items: [{ label: '返回', act: back }] });
}
function diffMenu() { ui.menu.open({ title: '选择难度', back: titleMenu, items: [...DIFFS.map((d) => ({ label: DIFF[d].name, value: () => (G.best[d] ? `最高第 ${G.best[d]} 波` : '—'), act: () => { settings.diff = d; applySettings(); startGame({ diff: d, auto: false }); } })), { label: '返回', act: titleMenu }] }); }
function titleMenu() {
  G.mode = 'title'; G.sim = null; exitLock(); ui.showHud(false);
  ui.menu.open({ title: '末日据点', big: true, sub: '夜 幕 围 城', hint: `↑ ↓ 选择 · Enter 确认${G.best.normal ? ` · 普通最高第 ${G.best.normal} 波` : ''}`, items: [
    { label: '开始坚守', act: diffMenu }, { label: '观看 AI 演示', act: () => startGame({ auto: true, diff: 'normal' }) }, { label: '设置', act: () => settingsMenu(titleMenu) }, { label: '生存手册', act: () => rulesMenu(titleMenu) },
    ...(window.desktop ? [{ label: '退出游戏', act: () => window.desktop.quit() }] : [])] });
}
function pauseMenu() {
  if (G.mode !== 'play') return; G.mode = 'pause'; exitLock(); btn.l = btn.r = false; keys.clear(); const s = G.sim.summary();
  ui.menu.open({ title: '暂停', sub: `第 ${s.wave} 波 · 击杀 ${s.kills} · 积分 ${s.points}`, back: resume, items: [{ label: '继续', act: resume }, { label: G.auto ? '关闭 AI 代打' : '开启 AI 代打', act: () => { G.auto = !G.auto; if (!G.auto) { G.yaw = G.sim.p.yaw; G.pitch = G.sim.p.pitch; } else { G.bot.yaw = G.sim.p.yaw; G.bot.pitch = G.sim.p.pitch; } resume(); } },
    { label: '设置', act: () => settingsMenu(pauseMenu2) }, { label: '重新开始', act: () => startGame({ diff: G.sim.diffId, auto: G.auto }) }, { label: '返回标题', act: titleMenu }] });
}
function pauseMenu2() { G.mode = 'play'; pauseMenu(); }
function resume() { G.mode = 'play'; ui.menu.close(); keys.clear(); edge.clear(); }
function overMenu() {
  const s = G.sim.summary(), d = G.sim.diffId, rec = !G.auto && s.wave > (G.best[d] || 0); if (rec) { G.best[d] = s.wave; store.set('best', G.best); }
  G.mode = 'over'; ui.menu.open({ title: '据点失守', sub: `坚持到第 ${s.wave} 波${rec ? ' · 新纪录！' : ''}`, html: `<div class="info">击杀 <b>${s.kills}</b> · 爆头 <b>${s.heads}</b> · 命中率 <b>${Math.round((s.stats.hits / Math.max(1, s.stats.shots)) * 100)}%</b> · 修补木板 <b>${s.stats.repairs}</b> · 获得积分 <b>${s.stats.earned}</b> · 存活 <b>${Math.floor(s.stats.time / 60)}分${Math.floor(s.stats.time % 60)}秒</b></div>`,
    items: [{ label: '再来一局', act: () => startGame({ diff: d, auto: G.auto }) }, { label: '返回标题', act: titleMenu }] });
}
// ---- frame ----
let fpsT = 0, fpsN = 0;
const NAV = { up: ['ArrowUp', 'KeyW'], down: ['ArrowDown', 'KeyS'], left: ['ArrowLeft', 'KeyA'], right: ['ArrowRight', 'KeyD'], confirm: ['Enter', 'Space'], pause: ['Escape'] };
const menuInput = { lastDevice: 'kbm', pressed: (n) => (NAV[n] || []).some((k) => edge.has(k)) };
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - G.last) / 1000); G.last = now; G.time += dt;
  fpsT += dt; fpsN++; if (fpsT > 0.5) { G.fps = Math.round(fpsN / fpsT); fpsT = 0; fpsN = 0; if (settings.fps) ui.el.fps.textContent = `${G.fps} FPS · ${renderer.info.render.calls} draws · ${GPU}`; }
  const sim = G.sim;
  if (G.mode === 'play' && sim) {
    const inp = G.auto ? G.bot.input(sim, dt) : humanInput(); if (G.auto) { G.yaw = inp.yaw; G.pitch = inp.pitch; }
    // Hold the siege until the mouse is captured so a start or resume never runs unattended.
    G.hold = !G.auto && !G.locked && !G.lockFailed && !!canvas.requestPointerLock && !sim.over;
    if (!G.hold) sim.step(dt, inp); consume();
    if (sim.over && (G.deadT += dt) > 2.2 && !G.overShown) { G.overShown = true; overMenu(); }
  } else if (G.mode === 'over' && sim) { sim.step(dt, NEUTRAL); sim.events.length = 0; ui.menu.nav(menuInput); }
  else ui.menu.nav(menuInput);
  edge.clear();
  lockHint.style.display = G.mode === 'play' && G.hold ? 'block' : 'none';
  if (sim) {
    const P = sim.p, { W } = sim.weapon(); G.shake *= Math.exp(-dt * 8);
    const bob = Math.sin(G.time * (P.sprinting ? 13 : 9)) * Math.min(1, Math.hypot(P.vx, P.vz) / 4) * 0.035, dying = sim.over ? Math.min(1, G.deadT / 1.2) : 0;
    camera.position.set(P.x, EYE + bob - dying * 1.3, P.z);
    camera.rotation.set(P.pitch + P.kick + (Math.random() - 0.5) * G.shake * 0.3, P.yaw + (Math.random() - 0.5) * G.shake * 0.3, dying * 0.6, 'YXZ');
    const tf = settings.fov * (P.ads ? 0.72 : P.sprinting ? 1.06 : 1); if (Math.abs(camera.fov - tf) > 0.05) { camera.fov += (tf - camera.fov) * Math.min(1, dt * 12); camera.updateProjectionMatrix(); }
    fx.setGun(W.model); fx.hand.visible = !sim.over; fx.update(dt, sim, P); horde.update(sim, G.time); world.update(dt, G.time, sim); audio.update(dt, sim);
    ui.update(dt, sim, W.spread * (P.ads ? 0.35 : 1) * (Math.hypot(P.vx, P.vz) > 2 ? 1.5 : 1) + P.kick * 0.4);
  } else {
    const a = G.time * 0.05; camera.position.set(Math.cos(a) * 15, 4.5, Math.sin(a) * 15 + 1); camera.lookAt(2, 1, 0); fx.hand.visible = false; world.update(dt, G.time, null); fx.update(dt, null, { vx: 0, vz: 0, reloadT: 0, meleeT: 0 });
  }
  ui.update(dt, null, 0);
  renderer.info.reset(); if (settings.bloom) composer.render(); else renderer.render(scene, camera);
}
const tv = new THREE.Vector3();
window.__omGame = {
  tuning: { WEAPONS, DIFF },
  getState() { const sim = G.sim; return Object.assign({ mode: G.mode, gpu: GPU, software, fps: G.fps, draws: renderer.info.render.calls, errors: G.errors.slice(), auto: G.auto, locked: G.locked, menu: ui.menu.cur ? ui.menu.cur.title : null, audio: audio.running() },
    sim ? Object.assign(sim.summary(), { yaw: sim.p.yaw, pitch: sim.p.pitch, x: sim.p.x, z: sim.p.z, ads: sim.p.ads, sprinting: sim.p.sprinting, weapon: sim.p.slots[sim.p.cur].w, mag: sim.p.slots[sim.p.cur].mag, reserve: sim.p.slots[sim.p.cur].reserve, reloading: sim.p.reloadT > 0, grenadesLeft: sim.p.grenades, prompt: sim.prompt()?.text || null, box: sim.box.state }) : {}); },
  getStats() { return { fps: G.fps, drawCalls: renderer.info.render.calls, errors: G.errors.slice() }; },
  worldScreen(x, y, z) { tv.set(x, y, z).project(camera); return { x: (tv.x * 0.5 + 0.5) * innerWidth, y: (-tv.y * 0.5 + 0.5) * innerHeight, front: tv.z < 1 }; },
  zombies() { return G.sim ? G.sim.zombies.filter((z) => z.state !== 'dead').map((z) => ({ id: z.id, x: z.x, z: z.z, y: z.y, state: z.state, hp: z.hp, head: [z.hx, z.y + 1.62 * z.scale, z.hz] })) : []; },
  sendAction(a = {}) {
    if (a.type === 'start') { startGame({ diff: a.diff || 'normal', seed: a.seed ?? 1, auto: !!a.auto }); return true; }
    if (a.type === 'auto') { G.auto = !!a.on; if (G.sim && G.auto) { G.bot.yaw = G.sim.p.yaw; G.bot.pitch = G.sim.p.pitch; } return true; }
    if (a.type === 'title') { titleMenu(); return true; }
    if (a.type === 'look' && G.sim) { G.yaw = a.yaw; G.pitch = a.pitch; return true; }
    if (a.type === 'teleport' && G.sim) { G.sim.p.x = a.x; G.sim.p.z = a.z; return true; }
    if (a.type === 'points' && G.sim) { G.sim.points = a.n; return true; }
    if (a.type === 'nolock') { G.lockFailed = true; return true; }
    if (a.type === 'skipBreak' && G.sim) { G.sim.breakT = 0.01; return true; }
    if (a.type === 'damageWindow' && G.sim) { G.sim.windows[a.i ?? 0].planks = a.planks ?? 1; return true; }
    if (a.type === 'hurt' && G.sim) { G.sim.hurt(a.n ?? 1000, 'test'); return true; }
    return false;
  },
  runSelfTests() {
    const r = [], ok = (n, c) => r.push({ name: n, pass: !!c });
    const run = () => { const s = new Sim({ seed: 5 }), b = new Bot(0.7, mulberry(3)); for (let i = 0; i < 60 * 120 && !s.over; i++) s.step(1 / 60, b.input(s, 1 / 60)); return s.summary(); };
    const a = run(), b = run(); ok('deterministic', JSON.stringify(a) === JSON.stringify(b)); ok('botSurvivesWave2', a.wave >= 3 || (a.wave >= 2 && !a.over)); ok('gpu', !software); ok('noErrors', G.errors.length === 0);
    const pass = r.every((x) => x.pass); return { pass, ok: pass, results: r };
  }
};
titleMenu();
if (G.auto) startGame({ auto: true, diff: params.get('diff') || 'normal', seed: 1 });
requestAnimationFrame(frame);

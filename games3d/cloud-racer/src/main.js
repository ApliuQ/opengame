// Entry point: renderer, race <-> render sync, chase camera, menus and the OpenGame automation hook.
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { Race, CFG, RIVALS, mulberry, EMPTY } from './sim/race.js';
import { buildTrack } from './sim/track.js';
import { makeDriver } from './sim/driver.js';
import { buildWorld } from './render/world.js';
import { makeRacer } from './render/racer.js';
import { Particles } from '../../staff-legend/src/render/fx.js';
import { Input } from '../../staff-legend/src/input.js';
import { RaceAudio } from './audio.js';
import { RaceUI, fmt } from './ui.js';

const params = new URLSearchParams(location.search);
const store = {
  get(k, d) { try { const v = localStorage.getItem('cloudRacer.' + k); return v ? JSON.parse(v) : d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem('cloudRacer.' + k, JSON.stringify(v)); } catch { /* storage unavailable */ } }
};
const canvas = document.getElementById('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
const gl = renderer.getContext(), dbg = gl.getExtension('WEBGL_debug_renderer_info');
const GPU = dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
const software = /swiftshader|llvmpipe|software|basic render/i.test(GPU);
const settings = Object.assign({ quality: software ? 'low' : 'high', master: 0.8, music: 0.5, sfx: 0.9, bloom: true, fps: false, difficulty: 'normal', laps: 3, sens: 1 }, store.get('settings', {}));
if (params.get('quality')) settings.quality = params.get('quality');
renderer.setPixelRatio(Math.min(devicePixelRatio, settings.quality === 'ultra' ? 2 : settings.quality === 'low' ? 0.75 : 1.25));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.95;
renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.info.autoReset = false;

const STEP = 1 / 60, track = buildTrack();
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(68, innerWidth / innerHeight, 0.3, 2400);
const proto = new Race({ seed: 1, track });
const world = buildWorld(scene, track, proto, settings.quality);
const composer = new EffectComposer(renderer); composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.3, 0.45, 0.9); composer.addPass(bloom); composer.addPass(new OutputPass());
addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); composer.setSize(innerWidth, innerHeight); });
const fx = new Particles(scene, 4000), input = new Input(canvas), audio = new RaceAudio(), ui = new RaceUI(document.getElementById('ui'), track);
ui.menu.onSound = () => audio.play('ui');
const models = [{ color: 0xffd23a, p: true }, ...RIVALS.map((r) => ({ color: r.color }))].map((m) => { const r = makeRacer(m.color, !!m.p); scene.add(r.root); return r; });

const G = { mode: 'title', race: null, auto: params.has('autoplay'), driver: null, acc: 0, frames: 0, fps: 60, errors: [], shake: 0, best: store.get('best', null), demo: null };
addEventListener('error', (e) => G.errors.push(String(e.message)));
addEventListener('unhandledrejection', (e) => G.errors.push(String(e.reason)));
function applySettings() {
  audio.vol.master = settings.master; audio.vol.music = settings.music; audio.vol.sfx = settings.sfx; audio.apply();
  bloom.enabled = settings.bloom; ui.el.fps.style.display = settings.fps ? 'block' : 'none'; store.set('settings', settings);
}
applySettings();

function playerInput() {
  const s = input.cur;
  return { steer: s.mx * settings.sens, climb: s.my * settings.sens, boost: !!(s.sprint || s.dodge || s.light), brake: !!s.heavy };
}
const m4 = new THREE.Matrix4(), vT = new THREE.Vector3(), vR = new THREE.Vector3(), vU = new THREE.Vector3(), vA = new THREE.Vector3(), vB = new THREE.Vector3();
function placeRacers(race, dt, time) {
  for (const r of race.racers) {
    const md = models[r.id], f = track.frame(r.s);
    md.root.position.set(...track.world(r.s, r.x, r.y));
    vT.set(...f.t).negate(); vR.set(...f.r); vU.set(...f.u);
    md.root.quaternion.setFromRotationMatrix(m4.makeBasis(vR, vU, vT));
    md.update(dt, time, r, Math.min(1.4, r.v / CFG.base));
  }
}
function updateCamera(race, dt) {
  const p = race.player, k = Math.min(1.5, p.v / CFG.base), back = 9 + k * 2.5 + (p.boosting ? 2 : 0);
  vA.set(...track.world(p.s - back, p.x * 0.85, p.y + 3.4));
  vB.set(...track.world(p.s + 10, p.x, p.y + 1.2));
  const a = Math.min(1, dt * 7);
  camera.position.lerp(vA, a); G.look = G.look ? G.look.lerp(vB, a) : vB.clone();
  if (G.shake > 0) { G.shake = Math.max(0, G.shake - dt * 2); const s = G.shake * G.shake; camera.position.x += (Math.random() - 0.5) * s; camera.position.y += (Math.random() - 0.5) * s; }
  camera.up.set(...track.frame(p.s).u); camera.lookAt(G.look);
  const fov = 66 + k * 8 + (p.boosting ? 10 : 0); camera.fov += (fov - camera.fov) * Math.min(1, dt * 3); camera.updateProjectionMatrix();
}

function handleEvents(race) {
  const p = race.player;
  for (const ev of race.events) {
    switch (ev.type) {
      case 'count': ui.center(String(ev.n)); audio.play('count'); break;
      case 'go': ui.center('出发！', 1); audio.play('go'); break;
      case 'ring': { audio.play('ring', 1 + Math.min(0.5, p.rings * 0.01)); world.hide(ev.item); const w = track.world(p.s + 2, p.x, p.y); fx.gold(w[0], w[1], w[2], 30); break; }
      case 'peach': { audio.play('peach'); world.hide(ev.item, 3); const w = track.world(p.s + 1, p.x, p.y); fx.heal(w[0], w[1] - 1, w[2]); break; }
      case 'rock': { audio.play('rock'); G.shake = 1; ui.toast('撞上陨石！'); const w = track.world(p.s + 2, p.x, p.y); fx.sparks(w[0], w[1], w[2], 30, [0xff8a3a, 0x8a6a5a, 0xffffff]); break; }
      case 'wall': audio.play('wall'); G.shake = Math.max(G.shake, 0.35); break;
      case 'bump': audio.play('bump'); G.shake = Math.max(G.shake, 0.25); break;
      case 'zap': audio.play('zap'); G.shake = Math.max(G.shake, 0.5); ui.toast('雷云减速'); break;
      case 'boostStart': audio.play('boost'); break;
      case 'lap': audio.play('lap'); ui.toast(`第 ${ev.lap} 圈 · 上圈 ${fmt(ev.t)}`, 2); break;
      case 'finalLap': audio.play('lap'); ui.center('最后一圈', 1.6); break;
      case 'finish': audio.play('victory'); ui.center(ev.rank === 1 ? '夺魁！' : `第 ${ev.rank} 名`, 3); break;
      case 'results': if (!G.auto || G.mode === 'play') resultsMenu(); break;
    }
  }
}
function startRace(laps = settings.laps) {
  G.race = new Race({ seed: (Date.now() % 100000) | 0, track, laps, difficulty: settings.difficulty });
  G.race.assisted = G.auto;
  G.driver = makeDriver(mulberry(G.race.seed)); G.bot = makeDriver(mulberry(7)); G.acc = 0; G.look = null;
  for (const m of world.meshes.values()) { m.visible = true; m.userData.back = 0; }
  G.mode = 'play'; ui.menu.close(); ui.showHud(true); audio.unlock();
  ui.hudT = 0; ui.update(0, G.race); ui.center(String(Math.ceil(G.race.cd)), 1.1); audio.play('count');
}
const DIFF = ['easy', 'normal', 'hard'], DN = { easy: '逍遥', normal: '腾云', hard: '齐天' }, QUAL = ['low', 'medium', 'high', 'ultra'], QN = { low: '低', medium: '中', high: '高', ultra: '极致' };
const pct = (v) => Math.round(v * 100) + '%';
function cycle(list, k, d) { settings[k] = list[(list.indexOf(settings[k]) + d + list.length) % list.length]; applySettings(); }
function settingsMenu(back) {
  const vol = (k) => (d) => { settings[k] = Math.round(Math.max(0, Math.min(1, settings[k] + d * 0.1)) * 10) / 10; applySettings(); };
  ui.menu.open({ title: '设置', back, hint: '← → 调整 · Esc 返回', items: [
    { label: '画质（重启生效）', value: () => QN[settings.quality], adjust: (d) => cycle(QUAL, 'quality', d) },
    { label: '主音量', value: () => pct(settings.master), adjust: vol('master') },
    { label: '音乐', value: () => pct(settings.music), adjust: vol('music') },
    { label: '音效', value: () => pct(settings.sfx), adjust: vol('sfx') },
    { label: '转向灵敏度', value: () => pct(settings.sens), adjust: (d) => { settings.sens = Math.round(Math.max(0.5, Math.min(1.5, settings.sens + d * 0.1)) * 10) / 10; applySettings(); } },
    { label: '泛光', value: () => (settings.bloom ? '开' : '关'), adjust: () => { settings.bloom = !settings.bloom; applySettings(); } },
    { label: '显示帧率', value: () => (settings.fps ? '开' : '关'), adjust: () => { settings.fps = !settings.fps; applySettings(); } },
    { label: '返回', act: back }] });
}
function controlsMenu(back) {
  ui.menu.open({ title: '操作说明', back, html: `<div class="info">A / D 或 ← →：左右转向　W / S 或 ↑ ↓：升高 / 降低<br>空格 / Shift / 左键：消耗仙气加速　K / 右键：刹车（急弯更好转向）<br>穿过金环：+仙气并瞬间提速　蟠桃：+仙气　陨石：撞上会减速眩晕　雷云：减速<br>紧跟对手身后可获得尾流加速 · Esc 暂停 · 支持手柄（左摇杆、A 加速、RT 刹车）</div>`, items: [{ label: '返回', act: back }] });
}
function titleMenu() {
  G.mode = 'title'; ui.showHud(false); input.unlock();
  G.demo = new Race({ seed: 3, track, laps: 99 }); G.demo.phase = 'race'; G.demo.player.skill = 0.95; G.demoDrv = makeDriver(mulberry(3));
  ui.menu.open({ title: '筋斗云', big: true, sub: '云 海 飞 驰', hint: '↑ ↓ 选择 · ← → 调整 · Enter 确认', items: [
    { label: '开始竞速', act: () => startRace() },
    { label: '难度', value: () => DN[settings.difficulty], adjust: (d) => cycle(DIFF, 'difficulty', d) },
    { label: '圈数', value: () => settings.laps + ' 圈', adjust: (d) => { settings.laps = Math.max(1, Math.min(5, settings.laps + d)); applySettings(); } },
    { label: '设置', act: () => settingsMenu(titleMenu) },
    { label: '操作说明', act: () => controlsMenu(titleMenu) },
    ...(window.desktop ? [{ label: '退出游戏', act: () => window.desktop.quit() }] : [])],
    info: G.best ? `最佳成绩 ${fmt(G.best)}` : '' });
}
function pauseMenu() {
  G.mode = 'pause'; input.unlock();
  ui.menu.open({ title: '暂停', back: resume, items: [
    { label: '继续', act: resume }, { label: '重新开始', act: () => startRace() },
    { label: '设置', act: () => settingsMenu(pauseMenu) }, { label: '操作说明', act: () => controlsMenu(pauseMenu) },
    { label: G.auto ? '关闭自动演示' : '开启自动演示', act: () => { G.auto = !G.auto; pauseMenu(); } },
    { label: '返回标题', act: titleMenu }] });
}
function resume() { ui.menu.close(); G.mode = 'play'; }
function resultsMenu() {
  const r = G.race, p = r.player; G.mode = 'results'; input.unlock(); ui.el.center.style.opacity = 0; ui.centerT = 0;
  if (p.rank === 1 && !r.assisted && (!G.best || p.finishT < G.best)) { G.best = p.finishT; store.set('best', G.best); }
  const rows = [...r.racers].sort((a, b) => a.rank - b.rank).map((x) => `<tr class="${x.isPlayer ? 'me' : ''}"><td>${x.rank}</td><td>${x.name}</td><td>${fmt(x.finishT)}</td><td>${x.best ? fmt(x.best) : '-'}</td></tr>`).join('');
  ui.menu.open({ title: p.rank === 1 ? '云海夺魁' : `第 ${p.rank} 名`, sub: `穿环 ${r.stats.rings} · 蟠桃 ${r.stats.peaches} · 撞石 ${r.stats.hits}`,
    html: `<table><tr><td>名次</td><td>选手</td><td>总用时</td><td>最快单圈</td></tr>${rows}</table>`, items: [{ label: '再来一局', act: () => startRace() }, { label: '返回标题', act: titleMenu }] });
}

const autoPause = () => { if (G.mode === 'play' && !G.auto && !ui.menu.cur) pauseMenu(); };
input.onLockLost = autoPause;
addEventListener('blur', autoPause);
document.addEventListener('visibilitychange', () => { if (document.hidden) autoPause(); });
let last = performance.now(), time = 0, fpsT = 0, fpsN = 0;
function stepRace(race, inp, drv) { race.step(STEP, inp, drv); }
function frame(now) {
  requestAnimationFrame(frame);
  // The simulation follows the real clock (up to 0.25 s per frame); visual smoothing uses a clamped step.
  const real = Math.min(0.25, Math.max(0, (now - last) / 1000)), dt = Math.min(0.05, real); last = now; time += dt;
  fpsT += dt; fpsN++; if (fpsT > 0.5) { G.fps = Math.round(fpsN / fpsT); fpsT = 0; fpsN = 0; if (settings.fps) ui.el.fps.textContent = `${G.fps} FPS · ${renderer.info.render.calls} draws · ${GPU}`; }
  renderer.info.reset();
  input.sample(dt);
  let race = G.race;
  if (G.mode === 'title') {
    ui.menu.nav(input); race = G.demo;
    for (G.acc += real; G.acc >= STEP; G.acc -= STEP) stepRace(race, G.demoDrv(race, race.player), G.demoDrv);
  } else if (G.mode === 'play') {
    if (input.pressed('pause')) pauseMenu();
    else {
      if (!G.auto && !input.locked && input.cur.light) input.lock();
      for (G.acc += real; G.acc >= STEP; G.acc -= STEP) {
        stepRace(race, G.auto ? G.bot(race, race.player) : playerInput(), G.driver); handleEvents(race);
        if (G.mode !== 'play') break;
      }
    }
  } else if (G.mode === 'results' && race && race.phase !== 'results') {
    for (G.acc += real; G.acc >= STEP; G.acc -= STEP) { stepRace(race, EMPTY, G.driver); }
    ui.menu.nav(input);
  } else ui.menu.nav(input);
  if (race) {
    placeRacers(race, dt, time); updateCamera(race, dt);
    if (G.mode !== 'title') ui.update(dt, race);
    const p = race.player;
    // Speed lines stay outside the flight corridor and are tinted so bloom does not wash out the next ring.
    if (p.v > 50 && Math.random() < (p.boosting ? 0.8 : 0.4)) for (let i = 0; i < (p.boosting ? 2 : 1); i++) {
      const a = Math.random() * Math.PI * 2, rr = 7 + Math.random() * 6;
      const w = track.world(p.s + 14 + Math.random() * 20, p.x + Math.cos(a) * rr, p.y + Math.sin(a) * rr * 0.6), f = track.frame(p.s);
      fx.spawn(w[0], w[1], w[2], -f.t[0] * 60, -f.t[1] * 60, -f.t[2] * 60, 0.3, 0.08, 0x8fc4e8, 0, 0);
    }
    bloom.strength += ((p.boosting ? 0.16 : 0.3) - bloom.strength) * Math.min(1, dt * 4);
    audio.engine(p.v, p.boosting, G.mode === 'play' || G.mode === 'title');
  }
  audio.setMusic(G.mode === 'play' && race && race.phase === 'race' ? 'boss' : 'calm'); audio.update();
  fx.update(dt); world.update(dt, time, camera.position);
  composer.render(); G.frames++;
}

// Mutating automation is only exposed in the desktop build and on ?test / ?debug pages.
const testMode = !!window.desktop || params.has('test') || params.has('debug');
const omGame = {
  tuning: { CFG, RIVALS },
  getState() { return Object.assign({ mode: G.mode, menu: ui.menu.cur ? ui.menu.cur.title : null, sel: ui.menu.cur ? ui.menu.sel : null, auto: G.auto, gpu: GPU, software, quality: settings.quality }, G.race && G.mode !== 'title' ? G.race.summary() : {}); },
  getStats() { const r = renderer.info.render; return { fps: G.fps, frames: G.frames, drawCalls: r.calls, triangles: r.triangles, gpu: GPU, software, errors: G.errors.slice(-5) }; },
  sendAction(a = {}) {
    if (!testMode) return { ok: false, error: 'test mode only: open the page with ?test' };
    switch (a.type) {
      case 'start': startRace(a.laps); break;
      case 'autoplay': G.auto = a.on !== false; if (G.mode !== 'play' || a.laps) startRace(a.laps); if (a.skill) G.race.player.skill = a.skill; break;
      case 'pause': if (G.mode === 'play') pauseMenu(); break;
      case 'resume': if (G.mode === 'pause') resume(); break;
      case 'title': titleMenu(); break;
      case 'step': if (G.race) for (let i = 0; i < (a.n || 1); i++) { stepRace(G.race, Object.assign({}, EMPTY, a.input || {}), G.driver); handleEvents(G.race); } break;
      default: return { ok: false, error: 'unknown action' };
    }
    return { ok: true, state: this.getState() };
  },
  runSelfTests() {
    const checks = [], add = (name, ok, info) => checks.push({ name, ok: !!ok, passed: !!ok, info });
    add('webgl', !!gl, GPU);
    add('track-finite', Array.from(track.P).every(Number.isFinite) && track.L > 2000, track.L);
    const t = new Race({ seed: 9, track, laps: 1 }), d = makeDriver(mulberry(9));
    for (let i = 0; i < 60 * 120 && t.phase !== 'results'; i++) t.step(STEP, d(t, t.player), d);
    add('race-completes', t.player.finished, { t: Math.round(t.time), rank: t.player.rank });
    add('no-nan', t.racers.every((r) => Number.isFinite(r.s) && Number.isFinite(r.x) && Number.isFinite(r.y)));
    add('scene-populated', scene.children.length > 50, scene.children.length);
    add('no-errors', G.errors.length === 0, G.errors.slice(-3));
    const passed = checks.every((c) => c.passed);
    return { ok: passed, passed, checks };
  }
};
if (!testMode) omGame.tuning = JSON.parse(JSON.stringify(omGame.tuning));
Object.defineProperty(window, '__omGame', { value: Object.freeze(omGame), writable: false, configurable: false });
titleMenu();
if (G.auto) startRace();
requestAnimationFrame(frame);

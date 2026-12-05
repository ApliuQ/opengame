// Entry point: renderer, highway camera, audio-synced song clock, D F J K input, menus and the OpenGame automation hook.
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { Sim, SONGS, DIFF, JUDGE, LEAD, LANES, songOf } from './sim/sim.js';
import { botAct } from './sim/bot.js';
import { Track, laneX } from './render/track.js';
import { buildWorld } from './render/world.js';
import { Music } from './music.js';
import { PulseUI } from './ui.js';

const params = new URLSearchParams(location.search);
const store = { get(k, d) { try { const v = localStorage.getItem('pulseRails.' + k); return v ? JSON.parse(v) : d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('pulseRails.' + k, JSON.stringify(v)); } catch { /* storage unavailable */ } } };
const canvas = document.getElementById('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
const gl = renderer.getContext(), dbg = gl.getExtension('WEBGL_debug_renderer_info');
const GPU = dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
const software = /swiftshader|llvmpipe|software|basic render/i.test(GPU);
const settings = Object.assign({ quality: software ? 'low' : 'high', master: 0.8, music: 0.7, sfx: 0.8, bloom: true, fps: false, difficulty: 'normal', speed: 1, offset: 0 }, store.get('settings', {}));
renderer.setPixelRatio(Math.min(devicePixelRatio, settings.quality === 'low' ? 0.75 : 1.5)); renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.info.autoReset = false;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(58, innerWidth / innerHeight, 0.1, 800);
const world = buildWorld(scene, settings.quality), track = new Track(scene, settings.quality);
const composer = new EffectComposer(renderer); composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.85, 0.5, 0.6); composer.addPass(bloom); composer.addPass(new OutputPass());
addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); composer.setSize(innerWidth, innerHeight); });
const music = new Music(), ui = new PulseUI(document.getElementById('ui'));
ui.menu.onSound = () => music.ui();
const G = { mode: 'title', sim: null, demo: null, auto: params.has('autoplay'), fps: 60, errors: [], best: store.get('best', {}), songT: -LEAD, last: performance.now(), endT: 0, pressed: [0, 0, 0, 0], time: 0, songId: 'dawn' };
addEventListener('error', (e) => G.errors.push(String(e.message)));
addEventListener('unhandledrejection', (e) => G.errors.push(String(e.reason)));
function applySettings() { music.vol.master = settings.master; music.vol.music = settings.music; music.vol.sfx = settings.sfx; music.apply(); bloom.enabled = settings.bloom; ui.el.fps.style.display = settings.fps ? 'block' : 'none'; track.speed = 18 * settings.speed; store.set('settings', settings); }
applySettings();
const LANE_KEYS = { KeyD: 0, KeyF: 1, KeyJ: 2, KeyK: 3 };
const edge = new Set();
const NAV = { up: ['ArrowUp'], down: ['ArrowDown'], left: ['ArrowLeft'], right: ['ArrowRight'], confirm: ['Enter', 'NumpadEnter'], pause: ['Escape'] };
const nav = { lastDevice: 'kbm', pressed: (n) => (NAV[n] || []).some((k) => edge.has(k)) };
const playing = () => G.mode === 'play' && G.sim && G.sim.phase === 'play';
function syncTo(now) { const s = G.sim, target = G.songT + (now - G.last) / 1000 - settings.offset / 1000; if (target > s.t) s.step(target - s.t); }
function hitLane(l) { if (!playing()) return; G.pressed[l] = 1; syncTo(performance.now()); G.sim.press(l); consume(G.sim); }
function relLane(l) { G.pressed[l] = 0; if (!playing()) return; syncTo(performance.now()); G.sim.release(l); consume(G.sim); }
addEventListener('keydown', (e) => {
  music.unlock(); if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault(); if (e.repeat) return; edge.add(e.code);
  if (e.code in LANE_KEYS && !G.auto) hitLane(LANE_KEYS[e.code]);
  if (e.code === 'Space' && playing()) { G.sim.overdrive(); consume(G.sim); }
});
addEventListener('keyup', (e) => { if (e.code in LANE_KEYS && !G.auto) relLane(LANE_KEYS[e.code]); });
addEventListener('blur', () => { for (let l = 0; l < LANES; l++) if (G.pressed[l]) relLane(l); });
const tmp = new THREE.Vector3();
function laneAtX(x) { let best = 0, bd = 1e9; for (let l = 0; l < LANES; l++) { tmp.set(laneX(l), 0, 0).project(camera); const sx = (tmp.x * 0.5 + 0.5) * innerWidth, d = Math.abs(sx - x); if (d < bd) { bd = d; best = l; } } return best; }
const ptr = new Map();
canvas.addEventListener('pointerdown', (e) => { music.unlock(); if (!playing() || G.auto) return; const l = laneAtX(e.clientX); ptr.set(e.pointerId, l); hitLane(l); });
addEventListener('pointerup', (e) => { if (ptr.has(e.pointerId)) { relLane(ptr.get(e.pointerId)); ptr.delete(e.pointerId); } });
function consume(s) {
  for (const e of s.events) {
    if (G.mode !== 'play') continue;
    if (e.type === 'hit') { ui.judge(e.j, e.d); track.burst(e.lane, e.j); music.hit(e.deg, e.j); }
    else if (e.type === 'miss') { ui.judge('miss'); music.sfxMiss(); }
    else if (e.type === 'holdBreak') { ui.judge('holdBreak'); music.sfxMiss(); }
    else if (e.type === 'holdDone') track.burst(e.lane, 'great');
    else if (e.type === 'od') { ui.toast('超频启动！得分 ×2', 2); music.od(); }
    else if (e.type === 'fail') { G.endT = 1.4; ui.toast('信号中断', 2); music.stop(); }
    else if (e.type === 'clear') { G.endT = 1.2; ui.toast(e.fc ? '全连！FULL COMBO' : '曲目完成', 2.2); }
  }
  s.events.length = 0;
}
const DIFFS = ['easy', 'normal', 'hard'], QUAL = ['low', 'medium', 'high'], QN = { low: '低', medium: '中', high: '高' };
const pct = (v) => Math.round(v * 100) + '%', bk = (id, d) => id + ':' + d;
function cycle(list, k, d) { settings[k] = list[(list.indexOf(settings[k]) + d + list.length) % list.length]; applySettings(); }
function startSong(id, seed = 1) {
  const s = G.sim = new Sim({ song: id, difficulty: settings.difficulty, seed }); G.songId = id; G.songT = -LEAD; G.last = performance.now(); G.endT = 0; G.pressed = [0, 0, 0, 0];
  world.setColor(s.song.color); music.start(s.chart); G.mode = 'play'; ui.menu.close(); ui.showHud(true); ui.setSong(s.song.name, `${DIFF[settings.difficulty].name} · ${s.song.bpm} BPM`);
}
function settingsMenu(back) {
  const vol = (k) => (d) => { settings[k] = Math.round(Math.max(0, Math.min(1, settings[k] + d * 0.1)) * 10) / 10; applySettings(); };
  ui.menu.open({ title: '设置', back, hint: '← → 调整 · Esc 返回', items: [
    { label: '音符速度', value: () => settings.speed.toFixed(1) + 'x', adjust: (d) => { settings.speed = Math.round(Math.max(0.6, Math.min(2.5, settings.speed + d * 0.1)) * 10) / 10; applySettings(); } },
    { label: '判定偏移', value: () => (settings.offset > 0 ? '+' : '') + settings.offset + 'ms', adjust: (d) => { settings.offset = Math.max(-150, Math.min(150, settings.offset + d * 5)); applySettings(); } },
    { label: '主音量', value: () => pct(settings.master), adjust: vol('master') }, { label: '音乐', value: () => pct(settings.music), adjust: vol('music') }, { label: '音效', value: () => pct(settings.sfx), adjust: vol('sfx') },
    { label: '画质（重启生效）', value: () => QN[settings.quality], adjust: (d) => cycle(QUAL, 'quality', d) },
    { label: '泛光', value: () => (settings.bloom ? '开' : '关'), adjust: () => { settings.bloom = !settings.bloom; applySettings(); } },
    { label: '显示帧率', value: () => (settings.fps ? '开' : '关'), adjust: () => { settings.fps = !settings.fps; applySettings(); } }, { label: '返回', act: back }] });
}
function rulesMenu(back) {
  ui.menu.open({ title: '玩法说明', back, html: `<div class="info">音符沿四条星轨飞来，到达判定线时按对应的 <b>D F J K</b>（或点击轨道）。<br>误差 ±${JUDGE.perfect * 1000}ms 为 PERFECT，±${JUDGE.great * 1000}ms 为 GREAT，±${JUDGE.good * 1000}ms 为 GOOD，错过为 MISS。<br>长条音符要按住到尾部，提前松开会断连。连击越高倍率越高（最高 ×1.4）。<br>PERFECT / GREAT 会充能超频，满了按 <b>空格</b>：8 秒内得分 ×2。<br>MISS 会扣生命，生命归零则曲目失败。结算按准确率评 S / A / B / C / D。<br>觉得判定偏早或偏晚，可在设置里调整判定偏移。</div>`, items: [{ label: '返回', act: back }] });
}
function songMenu() {
  G.mode = 'menu'; ui.showHud(false); ui.jT = 0; ui.el.judge.style.opacity = 0;
  ui.menu.open({ title: '选择曲目', back: titleMenu, hint: '↑ ↓ 选择 · ← → 切换难度 · Enter 开始', items: [
    ...SONGS.map((so) => ({ label: `${so.name}  ${'★'.repeat(so.stars)}  ${so.bpm} BPM`, value: () => { const b = G.best[bk(so.id, settings.difficulty)]; return b ? `${b.grade}${b.fc ? ' FC' : ''} ${b.score}` : '—'; }, act: () => startSong(so.id), adjust: (d) => cycle(DIFFS, 'difficulty', d) })),
    { label: '难度', value: () => DIFF[settings.difficulty].name, adjust: (d) => cycle(DIFFS, 'difficulty', d) }, { label: '返回', act: titleMenu }] });
}
function titleMenu() {
  G.mode = 'title'; ui.showHud(false); G.sim = null; music.stop(); G.demo = new Sim({ song: 'comet', difficulty: 'normal', seed: 1 }); G.demo.t = 0; world.setColor(0x60d0ff);
  ui.menu.open({ title: '律动星轨', big: true, sub: '银 河 节 拍', hint: '↑ ↓ 选择 · Enter 确认 · 游戏中 D F J K 击打', items: [
    { label: '开始演奏', act: songMenu }, { label: '难度', value: () => DIFF[settings.difficulty].name, adjust: (d) => cycle(DIFFS, 'difficulty', d) },
    { label: '设置', act: () => settingsMenu(titleMenu) }, { label: '玩法说明', act: () => rulesMenu(titleMenu) },
    ...(window.desktop ? [{ label: '退出游戏', act: () => window.desktop.quit() }] : [])] });
}
function pauseMenu() {
  G.mode = 'pause'; music.pause(true);
  ui.menu.open({ title: '暂停', back: resume, items: [{ label: '继续', act: resume }, { label: '重新开始', act: () => startSong(G.songId) }, { label: '设置', act: () => settingsMenu(pauseMenu) },
    { label: G.auto ? '关闭自动演奏' : '开启自动演奏', act: () => { G.auto = !G.auto; pauseMenu(); } }, { label: '返回选曲', act: () => { music.stop(); songMenu(); } }] });
}
function resume() { G.mode = 'play'; ui.menu.close(); music.pause(false); G.last = performance.now(); }
function resultsMenu() {
  const s = G.sim, g = s.grade(), k = bk(s.song.id, s.difficulty), old = G.best[k], rec = s.phase === 'clear' && (!old || s.score > old.score); G.mode = 'results'; ui.showHud(false); music.stop();
  if (rec) { G.best[k] = { score: s.score, grade: g, fc: s.fc() }; store.set('best', G.best); }
  const c = s.counts, col = { S: '#ffd040', A: '#60ff90', B: '#40e0ff', C: '#c0a0ff', D: '#a0a0a0', F: '#ff5060' }[g];
  ui.menu.open({ title: s.phase === 'clear' ? (rec ? '新纪录！' : '演奏完成') : '演奏失败', sub: `${s.song.name} · ${DIFF[s.difficulty].name}`,
    html: `<div class="grade" style="color:${col}">${g}</div><div class="info">得分 ${s.score} · 准确率 ${(s.acc() * 100).toFixed(2)}% · 最大连击 ${s.maxCombo}${s.fc() && s.phase === 'clear' ? ' · FULL COMBO' : ''}<br>PERFECT ${c.perfect} · GREAT ${c.great} · GOOD ${c.good} · MISS ${c.miss} · 长条 ${c.holdDone}/${c.holdDone + c.holdBreak}</div>`,
    items: [{ label: '再来一次', act: () => startSong(s.song.id) }, { label: '选择曲目', act: songMenu }, { label: '返回标题', act: titleMenu }] });
}
let fpsT = 0, fpsN = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - G.last) / 1000); G.last = now; G.time += dt;
  fpsT += dt; fpsN++; if (fpsT > 0.5) { G.fps = Math.round(fpsN / fpsT); fpsT = 0; fpsN = 0; if (settings.fps) ui.el.fps.textContent = `${G.fps} FPS · ${renderer.info.render.calls} draws · ${GPU}`; }
  let s = null, count = '';
  if (G.mode === 'play' && G.sim) {
    s = G.sim; if (nav.pressed('pause') && s.phase === 'play') pauseMenu();
    if (s.phase === 'play' && G.mode === 'play') {
      G.songT += dt; const at = music.songTime(); if (at != null) { const d = at - G.songT; if (Math.abs(d) > 0.08) G.songT = at; else G.songT += d * 0.1; }
      const target = G.songT - settings.offset / 1000;
      if (G.auto) { const st = 1 / 240; while (s.t + st < target && s.phase === 'play') { botAct(s, { skill: 0.3 }); s.step(st); } G.pressed = s.holding.map((h) => (h ? 1 : 0)); }
      else if (target > s.t) s.step(target - s.t);
      consume(s);
      if (s.t < 0) count = s.t < -LEAD + 0.4 ? '' : String(Math.ceil(-s.t * (3 / (LEAD - 0.4)))) ; else if (s.t < 0.5) count = 'GO';
    }
  } else if (G.mode !== 'play') ui.menu.nav(nav);
  edge.clear();
  if (G.mode === 'title' && G.demo) { s = G.demo; botAct(s, { skill: 0.2 }); s.step(dt); s.events.length = 0; if (s.phase !== 'play') { G.demo = new Sim({ song: 'comet', difficulty: 'normal', seed: 1 }); G.demo.t = 0; } }
  if (G.endT > 0 && (G.endT -= dt) <= 0) resultsMenu();
  const t = s ? s.t : G.time, spb = s ? s.chart.spb : 0.5, beat = t > 0 ? Math.exp(-((t / spb) % 1) * 6) : 0, od = !!(s && s.odT > 0);
  camera.position.set(Math.sin(G.time * 0.3) * 0.25, 4.6 - beat * 0.06, 7); camera.fov += ((od ? 64 : 58) - camera.fov) * Math.min(1, dt * 4); camera.updateProjectionMatrix(); camera.lookAt(0, 0, -14);
  track.update(dt, s, t, G.mode === 'play' ? G.pressed : [0, 0, 0, 0], beat, od); world.update(dt, t, track.speed, beat, od);
  if (G.mode === 'play' && G.sim) ui.update(dt, G.sim.summary(), G.pressed, count);
  music.update();
  renderer.info.reset(); if (settings.bloom) composer.render(); else renderer.render(scene, camera);
}
window.__omGame = {
  tuning: { SONGS, DIFF, JUDGE, LEAD },
  getState() { const s = G.sim; return Object.assign({ mode: G.mode, gpu: GPU, software, fps: G.fps, draws: renderer.info.render.calls, errors: G.errors.slice(), auto: G.auto, menu: ui.menu.cur ? ui.menu.cur.title : null, songT: G.songT, audio: music.running() }, s ? s.summary() : {}); },
  getStats() { return Object.assign({ fps: G.fps, drawCalls: renderer.info.render.calls, errors: G.errors.slice() }, G.sim ? G.sim.counts : {}); },
  upcoming(n = 8) { const s = G.sim; if (!s) return []; return s.notes.filter((x) => x.state === 0).slice(0, n).map((x) => ({ id: x.id, t: x.t, lane: x.lane, len: x.len })); },
  sendAction(a = {}) {
    if (a.type === 'start') { if (a.difficulty) settings.difficulty = a.difficulty; startSong(a.song || 'dawn'); return true; }
    if (a.type === 'auto') { G.auto = !!a.on; return true; } if (a.type === 'title') { titleMenu(); return true; }
    if (a.type === 'hp' && G.sim) { G.sim.hp = a.v; return true; } if (a.type === 'od' && G.sim) { G.sim.od = a.v; return true; }
    return false;
  },
  runSelfTests() {
    const r = [], ok = (n, c) => r.push({ name: n, pass: !!c }), run = () => { const s = new Sim({ song: 'nova', difficulty: 'hard', seed: 1 }); while (s.phase === 'play') { botAct(s, { skill: 0.5 }); s.step(1 / 120); } return s; };
    const a = run(), b = run(); ok('deterministic', JSON.stringify(a.summary()) === JSON.stringify(b.summary())); ok('botClears', a.phase === 'clear' && a.counts.miss === 0); ok('gpu', !software); ok('noErrors', G.errors.length === 0);
    const pass = r.every((x) => x.pass); return { pass, ok: pass, results: r };
  }
};
titleMenu();
if (G.auto) startSong(params.get('song') || 'dawn');
requestAnimationFrame(frame);

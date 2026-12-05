// Entry point: renderer, RTS-style camera, mouse tile picking and placement, sim <-> render sync, menus and the OpenGame automation hook.
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { Sim, CFG, TOWERS, ENEMIES, CARDS, DIFF, GRID } from './sim/sim.js';
import { TOWER_IDS } from './sim/data.js';
import { botAct } from './sim/bot.js';
import { toWorld, toTile, EMPTY } from './sim/map.js';
import { buildWorld } from './render/world.js';
import { Units } from './render/units.js';
import { Audio } from '../../staff-legend/src/audio.js';
import { BastionUI } from './ui.js';

const params = new URLSearchParams(location.search);
const store = {
  get(k, d) { try { const v = localStorage.getItem('starBastion.' + k); return v ? JSON.parse(v) : d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem('starBastion.' + k, JSON.stringify(v)); } catch { /* storage unavailable */ } }
};
const canvas = document.getElementById('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
const gl = renderer.getContext(), dbg = gl.getExtension('WEBGL_debug_renderer_info');
const GPU = dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
const software = /swiftshader|llvmpipe|software|basic render/i.test(GPU);
const settings = Object.assign({ quality: software ? 'low' : 'high', master: 0.8, music: 0.5, sfx: 0.9, bloom: true, fps: false, difficulty: 'normal' }, store.get('settings', {}));
if (params.get('quality')) settings.quality = params.get('quality');
renderer.setPixelRatio(Math.min(devicePixelRatio, settings.quality === 'ultra' ? 1.5 : settings.quality === 'low' ? 0.75 : 1));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.1;
renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.info.autoReset = false;

const STEP = 1 / 60, TAU = Math.PI * 2;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(45, innerWidth / innerHeight, 0.5, 2000);
const pmrem = new THREE.PMREMGenerator(renderer); scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.35;
const world = buildWorld(scene, settings.quality), units = new Units(scene);
const composer = new EffectComposer(renderer); composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.55, 0.45, 0.82); composer.addPass(bloom); composer.addPass(new OutputPass());
addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); composer.setSize(innerWidth, innerHeight); });
const audio = new Audio();

// Placement ghost: tile highlight, range ring and a translucent tower preview.
const ghostTile = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 1.9).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x6affd0, transparent: true, opacity: 0.45, depthWrite: false, toneMapped: false }));
ghostTile.position.y = 0.04; ghostTile.visible = false; scene.add(ghostTile);
const rangeRing = new THREE.Mesh(new THREE.RingGeometry(0.97, 1, 96).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x7ae8ff, transparent: true, opacity: 0.7, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }));
const rangeFill = new THREE.Mesh(new THREE.CircleGeometry(1, 64).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x7ae8ff, transparent: true, opacity: 0.07, depthWrite: false }));
rangeRing.position.y = rangeFill.position.y = 0.06; rangeRing.visible = rangeFill.visible = false; scene.add(rangeRing, rangeFill);
const strikeMark = new THREE.Mesh(new THREE.RingGeometry(0.85, 1, 64).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xff4a3a, transparent: true, opacity: 0.8, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }));
strikeMark.position.y = 0.08; strikeMark.scale.setScalar(CFG.strikeR); strikeMark.visible = false; scene.add(strikeMark);

const G = { mode: 'title', sim: null, demo: null, auto: params.has('autoplay'), acc: 0, frames: 0, fps: 60, cpu: 0, gpuT: 0, errors: [], speed: 1, place: null, selId: 0, armed: false,
  hover: null, best: store.get('best', null), endT: 0, botT: 0, cam: { x: 0, z: 2, dist: 36, yaw: 0, pitch: 0.92 }, shake: 0, mouse: { x: innerWidth / 2, y: innerHeight / 2, rdown: false, moved: 0 } };
addEventListener('error', (e) => G.errors.push(String(e.message)));
addEventListener('unhandledrejection', (e) => G.errors.push(String(e.reason)));
const keys = new Set(), edge = new Set();
addEventListener('keydown', (e) => { if (!keys.has(e.code)) edge.add(e.code); keys.add(e.code); if (['Space', 'Tab', 'ArrowUp', 'ArrowDown'].includes(e.code)) e.preventDefault(); });
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('blur', () => keys.clear());
const NAV = { up: ['ArrowUp', 'KeyW'], down: ['ArrowDown', 'KeyS'], left: ['ArrowLeft', 'KeyA'], right: ['ArrowRight', 'KeyD'], confirm: ['Enter', 'NumpadEnter'], dodge: ['Space'], pause: ['Escape'] };
const nav = { lastDevice: 'kbm', pressed: (n) => (NAV[n] || []).some((k) => edge.has(k)) };
const ui = new BastionUI(document.getElementById('ui'), {
  pickTower: (id) => pickTower(id), startWave: () => startWave(), armStrike: () => armStrike(), choose: (i) => choose(i),
  panel: (a) => (a === 'up' ? upgradeSel() : a === 'sell' ? sellSel() : cycleMode())
});
ui.menu.onSound = () => audio.play('ui');
function applySettings() {
  audio.vol.master = settings.master; audio.vol.music = settings.music; audio.vol.sfx = settings.sfx; audio.apply();
  bloom.enabled = settings.bloom; ui.el.fps.style.display = settings.fps ? 'block' : 'none'; store.set('settings', settings);
}
applySettings();

// Mouse -> ground tile.
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit = new THREE.Vector3();
function groundAt(x, y) { ndc.set((x / innerWidth) * 2 - 1, -(y / innerHeight) * 2 + 1); ray.setFromCamera(ndc, camera); return ray.ray.intersectPlane(plane, hit) ? hit : null; }
function tileAt(x, y) { const p = groundAt(x, y); if (!p) return null; const tx = toTile(p.x), tz = toTile(p.z); return tx >= 0 && tz >= 0 && tx < GRID && tz < GRID ? { tx, tz, x: p.x, z: p.z } : null; }
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener('pointerdown', (e) => {
  audio.unlock(); G.mouse.x = e.clientX; G.mouse.y = e.clientY;
  if (e.button === 2) { G.mouse.rdown = true; G.mouse.moved = 0; return; }
  if (e.button === 0 && G.mode === 'play') click(e.clientX, e.clientY);
});
addEventListener('pointerup', (e) => { if (e.button === 2) { if (G.mouse.rdown && G.mouse.moved < 6) { G.place = null; G.armed = false; G.selId = 0; } G.mouse.rdown = false; } });
addEventListener('pointermove', (e) => {
  if (G.mouse.rdown) { const dx = e.clientX - G.mouse.x, dy = e.clientY - G.mouse.y; G.mouse.moved += Math.abs(dx) + Math.abs(dy); G.cam.yaw -= dx * 0.005; G.cam.pitch = Math.max(0.45, Math.min(1.35, G.cam.pitch + dy * 0.004)); }
  G.mouse.x = e.clientX; G.mouse.y = e.clientY;
});
canvas.addEventListener('wheel', (e) => { e.preventDefault(); G.cam.dist = Math.max(18, Math.min(80, G.cam.dist * (1 + Math.sign(e.deltaY) * 0.1))); }, { passive: false });

function click(x, y) {
  const s = G.sim, t = tileAt(x, y); if (!s || s.over() || s.phase === 'draft') return;
  if (G.armed) { if (t && s.strike(t.x, t.z)) { G.armed = false; audio.play('charge'); } else ui.toast('轨道打击只能在波次进行中使用'); return; }
  if (!t) return;
  const tw = s.towers.find((o) => o.tx === t.tx && o.tz === t.tz);
  if (tw) { G.selId = tw.id; G.place = null; audio.play('ui'); return; }
  if (G.place) {
    if (s.map.get(t.tx, t.tz) !== EMPTY) { ui.toast('这里不能建造'); return; }
    if (s.credits < s.cost(G.place)) { ui.toast('能源不足'); audio.play('clang'); return; }
    const nt = s.build(G.place, t.tx, t.tz); if (nt) { audio.play('pickup'); if (!keys.has('ShiftLeft') && !keys.has('ShiftRight') && s.credits < s.cost(G.place)) G.place = null; }
    return;
  }
  G.selId = 0;
}
function pickTower(id) {
  const s = G.sim; if (!s || G.mode !== 'play') return;
  if (!s.unlocked.has(id)) { ui.toast(`${TOWERS[id].name} 尚未解锁 · 清波后抽卡获得`); return; }
  G.place = G.place === id ? null : id; G.armed = false; G.selId = 0; audio.play('ui');
}
function startWave() { const s = G.sim; if (s && G.mode === 'play' && s.startWave()) { G.place = G.place && s.credits >= s.cost(G.place) ? G.place : null; } }
function armStrike() { const s = G.sim; if (!s || G.mode !== 'play') return; if (s.phase !== 'wave') { ui.toast('轨道打击只能在波次进行中使用'); return; } if (s.strikeCd > 0) { ui.toast(`轨道打击冷却中 ${Math.ceil(s.strikeCd)}s`); return; } G.armed = !G.armed; G.place = null; }
function choose(i) { const s = G.sim; if (s && s.phase === 'draft' && s.choose(i)) { audio.play('shrine'); world.rebuild(s); } }
function upgradeSel() { const s = G.sim; if (s && G.selId) { if (s.upgrade(G.selId)) audio.play('pickup'); else audio.play('clang'); } }
function sellSel() { const s = G.sim; if (s && G.selId && s.sell(G.selId)) { audio.play('drink'); G.selId = 0; } }
function cycleMode() { const s = G.sim, t = s && s.towers.find((o) => o.id === G.selId); if (t) { const m = ['first', 'strong', 'near']; s.setMode(t.id, m[(m.indexOf(t.mode) + 1) % 3]); audio.play('ui'); } }
function cycleSpeed() { G.speed = G.speed === 1 ? 2 : G.speed === 2 ? 3 : 1; }

const vP = new THREE.Vector3();
let shotSfx = 0;
function handleEvents(sim) {
  let kills = 0;
  for (const ev of sim.events) {
    units.handle(ev, sim);
    switch (ev.type) {
      case 'shot': case 'arc': if (shotSfx <= 0) { audio.play(ev.type === 'arc' ? 'spell' : 'focus', ev.type === 'arc' ? 0.5 : 2.2); shotSfx = 0.06; } break;
      case 'rail': audio.play('arrow'); break;
      case 'mortar': case 'missile': if (shotSfx <= 0) { audio.play('swing', 0.5); shotSfx = 0.05; } break;
      case 'blast': if (ev.kind === 'strike') { audio.play('boom'); G.shake = 1; } else if (shotSfx <= 0) { audio.play('hit', 0.4); shotSfx = 0.05; } break;
      case 'kill': if (++kills <= 3) audio.play('step', 4); if (ev.boss) { audio.play('kill'); G.shake = 1.2; ui.center('首领击破！', 2); } break;
      case 'leak': audio.play('hurt'); G.shake = Math.max(G.shake, 0.5); ui.toast(`核心受损 -${ev.dmg}`); break;
      case 'phase': audio.play('perfect'); ui.toast('相位护盾抵消了一次入侵'); break;
      case 'wave': audio.play('growl'); ui.center(ev.boss ? `第 ${ev.wave} 波 · ${ENEMIES[ev.boss].name}` : `第 ${ev.wave} 波`, 1.8); break;
      case 'boss': audio.play('roar'); G.shake = 0.8; break;
      case 'cleared': audio.play('victory'); ui.toast(`第 ${ev.wave} 波清除 · +${ev.bonus + ev.interest} 能源${ev.interest ? `（利息 ${ev.interest}）` : ''}`, 2.4); break;
      case 'rift': ui.center('新的虚空裂隙开启！', 2.4); audio.play('roar'); break;
      case 'victory': ui.center('防线永固', 3); G.endT = 2.6; break;
      case 'defeat': audio.play('death'); ui.center('核心陷落', 2.4); G.endT = 2.2; break;
    }
  }
}
function startRun(seed) {
  units.clear(); G.sim = new Sim({ seed: seed ?? ((Date.now() % 100000) | 0), difficulty: settings.difficulty }); world.rebuild(G.sim);
  Object.assign(G, { acc: 0, endT: 0, mode: 'play', place: 'pulse', selId: 0, armed: false, speed: 1 });
  ui.menu.close(); ui.showHud(true); ui.hudT = 0; ui.update(0, G.sim, G); ui.center('守住能源核心', 2.2);
  ui.toast('选中脉冲炮 · 左键点击网格建造，空格开始第一波', 4);
}
const DIFFS = ['easy', 'normal', 'hard'], DN = { easy: '新兵', normal: '指挥官', hard: '传奇' }, QUAL = ['low', 'medium', 'high', 'ultra'], QN = { low: '低', medium: '中', high: '高', ultra: '极致' };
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
function controlsMenu(back) {
  const tw = TOWER_IDS.map((id, i) => `${i + 1} ${TOWERS[id].name}：${TOWERS[id].desc}`).join('<br>');
  ui.menu.open({ title: '作战手册', back, html: `<div class="info">左键：建造 / 选中防御塔　右键单击：取消　右键拖动：旋转视角　滚轮：缩放　WASD / 方向键：平移<br>1-6：选择塔（按住 Shift 连续建造）　U 升级　X 出售（本回合建造全额返还）　T 切换索敌<br>空格：开始下一波　Q：轨道打击　F：1× / 2× / 3× 倍速　Esc：暂停<br><br>${tw}<br><br>每清一波三选一强化卡；第 7、15 波开启新裂隙；第 10 / 20 / 25 波首领来袭。</div>`, items: [{ label: '返回', act: back }] });
}
function titleMenu() {
  G.mode = 'title'; ui.showHud(false); G.sim = null; G.demo = new Sim({ seed: 21, difficulty: 'easy' }); units.clear(); world.rebuild(G.demo); G.speed = 1;
  ui.menu.open({ title: '星环堡垒', big: true, sub: '无 尽 防 线', hint: '↑ ↓ 选择 · ← → 调整 · Enter 确认', items: [
    { label: '开始防守', act: () => startRun() },
    { label: '难度', value: () => DN[settings.difficulty], adjust: (d) => cycle(DIFFS, 'difficulty', d) },
    { label: '设置', act: () => settingsMenu(titleMenu) }, { label: '作战手册', act: () => controlsMenu(titleMenu) },
    ...(window.desktop ? [{ label: '退出游戏', act: () => window.desktop.quit() }] : [])],
    info: G.best ? `最佳：${G.best.win ? '守住全部 25 波' : `坚守到第 ${G.best.wave} 波`} · ${DN[G.best.diff] || ''}` : '' });
}
function pauseMenu() {
  G.mode = 'pause'; audio.suspend(true);
  ui.menu.open({ title: '暂停', back: resume, items: [
    { label: '继续', act: resume }, { label: '重新开始', act: () => { audio.suspend(false); startRun(); } },
    { label: '设置', act: () => settingsMenu(pauseMenu) }, { label: '作战手册', act: () => controlsMenu(pauseMenu) },
    { label: G.auto ? '关闭自动指挥' : '开启自动指挥', act: () => { G.auto = !G.auto; pauseMenu(); } }, { label: '返回标题', act: () => { audio.suspend(false); titleMenu(); } }] });
}
function resume() { G.mode = 'play'; audio.suspend(false); ui.menu.close(); }
function resultsMenu() {
  const s = G.sim, win = s.phase === 'victory'; G.mode = 'results'; ui.el.center.style.opacity = 0; ui.centerT = 0; ui.showHud(false);
  const b = G.best, better = !b || (win && !b.win) || (!b.win && s.wave > b.wave);
  if (better) { G.best = { win, wave: s.wave, diff: settings.difficulty }; store.set('best', G.best); }
  const top = [...s.towers].sort((a, c) => c.dmg - a.dmg).slice(0, 3).map((t) => `${TOWERS[t.type].name} Lv${t.lv}：${Math.round(t.dmg)}`).join(' · ');
  const cards = Object.entries(s.taken).map(([id, n]) => CARDS[id].name + (n > 1 ? `×${n}` : '')).join(' · ');
  ui.menu.open({ title: win ? '防线永固' : '核心陷落', sub: `${DN[settings.difficulty]} · 第 ${s.wave} / ${CFG.waves} 波 · 核心 ${s.coreHp}${better ? ' · 新纪录' : ''}`,
    html: `<div class="info">击杀 ${s.stats.kills} · 漏怪 ${s.stats.leaks} · 建塔 ${s.stats.built} · 总伤害 ${Math.round(s.stats.dmg)} · 轨道打击 ${s.stats.strikes}<br>输出前三：${top || '—'}<br>强化卡：${cards || '—'}</div>`,
    items: [{ label: '再战一局', act: () => startRun() }, { label: '返回标题', act: titleMenu }] });
}
function playKeys(s) {
  if (nav.pressed('pause')) { if (G.armed || G.place || G.selId) { G.armed = false; G.place = null; G.selId = 0; } else pauseMenu(); return; }
  if (s.phase === 'draft') { for (let i = 0; i < 3; i++) if (edge.has('Digit' + (i + 1))) choose(i); if (edge.has('ArrowLeft')) ui.cardSel = Math.max(0, ui.cardSel - 1); if (edge.has('ArrowRight')) ui.cardSel = Math.min(2, ui.cardSel + 1); if (edge.has('Enter') && ui.cardSel >= 0) choose(ui.cardSel); return; }
  TOWER_IDS.forEach((id, i) => { if (edge.has('Digit' + (i + 1)) || edge.has('Numpad' + (i + 1))) pickTower(id); });
  if (edge.has('Space')) startWave();
  if (edge.has('KeyQ')) armStrike();
  if (edge.has('KeyF')) cycleSpeed();
  if (edge.has('KeyU')) upgradeSel();
  if (edge.has('KeyX') || edge.has('Delete')) sellSel();
  if (edge.has('KeyT')) cycleMode();
}
function updateCamera(dt, time) {
  const c = G.cam;
  if (G.mode === 'title') { c.yaw = time * 0.05; c.dist = 50; c.pitch = 0.8; c.x = 0; c.z = 0; }
  else if (G.mode === 'play') {
    let mx = 0, mz = 0; const sp = c.dist * 0.9 * dt;
    if (keys.has('KeyW') || keys.has('ArrowUp')) mz -= 1; if (keys.has('KeyS') || keys.has('ArrowDown')) mz += 1;
    if (keys.has('KeyA') || keys.has('ArrowLeft')) mx -= 1; if (keys.has('KeyD') || keys.has('ArrowRight')) mx += 1;
    if (keys.has('KeyE')) c.yaw -= dt * 1.4; if (keys.has('KeyR')) c.yaw += dt * 1.4;
    const cs = Math.cos(c.yaw), sn = Math.sin(c.yaw); c.x += (mx * cs + mz * sn) * sp; c.z += (-mx * sn + mz * cs) * sp;
    const L = (GRID * 2) / 2; c.x = Math.max(-L, Math.min(L, c.x)); c.z = Math.max(-L, Math.min(L, c.z));
  }
  camera.position.set(c.x + Math.sin(c.yaw) * Math.cos(c.pitch) * c.dist, Math.sin(c.pitch) * c.dist, c.z + Math.cos(c.yaw) * Math.cos(c.pitch) * c.dist);
  if (G.shake > 0) { G.shake = Math.max(0, G.shake - dt * 2.5); const s = G.shake * G.shake * 0.5; camera.position.x += (Math.random() - 0.5) * s; camera.position.y += (Math.random() - 0.5) * s; }
  camera.lookAt(c.x, 0, c.z);
}
function updateGhost(s) {
  ghostTile.visible = rangeRing.visible = rangeFill.visible = strikeMark.visible = false; ui.hover(0, 0, '');
  if (G.mode !== 'play' || !s || s.over() || s.phase === 'draft') return;
  const t = tileAt(G.mouse.x, G.mouse.y), sel = G.selId && s.towers.find((o) => o.id === G.selId);
  const showRange = (x, z, r, col) => { rangeRing.visible = rangeFill.visible = true; rangeRing.position.x = rangeFill.position.x = x; rangeRing.position.z = rangeFill.position.z = z; rangeRing.scale.setScalar(r); rangeFill.scale.setScalar(r); rangeRing.material.color.setHex(col); rangeFill.material.color.setHex(col); };
  if (G.armed) { if (t) { strikeMark.visible = true; strikeMark.position.x = t.x; strikeMark.position.z = t.z; } return; }
  if (sel) showRange(sel.x, sel.z, s.stat(sel).range, TOWERS[sel.type].color);
  if (!t) return;
  const tw = s.towers.find((o) => o.tx === t.tx && o.tz === t.tz);
  if (G.place && !tw) {
    const ok = s.map.get(t.tx, t.tz) === EMPTY, rich = s.credits >= s.cost(G.place);
    ghostTile.visible = true; ghostTile.position.x = toWorld(t.tx); ghostTile.position.z = toWorld(t.tz); ghostTile.material.color.setHex(ok && rich ? 0x6affd0 : 0xff4a4a);
    if (ok) showRange(toWorld(t.tx), toWorld(t.tz), TOWERS[G.place].range * s.mods.range, ok && rich ? TOWERS[G.place].color : 0xff4a4a);
    ui.hover(G.mouse.x, G.mouse.y, !ok ? '不可建造' : rich ? `${TOWERS[G.place].name} · ${s.cost(G.place)}` : '能源不足');
  } else if (tw && tw.id !== G.selId) ui.hover(G.mouse.x, G.mouse.y, `${TOWERS[tw.type].name} Lv${tw.lv} · 点击选中`);
}
let last = performance.now(), time = 0, fpsT = 0, fpsN = 0, prevGrow = '';
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000); last = now; time += dt; shotSfx -= dt;
  fpsT += dt; fpsN++; if (fpsT > 0.5) { G.fps = Math.round(fpsN / fpsT); fpsT = 0; fpsN = 0; if (settings.fps) ui.el.fps.textContent = `${G.fps} FPS · ${renderer.info.render.calls} draws · ${G.sim ? G.sim.enemies.length : 0} 敌 · ${GPU}`; }
  renderer.info.reset();
  const t0 = performance.now();
  let sim = G.sim;
  if (G.mode === 'title') {
    ui.menu.nav(nav); sim = G.demo;
    if ((G.botT -= dt) <= 0) { G.botT = 0.25; botAct(sim); const k = sim.map.paths.map((p) => p.tiles.length).join(); if (k !== prevGrow) { prevGrow = k; world.rebuild(sim); } }
    if (sim.over() || sim.wave > 12) { G.demo = sim = new Sim({ seed: 21 + (time | 0), difficulty: 'easy' }); units.clear(); world.rebuild(sim); }
    for (G.acc += dt * 2; G.acc >= STEP; G.acc -= STEP) { sim.step(STEP); for (const ev of sim.events) units.handle(ev, sim); }
  } else if (G.mode === 'play') {
    playKeys(sim);
    if (G.mode === 'play' && !sim.over()) {
      if (G.auto && (G.botT -= dt) <= 0) { G.botT = 0.2; const ph = sim.phase; botAct(sim); if (ph === 'draft') world.rebuild(sim); }
      if (sim.phase === 'wave') for (G.acc += dt * G.speed; G.acc >= STEP; G.acc -= STEP) { sim.step(STEP); handleEvents(sim); if (sim.phase !== 'wave') break; }
      else G.acc = 0;
    } else if (G.mode === 'play' && (G.endT -= dt) <= 0) resultsMenu();
  } else ui.menu.nav(nav);
  edge.clear();
  if (settings.bloom && bloom.enabled && G.mode === 'play' && fpsN === 0) { G.slow = G.fps < 40 ? (G.slow || 0) + 1 : 0; if (G.slow >= 8) { bloom.enabled = false; ui.toast('帧率偏低，已临时关闭泛光'); } }
  if (sim) {
    units.syncTowers(sim, dt, time, G.selId); units.syncEnemies(sim, camera, time);
    if (G.mode !== 'title') ui.update(dt, sim, G);
    world.update(dt, time, sim.coreHp / sim.coreMax);
  }
  updateGhost(G.mode === 'play' ? sim : null); updateCamera(dt, time); units.update(dt * (G.mode === 'play' ? G.speed : 1));
  const boss = sim && sim.enemies.some((e) => !e.dead && e.def.boss);
  audio.setMusic(G.mode === 'play' && boss ? 'boss' : 'calm'); audio.update();
  const t1 = performance.now(); composer.render(); const t2 = performance.now();
  G.cpu = G.cpu * 0.95 + (t1 - t0) * 0.05; G.gpuT = G.gpuT * 0.95 + (t2 - t1) * 0.05; G.frames++;
}

window.__omGame = {
  tuning: { CFG, TOWERS, ENEMIES, CARDS, DIFF },
  getState() {
    return Object.assign({ mode: G.mode, menu: ui.menu.cur ? ui.menu.cur.title : null, auto: G.auto, gpu: GPU, software, quality: settings.quality, place: G.place, selected: G.selId, armed: G.armed, speed: G.speed },
      G.sim && G.mode !== 'title' ? G.sim.summary() : {});
  },
  getStats() { const r = renderer.info.render; return { fps: G.fps, frames: G.frames, drawCalls: r.calls, triangles: r.triangles, enemies: G.sim ? G.sim.enemies.filter((e) => !e.dead).length : 0, towers: G.sim ? G.sim.towers.length : 0, cpuMs: +G.cpu.toFixed(2), renderMs: +G.gpuT.toFixed(2), gpu: GPU, software, errors: G.errors.slice(-5) }; },
  // Screen position of a tile centre, so UI tests can click real tiles with the mouse.
  tileScreen(tx, tz) { vP.set(toWorld(tx), 0, toWorld(tz)).project(camera); return { x: (vP.x * 0.5 + 0.5) * innerWidth, y: (-vP.y * 0.5 + 0.5) * innerHeight }; },
  freeTiles(n = 10) { const s = G.sim, out = []; if (!s) return out; for (let tz = 0; tz < GRID; tz++) for (let tx = 0; tx < GRID; tx++) if (s.map.get(tx, tz) === EMPTY && Math.hypot(tx - 9, tz - 9) < 6) out.push([tx, tz]); out.sort((a, b) => Math.hypot(a[0] - 9, a[1] - 9) - Math.hypot(b[0] - 9, b[1] - 9)); return out.slice(0, n); },
  sendAction(a = {}) {
    const s = G.sim;
    switch (a.type) {
      case 'start': if (a.difficulty && DIFF[a.difficulty]) settings.difficulty = a.difficulty; startRun(a.seed); break;
      case 'autoplay': G.auto = a.on !== false; if (G.mode !== 'play') startRun(a.seed); break;
      case 'build': if (!s || !s.build(a.tower, a.tx, a.tz)) return { ok: false, error: 'cannot build' }; break;
      case 'upgrade': if (!s || !s.upgrade(a.id)) return { ok: false, error: 'cannot upgrade' }; break;
      case 'sell': if (!s || !s.sell(a.id)) return { ok: false, error: 'cannot sell' }; break;
      case 'wave': startWave(); break;
      case 'choose': if (s && s.phase === 'draft') choose(a.index | 0); else return { ok: false, error: 'no choice pending' }; break;
      case 'strike': if (!s || !s.strike(+a.x || 0, +a.z || 0)) return { ok: false, error: 'strike unavailable' }; break;
      case 'speed': G.speed = Math.max(1, Math.min(3, a.value | 0)); break;
      case 'credits': if (s) s.credits += +a.amount || 0; break;
      case 'skipTo': if (s) { while (s.wave < (a.wave | 0) - 1 && !s.over()) { if (s.phase === 'draft') { s.choose(0); continue; } if (s.phase === 'build') { botAct(s); continue; } s.step(STEP); } world.rebuild(s); } break;
      case 'pause': if (G.mode === 'play') pauseMenu(); break;
      case 'resume': if (G.mode === 'pause') resume(); break;
      case 'title': titleMenu(); break;
      case 'step': if (s) for (let i = 0; i < (a.n || 1) && s.phase === 'wave'; i++) { s.step(STEP); handleEvents(s); } break;
      default: return { ok: false, error: 'unknown action' };
    }
    return { ok: true, state: this.getState() };
  },
  runSelfTests() {
    const checks = [], add = (name, ok, info) => checks.push({ name, ok: !!ok, passed: !!ok, info });
    add('webgl', !!gl, GPU);
    const t = new Sim({ seed: 7, difficulty: 'normal' });
    for (let i = 0; i < 60 * 400 && !t.over() && t.wave < 8; i++) { if (t.phase !== 'wave' || i % 10 === 0) botAct(t); t.step(STEP); }
    add('bot-reaches-wave-8', t.wave >= 8 && t.phase !== 'defeat', t.summary());
    add('towers-built', t.towers.length >= 5, t.towers.length);
    add('cards-drafted', Object.keys(t.taken).length >= 3, t.taken);
    add('paths-grow', t.map.paths[0].tiles.length > 9, t.map.paths.map((p) => p.tiles.length));
    add('no-nan', t.enemies.every((e) => Number.isFinite(e.x) && Number.isFinite(e.z)));
    add('scene-populated', scene.children.length > 40, scene.children.length);
    add('no-errors', G.errors.length === 0, G.errors.slice(-3));
    const passed = checks.every((c) => c.passed);
    return { ok: passed, passed, checks };
  }
};
titleMenu();
if (G.auto) startRun();
requestAnimationFrame(frame);

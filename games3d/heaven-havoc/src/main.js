// Entry point: renderer, sim <-> render sync, top-down chase camera, level-up menus and the OpenGame automation hook.
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { Sim, CFG, KINDS, SKILLS, DIFF, EMPTY } from './sim/sim.js';
import { botInput, botPick } from './sim/bot.js';
import { buildArena } from './render/world.js';
import { Horde } from './render/horde.js';
import { makeErlang } from './render/erlang.js';
import { Particles, Rings } from '../../staff-legend/src/render/fx.js';
import { makeCharacter } from '../../staff-legend/src/render/rig.js';
import { playerPose, applyPose } from '../../staff-legend/src/render/anim.js';
import { Input } from '../../staff-legend/src/input.js';
import { Audio } from '../../staff-legend/src/audio.js';
import { HavocUI, fmt } from './ui.js';

const params = new URLSearchParams(location.search);
const store = {
  get(k, d) { try { const v = localStorage.getItem('heavenHavoc.' + k); return v ? JSON.parse(v) : d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem('heavenHavoc.' + k, JSON.stringify(v)); } catch { /* storage unavailable */ } }
};
const canvas = document.getElementById('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
const gl = renderer.getContext(), dbg = gl.getExtension('WEBGL_debug_renderer_info');
const GPU = dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
const software = /swiftshader|llvmpipe|software|basic render/i.test(GPU);
const settings = Object.assign({ quality: software ? 'low' : 'high', master: 0.8, music: 0.5, sfx: 0.9, bloom: true, fps: false, difficulty: 'normal', numbers: true }, store.get('settings', {}));
if (params.get('quality')) settings.quality = params.get('quality');
renderer.setPixelRatio(Math.min(devicePixelRatio, settings.quality === 'ultra' ? 1.5 : settings.quality === 'low' ? 0.75 : settings.quality === 'medium' ? 0.9 : 1));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.info.autoReset = false;

const STEP = 1 / 60, TAU = Math.PI * 2;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(48, innerWidth / innerHeight, 0.5, 1800);
const arena = buildArena(scene, settings.quality), horde = new Horde(scene);
const composer = new EffectComposer(renderer); composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.35, 0.5, 0.88); composer.addPass(bloom); composer.addPass(new OutputPass());
addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); composer.setSize(innerWidth, innerHeight); });
const fx = new Particles(scene, 5000), rings = new Rings(scene), input = new Input(canvas), audio = new Audio(), ui = new HavocUI(document.getElementById('ui'));
ui.menu.onSound = () => audio.play('ui');

const hero = makeCharacter('player'); hero.root.traverse((m) => { if (m.isMesh) m.castShadow = true; }); scene.add(hero.root);
const boss = makeErlang(); boss.root.scale.setScalar(1.25); boss.root.traverse((m) => { if (m.isMesh) m.castShadow = true; }); boss.root.visible = false; scene.add(boss.root);
const add = (c) => new THREE.MeshBasicMaterial({ color: c, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
const fireRing = new THREE.Mesh(new THREE.RingGeometry(0.2, 1, 48).rotateX(-Math.PI / 2), add(0xff6a1a)); fireRing.material.opacity = 0.35; scene.add(fireRing);
const clones = Array.from({ length: 4 }, () => { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 2.2, 8), new THREE.MeshStandardMaterial({ color: 0xffc040, emissive: 0xff9a20, emissiveIntensity: 2.2, metalness: 0.8 })); m.rotation.z = Math.PI / 2; scene.add(m); return m; });
const beamGeo = new THREE.BoxGeometry(1, 1, 1).translate(0, 0, 0.5);
const tele = new THREE.Mesh(new THREE.CircleGeometry(1, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xff2a1a, transparent: true, opacity: 0, depthWrite: false })); tele.visible = false; scene.add(tele);
const alert = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); g.fillStyle = '#ff3020'; g.beginPath(); g.arc(64, 64, 56, 0, TAU); g.fill(); g.fillStyle = '#fff'; g.font = 'bold 96px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('!', 64, 70);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false, transparent: true })); s.scale.setScalar(1.6); s.visible = false; s.renderOrder = 10; scene.add(s); return s; })();
const beams = Array.from({ length: 10 }, () => { const m = new THREE.Mesh(beamGeo, add(0xffd060)); m.visible = false; m.userData = { t: 0, life: 0.2, w: 0.3 }; scene.add(m); return m; });
function beam(x, z, dx, dz, len, color, life = 0.22, w = 0.35, y = 1.1) {
  const m = beams.find((b) => !b.visible) || beams[0]; m.visible = true; m.material.color.setHex(color); m.material.opacity = 1;
  m.position.set(x, y, z); m.rotation.set(0, Math.atan2(dx, dz), 0); m.scale.set(w, w, len); Object.assign(m.userData, { t: 0, life, w });
}

const G = { mode: 'title', sim: null, demo: null, auto: params.has('autoplay'), acc: 0, frames: 0, fps: 60, cpu: 0, gpuT: 0, errors: [], shake: 0, best: store.get('best', null), pickT: 0, gemT: 0, endT: 0, cam: new THREE.Vector3(0, 30, 30), heroT: 0, bossT: 0 };
addEventListener('error', (e) => G.errors.push(String(e.message)));
addEventListener('unhandledrejection', (e) => G.errors.push(String(e.reason)));
function applySettings() {
  audio.vol.master = settings.master; audio.vol.music = settings.music; audio.vol.sfx = settings.sfx; audio.apply();
  bloom.enabled = settings.bloom; ui.el.fps.style.display = settings.fps ? 'block' : 'none'; store.set('settings', settings);
}
applySettings();
function playerInput() { const s = input.cur; return { mx: s.mx || 0, mz: -(s.my || 0), dash: !!(s.dodge || s.sprint) }; }
const vP = new THREE.Vector3();
function screen(x, y, z) { vP.set(x, y, z).project(camera); return [(vP.x * 0.5 + 0.5) * innerWidth, (-vP.y * 0.5 + 0.5) * innerHeight]; }

function handleEvents(sim) {
  let kills = 0;
  for (const ev of sim.events) {
    switch (ev.type) {
      case 'swing': audio.play('swing', 0.6); rings.add(ev.x, 0.1, ev.z, { r0: 0.6, r1: ev.r, life: 0.22, color: 0xffd27a, opacity: 0.5 }); G.heroT = 0; break;
      case 'hit': if (ev.big || ev.crit) { fx.sparks(ev.x, 1.2, ev.z, ev.big ? 10 : 5); if (settings.numbers) { const [sx, sy] = screen(ev.x, 2.2, ev.z); ui.num(sx, sy, ev.dmg, ev.crit ? 'crit' : ''); } } break;
      case 'kill': if (++kills <= 10) fx.burst(ev.x, 0.8, ev.z, ev.kind === 'giant' ? 40 : 6, { speed: 4, life: 0.5, size: 0.25, color: [0xffe8a0, 0xffffff, 0x9ad8ff], grav: 4, drag: 2 }); if (ev.kind === 'giant') { audio.play('kill'); G.shake = 0.6; } break;
      case 'beam': beam(ev.x, ev.z, ev.dx, ev.dz, ev.len, 0xffd060); audio.play('arrow'); break;
      case 'nova': rings.add(ev.x, 0.15, ev.z, { r0: 1, r1: ev.r, life: 0.5, color: 0x9ad8ff }); audio.play('spell'); break;
      case 'dash': audio.play('dodge'); fx.dust(ev.x, 0, ev.z, 14); break;
      case 'hurt': audio.play('hurt'); G.shake = Math.max(G.shake, 0.4); if (settings.numbers) { const p = sim.p, [sx, sy] = screen(p.x, 2.4, p.z); ui.num(sx, sy, '-' + ev.dmg, 'me'); } break;
      case 'gem': if (G.gemT <= 0) { audio.play('focus', 1 + Math.random() * 0.5); G.gemT = 0.07; } break;
      case 'peach': audio.play('heal'); fx.heal(ev.x, 0.2, ev.z); ui.toast('蟠桃 · 回复生命'); break;
      case 'chest': audio.play('pickup'); fx.gold(ev.x, 1, ev.z, 60); ui.toast('宝箱 · 额外升级'); break;
      case 'wave': ui.toast('天兵合围！'); audio.play('growl'); break;
      case 'elite': ui.toast('巨灵神来袭！'); audio.play('roar'); break;
      case 'boss': ui.center('二郎显圣真君 降临', 2.6); audio.play('roar'); G.shake = 1; break;
      case 'bossPhase': ui.center('法天象地', 2); audio.play('roar'); G.shake = 1; break;
      case 'bossTele': {
        const b = sim.boss, a = b.act; audio.play('charge');
        if (ev.kind === 'sweep') rings.add(b.x, 0.12, b.z, { r0: 5, r1: 5.2, life: a.wind, color: 0xff2a1a, opacity: 0.8 });
        else if (ev.kind === 'beam' || ev.kind === 'charge') beam(b.x, b.z, a.dx, a.dz, ev.kind === 'beam' ? 34 : 14, 0xff3a1a, a.wind, ev.kind === 'beam' ? 3 : 2.4, 0.08);
        break;
      }
      case 'bossSweep': audio.play('swingHeavy'); G.shake = 0.8; rings.add(ev.x, 0.15, ev.z, { r0: 1, r1: ev.r, life: 0.35, color: 0xffa040 }); fx.dust(ev.x, 0, ev.z, 30, 1.6); break;
      case 'bossBeam': beam(ev.x, ev.z, ev.dx, ev.dz, ev.len, 0xffe0a0, 0.45, 1.6); audio.play('boom'); G.shake = 1; break;
      case 'summon': audio.play('growl'); fx.burst(ev.x, 1, ev.z, 40, { speed: 6, life: 0.6, size: 0.4, color: [0xffffff, 0xaab0c0], grav: 0, drag: 3 }); break;
      case 'levelup': audio.play('shrine'); if (!G.auto) levelMenu(); break;
      case 'victory': audio.play('victory'); ui.center('大闹天宫 · 齐天大圣！', 3); G.endT = 2.4; fx.gold(ev.x, 2, ev.z, 200); break;
      case 'death': audio.play('death'); ui.center('胜败乃兵家常事', 2); G.endT = 1.8; break;
    }
  }
}
function startRun() {
  G.sim = new Sim({ seed: (Date.now() % 100000) | 0, difficulty: settings.difficulty }); G.acc = 0; G.endT = 0;
  G.mode = 'play'; ui.menu.close(); ui.showHud(true); audio.unlock(); ui.hudT = 0; ui.update(0, G.sim);
  ui.center('撑过五分钟，迎战真君！', 2.2);
}
function levelMenu() {
  const s = G.sim; if (!s || !s.choices) return;
  ui.menu.open({ title: `升级 · Lv ${s.p.level}`, sub: '选择一项神通（1 / 2 / 3）', items: s.choices.map((c, i) => ({ label: `${i + 1}. ${c.name}${c.isNew ? ' 【新】' : ' Lv ' + c.lv}`, value: () => c.desc, act: () => pick(i) })) });
}
function pick(i) {
  const s = G.sim; if (!s || s.phase !== 'levelup') return; s.choose(i); audio.play('pickup');
  if (s.phase === 'levelup') levelMenu(); else ui.menu.close();
}
addEventListener('keydown', (e) => { if (G.mode === 'play' && G.sim && G.sim.phase === 'levelup' && /^Digit[1-3]$/.test(e.code)) pick(+e.code[5] - 1); });
const DIFFS = ['easy', 'normal', 'hard'], DN = { easy: '逍遥', normal: '大圣', hard: '齐天' }, QUAL = ['low', 'medium', 'high', 'ultra'], QN = { low: '低', medium: '中', high: '高', ultra: '极致' };
const pct = (v) => Math.round(v * 100) + '%';
function cycle(list, k, d) { settings[k] = list[(list.indexOf(settings[k]) + d + list.length) % list.length]; applySettings(); }
function settingsMenu(back) {
  const vol = (k) => (d) => { settings[k] = Math.round(Math.max(0, Math.min(1, settings[k] + d * 0.1)) * 10) / 10; applySettings(); };
  ui.menu.open({ title: '设置', back, hint: '← → 调整 · Esc 返回', items: [
    { label: '画质（重启生效）', value: () => QN[settings.quality], adjust: (d) => cycle(QUAL, 'quality', d) },
    { label: '主音量', value: () => pct(settings.master), adjust: vol('master') }, { label: '音乐', value: () => pct(settings.music), adjust: vol('music') }, { label: '音效', value: () => pct(settings.sfx), adjust: vol('sfx') },
    { label: '泛光', value: () => (settings.bloom ? '开' : '关'), adjust: () => { settings.bloom = !settings.bloom; applySettings(); } },
    { label: '伤害数字', value: () => (settings.numbers ? '开' : '关'), adjust: () => { settings.numbers = !settings.numbers; applySettings(); } },
    { label: '显示帧率', value: () => (settings.fps ? '开' : '关'), adjust: () => { settings.fps = !settings.fps; applySettings(); } },
    { label: '返回', act: back }] });
}
function controlsMenu(back) {
  ui.menu.open({ title: '操作说明', back, html: `<div class="info">WASD / 方向键 / 左摇杆：移动　空格 / Shift / A 键：筋斗云冲刺（无敌）<br>金箍棒等神通自动施放；吸取灵珠升级，三选一（1 / 2 / 3 或 ↑ ↓ + Enter）<br>巨灵神掉落宝箱和蟠桃；第 5 分钟二郎真君降临，看清红色预警再闪避<br>Esc / Start：暂停</div>`, items: [{ label: '返回', act: back }] });
}
function titleMenu() {
  G.mode = 'title'; ui.showHud(false); input.unlock(); G.demo = new Sim({ seed: 11, difficulty: 'easy' }); G.sim = null;
  ui.menu.open({ title: '大闹天宫', big: true, sub: '万 兵 围 战', hint: '↑ ↓ 选择 · ← → 调整 · Enter 确认', items: [
    { label: '开始闯关', act: () => startRun() },
    { label: '难度', value: () => DN[settings.difficulty], adjust: (d) => cycle(DIFFS, 'difficulty', d) },
    { label: '设置', act: () => settingsMenu(titleMenu) }, { label: '操作说明', act: () => controlsMenu(titleMenu) },
    ...(window.desktop ? [{ label: '退出游戏', act: () => window.desktop.quit() }] : [])],
    info: G.best ? `最佳：${G.best.win ? '击败真君' : '坚持'} ${fmt(G.best.time)} · 斩 ${G.best.kills}` : '' });
}
function pauseMenu() {
  G.mode = 'pause'; input.unlock();
  ui.menu.open({ title: '暂停', back: resume, items: [
    { label: '继续', act: resume }, { label: '重新开始', act: () => startRun() },
    { label: '设置', act: () => settingsMenu(pauseMenu) }, { label: '操作说明', act: () => controlsMenu(pauseMenu) },
    { label: G.auto ? '关闭自动演示' : '开启自动演示', act: () => { G.auto = !G.auto; pauseMenu(); } }, { label: '返回标题', act: titleMenu }] });
}
function resume() { G.mode = 'play'; if (G.sim && G.sim.phase === 'levelup' && !G.auto) levelMenu(); else ui.menu.close(); }
function resultsMenu() {
  const s = G.sim, win = s.phase === 'victory'; G.mode = 'results'; input.unlock(); ui.el.center.style.opacity = 0; ui.centerT = 0;
  const b = G.best, better = !b || (win && !b.win) || (win === !!b.win && (win ? s.time < b.time : s.time > b.time));
  if (better) { G.best = { win, time: s.time, kills: s.kills }; store.set('best', G.best); }
  const sk = Object.entries(s.skills).map(([id, l]) => `${SKILLS[id].name} Lv${l}`).join(' · ');
  ui.menu.open({ title: win ? '齐天大圣' : '兵败南天门', sub: `${fmt(s.time)} · Lv ${s.p.level} · 斩 ${s.kills}${better ? ' · 新纪录' : ''}`,
    html: `<div class="info">造成伤害 ${Math.round(s.stats.dmg)} · 承受伤害 ${Math.round(s.stats.taken)} · 灵珠 ${s.stats.gems} · 蟠桃 ${s.stats.peaches} · 宝箱 ${s.stats.chests}<br>${sk}</div>`,
    items: [{ label: '再战一局', act: () => startRun() }, { label: '返回标题', act: titleMenu }] });
}

function syncRender(sim, dt, time) {
  const p = sim.p, H = hero;
  H.root.position.set(p.x, 0, p.z);
  const turn = ((p.face - H.root.rotation.y + Math.PI * 3) % TAU) - Math.PI; H.root.rotation.y += turn * Math.min(1, dt * 14);
  G.heroT += dt;
  const atk = { anim: 'light4', windup: 0.02, active: 0.16, recover: 0.16 }, swinging = G.heroT < 0.34 && sim.lv('staff');
  const pose = p.dashT > 0 ? playerPose({ state: 'dodge', t: CFG.dashTime - p.dashT }, time, { time: CFG.dashTime }) : swinging ? playerPose({ state: 'attack', t: G.heroT, atk }, time) : playerPose({ state: p.moving ? 'move' : 'idle', t: 0, speed: p.speed }, time);
  applyPose(H, pose, dt);
  H.root.visible = !(p.iframe > 0 && p.dashT <= 0 && Math.floor(time * 20) % 2);
  const fr = sim.fireR(); fireRing.visible = fr > 0; if (fr) { fireRing.position.set(p.x, 0.1, p.z); fireRing.scale.setScalar(fr); fireRing.rotation.y = time * 2; fireRing.material.opacity = 0.28 + Math.sin(time * 9) * 0.08; if (Math.random() < 0.6) { const a = Math.random() * TAU, r = Math.random() * fr; fx.fire(p.x + Math.cos(a) * r, 0.2, p.z + Math.sin(a) * r, 0.6); } }
  const cl = sim.lv('clone'), n = cl ? Math.min(4, cl) : 0, w = cl >= 3 ? 4.2 : 3.2;
  clones.forEach((m, i) => { m.visible = i < n; if (i < n) { const a = sim.time * w + (i * TAU) / n; m.position.set(p.x + Math.sin(a) * 3, 1.1, p.z + Math.cos(a) * 3); m.rotation.set(0, a, Math.PI / 2); } });
  const b = sim.boss; boss.root.visible = !!(b && !b.dead);
  const wind = b && !b.dead && b.act && b.act.t < b.act.wind ? b.act : null;
  alert.visible = !!wind; tele.visible = !!(wind && wind.kind === 'sweep');
  if (wind) {
    const k = wind.t / wind.wind; alert.position.set(b.x, (b.ph2 ? 2 : 1.6) * 2.3 + 0.6 + Math.sin(time * 20) * 0.1, b.z);
    if (tele.visible) { tele.position.set(b.x, 0.08, b.z); tele.scale.setScalar(5 * (0.3 + 0.7 * k)); tele.material.opacity = 0.18 + 0.27 * k; }
  }
  if (b && !b.dead) {
    boss.root.position.set(b.x, 0, b.z); boss.root.rotation.y = b.face; G.bossT += dt;
    const a = b.act, bp = a && a.kind === 'charge' && a.t > a.wind ? playerPose({ state: 'dodge', t: 0.1 }, time, { time: 0.5 })
      : a && a.t >= a.wind * 0.6 ? playerPose({ state: 'attack', t: a.t - a.wind * 0.6, atk: { anim: a.kind === 'sweep' ? 'light4' : 'light3', windup: a.wind * 0.4, active: 0.2, recover: 0.3 } }, time)
      : playerPose({ state: b.speed > 0.2 ? 'move' : 'idle', t: 0, speed: 5 }, time);
    applyPose(boss, bp, dt);
    if (b.flash > 0) boss.root.scale.setScalar((b.ph2 ? 2 : 1.6) * (1 + b.flash * 0.15)); else boss.root.scale.setScalar(b.ph2 ? 2 : 1.6);
  }
  horde.update(sim, time);
  for (const m of beams) if (m.visible) { const u = m.userData; u.t += dt; const k = 1 - u.t / u.life; if (k <= 0) m.visible = false; else { m.material.opacity = k; m.scale.x = m.scale.y = u.w * (0.6 + k * 0.4); } }
}
function updateCamera(sim, dt) {
  const p = sim.p, pr = Math.hypot(p.x, p.z), lim = CFG.arenaR - 10, k = pr > lim ? lim / pr : 1, want = vP.set(p.x * k, 17, p.z * k + 18);
  G.cam.lerp(want, Math.min(1, dt * 6)); camera.position.copy(G.cam);
  if (G.shake > 0) { G.shake = Math.max(0, G.shake - dt * 2.5); const s = G.shake * G.shake * 0.6; camera.position.x += (Math.random() - 0.5) * s; camera.position.y += (Math.random() - 0.5) * s; }
  camera.lookAt(G.cam.x, 0.5, G.cam.z - 15);
}
function stepSim(sim, inp) { sim.step(STEP, inp); }

input.onLockLost = () => {};
let last = performance.now(), time = 0, fpsT = 0, fpsN = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000); last = now; time += dt; G.gemT -= dt;
  fpsT += dt; fpsN++; if (fpsT > 0.5) { G.fps = Math.round(fpsN / fpsT); fpsT = 0; fpsN = 0; if (settings.fps) ui.el.fps.textContent = `${G.fps} FPS · ${renderer.info.render.calls} draws · ${G.sim ? G.sim.enemies.length : 0} 敌 · ${GPU}`; }
  renderer.info.reset();
  input.sample(dt);
  const t0 = performance.now();
  let sim = G.sim;
  if (G.mode === 'title') {
    ui.menu.nav(input); sim = G.demo;
    if (sim.phase === 'levelup') sim.choose(botPick(sim));
    if (sim.phase !== 'play' || sim.time > 280) G.demo = sim = new Sim({ seed: 11 + (time | 0), difficulty: 'easy' });
    for (G.acc += dt; G.acc >= STEP; G.acc -= STEP) stepSim(sim, botInput(sim));
    sim.events = [];
  } else if (G.mode === 'play') {
    if (input.pressed('pause')) pauseMenu();
    else if (sim.phase === 'levelup') {
      if (G.auto && (G.pickT += dt) > 0.35) { G.pickT = 0; sim.choose(botPick(sim)); ui.menu.close(); }
      else if (!G.auto) { if (!ui.menu.cur) levelMenu(); ui.menu.nav(input); }
    } else if (sim.phase === 'play') {
      for (G.acc += dt; G.acc >= STEP; G.acc -= STEP) { stepSim(sim, G.auto ? botInput(sim) : playerInput()); handleEvents(sim); if (sim.phase !== 'play' || G.mode !== 'play') break; }
    } else if ((G.endT -= dt) <= 0) resultsMenu();
  } else ui.menu.nav(input);
  if (settings.bloom && bloom.enabled && G.mode === 'play' && fpsN === 0) { G.slow = G.fps < 45 ? (G.slow || 0) + 1 : 0; if (G.slow >= 8) { bloom.enabled = false; ui.toast('帧率偏低，已临时关闭泛光'); } }
  if (sim) {
    syncRender(sim, dt, time); updateCamera(sim, dt);
    if (G.mode !== 'title') ui.update(dt, sim);
  }
  audio.setMusic(G.mode === 'play' && sim && sim.boss && !sim.boss.dead ? 'boss' : 'calm'); audio.update();
  fx.update(dt); rings.update(dt); arena.update(dt, time, camera.position, sim && sim.p);
  const t1 = performance.now(); composer.render(); const t2 = performance.now();
  G.cpu = G.cpu * 0.95 + (t1 - t0) * 0.05; G.gpuT = G.gpuT * 0.95 + (t2 - t1) * 0.05; G.frames++;
}

window.__omGame = {
  tuning: { CFG, KINDS, SKILLS, DIFF },
  getState() { return Object.assign({ mode: G.mode, menu: ui.menu.cur ? ui.menu.cur.title : null, auto: G.auto, gpu: GPU, software, quality: settings.quality }, G.sim && G.mode !== 'title' ? G.sim.summary() : {}); },
  getStats() { const r = renderer.info.render; return { fps: G.fps, frames: G.frames, drawCalls: r.calls, triangles: r.triangles, enemies: G.sim ? G.sim.enemies.length : 0, cpuMs: +G.cpu.toFixed(2), renderMs: +G.gpuT.toFixed(2), gpu: GPU, software, errors: G.errors.slice(-5) }; },
  sendAction(a = {}) {
    switch (a.type) {
      case 'start': if (a.difficulty && DIFF[a.difficulty]) settings.difficulty = a.difficulty; startRun(); break;
      case 'autoplay': G.auto = a.on !== false; if (G.mode !== 'play') startRun(); break;
      case 'choose': if (G.sim && G.sim.phase === 'levelup') pick(a.index | 0); else return { ok: false, error: 'no choice pending' }; break;
      case 'pause': if (G.mode === 'play') pauseMenu(); break;
      case 'resume': if (G.mode === 'pause') resume(); break;
      case 'title': titleMenu(); break;
      case 'warp': if (G.sim) { G.sim.time = Math.max(G.sim.time, +a.time || 0); } break;
      case 'step': if (G.sim) for (let i = 0; i < (a.n || 1) && G.sim.phase === 'play'; i++) { stepSim(G.sim, Object.assign({}, EMPTY, a.input || {})); handleEvents(G.sim); } break;
      default: return { ok: false, error: 'unknown action' };
    }
    return { ok: true, state: this.getState() };
  },
  runSelfTests() {
    const checks = [], add = (name, ok, info) => checks.push({ name, ok: !!ok, passed: !!ok, info });
    add('webgl', !!gl, GPU);
    const t = new Sim({ seed: 5, difficulty: 'normal' });
    for (let i = 0; i < 60 * 90 && (t.phase === 'play' || t.phase === 'levelup'); i++) { if (t.phase === 'levelup') t.choose(botPick(t)); t.step(STEP, botInput(t)); }
    add('bot-survives-90s', t.phase === 'play' && t.time >= 89, { t: Math.round(t.time), lv: t.p.level, kills: t.kills });
    add('levels-gained', t.p.level >= 3, t.p.level);
    add('no-nan', t.enemies.every((e) => Number.isFinite(e.x) && Number.isFinite(e.z)) && Number.isFinite(t.p.x));
    add('scene-populated', scene.children.length > 40, scene.children.length);
    add('no-errors', G.errors.length === 0, G.errors.slice(-3));
    const passed = checks.every((c) => c.passed);
    return { ok: passed, passed, checks };
  }
};
titleMenu();
if (G.auto) startRun();
requestAnimationFrame(frame);

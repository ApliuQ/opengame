// Entry point: renderer, parlour scene, tile picking, play/discard scoring animation, menus and the OpenGame automation hook.
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { Sim, CFG, HANDS, CHARMS, ENCH, BOSSES, DIFF, ANTE_BASE, tileName } from './sim/sim.js';
import { botAct } from './sim/bot.js';
import { makeAtlas } from './render/atlas.js';
import { buildTable } from './render/table.js';
import { Tiles, W, H, D } from './render/tiles.js';
import { Audio } from '../../staff-legend/src/audio.js';
import { MahjongUI, fmt } from './ui.js';

const params = new URLSearchParams(location.search);
const store = {
  get(k, d) { try { const v = localStorage.getItem('neonMahjong.' + k); return v ? JSON.parse(v) : d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem('neonMahjong.' + k, JSON.stringify(v)); } catch { /* storage unavailable */ } }
};
const canvas = document.getElementById('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
const gl = renderer.getContext(), dbg = gl.getExtension('WEBGL_debug_renderer_info');
const GPU = dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
const software = /swiftshader|llvmpipe|software|basic render/i.test(GPU);
const settings = Object.assign({ quality: software ? 'low' : 'high', master: 0.8, music: 0.5, sfx: 0.9, bloom: true, fps: false, difficulty: 'normal', speed: 1 }, store.get('settings', {}));
renderer.setPixelRatio(Math.min(devicePixelRatio, settings.quality === 'low' ? 0.75 : 1.25));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.85; renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.info.autoReset = false;

const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 0.3, 200);
const pmrem = new THREE.PMREMGenerator(renderer); scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.4;
const table = buildTable(scene, settings.quality, W, H, D), atlas = makeAtlas(renderer), tiles = new Tiles(scene, atlas);
const composer = new EffectComposer(renderer); composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.45, 0.4, 0.97); composer.addPass(bloom); composer.addPass(new OutputPass());
function fitCamera() { const a = innerWidth / innerHeight; camera.aspect = a; camera.fov = a < 1.5 ? 48 : 40; camera.position.set(0, 13.2, 16.8 + Math.max(0, 1.7 - a) * 8); camera.lookAt(0, 0, 2.9); camera.updateProjectionMatrix(); }
fitCamera();
addEventListener('resize', () => { fitCamera(); renderer.setSize(innerWidth, innerHeight); composer.setSize(innerWidth, innerHeight); });
const audio = new Audio();

const G = { mode: 'title', sim: null, demo: null, auto: params.has('autoplay'), anim: false, seq: [], seqT: 0, frames: 0, fps: 60, errors: [], best: store.get('best', null), botT: 0, hover: null, endT: 0 };
addEventListener('error', (e) => G.errors.push(String(e.message)));
addEventListener('unhandledrejection', (e) => G.errors.push(String(e.reason)));
const keys = new Set(), edge = new Set();
addEventListener('keydown', (e) => { if (!keys.has(e.code)) edge.add(e.code); keys.add(e.code); if (['Space', 'Tab', 'ArrowUp', 'ArrowDown'].includes(e.code)) e.preventDefault(); });
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('blur', () => keys.clear());
const NAV = { up: ['ArrowUp', 'KeyW'], down: ['ArrowDown'], left: ['ArrowLeft', 'KeyA'], right: ['ArrowRight'], confirm: ['Enter', 'NumpadEnter'], pause: ['Escape'] };
const nav = { lastDevice: 'kbm', pressed: (n) => (NAV[n] || []).some((k) => edge.has(k)) };
const ui = new MahjongUI(document.getElementById('ui'), {
  play: () => playSel(), discard: () => discardSel(), sort: () => sortHand(), begin: () => beginBlind(), next: () => nextBlind(), reroll: () => reroll(),
  buy: (i) => buy(i), sellCharm: (i) => sellCharm(i), useCons: (i) => useCons(i)
});
ui.menu.onSound = () => audio.play('ui');
function applySettings() {
  audio.vol.master = settings.master; audio.vol.music = settings.music; audio.vol.sfx = settings.sfx; audio.apply();
  bloom.enabled = settings.bloom; ui.el.fps.style.display = settings.fps ? 'block' : 'none'; store.set('settings', settings);
}
applySettings();

// Animation timeline: queued callbacks run in order with per-step delays scaled by the speed setting.
const fast = () => (params.has('fast') ? 0.08 : 1 / settings.speed);
function queue(delay, fn) { G.seq.push({ d: delay * fast(), fn }); }
function popAt(id, text, cls) { const p = tiles.screen(id, camera, innerWidth, innerHeight); if (p) ui.pop(p.x, p.y - 40, text, cls); }
function consume(s) {
  for (const e of s.events) {
    if (e.type === 'draw') { tiles.sync(s); tiles.spawnFromWall(e.ids, s); audio.play('step', 2); }
    else if (e.type === 'discard') { tiles.discard(e.ids); audio.play('dodge'); }
    else if (e.type === 'play') animatePlay(s, e);
    else if (e.type === 'blind') { tiles.clear(); tiles.sync(s); const b = e.boss; ui.center(b ? `庄家 · ${BOSSES[b].name}` : ['小盲注', '大盲注'][e.blind], 1.4); if (b) ui.toast(BOSSES[b].desc, 3); audio.play(b ? 'roar' : 'shrine'); }
    else if (e.type === 'cons') { for (const id of e.ids) tiles.pulseTile(id, 0.5); audio.play('spell'); ui.toast(`使用 ${ENCH[e.id].name}`); }
    else if (e.type === 'buy') audio.play('pickup');
    else if (e.type === 'sell') audio.play('clang');
  }
  s.events.length = 0; tiles.sync(s);
}
function animatePlay(s, e) {
  const r = e.result, scoring = new Set(r.tiles.map((t) => t.id)), H0 = HANDS[r.hand], lv = r.level - 1;
  G.anim = true; tiles.play(e.ids, scoring); audio.play('swing');
  let chips = H0.chips + H0.up[0] * lv, mult = H0.mult + H0.up[1] * lv; if (s.boss() === 'half') chips = Math.floor(chips / 2);
  const name = `${H0.name} <small>Lv${r.level}</small>`;
  queue(0.45, () => { ui.setCM(chips, mult, name); ui.bigHand(H0.name, null); audio.play('focus'); });
  for (const st of r.steps) {
    queue(st.charm ? 0.32 : 0.24, () => {
      if (st.dead) { popAt(st.id, '无效', 'd'); return; }
      chips += st.c || 0; mult = (mult + (st.m || 0)) * (st.x || 1); ui.setCM(chips, mult, name);
      if (st.charm) { const i = s.charms.indexOf(st.charm), el = ui.el.charms.children[i]; if (el) { el.style.transform = 'scale(1.15)'; setTimeout(() => (el.style.transform = ''), 220); const b = el.getBoundingClientRect(); ui.pop(b.left + b.width / 2, b.bottom + 24, st.x !== 1 ? `×${st.x}` : st.m ? `+${st.m} 倍` : `+${st.c}`, st.x !== 1 ? 'x' : st.m ? 'm' : 'c'); } audio.play('clang'); return; }
      tiles.pulseTile(st.id); popAt(st.id, st.x !== 1 ? `×${st.x}` : `+${st.c}`, st.x !== 1 ? 'x' : 'c'); if (st.m) setTimeout(() => popAt(st.id, `+${st.m} 倍`, 'm'), 120);
      audio.play('hit', 0.6);
    });
  }
  for (const t of r.tags) queue(0.4, () => { mult *= t.x; ui.setCM(chips, mult, name); ui.toast(`${t.name} ×${t.x}`); audio.play('perfect'); });
  if (r.money) queue(0.2, () => ui.toast(`三元令 +$${r.money}`));
  queue(0.45, () => { ui.bigHand(H0.name, r.total); ui.el.sc.textContent = fmt(s.score); audio.play(r.total >= s.target * 0.5 ? 'hitHeavy' : 'hit'); });
  queue(0.7, () => { tiles.clearPlayed(); G.anim = false; ui.cmLock = false; afterPlay(s); });
}
function afterPlay(s) {
  if (s.phase === 'shop') { ui.toast(`过关！得分 ${fmt(s.score)} / ${fmt(s.target)}`, 2.2); audio.play('victory'); }
  else if (s.over()) G.endT = 0.9;
}
const busy = () => G.mode !== 'play' || G.anim || !G.sim;
function act(fn) { if (busy()) return false; const ok = fn(G.sim); consume(G.sim); return ok; }
const playSel = () => act((s) => s.play());
const discardSel = () => act((s) => s.discard());
const sortHand = () => act((s) => { s.setSort(s.sortMode === 'suit' ? 'rank' : 'suit'); ui.toast(s.sortMode === 'suit' ? '按花色排序' : '按点数排序', 1); return true; });
const beginBlind = () => act((s) => s.begin());
const nextBlind = () => act((s) => s.nextBlind());
const reroll = () => act((s) => s.reroll());
const buy = (i) => act((s) => s.buy(i));
const sellCharm = (i) => act((s) => s.sell(i));
const useCons = (i) => act((s) => { const ok = s.useCons(i); if (!ok) ui.toast('先选中要施法的手牌'); return ok; });
function toggleTile(id) { if (busy()) return; if (G.sim.toggle(id)) { audio.play('ui'); tiles.layoutHand(G.sim); } }

function startRun(seed) {
  tiles.clear(); G.sim = new Sim({ seed: seed ?? ((Date.now() % 100000) | 0), difficulty: settings.difficulty });
  Object.assign(G, { mode: 'play', anim: false, seq: [], endT: 0 }); ui.menu.close(); ui.showHud(true); ui.sig = ''; ui.update(0, G.sim, G);
  ui.toast('点选手牌组成顺子 / 刻子 / 对子，Enter 出牌', 4);
}
const DIFFS = ['easy', 'normal', 'hard'], DN = { easy: '雀友', normal: '雀士', hard: '雀神' }, QUAL = ['low', 'medium', 'high'], QN = { low: '低', medium: '中', high: '高' }, SPD = [1, 1.5, 2, 3];
const pct = (v) => Math.round(v * 100) + '%';
function cycle(list, k, d) { settings[k] = list[(list.indexOf(settings[k]) + d + list.length) % list.length]; applySettings(); }
function settingsMenu(back) {
  const vol = (k) => (d) => { settings[k] = Math.round(Math.max(0, Math.min(1, settings[k] + d * 0.1)) * 10) / 10; applySettings(); };
  ui.menu.open({ title: '设置', back, hint: '← → 调整 · Esc 返回', items: [
    { label: '画质（重启生效）', value: () => QN[settings.quality], adjust: (d) => cycle(QUAL, 'quality', d) },
    { label: '动画速度', value: () => settings.speed + '×', adjust: (d) => cycle(SPD, 'speed', d) },
    { label: '主音量', value: () => pct(settings.master), adjust: vol('master') }, { label: '音乐', value: () => pct(settings.music), adjust: vol('music') }, { label: '音效', value: () => pct(settings.sfx), adjust: vol('sfx') },
    { label: '泛光', value: () => (settings.bloom ? '开' : '关'), adjust: () => { settings.bloom = !settings.bloom; applySettings(); } },
    { label: '显示帧率', value: () => (settings.fps ? '开' : '关'), adjust: () => { settings.fps = !settings.fps; applySettings(); } },
    { label: '返回', act: back }] });
}
function rulesMenu(back) {
  const hs = Object.values(HANDS).slice().reverse().map((h) => `${h.name} ${h.chips}×${h.mult}`).join(' · ');
  ui.menu.open({ title: '牌谱', back, html: `<div class="info">每个盲注有 ${CFG.plays} 次出牌、${CFG.discards} 次换牌（每次至多 ${CFG.maxDiscard} 张）。点选手牌后按 Enter 出牌，系统自动找出其中最大的牌型计分：<br>（牌型筹码 + 每张计分牌点数，字牌 10）× 倍率。累计得分达到目标即过关。<br><br>${hs}<br><br>顺子：同花色三连号；刻子：三张相同；将：对子。清一色（≥6 张同花色）倍率 ×2，字一色 ×3。<br>过关后在夜市购买符咒（最多 ${CFG.maxCharms} 个，按顺序结算）、秘谱（升级牌型）和法符（改造手牌）。<br>每局第三个盲注是庄家，带特殊规则。赢下第 ${CFG.antes} 局庄家即通关。<br><br>鼠标点选 · Enter 出牌 · D 换牌 · S 排序 · 1-4 购买 · R 刷新 · Esc 暂停</div>`, items: [{ label: '返回', act: back }] });
}
function titleMenu() {
  G.mode = 'title'; ui.showHud(false); G.sim = null; G.demo = new Sim({ seed: 7, difficulty: 'easy' }); G.demo.begin(); tiles.clear(); consume(G.demo); G.botT = 1.2;
  ui.menu.open({ title: '霓虹雀神', big: true, sub: '肉 鸽 牌 局', hint: '↑ ↓ 选择 · ← → 调整 · Enter 确认', items: [
    { label: '开始牌局', act: () => startRun() },
    { label: '难度', value: () => DN[settings.difficulty], adjust: (d) => cycle(DIFFS, 'difficulty', d) },
    { label: '设置', act: () => settingsMenu(titleMenu) }, { label: '牌谱', act: () => rulesMenu(titleMenu) },
    ...(window.desktop ? [{ label: '退出游戏', act: () => window.desktop.quit() }] : [])],
    info: G.best ? `最佳：${G.best.win ? '通关全部 8 局' : `打到第 ${G.best.ante} 局`} · 单手最高 ${fmt(G.best.top || 0)}` : '' });
}
function pauseMenu() {
  G.mode = 'pause'; audio.suspend(true);
  ui.menu.open({ title: '暂停', back: resume, items: [
    { label: '继续', act: resume }, { label: '重新开始', act: () => { audio.suspend(false); startRun(); } },
    { label: '设置', act: () => settingsMenu(pauseMenu) }, { label: '牌谱', act: () => rulesMenu(pauseMenu) },
    { label: G.auto ? '关闭自动打牌' : '开启自动打牌', act: () => { G.auto = !G.auto; pauseMenu(); } }, { label: '返回标题', act: () => { audio.suspend(false); titleMenu(); } }] });
}
function resume() { G.mode = 'play'; audio.suspend(false); ui.menu.close(); }
function resultsMenu() {
  const s = G.sim, win = s.phase === 'victory'; G.mode = 'results'; ui.showHud(false);
  const b = G.best, better = !b || (win && !b.win) || (!b.win && s.ante > b.ante);
  G.best = { win: win || (b && b.win), ante: Math.max(s.ante, b ? b.ante : 0), top: Math.max(s.stats.best, b ? b.top || 0 : 0) }; store.set('best', G.best);
  const fav = Object.entries(s.stats.hands).sort((a, c) => c[1] - a[1]).slice(0, 3).map(([h, n]) => `${HANDS[h].name}×${n}`).join(' · ');
  ui.menu.open({ title: win ? '雀神降世' : '输光离场', sub: `${DN[settings.difficulty]} · 第 ${s.ante} / ${CFG.antes} 局${better ? ' · 新纪录' : ''}`,
    html: `<div class="info">单手最高 ${fmt(s.stats.best)}（${s.stats.bestHand ? HANDS[s.stats.bestHand].name : '—'}）· 出牌 ${s.stats.plays} · 换牌 ${s.stats.discards} · 过关 ${s.stats.blinds} · 累计收入 $${s.stats.money}<br>常用牌型：${fav || '—'}<br>符咒：${s.charms.map((c) => CHARMS[c].name).join(' · ') || '—'}</div>`,
    items: [{ label: '再来一局', act: () => startRun() }, { label: '返回标题', act: titleMenu }] });
}

const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
function pickAt(x, y) { ndc.set((x / innerWidth) * 2 - 1, -(y / innerHeight) * 2 + 1); ray.setFromCamera(ndc, camera); return tiles.pick(ray); }
canvas.addEventListener('pointermove', (e) => { if (G.mode !== 'play' || !G.sim) return; const id = pickAt(e.clientX, e.clientY); G.hover = id; tiles.hoverId = id; const t = id != null && G.sim.hand.find((x) => x.id === id); ui.tip(e.clientX, e.clientY, t ? ui.tileTip(t) : null); });
canvas.addEventListener('pointerdown', (e) => { audio.unlock(); if (e.button !== 0) return; const id = pickAt(e.clientX, e.clientY); if (id != null) toggleTile(id); });
addEventListener('pointerdown', () => audio.unlock(), { once: true });
function playKeys(s) {
  if (nav.pressed('pause')) { if (s.sel.size && s.phase === 'play') { s.sel.clear(); tiles.layoutHand(s); } else pauseMenu(); return; }
  if (s.phase === 'play') { if (edge.has('Enter') || edge.has('NumpadEnter')) playSel(); if (edge.has('KeyD') || edge.has('Delete')) discardSel(); if (edge.has('KeyS')) sortHand(); }
  else if (s.phase === 'select') { if (edge.has('Enter') || edge.has('Space')) beginBlind(); }
  else if (s.phase === 'shop') { for (let i = 0; i < 4; i++) if (edge.has('Digit' + (i + 1))) buy(i); if (edge.has('KeyR')) reroll(); if (edge.has('Enter')) nextBlind(); }
}
let last = performance.now(), time = 0, fpsT = 0, fpsN = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000); last = now; time += dt; G.frames++;
  fpsT += dt; fpsN++; if (fpsT > 0.5) { G.fps = Math.round(fpsN / fpsT); fpsT = 0; fpsN = 0; if (settings.fps) ui.el.fps.textContent = `${G.fps} FPS · ${renderer.info.render.calls} draws · ${GPU}`; }
  const s = G.mode === 'title' ? G.demo : G.sim;
  if (G.seq.length) { G.seqT += dt; while (G.seq.length && G.seqT >= G.seq[0].d) { G.seqT -= G.seq[0].d; G.seq.shift().fn(); } } else G.seqT = 0;
  if (G.mode === 'title') {
    ui.menu.nav(nav);
    if (s && !G.anim && (G.botT -= dt) <= 0) { G.botT = 1.6; if (s.over() || s.phase !== 'play') { G.demo = new Sim({ seed: (time * 1000) | 0, difficulty: 'easy' }); G.demo.begin(); tiles.clear(); } else { G.mode = 'play'; G.sim = s; botAct(s); consume(s); G.sim = null; G.mode = 'title'; } }
  } else if (G.mode === 'play' && s) {
    if (G.auto && !G.anim && (G.botT -= dt) <= 0) { G.botT = params.has('fast') ? 0.05 : 0.6; if (!s.over()) { botAct(s); consume(s); } }
    if (!G.auto) playKeys(s); else if (nav.pressed('pause')) pauseMenu();
    if (G.endT > 0 && !G.anim && (G.endT -= dt) <= 0) resultsMenu();
  } else ui.menu.nav(nav);
  edge.clear();
  if (s) { ui.update(dt, s, G); table.setWall(s.wall.length); }
  ui.el.shop.style.visibility = ui.el.blindsel.style.visibility = G.anim || G.mode === 'title' ? 'hidden' : '';
  tiles.update(dt, time); table.update(dt, time);
  audio.setMusic('calm'); audio.update();
  renderer.info.reset(); if (settings.bloom) composer.render(); else renderer.render(scene, camera);
}

window.__omGame = {
  tuning: { CFG, HANDS, CHARMS, ENCH, BOSSES, DIFF, ANTE_BASE },
  getState() {
    const s = G.sim;
    return Object.assign({ mode: G.mode, menu: ui.menu.cur ? ui.menu.cur.title : null, auto: G.auto, anim: G.anim, gpu: GPU, software, quality: settings.quality }, s ? s.summary() : {}, s && s.phase === 'play' ? { preview: (() => { const p = s.preview(); return p && { hand: p.hand, chips: p.chips, mult: p.mult, total: p.total }; })() } : {});
  },
  getStats() { const r = renderer.info.render; return { fps: G.fps, frames: G.frames, drawCalls: r.calls, triangles: r.triangles, tiles: tiles.map.size, errors: G.errors.slice() }; },
  tileScreen(id) { return tiles.screen(id, camera, innerWidth, innerHeight); },
  handIds() { return G.sim ? G.sim.hand.map((t) => t.id) : []; },
  sendAction(a = {}) {
    const s = G.sim;
    switch (a.type) {
      case 'start': startRun(a.seed); break;
      case 'autoplay': G.auto = a.on !== false; if (G.mode !== 'play') startRun(a.seed); break;
      case 'toggle': toggleTile(a.id); break;
      case 'select': if (s) { s.select(a.ids || []); tiles.layoutHand(s); } break;
      case 'play': return { ok: !!playSel() };
      case 'discard': return { ok: !!discardSel() };
      case 'sort': sortHand(); break;
      case 'begin': return { ok: !!beginBlind() };
      case 'buy': return { ok: !!buy(a.i | 0) };
      case 'sell': return { ok: !!sellCharm(a.i | 0) };
      case 'use': return { ok: !!useCons(a.i | 0) };
      case 'reroll': return { ok: !!reroll() };
      case 'next': return { ok: !!nextBlind() };
      case 'money': if (s) s.money = +a.value; break;
      case 'grant': if (s) { if (CHARMS[a.id] && s.charms.length < CFG.maxCharms) s.charms.push(a.id); else if (ENCH[a.id] && s.cons.length < CFG.maxCons) s.cons.push({ kind: 'ench', id: a.id }); } break;
      case 'bot': if (s && !G.anim) { botAct(s); consume(s); } break;
      case 'pause': pauseMenu(); break;
      case 'resume': resume(); break;
      case 'title': titleMenu(); break;
      default: return { ok: false, error: 'unknown action' };
    }
    return { ok: true };
  },
  runSelfTests() {
    const fails = [], chk = (n, ok) => { if (!ok) fails.push(n); };
    chk('webgl', !!gl);
    const b = new Sim({ seed: 3, difficulty: 'easy' }); let n = 0; while (!b.over() && n < 6000 && b.ante < 3) { botAct(b); n++; }
    chk('bot reaches ante 3', b.ante >= 3 || b.phase === 'victory');
    chk('scoring', b.stats.best > 0 && b.stats.plays > 0);
    chk('scene', scene.children.length > 20);
    chk('no runtime errors', G.errors.length === 0);
    return { ok: !fails.length, passed: 5 - fails.length, checks: fails };
  }
};
titleMenu();
if (G.auto) startRun();
requestAnimationFrame(frame);

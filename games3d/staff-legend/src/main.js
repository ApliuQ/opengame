// Entry point: renderer, camera, sim <-> render sync, menus, OpenGame hook.
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { Sim, EMPTY_INPUT, defaultSave, mulberry } from './sim/sim.js';
import { Bot } from './sim/bot.js';
import { groundY, ARENA } from './sim/terrain.js';
import { PLAYER, ENEMIES, UPGRADES, SHRINES } from './sim/data.js';
import { makeCharacter } from './render/rig.js';
import { playerPose, enemyPose, tigerPose, applyPose } from './render/anim.js';
import { buildWorld } from './render/world.js';
import { Particles, Trail, Rings } from './render/fx.js';
import { Input } from './input.js';
import { Audio } from './audio.js';
import { UI } from './ui.js';

const params = new URLSearchParams(location.search);
const store = {
  get(k, d) { try { const v = localStorage.getItem('staffLegend.' + k); return v ? JSON.parse(v) : d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem('staffLegend.' + k, JSON.stringify(v)); } catch { /* storage unavailable */ } }
};
const canvas = document.getElementById('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
const gl = renderer.getContext();
const dbg = gl.getExtension('WEBGL_debug_renderer_info');
const GPU = dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
const software = /swiftshader|llvmpipe|software|basic render/i.test(GPU);
const settings = Object.assign({ quality: software ? 'low' : 'high', sens: 1, invertY: false, master: 0.8, music: 0.55, sfx: 0.9, bloom: !software, fps: false, shake: 1 }, store.get('settings', {}));
if (params.get('quality')) settings.quality = params.get('quality');
// Software renderers get half resolution and no shadows; dynamic resolution below keeps the frame budget elsewhere.
const PR0 = software ? 0.4 : Math.min(devicePixelRatio, settings.quality === 'ultra' ? 2 : settings.quality === 'low' ? 0.75 : 1.25);
renderer.setPixelRatio(PR0);
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = !software; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.info.autoReset = false;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(58, innerWidth / innerHeight, 0.1, 1200);
const world = buildWorld(scene, settings.quality);
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.35;
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.5, 0.55, 0.82);
composer.addPass(bloom); composer.addPass(new OutputPass());
addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); composer.setSize(innerWidth, innerHeight); });

const fx = new Particles(scene, settings.quality === 'low' ? 2500 : 6000);
const rings = new Rings(scene);
const trail = new Trail(scene, 16, 0xffe0a0);
const input = new Input(canvas);
input.onLockLost = () => { if (G.mode === 'play' && !G.auto && !ui.cur) pauseMenu(); };
const audio = new Audio();
const ui = new UI(document.getElementById('ui'));
ui.onSound = () => audio.play('ui');
function applySettings() {
  input.sens = settings.sens; input.invertY = settings.invertY;
  audio.vol.master = settings.master; audio.vol.music = settings.music; audio.vol.sfx = settings.sfx; audio.apply();
  bloom.enabled = settings.bloom; ui.el.fps.style.display = settings.fps ? 'block' : 'none';
  store.set('settings', settings);
}
const unlockAudio = () => audio.unlock();
addEventListener('pointerdown', unlockAudio); addEventListener('keydown', unlockAudio);

// —— game state ——
const G = { mode: 'title', sim: null, actors: new Map(), player: null, projs: new Map(), hazards: new Map(), pickups: new Map(),
  cam: { yaw: Math.PI, pitch: 0.28, dist: 5.4, shake: 0, pos: new THREE.Vector3(), tgt: new THREE.Vector3() },
  slow: 0, auto: params.has('autoplay'), bot: null, deadT: 0, victoryShown: false, fps: 60, frames: 0, errors: [], area: '' };
addEventListener('error', (e) => G.errors.push(String(e.message)));

// —— actors ——
function tint(rig, color, k) {
  for (const n in rig.mats) { const m = rig.mats[n]; if (!m || !m.emissive || n === 'eye' || n === 'gold') continue; m.emissive.setHex(color); m.emissiveIntensity = k; }
}
function spawnActors() {
  for (const a of G.actors.values()) scene.remove(a.rig.root);
  G.actors.clear();
  for (const e of G.sim.enemies) {
    const rig = makeCharacter(e.kind);
    rig.root.traverse((m) => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
    scene.add(rig.root);
    G.actors.set(e.id, { rig, e, flash: 0, gone: 0, frozen: false, trail: e.def.boss ? new Trail(scene, 12, e.kind === 'tiger' ? 0xff7a30 : 0x9ad8ff) : null });
  }
  if (!G.player) {
    G.player = makeCharacter('player');
    G.player.root.traverse((m) => { if (m.isMesh) m.castShadow = true; });
    scene.add(G.player.root);
  }
}
const v1 = new THREE.Vector3(), v2 = new THREE.Vector3();
function syncActors(dt, time) {
  const s = G.sim, p = s.player, pr = G.player;
  pr.root.position.set(p.x, p.y, p.z); pr.root.rotation.y = p.face;
  applyPose(pr, playerPose(p, time, PLAYER.dodge), dt, p.state === 'dodge' ? 30 : 18);
  const atk = (p.state === 'attack' || p.state === 'heavyAtk') && p.atk && p.t > p.atk.windup * 0.6 && p.t < p.atk.windup + p.atk.active + 0.05;
  pr.root.updateMatrixWorld(true);
  trail.update(atk, pr.tip.getWorldPosition(v1), pr.mid.getWorldPosition(v2));
  pr.root.visible = true;
  if (p.state === 'charge') { const k = Math.min(1, p.charge / 2.2); if (Math.random() < 0.4 + k) { pr.tip.getWorldPosition(v1); fx.spawn(v1.x, v1.y, v1.z, (Math.random() - 0.5), 1 + Math.random(), (Math.random() - 0.5), 0.4, 0.15 + k * 0.2, k > 0.66 ? 0xffe680 : 0xffa040, 0, 1); } }
  for (const [id, a] of G.actors) {
    const e = a.e, rig = a.rig;
    if (e.state === 'dead') {
      a.gone += dt;
      if (a.gone > 2.5) rig.root.position.y -= dt * 0.6;
      if (a.gone > 5) { rig.root.visible = false; if (a.trail) a.trail.update(false, v1, v2); continue; }
    } else { a.gone = 0; rig.root.visible = true; }
    const far = Math.hypot(e.x - p.x, e.z - p.z) > 90;
    rig.root.visible = rig.root.visible && !far;
    if (!rig.root.visible) continue;
    rig.root.position.set(e.x, e.state === 'dead' && a.gone > 2.5 ? rig.root.position.y : e.y, e.z); rig.root.rotation.y = e.face;
    if (e.frozen > 0) {
      if (!a.frozen) { a.frozen = true; tint(rig, 0xffb020, 0.7); }
      if (Math.random() < 0.3) fx.spawn(e.x + (Math.random() - 0.5) * e.r * 2, e.y + Math.random() * 2 * rig.s, e.z + (Math.random() - 0.5) * e.r * 2, 0, 0.6, 0, 0.7, 0.12, 0xffd060, 0, 1);
    } else {
      if (a.frozen) { a.frozen = false; tint(rig, 0x000000, 0); }
      const pose = e.kind === 'tiger' ? tigerPose(e, time) : enemyPose(e, time);
      applyPose(rig, pose, dt, e.state === 'atk' ? 20 : 12);
      if (a.flash > 0) { a.flash -= dt; tint(rig, 0xff3010, a.flash * 4); if (a.flash <= 0) tint(rig, 0x000000, 0); }
    }
    if (e.kind === 'tiger' && e.phase === 2 && e.state !== 'dead' && Math.random() < 0.7) {
      rig.root.updateMatrixWorld(true); rig.j.neck.getWorldPosition(v1);
      fx.fire(v1.x + (Math.random() - 0.5) * 1.2, v1.y, v1.z + (Math.random() - 0.5) * 1.2, 0.8);
    }
    if (a.trail) {
      const on = e.state === 'atk' && e.t > e.aw * 0.7 && e.t < e.aw + e.atk.active + 0.05;
      rig.root.updateMatrixWorld(true);
      a.trail.update(on, rig.tip.getWorldPosition(v1), rig.mid.getWorldPosition(v2));
    }
  }
}

// —— camera ——
const camRay = new THREE.Raycaster();
function updateCamera(dt) {
  const c = G.cam, p = G.sim.player, s = G.sim;
  const look = input.takeLook();
  const lk = p.lock && typeof p.lock === 'object' ? p.lock : p.lock != null ? s.enemies.find((e) => e.id === p.lock) : null;
  const lock = lk && lk.state !== 'dead' ? lk : null;
  if (lock) {
    const want = Math.atan2(lock.x - p.x, lock.z - p.z);
    let d = want - c.yaw; d = Math.atan2(Math.sin(d), Math.cos(d));
    c.yaw += d * Math.min(1, dt * 6);
    const dd = Math.hypot(lock.x - p.x, lock.z - p.z);
    c.pitch += ((lock.def.boss ? 0.2 : 0.26) + Math.max(0, 4 - dd) * 0.04 - c.pitch) * Math.min(1, dt * 4);
  } else if (G.auto) {
    let d = p.face - c.yaw; d = Math.atan2(Math.sin(d), Math.cos(d));
    if (p.speed > 1) c.yaw += d * Math.min(1, dt * 1.6);
  } else { c.yaw -= look.dx; c.pitch = Math.max(-0.35, Math.min(1.05, c.pitch + look.dy)); }
  const bossFight = s.phase === 'boss' || (lock && lock.def.boss);
  const wantDist = (bossFight ? 7.2 : 5.4) + (p.state === 'sprint' ? 0.6 : 0);
  c.dist += (wantDist - c.dist) * Math.min(1, dt * 2);
  c.tgt.lerp(v1.set(p.x, p.y + 1.55, p.z), Math.min(1, dt * 12));
  const cp = Math.cos(c.pitch);
  let x = c.tgt.x - Math.sin(c.yaw) * cp * c.dist, z = c.tgt.z - Math.cos(c.yaw) * cp * c.dist, y = c.tgt.y + Math.sin(c.pitch) * c.dist;
  x += Math.cos(c.yaw) * -0.55; z += Math.sin(c.yaw) * 0.55;
  v2.set(x - c.tgt.x, y - c.tgt.y, z - c.tgt.z); const full = v2.length(); v2.divideScalar(full || 1);
  camRay.set(c.tgt, v2); camRay.far = full;
  const hit = camRay.intersectObjects(world.occluders, true)[0];
  if (hit) { const d = Math.max(0.8, hit.distance - 0.35); x = c.tgt.x + v2.x * d; y = c.tgt.y + v2.y * d; z = c.tgt.z + v2.z * d; }
  const gy = groundY(x, z) + 0.6;
  if (y < gy) y = gy;
  c.pos.set(x, y, z);
  camera.position.copy(c.pos);
  if (c.shake > 0) { c.shake = Math.max(0, c.shake - dt * 2.2); const k = c.shake * c.shake * 0.5 * settings.shake; camera.position.x += (Math.random() - 0.5) * k; camera.position.y += (Math.random() - 0.5) * k; }
  camera.lookAt(c.tgt.x + Math.cos(c.yaw) * -0.55, c.tgt.y, c.tgt.z + Math.sin(c.yaw) * 0.55);
  const fovT = p.state === 'sprint' ? 64 : p.state === 'charge' ? 54 : 58;
  camera.fov += (fovT - camera.fov) * Math.min(1, dt * 4); camera.updateProjectionMatrix();
  return lock;
}

// —— world objects: projectiles, hazards, pickups ——
const arrowGeo = new THREE.CylinderGeometry(0.02, 0.02, 0.9, 5); arrowGeo.rotateX(Math.PI / 2);
const arrowMat = new THREE.MeshStandardMaterial({ color: 0x4a3a2a });
const fireGeo = new THREE.SphereGeometry(0.35, 12, 10);
const fireMat = new THREE.MeshBasicMaterial({ color: 0xffa040 });
const orbGeo = new THREE.OctahedronGeometry(0.28, 0);
const orbMat = new THREE.MeshStandardMaterial({ color: 0xffe6a0, emissive: 0xffc040, emissiveIntensity: 2.5 });
function syncObjects(dt, time) {
  const s = G.sim, seen = new Set();
  for (const pr of s.projs) {
    seen.add(pr);
    let m = G.projs.get(pr);
    if (!m) { m = new THREE.Mesh(pr.kind === 'arrow' ? arrowGeo : fireGeo, pr.kind === 'arrow' ? arrowMat : fireMat); scene.add(m); G.projs.set(pr, m); }
    m.position.set(pr.x, pr.y, pr.z); m.rotation.y = pr.ang;
    if (pr.kind !== 'arrow') { fx.fire(pr.x, pr.y - 0.2, pr.z, 0.8); fx.fire(pr.x, pr.y - 0.2, pr.z, 0.6); }
  }
  for (const [pr, m] of G.projs) if (!seen.has(pr)) { scene.remove(m); G.projs.delete(pr); }
  const hs = new Set();
  for (const h of s.hazards) {
    hs.add(h);
    if (!G.hazards.has(h)) {
      const r = rings.add(h.x, h.y, h.z, { color: 0xff4020, warn: true, keep: true, follow: () => h.r * (1 - Math.max(0, h.t) / h.dur * 0.7) });
      G.hazards.set(h, r);
    }
    if (h.t > 0 && Math.random() < 0.5) fx.spawn(h.x + (Math.random() - 0.5) * h.r, h.y + 6 + Math.random() * 3, h.z + (Math.random() - 0.5) * h.r, 0, -8, 0, 0.6, 0.4, 0xff8030, 0, 0);
  }
  for (const [h, r] of G.hazards) if (!hs.has(h) || h.done) { r.keep = false; r.t = r.life = 0; r.dead = false; G.hazards.delete(h); }
  const ks = new Set();
  for (const k of s.pickups) {
    ks.add(k.id);
    let m = G.pickups.get(k.id);
    if (!m) { m = new THREE.Mesh(orbGeo, orbMat); const l = new THREE.PointLight(0xffc860, 6, 6, 2); m.add(l); scene.add(m); G.pickups.set(k.id, m); }
    m.position.set(k.x, groundY(k.x, k.z) + 1 + Math.sin(time * 2) * 0.15, k.z); m.rotation.y = time * 1.5;
    if (Math.random() < 0.2) fx.spawn(k.x, m.position.y, k.z, (Math.random() - 0.5) * 0.5, 1, (Math.random() - 0.5) * 0.5, 1, 0.1, 0xffe080, 0, 0.5);
  }
  for (const [id, m] of G.pickups) if (!ks.has(id)) { scene.remove(m); G.pickups.delete(id); }
  for (const f of world.fires) if (Math.hypot(f.x - s.player.x, f.z - s.player.z) < 60) { if (f.incense) { if (Math.random() < 0.15) fx.spawn(f.x, f.y + 0.2, f.z, 0.05, 0.4, 0, 2.5, 0.25, 0x806040, 0, 0.1); } else fx.fire(f.x, f.y, f.z, f.s); }
}
const proj = new THREE.Vector3();
function toScreen(x, y, z) { proj.set(x, y, z).project(camera); return { x: (proj.x * 0.5 + 0.5) * innerWidth, y: (-proj.y * 0.5 + 0.5) * innerHeight, on: proj.z < 1 && Math.abs(proj.x) < 1.1 && Math.abs(proj.y) < 1.1 }; }

// —— sim events -> feedback ——
function shake(k) { G.cam.shake = Math.max(G.cam.shake, k); }
function handleEvents() {
  const s = G.sim, p = s.player;
  for (const ev of s.events) {
    switch (ev.type) {
      case 'swing': audio.play(ev.heavy ? 'swingHeavy' : 'swing'); break;
      case 'heavy': audio.play('swingHeavy'); audio.play('focus', 1 + ev.pts); break;
      case 'charge': audio.play('charge'); break;
      case 'hit': {
        const a = G.actors.get(ev.id); if (a) a.flash = 0.25;
        fx.sparks(ev.x, ev.y, ev.z, ev.heavy ? 34 : 16); fx.blood(ev.x, ev.y, ev.z, ev.heavy ? 12 : 5);
        audio.play(ev.heavy ? 'hitHeavy' : 'hit'); shake(ev.heavy ? 0.5 : 0.18);
        const sc = toScreen(ev.x, ev.y + 0.6, ev.z); if (sc.on) ui.num(sc.x + (Math.random() - 0.5) * 30, sc.y, Math.round(ev.dmg), ev.heavy ? 'crit' : '');
        if (ev.heavy) rings.add(ev.x, ev.y - 1.1, ev.z, { color: 0xffd080, r1: 3.5, life: 0.35 });
        break;
      }
      case 'break': fx.gold(ev.x, ev.y, ev.z, 30); audio.play('clang'); ui.toast('破防！'); break;
      case 'hurt': {
        fx.blood(ev.x, ev.y, ev.z, 14); audio.play('hurt'); shake(ev.shake);
        const sc = toScreen(ev.x, ev.y + 0.5, ev.z); if (sc.on) ui.num(sc.x, sc.y, Math.round(ev.dmg), 'me');
        break;
      }
      case 'dodge': fx.dust(ev.x, ev.y, ev.z, 10); audio.play('dodge'); break;
      case 'perfect': G.slow = 0.45; fx.gold(ev.x, ev.y, ev.z, 50); audio.play('perfect'); rings.add(ev.x, ev.y - 0.9, ev.z, { color: 0xfff0c0, r1: 6, life: 0.5 }); break;
      case 'drink': audio.play('drink'); break;
      case 'heal': fx.heal(ev.x, ev.y, ev.z); audio.play('heal'); break;
      case 'spell': fx.gold(ev.x, ev.y + 1, ev.z, 70); audio.play('spell'); rings.add(ev.x, ev.y, ev.z, { color: 0xffd040, r1: 3, life: 0.6 }); break;
      case 'fizzle': audio.play('ui'); ui.toast({ cd: '定身术冷却中', mana: '法力不足', target: '附近没有可定身的目标' }[ev.reason] || '法力不足'); break;
      case 'alert': audio.play('growl'); break;
      case 'windup': if (ev.big) { audio.play('growl'); const a = G.actors.get(ev.id); if (a) { a.flash = 0.12; } } break;
      case 'slam': fx.dust(ev.x, ev.y, ev.z, 26, 1.6); audio.play('boom'); shake(ev.shake); rings.add(ev.x, ev.y, ev.z, { color: 0xc8a070, r1: 5, life: 0.5, opacity: 0.6 }); break;
      case 'shoot': audio.play(ev.kind === 'arrow' ? 'arrow' : 'fire'); break;
      case 'impact': if (ev.kind !== 'arrow') { fx.burst(ev.x, ev.y, ev.z, 30, { speed: 6, life: 0.6, size: 0.5, color: [0xff7020, 0xffc040], drag: 3 }); audio.play('boom'); } else fx.sparks(ev.x, ev.y, ev.z, 6); break;
      case 'warn': audio.play('fire'); break;
      case 'boom': fx.burst(ev.x, ev.y + 0.3, ev.z, 50, { speed: 7, up: 1.6, life: 0.8, size: 0.7, color: [0xff5a10, 0xffb040, 0x802010], grav: 4, drag: 2 }); audio.play('boom'); shake(0.4); rings.add(ev.x, ev.y, ev.z, { color: 0xff7020, r0: ev.r * 0.5, r1: ev.r * 1.4, life: 0.4 }); break;
      case 'roar': audio.play('roar'); shake(ev.shake || 0.6); rings.add(ev.x, ev.y, ev.z, { color: 0xffffff, r1: 14, life: 0.8, opacity: 0.4 }); break;
      case 'bossPhase': ui.banner('烈焰焚天', '赤焰虎王 · 第二形态', 3); audio.play('roar'); shake(1); break;
      case 'kill': {
        audio.play('kill'); ui.toast(`击败 ${ENEMIES[ev.kind].name}　灵蕴 +${ev.spirit}`);
        for (let i = 0; i < 24; i++) fx.spawn(ev.x + (Math.random() - 0.5), ev.y + 1 + Math.random(), ev.z + (Math.random() - 0.5), (p.x - ev.x) * 0.6 + (Math.random() - 0.5) * 2, 2 + Math.random() * 2, (p.z - ev.z) * 0.6 + (Math.random() - 0.5) * 2, 1.2, 0.22, 0x9ad8ff, 2, 0.8);
        if (ev.kind === 'chief') { ui.banner('白狼统领 · 伏诛', '前方雾门已开', 3.5); saveGame(); }
        break;
      }
      case 'lock': audio.play('ui'); break;
      case 'pickup': audio.play('pickup'); ui.banner(ev.name, ev.desc, 3); fx.gold(ev.x, ev.y + 1, ev.z, 60); saveGame(); break;
      case 'shrine': audio.play('shrine'); break;
      case 'rest': fx.gold(p.x, p.y + 1, p.z, 50); saveGame(); break;
      case 'upgrade': audio.play('pickup'); fx.gold(p.x, p.y + 1, p.z, 40); saveGame(); break;
      case 'gate': ui.banner('赤焰虎王', '火焰山 · 守关妖王', 3.5); audio.setMusic('boss'); audio.play('roar'); world.setGate(true); break;
      case 'reclaim': audio.play('pickup'); fx.gold(ev.x, ev.y + 1, ev.z, 60); ui.toast(`寻回灵蕴 +${ev.spirit}`); saveGame(); break;
      case 'death': audio.play('death'); ui.banner('身死道消', ev.lost > 0 ? `于土地庙重生 · 灵蕴 ${ev.lost} 留在倒下处，回去可寻回` : '于土地庙重生', 4); G.deadT = 0; audio.setMusic('silent'); break;
      case 'respawn': G.cam.yaw = p.face; G.cam.pitch = 0.25; G.cam.tgt.set(p.x, p.y + 1.55, p.z); audio.setMusic('calm'); world.setGate(false); spawnActors(); saveGame(); break;
      case 'victory': audio.setMusic('silent'); audio.play('victory'); ui.banner('得胜', '赤焰虎王 · 已伏诛', 5); world.setGate(false); saveGame(); break;
    }
  }
}

// —— save & menus ——
function saveGame() { if (G.sim) store.set('save', G.sim.save); }
const AREAS = [[20, '山门古道', '大圣遗迹 · 火焰山外'], [-30, '狼牙营', '狼妖盘踞之地'], [-88, '断魂桥', '桥下云雾不见底'], [-124, '残阳古寺', '佛灯早已熄灭'], [-192, '白狼岭', '统领麾下 · 群狼之首'], [-232, '火焰山 · 雾门', '踏入即无回头路']];
function newGame(save) {
  G.sim = new Sim({ seed: (Date.now() % 100000) | 0, save: save || defaultSave() });
  G.bot = new Bot(1, mulberry(7)); G.victoryShown = false; G.area = '';
  for (const m of G.projs.values()) scene.remove(m); G.projs.clear();
  spawnActors(); world.setGate(false);
  G.cam.yaw = Math.PI; G.cam.tgt.set(G.sim.player.x, G.sim.player.y + 1.5, G.sim.player.z);
  G.mode = 'play'; ui.close(); ui.showHud(true); audio.setMusic('calm'); if (!G.auto) input.lock();
  saveGame();
}
const pct = (v) => Math.round(v * 100) + '%';
const QUAL = ['low', 'medium', 'high', 'ultra'], QN = { low: '低', medium: '中', high: '高', ultra: '极致' };
function settingsMenu(back) {
  const num = (k, step, lo, hi) => (d) => { settings[k] = Math.round(Math.max(lo, Math.min(hi, settings[k] + d * step)) * 100) / 100; applySettings(); };
  const tog = (k) => () => { settings[k] = !settings[k]; applySettings(); };
  ui.open({ title: '设置', back, hint: '←/→ 调整 · Esc 返回', items: [
    { label: '画质（重启生效）', value: () => QN[settings.quality], adjust: (d) => { settings.quality = QUAL[(QUAL.indexOf(settings.quality) + d + 4) % 4]; applySettings(); } },
    { label: '视角灵敏度', value: () => settings.sens.toFixed(1), adjust: num('sens', 0.1, 0.2, 3) },
    { label: '反转 Y 轴', value: () => (settings.invertY ? '开' : '关'), act: tog('invertY') },
    { label: '主音量', value: () => pct(settings.master), adjust: num('master', 0.1, 0, 1) },
    { label: '音乐', value: () => pct(settings.music), adjust: num('music', 0.1, 0, 1) },
    { label: '音效', value: () => pct(settings.sfx), adjust: num('sfx', 0.1, 0, 1) },
    { label: '泛光', value: () => (settings.bloom ? '开' : '关'), act: tog('bloom') },
    { label: '镜头震动', value: () => pct(settings.shake), adjust: num('shake', 0.25, 0, 1.5) },
    { label: '显示帧率', value: () => (settings.fps ? '开' : '关'), act: tog('fps') },
    { label: '应用画质并重启', act: () => { saveGame(); location.reload(); } },
    { label: '返回', act: back }
  ] });
}
const KEYS = `<div class="keys"><span>移动</span><b>W A S D</b><b>左摇杆</b><span>视角</span><b>鼠标</b><b>右摇杆</b><span>轻棍（连击四段）</span><b>左键 / J</b><b>X / RB</b>
  <span>蓄力重棍（按住）</span><b>右键 / K</b><b>Y / RT</b><span>翻滚闪避</span><b>空格</b><b>A</b><span>疾跑</span><b>Shift</b><b>B（按住）</b>
  <span>定身术</span><b>Q</b><b>LB</b><span>饮葫芦</span><b>R</b><b>LT / 十字上</b><span>锁定目标</span><b>Tab / 中键</b><b>R3</b>
  <span>土地庙 / 交互</span><b>E</b><b>十字下</b><span>暂停</span><b>Esc</b><b>Start</b></div>
  <div class="info">完美闪避：在敌人出手瞬间翻滚，可获得大量棍势并触发子弹时间。<br>棍势满格后蓄力重棍，可造成巨额伤害并击破霸体。定身术可定住任何敌人数秒。</div>`;
function controlsMenu(back) { ui.open({ title: '操作说明', html: KEYS, back, items: [{ label: '返回', act: back }] }); }
function titleMenu() {
  G.mode = 'title'; ui.showHud(false); input.unlock(); audio.setMusic('calm');
  const save = store.get('save', null);
  ui.open({ title: '棍破山河', big: true, sub: 'STAFF LEGEND · 火焰山篇', hint: `GPU：${GPU}`, items: [
    { label: '继续征途', disabled: !save, act: () => newGame(save) },
    { label: '新的征途', act: () => newGame(null) },
    { label: '操作说明', act: () => controlsMenu(titleMenu) },
    { label: '设置', act: () => settingsMenu(titleMenu) },
    ...(window.desktop ? [{ label: '退出游戏', act: () => window.desktop.quit() }] : [])
  ] });
}
function pauseMenu() {
  G.mode = 'pause'; input.unlock(); audio.suspend(false);
  const resume = () => { ui.close(); G.mode = 'play'; if (!G.auto) input.lock(); };
  ui.open({ title: '暂停', back: resume, items: [
    { label: '继续', act: resume },
    { label: '操作说明', act: () => controlsMenu(pauseMenu) },
    { label: '设置', act: () => settingsMenu(pauseMenu) },
    { label: G.auto ? '关闭自动演示' : '开启自动演示', act: () => { G.auto = !G.auto; pauseMenu(); } },
    { label: '返回标题', act: () => { saveGame(); titleMenu(); } }
  ] });
}
function shrineMenu() {
  const s = G.sim, sh = SHRINES[s.menu];
  input.unlock();
  const leave = () => { s.closeMenu(); ui.close(); if (!G.auto) input.lock(); };
  ui.open({ title: sh.name, sub: '已休整 · 生命与葫芦恢复 · 妖怪重生', back: leave,
    html: `<div class="info">灵蕴：${s.save.spirit}　　升级花费：${s.upgradeCost()}</div>`, items: [
      ...UPGRADES.map((u) => ({ label: () => `${u.name} Lv.${s.save.lv[u.id]} · ${u.desc}`, value: () => (s.save.spirit >= s.upgradeCost() ? '可修习' : '灵蕴不足'),
        act: () => { if (s.buyUpgrade(u.id)) { handleEvents(); shrineMenu(); } else audio.play('ui'); } })),
      { label: '离开', act: leave }
    ] });
  spawnActors();
}
function victoryMenu() {
  const st = G.sim.stats, m = Math.floor(G.sim.time / 60), sec = Math.floor(G.sim.time % 60);
  input.unlock(); G.victoryShown = true;
  const best = G.sim.save.best; if (!best || G.sim.time < best) { G.sim.save.best = G.sim.time; saveGame(); }
  ui.open({ title: '火焰山 · 已平定', sub: '大圣归来', html: `<div class="stats"><span>用时</span><b>${m} 分 ${sec} 秒</b><span>击败妖怪</span><b>${st.kills}</b><span>倒下次数</span><b>${G.sim.save.deaths}</b>
    <span>完美闪避</span><b>${st.perfect}</b><span>虎王战用时</span><b>${Math.round(st.bossTime)} 秒</b></div>`, items: [
      { label: '再战一轮（保留修为）', act: () => { const sv = G.sim.save; sv.killed = []; sv.pickups = []; sv.shrine = 0; newGame(sv); } },
      { label: '返回标题', act: titleMenu }
    ] });
}

// —— main loop ——
const STEP = 1 / 60;
const dyn = { k: 1, ema: 16, t: 0 };
let last = performance.now(), acc = 0, time = 0, fpsT = 0, fpsN = 0;
function bossTarget(s) {
  if (s.phase === 'boss') return s.boss;
  return s.enemies.find((e) => e.def.boss && e.kind !== 'tiger' && e.state !== 'dead' && e.state !== 'idle' && Math.hypot(e.x - s.player.x, e.z - s.player.z) < 30);
}
function playFrame(dt) {
  const s = G.sim, p = s.player;
  if (input.pressed('pause') && !ui.cur) { pauseMenu(); return; }
  if (s.menu != null && !ui.cur && !G.auto) shrineMenu();
  if (ui.cur) { ui.nav(input); return; }
  if (G.auto && s.menu != null) { let i = 0; while (s.buyUpgrade(['str', 'vit', 'end'][i++ % 3])); handleEvents(); s.closeMenu(); }
  const scale = G.slow > 0 ? 0.35 : 1; G.slow -= dt;
  acc += dt * scale;
  let first = true;
  while (acc >= STEP) {
    acc -= STEP;
    let inp = G.auto ? G.bot.input(s, STEP) : input.simInput(G.cam.yaw);
    if (!first && !G.auto) inp = Object.assign({}, inp, { light: false, dodge: false, heal: false, spell: false, lock: false, interact: false });
    first = false;
    s.step(STEP, inp);
    handleEvents();
    if (s.menu != null) break;
  }
  if (p.state === 'move' || p.state === 'sprint') { G.stepT = (G.stepT || 0) + dt * (p.state === 'sprint' ? 3.2 : 2.3); if (G.stepT > 1) { G.stepT = 0; audio.play('step', 1); } }
  const area = AREAS.filter((a) => p.z < a[0]).pop();
  if (area && area[1] !== G.area) { G.area = area[1]; if (s.phase !== 'boss') ui.banner(area[1], area[2], 3); }
  if (s.phase === 'victory' && s.victoryT > 5 && !G.victoryShown) victoryMenu();
}
function frame(now) {
  requestAnimationFrame(frame);
  // Simulation follows the real clock (max 0.25 s per frame); visual smoothing uses a clamped step.
  const real = Math.min(0.25, Math.max(0, (now - last) / 1000)), dt = Math.min(0.05, real); last = now; time += dt;
  dyn.ema += (real * 1000 - dyn.ema) * 0.05; dyn.t += real;
  if (dyn.t > 2 && G.mode !== 'pause') {
    dyn.t = 0;
    const k = dyn.ema > 21 ? Math.max(0.5, dyn.k - 0.15) : dyn.ema < 13 ? Math.min(1, dyn.k + 0.1) : dyn.k;
    if (k !== dyn.k) { dyn.k = k; renderer.setPixelRatio(PR0 * k); composer.setPixelRatio(PR0 * k); }
  }
  fpsT += real; fpsN++; if (fpsT > 0.5) { G.fps = Math.round(fpsN / fpsT); fpsT = 0; fpsN = 0; if (settings.fps) ui.el.fps.textContent = `${G.fps} FPS · ${renderer.info.render.calls} draws · ${GPU}`; }
  renderer.info.reset();
  input.sample(dt);
  if (G.mode === 'gallery') { galleryFrame(dt); composer.render(); return; }
  if (G.mode === 'title' || !G.sim) {
    ui.nav(input);
    const a = Math.sin(time * 0.06); camera.position.set(a * 7, groundY(0, -112) + 16 + a * 2, -112); camera.lookAt(a * 2, groundY(0, -170) + 6, -170);
    world.update(dt, time, 0, groundY(0, -160), -160, camera.position);
    for (const f of world.fires) if (Math.random() < 0.5) fx.fire(f.x, f.y, f.z, f.s);
  } else {
    if (G.mode === 'pause') ui.nav(input); else playFrame(real);
    const s = G.sim, p = s.player, rdt = G.mode === 'play' && !ui.cur ? dt * (G.slow > 0 ? 0.35 : 1) : 0;
    syncActors(rdt, time); syncObjects(rdt, time);
    const lock = updateCamera(dt);
    world.update(dt, time, p.x, p.y, p.z, camera.position);
    const b = bossTarget(s); ui.boss(b ? b.def.name : null, b ? b.hp : 0, b ? b.maxHp : 1);
    ui.hud({ hp: p.hp, maxHp: s.maxHp, st: p.st, maxSt: s.maxSt, mana: p.mana, maxMana: s.maxMana, focus: p.focus, gourd: p.gourd, maxGourd: s.save.gourdMax }, p.spellCd, s.save.spirit);
    const dr = s.save.drop; if (dr && G.mode === 'play' && Math.random() < 0.35) fx.gold(dr.x, groundY(dr.x, dr.z) + 0.5 + Math.random(), dr.z, 3);
    if (lock) { const a = G.actors.get(lock.id); const h = lock.kind === 'tiger' ? 1.8 : 1.3 * (a ? a.rig.s : 1); const sc = toScreen(lock.x, lock.y + h, lock.z); ui.lockAt(sc.x, sc.y, sc.on); } else ui.lockAt(0, 0, false);
    const near = s.nearShrine && s.nearShrine();
    ui.prompt(G.mode === 'play' && !ui.cur ? (near && s.phase !== 'boss' && p.state !== 'dead' ? '[E] 土地庙 · 休整与修习' : (!input.locked && !G.auto && input.lastDevice === 'kbm' ? '点击画面以操控视角' : null)) : null);
    fx.update(rdt); rings.update(rdt);
  }
  if (G.mode === 'title') fx.update(dt);
  ui.update(dt); audio.update();
  composer.render();
  G.frames++;
}

// —— OpenGame / automation hook ——
window.__omGame = {
  tuning: { PLAYER, ENEMIES },
  getState() { return Object.assign({ mode: G.mode, menu: ui.cur ? ui.cur.title : null, auto: G.auto, gpu: GPU, software, quality: settings.quality }, G.sim ? G.sim.summary() : {}); },
  getStats() { const r = renderer.info.render; return { fps: G.fps, frames: G.frames, drawCalls: r.calls, triangles: r.triangles, geometries: renderer.info.memory.geometries, textures: renderer.info.memory.textures, gpu: GPU, software, errors: G.errors.slice(-10), ...(G.sim ? G.sim.stats : {}) }; },
  sendAction(a = {}) {
    switch (a.type) {
      case 'start': newGame(a.fresh === false ? store.get('save', null) : null); break;
      case 'autoplay': G.auto = a.on !== false; if (!G.sim) newGame(null); if (G.bot) G.bot = new Bot(a.skill || 1, mulberry(a.seed || 7)); break;
      case 'killBoss': if (G.sim) { const e = G.sim.enemies.find((x) => x.kind === (a.kind || 'tiger') && x.state !== 'dead'); if (e) G.sim.killEnemy(e); } break;
      case 'teleport': if (G.sim) { const p = G.sim.player; p.x = a.x; p.z = a.z; G.cam.tgt.set(p.x, groundY(p.x, p.z) + 1.5, p.z); } break;
      case 'pause': if (G.mode === 'play') pauseMenu(); break;
      case 'resume': if (ui.cur && ui.cur.back) ui.cur.back(); break;
      case 'title': titleMenu(); break;
      case 'step': if (G.sim) for (let i = 0; i < (a.n || 1); i++) { G.sim.step(STEP, Object.assign({}, EMPTY_INPUT, { camYaw: G.cam.yaw }, a.input || {})); handleEvents(); } break;
      default: return { ok: false, error: 'unknown action' };
    }
    return { ok: true, state: this.getState() };
  },
  runSelfTests() {
    const checks = [];
    const add = (name, ok, info) => checks.push({ name, ok: !!ok, passed: !!ok, info });
    add('webgl', !!gl, GPU);
    add('scene-populated', scene.children.length > 20, scene.children.length);
    const t = new Sim({ seed: 3 }), bot = new Bot(1, mulberry(3));
    for (let i = 0; i < 60 * 90; i++) { t.step(STEP, bot.input(t, STEP)); if (t.menu != null) t.closeMenu(); }
    add('sim-bot-progress', t.stats.kills > 0 && t.player.z < -20, { kills: t.stats.kills, z: Math.round(t.player.z) });
    add('no-nan', [t.player, ...t.enemies].every((e) => Number.isFinite(e.x) && Number.isFinite(e.z) && Number.isFinite(e.y)));
    add('player-rig', !!(G.player || makeCharacter('player')).j.handR);
    add('no-errors', G.errors.length === 0, G.errors.slice(-3));
    const passed = checks.every((c) => c.passed);
    return { ok: passed, passed, checks };
  }
};

// Character gallery for visual QA: ?gallery=1[&anim=attack]
function startGallery() {
  G.mode = 'gallery'; ui.showHud(false);
  const kinds = ['archer', 'wolf', 'player', 'chief', 'brute', 'tiger'];
  G.gallery = kinds.map((k, i) => { const r = makeCharacter(k); const x = (i - 2.5) * 2.4 + (k === 'tiger' ? 1.8 : 0), z = -30; r.root.position.set(x, groundY(x, z), z); r.root.rotation.y = 0.35; r.root.traverse((m) => { if (m.isMesh) m.castShadow = true; }); scene.add(r.root); return { k, r }; });
  camera.position.set(0.5, groundY(0, -30) + 1.9, -22.5); camera.lookAt(0.5, groundY(0, -30) + 1.0, -30);
}
function galleryFrame(dt) {
  time += dt;
  const anim = params.get('anim') || 'idle';
  for (const { k, r } of G.gallery) {
    const fake = { state: anim === 'idle' ? 'idle' : anim === 'run' ? 'move' : 'attack', t: (time % 1.6), speed: 5, atk: null, vx: 3, vz: 0, id: 1, def: {}, aw: 0.5, staggerDur: 1 };
    if (k === 'player') { if (anim === 'attack') fake.atk = { anim: 'light1', windup: 0.25, active: 0.15, recover: 0.6 }; applyPose(r, playerPose(fake, time, PLAYER.dodge), dt); }
    else { if (anim === 'run') fake.state = 'chase'; if (anim === 'attack') { fake.state = 'atk'; fake.atk = { anim: k === 'tiger' ? 'claw' : k === 'archer' ? 'shoot' : 'slash', active: 0.2, recover: 0.6 }; } applyPose(r, k === 'tiger' ? tigerPose(fake, time) : enemyPose(fake, time), dt); }
  }
  world.update(dt, time, 0, groundY(0, -30), -30, camera.position);
}

applySettings();
if (params.has('gallery')) startGallery(); else if (params.has('autoplay') || params.has('autostart')) newGame(null); else titleMenu();
requestAnimationFrame(frame);

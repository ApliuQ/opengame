// Night siege set: fogged wasteland, moonlight, brick compound with barricade planks, warehouse door, props, perk machines, chalk wall-buys, the mystery box and flickering lamps.
import * as THREE from 'three';
import { WINDOWS, BUYS, PERKS, WEAPONS, SILL, LINTEL, WALL_H, PLANKS } from '../sim/data.js';
import { TEX, stars } from './textures.js';

const KIND = { wall: 0x6e4a3a, sill: 0x6e4a3a, lintel: 0x6e4a3a, door: 0x4a5866, car: 0x6a2a22, crate: 0x8a6a3a, generator: 0x4a5a3a, barrels: 0x8a3a24, sandbags: 0x8a7a58, shelf: 0x50545c, perk: 0x30303a, box: 0x5a3a20 };
export function buildWorld(scene, quality, boxes) {
  scene.background = new THREE.Color(0x070b16); scene.fog = new THREE.FogExp2(0x101626, 0.028);
  const sky = new THREE.Mesh(new THREE.SphereGeometry(320, 32, 16), new THREE.MeshBasicMaterial({ map: TEX.sky(), side: THREE.BackSide, fog: false, depthWrite: false })); scene.add(sky, stars());
  scene.add(new THREE.HemisphereLight(0x6a7cb0, 0x1c1814, 0.9));
  const moon = new THREE.DirectionalLight(0x9fb4ff, 0.75); moon.position.set(-30, 40, -20); moon.target.position.set(6, 0, 0); scene.add(moon, moon.target);
  if (quality !== 'low') { moon.castShadow = true; moon.shadow.mapSize.set(2048, 2048); const sc = moon.shadow.camera; sc.left = -26; sc.right = 26; sc.top = 26; sc.bottom = -26; sc.near = 5; sc.far = 120; moon.shadow.bias = -0.0008; }
  const orb = new THREE.Mesh(new THREE.SphereGeometry(6, 24, 16), new THREE.MeshBasicMaterial({ color: 0xdfe6ff, fog: false, toneMapped: false })); orb.position.set(-120, 90, -160); scene.add(orb);
  const dirt = TEX.dirt(); dirt.repeat.set(60, 60); const ground = new THREE.Mesh(new THREE.PlaneGeometry(260, 260), new THREE.MeshStandardMaterial({ map: dirt, color: 0x9a9080, roughness: 1 })); ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
  const floor = (x0, z0, x1, z1, col) => { const t = TEX.concrete(); t.repeat.set((x1 - x0) / 3, (z1 - z0) / 3); const m = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, z1 - z0), new THREE.MeshStandardMaterial({ map: t, color: col, roughness: 0.95 })); m.rotation.x = -Math.PI / 2; m.position.set((x0 + x1) / 2, 0.01, (z0 + z1) / 2); m.receiveShadow = true; scene.add(m); };
  floor(-10, -10, 10, 10, 0xb0aca4); floor(10, -7, 24, 7, 0x8a8278);
  const mats = {}, texOf = { wall: TEX.brick, sill: TEX.brick, lintel: TEX.brick, crate: TEX.wood, door: () => TEX.metal('#56626e'), car: () => TEX.metal('#7a2a22'), generator: () => TEX.metal('#4a5a3a'), barrels: () => TEX.metal('#8a3a24'), shelf: () => TEX.metal('#50545c') }, base = {};
  const mat = (k, b) => { if (!texOf[k] || !b) return mats[k] || (mats[k] = new THREE.MeshStandardMaterial({ color: KIND[k] ?? 0x666666, roughness: 0.9 })); const t = (base[k] || (base[k] = texOf[k]())).clone(); t.needsUpdate = true; const L = Math.max(b.x1 - b.x0, b.z1 - b.z0), H = b.y1 - b.y0, brick = texOf[k] === TEX.brick; t.repeat.set(brick ? L / 2.4 : Math.max(1, L / 1.5), brick ? H / 2.4 : Math.max(1, H / 1.5)); if (brick) t.offset.y = b.y0 / 2.4; return new THREE.MeshStandardMaterial({ map: t, color: 0xffffff, roughness: k === 'car' || k === 'door' ? 0.55 : 0.92, metalness: k === 'car' || k === 'door' || k === 'shelf' ? 0.3 : 0 }); };
  let door = null;
  for (const b of boxes) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(b.x1 - b.x0, b.y1 - b.y0, b.z1 - b.z0), mat(b.kind, b)); m.position.set((b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, (b.z0 + b.z1) / 2); m.castShadow = true; m.receiveShadow = true; scene.add(m);
    if (b.door) door = m;
  }
  // Barricade planks: six boards per window, nailed at slight angles.
  const plankGeo = new THREE.BoxGeometry(2.2, 0.16, 0.06), plankMat = new THREE.MeshStandardMaterial({ map: TEX.wood(), roughness: 0.9 });
  const planks = WINDOWS.map((w) => {
    const g = new THREE.Group(); g.position.set(w.x + w.n[0] * 0.34, 0, w.z + w.n[1] * 0.34); g.rotation.y = Math.atan2(w.n[0], w.n[1]); scene.add(g);
    return Array.from({ length: PLANKS }, (_, i) => { const p = new THREE.Mesh(plankGeo, plankMat); p.position.set(0, SILL + 0.1 + i * ((LINTEL - SILL - 0.2) / (PLANKS - 1)), (i % 2) * 0.03); p.rotation.z = ((i * 37) % 7 - 3) * 0.06; p.castShadow = true; g.add(p); return p; });
  });
  // Chalk wall-buys, glowing perk machines and the mystery box.
  const glow = [];
  for (const b of BUYS) {
    if (b.kind === 'weapon') { const m = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.7), new THREE.MeshBasicMaterial({ map: TEX.chalk(WEAPONS[b.w].name, b.cost), transparent: true, opacity: 0.9, color: 0xc8c0a8 })); m.position.set(b.x - b.face[0] * 0.16, 1.55, b.z - b.face[1] * 0.17); m.rotation.y = Math.atan2(b.face[0], b.face[1]); scene.add(m); }
    if (b.kind === 'perk') { const col = PERKS[b.perk].color, m = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.35, 0.9), new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 1.2 })); m.position.set(b.x - b.face[0] * 0.9, 1.65, b.z - b.face[1] * 0.9); scene.add(m); glow.push(m); const lb = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.2), new THREE.MeshBasicMaterial({ map: TEX.label(PERKS[b.perk].name, '#' + col.toString(16).padStart(6, '0')) })); lb.position.set(b.x - b.face[0] * 0.44, 1.2, b.z - b.face[1] * 0.44); lb.rotation.y = Math.atan2(b.face[0], b.face[1]); scene.add(lb); }
    if (b.kind === 'box') { const m = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.06, 0.6), new THREE.MeshStandardMaterial({ color: 0x40e0ff, emissive: 0x40e0ff, emissiveIntensity: 0.6 })); m.position.set(20, 0.95, 6.2); scene.add(m); glow.push(m); }
  }
  const boxLid = glow[glow.length - 1];
  // Lamps and fire barrels (flickering point lights).
  const lights = [];
  const lamp = (x, z, col, I, h) => { const l = new THREE.PointLight(col, I, 16, 1.6); l.position.set(x, h, z); scene.add(l); lights.push({ l, I, seed: x * 3.1 + z }); return l; };
  for (const [x, z] of [[-8, -8], [8, 8], [17, 0]]) { const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 3.6), mat('shelf')); pole.position.set(x, 1.8, z); scene.add(pole); const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.14), new THREE.MeshBasicMaterial({ color: 0xffd090, toneMapped: false })); bulb.position.set(x, 3.6, z); scene.add(bulb); lamp(x, z, 0xffb070, 14, 3.5); }
  for (const [x, z] of [[-3, 6.5], [6, -2.5]]) { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.8, 10), mat('barrels')); b.position.set(x, 0.4, z); scene.add(b); const f = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.6, 8), new THREE.MeshBasicMaterial({ color: 0xff8a30, toneMapped: false })); f.position.set(x, 1.05, z); scene.add(f); lights.push({ l: lamp(x, z, 0xff7a2a, 10, 1.4), I: 10, seed: x * 7 + z, fire: f }); }
  // Wasteland dressing outside the walls.
  const deco = new THREE.MeshStandardMaterial({ color: 0x1e1c1a, roughness: 1 }), rnd = (() => { let s = 7; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })();
  for (let i = 0; i < (quality === 'low' ? 30 : 70); i++) {
    const a = rnd() * Math.PI * 2, r = 30 + rnd() * 70, x = 7 + Math.cos(a) * r, z = Math.sin(a) * r, k = rnd();
    const m = k < 0.6 ? new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.25, 4 + rnd() * 4, 5), deco) : new THREE.Mesh(new THREE.BoxGeometry(4 + rnd() * 8, 3 + rnd() * 9, 4 + rnd() * 8), deco);
    m.position.set(x, k < 0.6 ? 2.5 : 2, z); m.rotation.y = rnd() * 3; m.rotation.z = k < 0.6 ? (rnd() - 0.5) * 0.3 : 0; scene.add(m);
  }
  let doorY = 0;
  return {
    update(dt, t, sim) {
      for (const L of lights) { const f = 0.75 + 0.25 * Math.sin(t * 13 + L.seed) * Math.sin(t * 7.3 + L.seed * 2) + (Math.sin(t * 0.7 + L.seed) > 0.97 ? -0.6 : 0); L.l.intensity = L.I * f; if (L.fire) L.fire.scale.y = 0.8 + 0.4 * Math.abs(Math.sin(t * 9 + L.seed)); }
      if (!sim) return;
      sim.windows.forEach((w, i) => planks[i].forEach((p, k) => { p.visible = k < w.planks; }));
      if (door) { const tgt = sim.doorOpen ? WALL_H - 0.05 : 0; doorY += (tgt - doorY) * Math.min(1, dt * 3); door.position.y = WALL_H / 2 + doorY; door.scale.y = Math.max(0.02, 1 - doorY / WALL_H); }
      if (boxLid) boxLid.material.emissiveIntensity = sim.box.state === 'spin' ? 2 + Math.sin(t * 30) : sim.box.state === 'offer' ? 2.2 : 0.6 + 0.3 * Math.sin(t * 2);
      for (const g of glow) if (g !== boxLid) g.material.emissiveIntensity = 1 + 0.2 * Math.sin(t * 3 + g.position.x);
    }
  };
}

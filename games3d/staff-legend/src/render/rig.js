// 程序化角色：用基础几何体拼装骨架，并用关键帧姿势函数驱动动画（无需外部模型）。
import * as THREE from 'three';

const geoCache = new Map();
function capsule(r, len) {
  const k = r.toFixed(3) + ':' + len.toFixed(3);
  if (!geoCache.has(k)) { const g = new THREE.CapsuleGeometry(r, len, 4, 10); g.translate(0, -len / 2 - r * 0.2, 0); geoCache.set(k, g); }
  return geoCache.get(k);
}
const sphereGeo = new THREE.SphereGeometry(1, 16, 12);
const coneGeo = new THREE.ConeGeometry(1, 1, 10);
const boxGeo = new THREE.BoxGeometry(1, 1, 1);
const cylGeo = new THREE.CylinderGeometry(1, 1, 1, 12);

function furTexture(base, dark, stripes = false) {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = base; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2600; i++) {
    g.strokeStyle = `rgba(${Math.random() < 0.5 ? '0,0,0' : '255,255,255'},${Math.random() * 0.08})`;
    const x = Math.random() * 256, y = Math.random() * 256;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + (Math.random() - 0.5) * 3, y + 4 + Math.random() * 6); g.stroke();
  }
  if (stripes) {
    g.fillStyle = dark;
    for (let i = 0; i < 9; i++) {
      const y = i * 29 + Math.random() * 8;
      g.beginPath(); g.moveTo(0, y);
      for (let x = 0; x <= 256; x += 16) g.lineTo(x, y + Math.sin(x * 0.05 + i) * 6 + (x % 32 ? 7 : -2));
      for (let x = 256; x >= 0; x -= 16) g.lineTo(x, y + 10 + Math.sin(x * 0.07 + i) * 4);
      g.fill();
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const texCache = {};
export function mat(color, o = {}) {
  const m = new THREE.MeshStandardMaterial(Object.assign({ color, roughness: 0.75, metalness: 0 }, o));
  return m;
}
export function furMat(key, base, dark, stripes) {
  if (!texCache[key]) texCache[key] = furTexture(base, dark, stripes);
  return new THREE.MeshStandardMaterial({ map: texCache[key], roughness: 0.92, color: 0xffffff });
}

function part(geo, m, sx, sy, sz, x = 0, y = 0, z = 0) {
  const mesh = new THREE.Mesh(geo, m);
  mesh.scale.set(sx, sy, sz); mesh.position.set(x, y, z);
  mesh.castShadow = true; mesh.receiveShadow = true;
  return mesh;
}
function joint(parent, name, x, y, z, rig) {
  const g = new THREE.Group(); g.position.set(x, y, z); g.name = name; parent.add(g); rig.j[name] = g; rig.rest[name] = g.position.clone();
  return g;
}

// —— 人形骨架 ——
export function buildHumanoid(o) {
  const s = o.scale || 1;
  const rig = { root: new THREE.Group(), j: {}, rest: {}, mats: o.mats || {}, kind: 'humanoid', s };
  const M = o.mats;
  const body = new THREE.Group(); rig.root.add(body); rig.body = body;
  const hips = joint(body, 'hips', 0, 0.95 * s, 0, rig);
  hips.add(part(sphereGeo, M.cloth, 0.2 * s, 0.14 * s, 0.15 * s));
  const spine = joint(hips, 'spine', 0, 0.08 * s, 0, rig);
  spine.add(part(capsule(0.17 * s, 0.18 * s), M.fur, 1, -1, 0.9, 0, 0, 0));
  const chest = joint(spine, 'chest', 0, 0.3 * s, 0, rig);
  chest.add(part(sphereGeo, M.fur, 0.27 * s * (o.bulk || 1), 0.24 * s, 0.19 * s * (o.bulk || 1), 0, 0.04 * s, 0));
  if (M.armor) {
    chest.add(part(boxGeo, M.armor, 0.5 * s * (o.bulk || 1), 0.26 * s, 0.34 * s, 0, 0.02 * s, 0.01));
    chest.add(part(sphereGeo, M.armor, 0.13 * s, 0.09 * s, 0.13 * s, 0.27 * s * (o.bulk || 1), 0.15 * s, 0));
    chest.add(part(sphereGeo, M.armor, 0.13 * s, 0.09 * s, 0.13 * s, -0.27 * s * (o.bulk || 1), 0.15 * s, 0));
  }
  const neck = joint(chest, 'neck', 0, 0.22 * s, 0.02 * s, rig);
  const head = joint(neck, 'head', 0, 0.12 * s, 0, rig);
  o.head(head, s, M);
  for (const side of [1, -1]) {
    const L = side > 0 ? 'L' : 'R';
    const sh = joint(chest, 'sh' + L, 0.3 * s * side * (o.bulk || 1), 0.12 * s, 0, rig);
    sh.add(part(capsule(0.075 * s * (o.limb || 1), 0.26 * s), M.fur, 1, 1, 1));
    const el = joint(sh, 'el' + L, 0, -0.36 * s, 0, rig);
    el.add(part(capsule(0.065 * s * (o.limb || 1), 0.24 * s), M.fur, 1, 1, 1));
    if (M.bracer) el.add(part(cylGeo, M.bracer, 0.075 * s, 0.14 * s, 0.075 * s, 0, -0.17 * s, 0));
    const hand = joint(el, 'hand' + L, 0, -0.33 * s, 0, rig);
    hand.add(part(sphereGeo, M.skin, 0.06 * s, 0.07 * s, 0.05 * s));
    const th = joint(hips, 'th' + L, 0.12 * s * side, -0.04 * s, 0, rig);
    th.add(part(capsule(0.095 * s * (o.limb || 1), 0.32 * s), M.pants || M.fur, 1, 1, 1));
    const kn = joint(th, 'kn' + L, 0, -0.44 * s, 0, rig);
    kn.add(part(capsule(0.08 * s * (o.limb || 1), 0.3 * s), M.pants || M.fur, 1, 1, 1));
    if (M.wrap) kn.add(part(cylGeo, M.wrap, 0.085 * s, 0.16 * s, 0.085 * s, 0, -0.3 * s, 0));
    const ft = joint(kn, 'ft' + L, 0, -0.42 * s, 0, rig);
    ft.add(part(sphereGeo, M.skin, 0.07 * s, 0.05 * s, 0.13 * s, 0, -0.02 * s, 0.05 * s));
  }
  if (o.tail) {
    let par = hips;
    for (let i = 0; i < 6; i++) {
      const tj = joint(par, 'tail' + i, 0, i === 0 ? -0.02 * s : -0.16 * s, i === 0 ? -0.14 * s : 0, rig);
      tj.add(part(capsule(0.035 * s * (1 - i * 0.1), 0.12 * s), M.fur, 1, 1, 1));
      par = tj;
    }
  }
  if (M.cape) {
    const cape = new THREE.Mesh(new THREE.PlaneGeometry(0.62 * s, 0.9 * s, 4, 6), M.cape);
    cape.geometry.translate(0, -0.45 * s, 0);
    cape.position.set(0, 0.2 * s, -0.2 * s); cape.castShadow = true;
    chest.add(cape); rig.cape = cape;
  }
  if (o.weapon) o.weapon(rig, s);
  rig.root.traverse((m) => { if (m.isMesh) m.userData.rig = rig; });
  return rig;
}

// —— 头部 ——
export const HEADS = {
  monkey(h, s, M) {
    h.add(part(sphereGeo, M.fur, 0.17 * s, 0.18 * s, 0.17 * s, 0, 0.12 * s, 0));
    h.add(part(sphereGeo, M.skin, 0.12 * s, 0.11 * s, 0.08 * s, 0, 0.09 * s, 0.11 * s));
    h.add(part(sphereGeo, M.skin, 0.075 * s, 0.05 * s, 0.06 * s, 0, 0.04 * s, 0.17 * s));
    for (const x of [-1, 1]) {
      h.add(part(sphereGeo, M.eye, 0.026 * s, 0.022 * s, 0.02 * s, x * 0.05 * s, 0.13 * s, 0.18 * s));
      h.add(part(sphereGeo, M.skin, 0.05 * s, 0.06 * s, 0.025 * s, x * 0.17 * s, 0.12 * s, 0));
    }
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.17 * s, 0.018 * s, 8, 28), M.gold);
    ring.rotation.x = Math.PI / 2; ring.position.y = 0.2 * s; ring.scale.set(1.04, 1.04, 1); ring.castShadow = true; h.add(ring);
    const gem = part(sphereGeo, M.gold, 0.03 * s, 0.035 * s, 0.02 * s, 0, 0.21 * s, 0.175 * s); h.add(gem);
  },
  wolf(h, s, M) {
    h.add(part(sphereGeo, M.fur, 0.16 * s, 0.15 * s, 0.17 * s, 0, 0.1 * s, 0));
    const snout = part(coneGeo, M.fur, 0.09 * s, 0.26 * s, 0.08 * s, 0, 0.06 * s, 0.24 * s); snout.rotation.x = Math.PI / 2; h.add(snout);
    h.add(part(sphereGeo, M.dark, 0.03 * s, 0.025 * s, 0.03 * s, 0, 0.07 * s, 0.37 * s));
    for (const x of [-1, 1]) {
      const ear = part(coneGeo, M.fur, 0.05 * s, 0.14 * s, 0.03 * s, x * 0.09 * s, 0.25 * s, -0.02 * s); ear.rotation.z = -x * 0.25; h.add(ear);
      h.add(part(sphereGeo, M.eye, 0.022 * s, 0.016 * s, 0.015 * s, x * 0.065 * s, 0.13 * s, 0.14 * s));
    }
  },
  rat(h, s, M) {
    h.add(part(sphereGeo, M.fur, 0.13 * s, 0.12 * s, 0.15 * s, 0, 0.09 * s, 0));
    const snout = part(coneGeo, M.fur, 0.07 * s, 0.2 * s, 0.06 * s, 0, 0.06 * s, 0.2 * s); snout.rotation.x = Math.PI / 2; h.add(snout);
    h.add(part(sphereGeo, M.skin, 0.022 * s, 0.022 * s, 0.022 * s, 0, 0.06 * s, 0.3 * s));
    for (const x of [-1, 1]) {
      h.add(part(sphereGeo, M.skin, 0.08 * s, 0.08 * s, 0.02 * s, x * 0.11 * s, 0.2 * s, -0.02 * s));
      h.add(part(sphereGeo, M.eye, 0.02 * s, 0.02 * s, 0.015 * s, x * 0.055 * s, 0.12 * s, 0.12 * s));
    }
  },
  bear(h, s, M) {
    h.add(part(sphereGeo, M.fur, 0.2 * s, 0.19 * s, 0.19 * s, 0, 0.11 * s, 0));
    h.add(part(sphereGeo, M.skin, 0.1 * s, 0.08 * s, 0.1 * s, 0, 0.06 * s, 0.17 * s));
    h.add(part(sphereGeo, M.dark, 0.035 * s, 0.025 * s, 0.03 * s, 0, 0.09 * s, 0.26 * s));
    for (const x of [-1, 1]) {
      h.add(part(sphereGeo, M.fur, 0.06 * s, 0.06 * s, 0.04 * s, x * 0.15 * s, 0.27 * s, -0.02 * s));
      h.add(part(sphereGeo, M.eye, 0.022 * s, 0.018 * s, 0.015 * s, x * 0.08 * s, 0.15 * s, 0.16 * s));
    }
  }
};

// —— 兵器 ——
function marker(parent, name, rig, x, y, z) { const m = new THREE.Object3D(); m.position.set(x, y, z); parent.add(m); rig[name] = m; }
export const WEAPONS = {
  staff(rig, s) {
    const w = new THREE.Group(); rig.j.handR.add(w); rig.weapon = w;
    const L = 2.3 * s;
    w.add(part(cylGeo, rig.mats.staff, 0.032 * s, L, 0.032 * s));
    for (const y of [L / 2 - 0.12 * s, -L / 2 + 0.12 * s]) w.add(part(cylGeo, rig.mats.gold, 0.042 * s, 0.24 * s, 0.042 * s, 0, y, 0));
    w.rotation.x = Math.PI / 2;
    marker(w, 'tip', rig, 0, L / 2, 0); marker(w, 'tail', rig, 0, -L / 2, 0); marker(w, 'mid', rig, 0, L * 0.2, 0);
  },
  saber(rig, s, big) {
    const w = new THREE.Group(); rig.j.handR.add(w); rig.weapon = w;
    const L = (big ? 1.5 : 0.95) * s;
    w.add(part(cylGeo, rig.mats.dark, 0.022 * s, 0.22 * s, 0.022 * s, 0, 0.05 * s, 0));
    const blade = part(boxGeo, rig.mats.steel, 0.012 * s, L, (big ? 0.13 : 0.08) * s, 0, L / 2 + 0.15 * s, 0.02 * s);
    w.add(blade);
    w.rotation.x = Math.PI / 2.2;
    marker(w, 'tip', rig, 0, L + 0.15 * s, 0); marker(w, 'tail', rig, 0, 0.2 * s, 0); marker(w, 'mid', rig, 0, L * 0.6, 0);
  },
  bow(rig, s) {
    const w = new THREE.Group(); rig.j.handL.add(w); rig.weapon = w;
    const arc = new THREE.Mesh(new THREE.TorusGeometry(0.45 * s, 0.018 * s, 6, 20, Math.PI * 0.9), rig.mats.dark);
    arc.rotation.z = Math.PI / 2 + Math.PI * 0.05; arc.castShadow = true; w.add(arc);
    w.rotation.x = Math.PI / 2;
    marker(w, 'tip', rig, 0, 0.45 * s, 0); marker(w, 'tail', rig, 0, -0.45 * s, 0); marker(w, 'mid', rig, 0, 0, 0);
  },
  club(rig, s) {
    const w = new THREE.Group(); rig.j.handR.add(w); rig.weapon = w;
    const L = 1.5 * s;
    const g = new THREE.CylinderGeometry(0.11 * s, 0.04 * s, L, 10); g.translate(0, L / 2, 0);
    const m = new THREE.Mesh(g, rig.mats.wood); m.castShadow = true; w.add(m);
    for (let i = 0; i < 8; i++) {
      const sp = part(coneGeo, rig.mats.steel, 0.03 * s, 0.1 * s, 0.03 * s, Math.cos(i) * 0.1 * s, L * (0.55 + (i % 4) * 0.12), Math.sin(i) * 0.1 * s);
      sp.rotation.z = Math.cos(i) * -1.4; sp.rotation.x = Math.sin(i) * 1.4; w.add(sp);
    }
    w.rotation.x = Math.PI / 2.4;
    marker(w, 'tip', rig, 0, L, 0); marker(w, 'tail', rig, 0, 0.2 * s, 0); marker(w, 'mid', rig, 0, L * 0.7, 0);
  }
};

// —— 四足：赤焰虎王 ——
export function buildTiger(s, M) {
  const rig = { root: new THREE.Group(), j: {}, rest: {}, kind: 'tiger', s, mats: M };
  const body = new THREE.Group(); rig.root.add(body); rig.body = body;
  const torso = joint(body, 'torso', 0, 1.05 * s, 0, rig);
  const tm = part(capsule(0.42 * s, 0.9 * s), M.fur, 1, 1, 1.05, 0, 0, 0); tm.geometry = tm.geometry.clone(); tm.geometry.translate(0, 0.65 * s, 0); tm.rotation.x = Math.PI / 2; tm.position.z = -0.62 * s; torso.add(tm);
  torso.add(part(sphereGeo, M.belly, 0.36 * s, 0.3 * s, 0.6 * s, 0, -0.14 * s, 0));
  const chest = joint(torso, 'chest', 0, 0.06 * s, 0.62 * s, rig);
  chest.add(part(sphereGeo, M.fur, 0.48 * s, 0.5 * s, 0.5 * s));
  const neck = joint(chest, 'neck', 0, 0.22 * s, 0.38 * s, rig);
  neck.add(part(sphereGeo, M.mane, 0.42 * s, 0.42 * s, 0.34 * s));
  const head = joint(neck, 'head', 0, 0.08 * s, 0.25 * s, rig);
  head.add(part(sphereGeo, M.fur, 0.32 * s, 0.28 * s, 0.3 * s, 0, 0, 0.05 * s));
  head.add(part(sphereGeo, M.belly, 0.2 * s, 0.13 * s, 0.18 * s, 0, -0.06 * s, 0.26 * s));
  head.add(part(sphereGeo, M.dark, 0.06 * s, 0.04 * s, 0.04 * s, 0, 0.02 * s, 0.42 * s));
  for (const x of [-1, 1]) {
    head.add(part(sphereGeo, M.eye, 0.05 * s, 0.035 * s, 0.03 * s, x * 0.13 * s, 0.09 * s, 0.28 * s));
    head.add(part(sphereGeo, M.fur, 0.08 * s, 0.09 * s, 0.04 * s, x * 0.2 * s, 0.25 * s, -0.04 * s));
  }
  const jaw = joint(head, 'jaw', 0, -0.12 * s, 0.1 * s, rig);
  jaw.add(part(sphereGeo, M.belly, 0.17 * s, 0.07 * s, 0.2 * s, 0, -0.02 * s, 0.14 * s));
  for (const x of [-1, 1]) { const f = part(coneGeo, M.bone, 0.025 * s, 0.1 * s, 0.025 * s, x * 0.09 * s, -0.1 * s, 0.34 * s); f.rotation.x = Math.PI; head.add(f); }
  const hipJ = joint(torso, 'hip', 0, 0.02 * s, -0.68 * s, rig);
  hipJ.add(part(sphereGeo, M.fur, 0.4 * s, 0.4 * s, 0.42 * s));
  const leg = (par, n, x, y, z, front) => {
    const a = joint(par, n + 'a', x, y, z, rig);
    a.add(part(capsule(0.16 * s, 0.42 * s), M.fur, 1, 1, 1));
    const b = joint(a, n + 'b', 0, -0.58 * s, front ? 0 : -0.04 * s, rig);
    b.add(part(capsule(0.11 * s, 0.4 * s), M.fur, 1, 1, 1));
    const c = joint(b, n + 'c', 0, -0.52 * s, 0, rig);
    c.add(part(sphereGeo, M.fur, 0.15 * s, 0.08 * s, 0.2 * s, 0, 0, 0.06 * s));
    for (let i = -1; i <= 1; i++) { const cl = part(coneGeo, M.bone, 0.02 * s, 0.09 * s, 0.02 * s, i * 0.06 * s, -0.02 * s, 0.25 * s); cl.rotation.x = Math.PI / 2; c.add(cl); }
  };
  leg(chest, 'fL', 0.28 * s, -0.12 * s, 0.05 * s, true); leg(chest, 'fR', -0.28 * s, -0.12 * s, 0.05 * s, true);
  leg(hipJ, 'bL', 0.27 * s, -0.08 * s, 0, false); leg(hipJ, 'bR', -0.27 * s, -0.08 * s, 0, false);
  let par = hipJ;
  for (let i = 0; i < 8; i++) {
    const tj = joint(par, 'tail' + i, 0, i === 0 ? 0.15 * s : 0, i === 0 ? -0.35 * s : -0.2 * s, rig);
    const seg = part(capsule(0.07 * s * (1 - i * 0.07), 0.14 * s), i === 7 ? M.dark : M.fur, 1, 1, 1); seg.rotation.x = -Math.PI / 2; tj.add(seg);
    par = tj;
  }
  rig.tailTip = par;
  marker(rig.j.fRc, 'tip', rig, 0, 0, 0.25 * s); marker(rig.j.fRb, 'tail', rig, 0, 0, 0); marker(rig.j.fRb, 'mid', rig, 0, -0.3 * s, 0);
  rig.root.traverse((m) => { if (m.isMesh) m.userData.rig = rig; });
  return rig;
}

// —— 角色工厂 ——
export function makeCharacter(kind) {
  const eye = (c) => new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 2.2, roughness: 0.3 });
  const gold = mat(0xd9a43a, { metalness: 0.85, roughness: 0.3, emissive: 0x3a2400, emissiveIntensity: 0.4 });
  const steel = mat(0xb9c2cc, { metalness: 0.9, roughness: 0.25 });
  if (kind === 'player') {
    const M = { fur: furMat('mk', '#a8743f', '#5a3a1e'), skin: mat(0xe0b48c), eye: eye(0xffc23a), gold, cloth: mat(0x6b1f1a, { roughness: 0.9 }),
      armor: mat(0x3a2a22, { roughness: 0.6, metalness: 0.3 }), bracer: gold, pants: mat(0x2f2a26, { roughness: 0.95 }), wrap: mat(0xcfc3a6),
      staff: mat(0x3a1410, { roughness: 0.4, metalness: 0.2 }), dark: mat(0x1a1410), steel,
      cape: new THREE.MeshStandardMaterial({ color: 0x8a2a1c, roughness: 0.95, side: THREE.DoubleSide }) };
    const r = buildHumanoid({ scale: 1, mats: M, head: HEADS.monkey, tail: true, weapon: WEAPONS.staff });
    r.mats = M; return r;
  }
  if (kind === 'wolf' || kind === 'chief') {
    const chief = kind === 'chief';
    const M = { fur: furMat(chief ? 'wc' : 'wf', chief ? '#d8d6d0' : '#6d6a66', '#333'), skin: mat(chief ? 0xc8c4bb : 0x4a4644), eye: eye(chief ? 0x66ccff : 0xff3322), dark: mat(0x111111),
      cloth: mat(chief ? 0x283a56 : 0x553322), armor: chief ? mat(0x8a8f99, { metalness: 0.7, roughness: 0.35 }) : null, pants: mat(0x2a2522), steel, wrap: mat(0x8a7a5a) };
    const r = buildHumanoid({ scale: chief ? 1.35 : 1.08, mats: M, head: HEADS.wolf, tail: true, bulk: chief ? 1.15 : 1, weapon: (rig, s) => { rig.mats = M; WEAPONS.saber(rig, s, chief); } });
    r.mats = M; return r;
  }
  if (kind === 'archer') {
    const M = { fur: furMat('rt', '#7a6a58', '#3a2a1a'), skin: mat(0xd49a8a), eye: eye(0xffee55), dark: mat(0x2a1a10), cloth: mat(0x3d4a2a), pants: mat(0x3a3020), steel };
    const r = buildHumanoid({ scale: 0.82, mats: M, head: HEADS.rat, tail: true, limb: 0.85, weapon: (rig, s) => { rig.mats = M; WEAPONS.bow(rig, s); } });
    r.mats = M; return r;
  }
  if (kind === 'brute') {
    const M = { fur: furMat('br', '#3b2c22', '#1a120c'), skin: mat(0x6a5444), eye: eye(0xff6a1a), dark: mat(0x111111), cloth: mat(0x5a1a14), armor: mat(0x4a4038, { metalness: 0.5, roughness: 0.5 }),
      pants: mat(0x2a2018), wood: mat(0x4a3020), steel, wrap: mat(0x6a5a40) };
    const r = buildHumanoid({ scale: 1.75, mats: M, head: HEADS.bear, bulk: 1.35, limb: 1.35, weapon: (rig, s) => { rig.mats = M; WEAPONS.club(rig, s); } });
    r.mats = M; return r;
  }
  if (kind === 'tiger') {
    const M = { fur: furMat('tg', '#d0702a', '#1c120c', true), belly: mat(0xf0e0c8), mane: furMat('tm', '#b8501e', '#1c120c', true), dark: mat(0x15100c),
      eye: eye(0xffd020), bone: mat(0xf4ecd8, { roughness: 0.4 }) };
    return buildTiger(1.45, M);
  }
  throw new Error('unknown kind ' + kind);
}

// Hex board rendering: vertex-coloured hex tiles with per-sector terrain, instanced decorations (trees, wheat, houses, rails, bushes) that pop in, ghost preview and frontier rings.
import * as THREE from 'three';
import { TER, DIRS, key } from '../sim/data.js';

export const R = 1, H = 0.32, S3 = Math.sqrt(3);
export const world = (q, r, v = new THREE.Vector3()) => v.set(S3 * R * (q + r / 2), 0, 1.5 * R * r);
export function axial(x, z) {
  const q = (S3 / 3 * x - z / 3) / R, r = (2 / 3 * z) / R, s = -q - r;
  let rq = Math.round(q), rr = Math.round(r); const rs = Math.round(s);
  const dq = Math.abs(rq - q), dr = Math.abs(rr - r), ds = Math.abs(rs - s);
  if (dq > dr && dq > ds) rq = -rr - rs; else if (dr > ds) rr = -rq - rs;
  return { q: rq, r: rr };
}
const ang = (i) => (-i * Math.PI) / 3;
const corner = (i, s) => { const a = ang(i) + s * Math.PI / 6; return [Math.cos(a) * R, Math.sin(a) * R]; };
const LOW = { r: -0.07 };
const COL = { g: 0x86c454, f: 0x4f9440, w: 0xd8b84a, h: 0xc8a070, r: 0x3a98d8, t: 0x9a8a70 };
const tmpC = new THREE.Color();
export function topGeometry(e, alpha = 1) {
  const pos = [], col = [];
  for (let i = 0; i < 6; i++) {
    const t = e[i], y = H / 2 + 0.002 + (LOW[t] || 0), [x1, z1] = corner(i, -1), [x2, z2] = corner(i, 1);
    tmpC.setHex(COL[t]).multiplyScalar(alpha);
    pos.push(0, H / 2 + 0.002 + (t === 'r' ? -0.07 : 0), 0, x2, y, z2, x1, y, z1);
    for (let k = 0; k < 3; k++) col.push(tmpC.r, tmpC.g, tmpC.b);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals(); return g;
}
function pool(scene, geo, color, cap, opts = {}) {
  const m = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial(Object.assign({ color, roughness: 0.85, flatShading: true }, opts)), cap);
  m.count = 0; m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; scene.add(m); return m;
}
export class Board {
  constructor(scene, quality) {
    this.scene = scene; this.tiles = new Map(); this.anims = []; this.pops = [];
    const cap = quality === 'low' ? 2500 : 6000;
    // Open-ended sides: a top cap would cover the recessed river sectors of the vertex-coloured top.
    this.sideGeo = new THREE.CylinderGeometry(R * 0.985, R * 0.985, H, 6, 1, true); this.sideMat = new THREE.MeshStandardMaterial({ color: 0x8a6a48, roughness: 0.95, side: THREE.DoubleSide });
    this.topMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, flatShading: true });
    const tree = new THREE.ConeGeometry(0.13, 0.42, 6); tree.translate(0, 0.27, 0);
    const trunk = new THREE.CylinderGeometry(0.025, 0.03, 0.12, 5); trunk.translate(0, 0.06, 0);
    const house = new THREE.BoxGeometry(0.2, 0.16, 0.16); house.translate(0, 0.08, 0);
    const roof = new THREE.ConeGeometry(0.17, 0.14, 4); roof.rotateY(Math.PI / 4); roof.translate(0, 0.23, 0);
    const wheat = new THREE.BoxGeometry(0.07, 0.12, 0.3); wheat.translate(0, 0.06, 0);
    const bush = new THREE.IcosahedronGeometry(0.07, 0); bush.translate(0, 0.05, 0);
    const rail = new THREE.BoxGeometry(0.03, 0.03, 1); rail.translate(0, 0.015, 0.5);
    const sleeper = new THREE.BoxGeometry(0.22, 0.02, 0.06); sleeper.translate(0, 0.01, 0);
    const mill = new THREE.CylinderGeometry(0.06, 0.09, 0.4, 6); mill.translate(0, 0.2, 0);
    this.P = { tree: pool(scene, tree, 0x2f7a34, cap), trunk: pool(scene, trunk, 0x6a4a2a, cap), house: pool(scene, house, 0xf0e4d0, cap / 3), roof: pool(scene, roof, 0xb8483a, cap / 3),
      wheat: pool(scene, wheat, 0xf0cc58, cap), bush: pool(scene, bush, 0x5aa040, cap / 3), rail: pool(scene, rail, 0x5a5a62, cap / 3, { metalness: 0.6, roughness: 0.4 }), sleeper: pool(scene, sleeper, 0x6a4a32, cap), mill: pool(scene, mill, 0xe8dcc8, cap / 6) };
    this.m4 = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.v = new THREE.Vector3(); this.s = new THREE.Vector3();
  }
  inst(name, x, y, z, rotY, sc, sy = sc) {
    const m = this.P[name]; if (m.count >= m.instanceMatrix.count) return;
    const i = m.count++; this.q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rotY);
    const base = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), this.q.clone(), new THREE.Vector3(sc, sy, sc));
    m.setMatrixAt(i, new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), this.q, new THREE.Vector3(0.001, 0.001, 0.001)));
    m.instanceMatrix.needsUpdate = true; this.pops.push({ m, i, base, t: -Math.random() * 0.25 });
  }
  decorate(t, cx, cz) {
    let h = (t.q * 73856093) ^ (t.r * 19349663); const rnd = () => { h = (h * 1103515245 + 12345) & 0x7fffffff; return h / 0x7fffffff; };
    const top = H / 2;
    const inSector = (i) => { let a = rnd(), b = rnd(); if (a + b > 1) { a = 1 - a; b = 1 - b; } const [x1, z1] = corner(i, -1), [x2, z2] = corner(i, 1); return [cx + (x1 * a + x2 * b) * 0.88, cz + (z1 * a + z2 * b) * 0.88]; };
    for (let i = 0; i < 6; i++) {
      const ter = t.e[i], a = ang(i);
      if (ter === 'f') for (let k = 0; k < 3; k++) { const [x, z] = inSector(i), s = 0.8 + rnd() * 0.5; this.inst('tree', x, top, z, rnd() * 6, s, s * (0.9 + rnd() * 0.4)); this.inst('trunk', x, top, z, 0, s); }
      else if (ter === 'w') { for (let k = 0; k < 2; k++) { const [x, z] = inSector(i); this.inst('wheat', x, top, z, a + Math.PI / 2, 1, 0.8 + rnd() * 0.4); } if (rnd() < 0.08) { const [x, z] = inSector(i); this.inst('mill', x, top, z, 0, 1); } }
      else if (ter === 'h') { const n = rnd() < 0.5 ? 1 : 2; for (let k = 0; k < n; k++) { const [x, z] = inSector(i), r = rnd() * 6, s = 0.85 + rnd() * 0.4; this.inst('house', x, top, z, r, s); this.inst('roof', x, top, z, r, s); } }
      else if (ter === 'g') { if (rnd() < 0.5) { const [x, z] = inSector(i); this.inst('bush', x, top, z, 0, 0.8 + rnd() * 0.6); } }
      else if (ter === 't') {
        const dx = Math.cos(a), dz = Math.sin(a), rot = Math.atan2(dx, dz), px = -dz * 0.07, pz = dx * 0.07, L = R * 0.866;
        this.inst('rail', cx + px, top, cz + pz, rot, 1, 1); this.P.rail.count && this.pops[this.pops.length - 1].base.scale(new THREE.Vector3(1, 1, L));
        this.inst('rail', cx - px, top, cz - pz, rot, 1, 1); this.pops[this.pops.length - 1].base.scale(new THREE.Vector3(1, 1, L));
        for (let k = 0; k < 4; k++) { const d = 0.12 + k * 0.2; this.inst('sleeper', cx + dx * d, top - 0.005, cz + dz * d, rot, 1); }
      }
    }
  }
  addTile(t, anim = true) {
    const g = new THREE.Group(), side = new THREE.Mesh(this.sideGeo, this.sideMat), top = new THREE.Mesh(topGeometry(t.e), this.topMat);
    side.castShadow = side.receiveShadow = true; top.receiveShadow = true; g.add(side, top); world(t.q, t.r, g.position);
    this.scene.add(g); this.tiles.set(key(t.q, t.r), { t, g });
    if (anim) { g.position.y = 2.2; this.anims.push({ g, t: 0, done: () => this.decorate(t, g.position.x, g.position.z) }); } else this.decorate(t, g.position.x, g.position.z);
    return g;
  }
  pulse(q, r, color = 0xffe070) { const o = this.tiles.get(key(q, r)); if (!o) return; const ring = new THREE.Mesh(new THREE.RingGeometry(0.8, 1, 6), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, depthWrite: false, toneMapped: false }));
    ring.rotation.x = -Math.PI / 2; ring.rotation.z = Math.PI / 6; ring.position.copy(o.g.position).setY(H / 2 + 0.05); this.scene.add(ring); this.anims.push({ ring, t: 0 }); }
  ensureGhost() {
    if (this.ghost) return;
    this.ghost = new THREE.Group(); this.ghostTop = new THREE.Mesh(topGeometry(['g', 'g', 'g', 'g', 'g', 'g']), new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, opacity: 0.85, roughness: 0.9, flatShading: true }));
    const side = new THREE.Mesh(this.sideGeo, new THREE.MeshStandardMaterial({ color: 0xa08060, transparent: true, opacity: 0.6 })); this.ghost.add(side, this.ghostTop);
    this.marks = Array.from({ length: 6 }, (_, i) => { const m = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.05, 0.08), new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false })); const a = ang(i); m.position.set(Math.cos(a) * R * 0.84, H / 2 + 0.06, Math.sin(a) * R * 0.84); m.rotation.y = -a + Math.PI / 2; this.ghost.add(m); return m; });
    this.scene.add(this.ghost);
  }
  setGhost(q, r, e, chk, time = 0) {
    this.ensureGhost(); const sig = e.join(''); if (sig !== this.ghostSig) { this.ghostTop.geometry.dispose(); this.ghostTop.geometry = topGeometry(e); this.ghostSig = sig; }
    world(q, r, this.ghost.position); this.ghost.position.y = 0.35 + Math.sin(time * 4) * 0.05; this.ghost.visible = true;
    this.marks.forEach((m, i) => { const s = chk ? chk.edges[i] : '-'; m.visible = s !== '-'; m.material.color.setHex(!chk ? 0xff4a3a : s === 'm' ? 0x5aff7a : 0xffb040); });
    if (!chk) this.marks.forEach((m) => { m.visible = true; m.material.color.setHex(0xff4a3a); });
  }
  hideGhost() { if (this.ghost) this.ghost.visible = false; }
  setFrontier(cells, valid) {
    if (!this.ringGeo) { this.ringGeo = new THREE.RingGeometry(0.9, 0.97, 6); this.ringGeo.rotateX(-Math.PI / 2); this.ringGeo.rotateY(Math.PI / 6); this.rings = []; }
    while (this.rings.length < cells.length) { const m = new THREE.Mesh(this.ringGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false })); this.scene.add(m); this.rings.push(m); }
    this.rings.forEach((m, i) => { const c = cells[i]; m.visible = !!c; if (!c) return; world(c.q, c.r, m.position); m.position.y = 0.02; const ok = valid.has(key(c.q, c.r)); m.material.opacity = ok ? 0.55 : 0.12; m.material.color.setHex(ok ? 0xfff4c0 : 0xffffff); });
  }
  pick(ray) { const t = -ray.origin.y / ray.direction.y; if (!(t > 0)) return null; const x = ray.origin.x + ray.direction.x * t, z = ray.origin.z + ray.direction.z * t; return axial(x, z); }
  update(dt) {
    for (let i = this.anims.length - 1; i >= 0; i--) {
      const a = this.anims[i]; a.t += dt;
      if (a.g) { const k = Math.min(1, a.t / 0.32); a.g.position.y = 2.2 * (1 - k) * (1 - k) + (k === 1 ? 0 : 0) + Math.sin(Math.min(1, a.t / 0.5) * Math.PI) * 0.04 * (k === 1 ? 1 : 0); if (a.t >= 0.32 && !a.fired) { a.fired = true; a.done(); } if (a.t >= 0.5) { a.g.position.y = 0; this.anims.splice(i, 1); } }
      else if (a.ring) { const k = a.t / 0.9; a.ring.scale.setScalar(1 + k * 0.6); a.ring.material.opacity = 0.9 * (1 - k); a.ring.position.y += dt * 0.6; if (k >= 1) { this.scene.remove(a.ring); a.ring.geometry.dispose(); this.anims.splice(i, 1); } }
    }
    const touched = new Set();
    for (let i = this.pops.length - 1; i >= 0; i--) {
      const p = this.pops[i]; p.t += dt; if (p.t < 0) continue; const k = Math.min(1, p.t / 0.28), e = 1 + 2.2 * Math.pow(k - 1, 3) + 1.2 * Math.pow(k - 1, 2), sc = Math.max(0.001, k === 1 ? 1 : e);
      const m4 = p.base.clone(), pos = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3(); m4.decompose(pos, q, s); s.multiplyScalar(sc); m4.compose(pos, q, s);
      p.m.setMatrixAt(p.i, m4); touched.add(p.m); if (k === 1) this.pops.splice(i, 1);
    }
    for (const m of touched) m.instanceMatrix.needsUpdate = true;
  }
  clear() { for (const { g } of this.tiles.values()) { this.scene.remove(g); g.children[1].geometry.dispose(); } this.tiles.clear(); for (const m of Object.values(this.P)) m.count = 0; this.pops = []; this.anims = []; this.hideGhost(); }
}

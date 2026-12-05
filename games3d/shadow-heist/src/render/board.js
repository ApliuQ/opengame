// Diorama renderer for Shadow Heist: tile blocks, props, low-poly thief and guards, sight-line tiles and move/throw markers.
import * as THREE from 'three';
import { DIRS } from '../sim/sim.js';

const YAW = { N: Math.PI, E: Math.PI / 2, S: 0, W: -Math.PI / 2 };
const GCOL = { G: 0x3b6fd8, P: 0x2bb3a3, T: 0xe08a2a, N: 0xd03a3a, H: 0x8a6a4a };
const mat = (c, o = {}) => new THREE.MeshStandardMaterial(Object.assign({ color: c, roughness: 0.75, metalness: 0.05 }, o));
const M = {
  floorA: mat(0x4a5068), floorB: mat(0x41475d), wall: mat(0x262b3e, { roughness: 0.9 }), trim: mat(0x2c3150, { emissive: 0x3848c8, emissiveIntensity: 0.18 }),
  exit: mat(0x2aff9a, { emissive: 0x18d878, emissiveIntensity: 1.4 }), gem: mat(0x7ff0ff, { emissive: 0x30c8ff, emissiveIntensity: 1.6, metalness: 0.3, roughness: 0.2 }),
  rock: mat(0x9a948a), key: mat(0xffc940, { emissive: 0xa07000, emissiveIntensity: 0.6, metalness: 0.7, roughness: 0.3 }), door: mat(0x6a4426), doorBand: mat(0xffc940, { metalness: 0.7, roughness: 0.3 }),
  bush: mat(0x2f7a3a), bush2: mat(0x3f9a48), vent: mat(0x15171f), ventRim: mat(0x9fb4c8, { metalness: 0.6, roughness: 0.4 }),
  thief: mat(0x24222e), scarf: mat(0xff3a6a, { emissive: 0x801030, emissiveIntensity: 0.5 }), skin: mat(0xe8c4a0), eye: mat(0xffffff, { emissive: 0xffffff, emissiveIntensity: 0.6 }),
  sight: new THREE.MeshBasicMaterial({ color: 0xff3030, transparent: true, opacity: 0.38, depthWrite: false }),
  move: new THREE.MeshBasicMaterial({ color: 0x5ef0ff, transparent: true, opacity: 0.35, depthWrite: false }),
  throw: new THREE.MeshBasicMaterial({ color: 0xffd040, transparent: true, opacity: 0.45, depthWrite: false }),
};
const box = (w, h, d, m) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.castShadow = o.receiveShadow = true; return o; };

function person(body, opts = {}) {
  const g = new THREE.Group();
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 0.36, 4, 10), body); torso.position.y = 0.42; torso.castShadow = true; g.add(torso);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.15, 14, 10), opts.head || M.skin); head.position.y = 0.86; head.castShadow = true; g.add(head);
  const eye = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.04, 0.04), M.eye); eye.position.set(0, 0.88, 0.13); g.add(eye);
  if (opts.cap) { const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.17, 0.08, 12), body); cap.position.y = 0.98; g.add(cap); const brim = box(0.22, 0.02, 0.14, body); brim.position.set(0, 0.95, 0.12); g.add(brim); }
  if (opts.rifle) { const r = box(0.05, 0.05, 0.6, M.wall); r.position.set(0.18, 0.55, 0.22); g.add(r); }
  if (opts.scarf) { const s = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.04, 6, 12), M.scarf); s.rotation.x = Math.PI / 2; s.position.y = 0.72; g.add(s); const t = box(0.06, 0.24, 0.03, M.scarf); t.position.set(0.08, 0.6, -0.16); t.rotation.z = 0.3; g.add(t); }
  return g;
}
function hound() {
  const g = new THREE.Group(), m = mat(GCOL.H);
  const b = box(0.26, 0.24, 0.56, m); b.position.y = 0.32; g.add(b);
  const h = box(0.2, 0.2, 0.24, m); h.position.set(0, 0.48, 0.32); g.add(h);
  const e = box(0.16, 0.04, 0.04, mat(0xffe040, { emissive: 0xffc000, emissiveIntensity: 1 })); e.position.set(0, 0.52, 0.44); g.add(e);
  for (const [x, z] of [[-0.09, -0.18], [0.09, -0.18], [-0.09, 0.18], [0.09, 0.18]]) { const l = box(0.06, 0.2, 0.06, m); l.position.set(x, 0.1, z); g.add(l); }
  return g;
}

export class HeistBoard {
  constructor(scene) {
    this.scene = scene; this.root = new THREE.Group(); scene.add(this.root);
    this.plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.1); this.marks = []; this.sightPool = []; this.props = new Map();
  }
  pos(x, y, out = new THREE.Vector3()) { return out.set(x - this.w / 2 + 0.5, 0, y - this.h / 2 + 0.5); }
  build(sim) {
    this.root.clear(); this.props.clear(); this.marks = []; this.sightPool = []; this.w = sim.w; this.h = sim.h;
    const v = new THREE.Vector3();
    for (let y = 0; y < sim.h; y++) for (let x = 0; x < sim.w; x++) {
      const c = sim.tile(x, y); if (c === ' ') continue; this.pos(x, y, v);
      if (c === '#') {
        const wl = box(1, 0.75, 1, M.wall); wl.position.set(v.x, 0.375, v.z); this.root.add(wl);
        const t = box(1.002, 0.04, 1.002, M.trim); t.position.set(v.x, 0.75, v.z); t.castShadow = false; this.root.add(t); continue;
      }
      const f = box(0.98, 0.2, 0.98, (x + y) % 2 ? M.floorA : M.floorB); f.position.set(v.x, -0.1, v.z); this.root.add(f);
      this.addProp(c, x, y, v);
    }
    this.thief = person(M.thief, { scarf: true, head: M.thief }); this.root.add(this.thief); this.pos(sim.p.x, sim.p.y, this.thief.position); this.thief.rotation.y = YAW[sim.p.d];
    this.guards = sim.guards.map((g) => { const o = g.t === 'H' ? hound() : person(mat(GCOL[g.t]), { cap: true, rifle: g.t === 'N' }); this.pos(g.x, g.y, o.position); o.rotation.y = YAW[g.d]; o.scale.setScalar(1.22); o.userData = { yaw: YAW[g.d], fall: 0 }; this.root.add(o); return o; });
    this.thief.userData = { yaw: YAW[sim.p.d], hop: 0 };
  }
  addProp(c, x, y, v) {
    const g = new THREE.Group(); g.position.copy(v);
    if (c === 'E') { const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.05, 24), M.exit); pad.position.y = 0.03; g.add(pad); const l = new THREE.PointLight(0x40ffa0, 3, 4); l.position.y = 0.8; g.add(l); }
    else if (c === '$') { const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.2), M.gem); gem.position.y = 0.5; gem.castShadow = true; g.add(gem); const ped = box(0.36, 0.3, 0.36, M.ventRim); ped.position.y = 0.15; g.add(ped); const l = new THREE.PointLight(0x40d0ff, 1.6, 3); l.position.y = 0.9; g.add(l); g.userData.spin = gem; }
    else if (c === 'r') { const r = new THREE.Mesh(new THREE.DodecahedronGeometry(0.12), M.rock); r.position.y = 0.1; r.castShadow = true; g.add(r); }
    else if (c === 'k') { const k = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.035, 8, 16), M.key); k.position.y = 0.45; g.add(k); const s = box(0.04, 0.04, 0.24, M.key); s.position.set(0, 0.45, 0.18); g.add(s); g.userData.spin = g; }
    else if (c === 'D') { const d = box(0.9, 0.75, 0.22, M.door); d.position.y = 0.375; g.add(d); const b = box(0.92, 0.08, 0.24, M.doorBand); b.position.y = 0.42; g.add(b); }
    else if (c === 'b') { for (let i = 0; i < 5; i++) { const s = new THREE.Mesh(new THREE.IcosahedronGeometry(0.22 + (i % 2) * 0.06, 0), i % 2 ? M.bush : M.bush2); s.position.set(Math.cos(i * 1.3) * 0.22, 0.22 + (i % 3) * 0.08, Math.sin(i * 1.3) * 0.22); s.castShadow = true; g.add(s); } }
    else if (c === 'v') { const v2 = box(0.7, 0.04, 0.7, M.vent); v2.position.y = 0.02; g.add(v2); for (let i = -1; i <= 1; i++) { const r = box(0.7, 0.05, 0.05, M.ventRim); r.position.set(0, 0.04, i * 0.2); g.add(r); } }
    else return;
    this.root.add(g); this.props.set(y * this.w + x, g);
  }
  removeProp(x, y) { const k = y * this.w + x, g = this.props.get(k); if (g) { g.userData.vanish = 1; this.props.delete(k); } }
  pick(ray) { const hit = new THREE.Vector3(); if (!ray.intersectPlane(this.plane, hit)) return null; const x = Math.floor(hit.x + this.w / 2), y = Math.floor(hit.z + this.h / 2); return x >= 0 && y >= 0 && x < this.w && y < this.h ? { x, y } : null; }
  setMarks(cells, kind) {
    for (const m of this.marks) this.root.remove(m); this.marks = [];
    for (const c of cells) { const m = new THREE.Mesh(new THREE.CircleGeometry(kind === 'throw' ? 0.3 : 0.36, 24), M[kind]); m.rotation.x = -Math.PI / 2; this.pos(c.x, c.y, m.position); m.position.y = 0.02; this.root.add(m); this.marks.push(m); }
  }
  setSight(cells) {
    while (this.sightPool.length < cells.length) { const m = new THREE.Mesh(new THREE.PlaneGeometry(0.94, 0.94), M.sight); m.rotation.x = -Math.PI / 2; m.renderOrder = 2; this.root.add(m); this.sightPool.push(m); }
    this.sightPool.forEach((m, i) => { m.visible = i < cells.length; if (m.visible) { this.pos(cells[i].x, cells[i].y, m.position); m.position.y = 0.015; } });
  }
  // Ease every actor toward the simulation state; returns true while anything is still moving.
  update(sim, dt, t) {
    const k = Math.min(1, dt * 14), v = new THREE.Vector3(); let busy = false;
    const ease = (o, x, y, d) => {
      this.pos(x, y, v); const dx = v.x - o.position.x, dz = v.z - o.position.z;
      if (Math.abs(dx) + Math.abs(dz) > 1.5) o.position.set(v.x, o.position.y, v.z); else { o.position.x += dx * k; o.position.z += dz * k; }
      if (Math.abs(dx) + Math.abs(dz) > 0.02) busy = true;
      let dy = YAW[d] - o.rotation.y; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); o.rotation.y += dy * k; if (Math.abs(dy) > 0.05) busy = true;
      return Math.abs(dx) + Math.abs(dz);
    };
    const m = ease(this.thief, sim.p.x, sim.p.y, sim.p.d); this.thief.position.y = Math.sin(Math.min(1, m) * Math.PI) * 0.18;
    this.thief.scale.setScalar(sim.hidden() ? 1.0 : 1.22);
    sim.guards.forEach((g, i) => {
      const o = this.guards[i]; if (!o) return;
      ease(o, g.x, g.y, g.d);
      if (!g.alive) { o.userData.fall = Math.min(1, o.userData.fall + dt * 4); o.rotation.x = -o.userData.fall * Math.PI / 2; o.position.y = -o.userData.fall * 0.15; if (o.userData.fall < 1) busy = true; }
      else { o.rotation.x = 0; o.userData.fall = 0; o.position.y = g.target || g.hunting ? Math.abs(Math.sin(t * 9)) * 0.06 : 0; }
    });
    for (const [, g] of this.props) if (g.userData.spin) g.userData.spin.rotation.y = t * 1.6;
    for (const ch of this.root.children) if (ch.userData.vanish) { ch.userData.vanish -= dt * 4; ch.scale.setScalar(Math.max(0, ch.userData.vanish)); if (ch.userData.vanish <= 0) { ch.userData.vanish = 0; ch.visible = false; } }
    return busy;
  }
}
export { DIRS };

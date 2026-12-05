// Orbit Factory renderer: instanced animated belts, per-building low-poly machine models, instanced items in transit, placement ghost and hover marker.
import * as THREE from 'three';
import { W, H, DIRS, ITEMS, RECIPES } from '../sim/data.js';
import { wx, wz } from './world.js';

const M = (c, o = {}) => new THREE.MeshStandardMaterial(Object.assign({ color: c, roughness: 0.55, metalness: 0.45 }, o));
const MAT = {
  frame: M(0x2a2e3a, { roughness: 0.7 }), steel: M(0x8a94a8, { metalness: 0.8, roughness: 0.35 }), dark: M(0x30343f),
  drill: M(0xe8a832), smelter: M(0x8a3a2a, { roughness: 0.8, metalness: 0.2 }), asm: M(0x2a6a8a), split: M(0x6a3a9a), bridge: M(0x9a8a6a),
  fire: M(0x401000, { emissive: 0xff6a1a, emissiveIntensity: 2 }), cyan: M(0x103040, { emissive: 0x40e0ff, emissiveIntensity: 1.6 })
};
function chevronTex() {
  const c = document.createElement('canvas'); c.width = 64; c.height = 64; const g = c.getContext('2d');
  g.fillStyle = '#23262e'; g.fillRect(0, 0, 64, 64); g.fillStyle = '#2d313b'; for (let y = 0; y < 64; y += 8) g.fillRect(0, y, 64, 3);
  g.strokeStyle = '#f0c040'; g.lineWidth = 7; g.lineCap = 'round'; g.beginPath(); g.moveTo(14, 44); g.lineTo(32, 22); g.lineTo(50, 44); g.stroke();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t;
}
const box = (w, h, d, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; return o; };
const arrow = (m) => { const s = new THREE.Shape(); s.moveTo(0, -0.16); s.lineTo(0.14, 0.04); s.lineTo(-0.14, 0.04); s.closePath(); const o = new THREE.Mesh(new THREE.ShapeGeometry(s), m); o.rotation.x = -Math.PI / 2; return o; };
// Models face -z (north); the caller rotates by building dir.
export function makeModel(type, recipe) {
  const g = new THREE.Group(), anim = {};
  if (type === 'drill') {
    g.add(box(0.9, 0.22, 0.9, MAT.frame, 0, 0.11, 0), box(0.7, 0.5, 0.7, MAT.drill, 0, 0.47, 0.05));
    const head = new THREE.Group(); head.position.y = 0.95; g.add(head);
    head.add(new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.22, 0.5, 6), MAT.steel));
    for (let i = 0; i < 3; i++) { const f = box(0.42, 0.06, 0.08, MAT.steel); f.rotation.y = (i * Math.PI) / 3; head.add(f); }
    g.add(box(0.3, 0.18, 0.3, MAT.dark, 0, 0.3, -0.42)); const a = arrow(MAT.cyan); a.position.set(0, 0.62, -0.25); g.add(a); anim.spin = head;
  } else if (type === 'smelter') {
    g.add(box(0.92, 0.7, 0.92, MAT.smelter, 0, 0.35, 0), box(0.94, 0.08, 0.94, MAT.dark, 0, 0.72, 0), box(0.2, 0.55, 0.2, MAT.dark, 0.26, 1.0, 0.26));
    const win = box(0.46, 0.26, 0.04, MAT.fire.clone(), 0, 0.34, -0.47); g.add(win); anim.glow = win.material;
    const a = arrow(MAT.cyan); a.position.set(0, 0.77, -0.25); g.add(a);
  } else if (type === 'assembler') {
    g.add(box(0.96, 0.5, 0.96, MAT.asm, 0, 0.25, 0), box(0.98, 0.06, 0.98, MAT.dark, 0, 0.52, 0));
    const stripe = box(0.97, 0.08, 0.2, M(ITEMS[RECIPES[recipe] ? RECIPES[recipe].out : 'gear'].color, { emissive: ITEMS[RECIPES[recipe] ? RECIPES[recipe].out : 'gear'].color, emissiveIntensity: 0.5 }), 0, 0.36, 0.38); g.add(stripe); anim.stripe = stripe.material;
    const arm = new THREE.Group(); arm.position.set(-0.18, 0.55, 0.12); g.add(arm);
    arm.add(box(0.12, 0.38, 0.12, MAT.steel, 0, 0.19, 0)); const fore = box(0.46, 0.08, 0.08, MAT.steel, 0.2, 0.38, 0); arm.add(fore); arm.add(box(0.1, 0.16, 0.1, MAT.cyan, 0.42, 0.3, 0));
    const a = arrow(MAT.cyan); a.position.set(0.15, 0.56, -0.28); g.add(a); anim.arm = arm;
  } else if (type === 'splitter') {
    g.add(box(0.9, 0.24, 0.9, MAT.split, 0, 0.12, 0));
    for (let i = 0; i < 4; i++) { const a = arrow(MAT.cyan); a.position.set(Math.sin((i * Math.PI) / 2) * 0.28, 0.25, -Math.cos((i * Math.PI) / 2) * 0.28); a.rotation.z = (-i * Math.PI) / 2; g.add(a); }
    const top = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.18, 8), MAT.steel); top.position.y = 0.32; g.add(top); anim.spin = top;
  } else if (type === 'bridge') {
    g.add(box(0.16, 0.62, 0.9, MAT.bridge, -0.38, 0.31, 0), box(0.16, 0.62, 0.9, MAT.bridge, 0.38, 0.31, 0));
    const deck = box(0.98, 0.07, 0.78, MAT.frame, 0, 0.6, 0); g.add(deck);
  }
  g.userData.anim = anim; return g;
}
const SHAPES = {
  rock: new THREE.DodecahedronGeometry(0.12, 0), gem: new THREE.OctahedronGeometry(0.12, 0).scale(0.8, 1.4, 0.8), bar: new THREE.BoxGeometry(0.24, 0.1, 0.13),
  disc: new THREE.CylinderGeometry(0.13, 0.13, 0.05, 12), gear: new THREE.CylinderGeometry(0.14, 0.14, 0.07, 8), coil: new THREE.TorusGeometry(0.09, 0.04, 6, 12).rotateX(Math.PI / 2),
  chip: new THREE.BoxGeometry(0.24, 0.04, 0.2), core: new THREE.IcosahedronGeometry(0.13, 0)
};
const CAP = 1800, ITEM_CAP = 900, Y_BELT = 0.2;
export class Factory {
  constructor(scene) {
    this.scene = scene; this.objs = new Map(); this.o = new THREE.Object3D();
    this.tex = chevronTex();
    const frameGeo = new THREE.BoxGeometry(0.96, 0.12, 1).translate(0, 0.06, 0), topGeo = new THREE.PlaneGeometry(0.78, 1).rotateX(-Math.PI / 2).translate(0, 0.125, 0);
    this.frames = new THREE.InstancedMesh(frameGeo, MAT.frame, CAP); this.tops = new THREE.InstancedMesh(topGeo, new THREE.MeshStandardMaterial({ map: this.tex, roughness: 0.6, metalness: 0.3 }), CAP);
    for (const m of [this.frames, this.tops]) { m.count = 0; m.receiveShadow = true; m.frustumCulled = false; scene.add(m); }
    this.items = {}; for (const k in ITEMS) { const it = ITEMS[k], emis = k === 'crystal' || k === 'lens' || k === 'circuit' || k === 'core';
      const m = new THREE.InstancedMesh(SHAPES[it.shape], new THREE.MeshStandardMaterial({ color: it.color, roughness: 0.4, metalness: 0.5, emissive: emis ? it.color : 0x000000, emissiveIntensity: emis ? 0.6 : 0, flatShading: true }), ITEM_CAP);
      m.count = 0; m.castShadow = true; m.frustumCulled = false; scene.add(m); this.items[k] = m; }
    this.ghost = new THREE.Group(); scene.add(this.ghost); this.ghostKey = '';
    this.ghostMat = new THREE.MeshStandardMaterial({ color: 0x60ff90, transparent: true, opacity: 0.5, emissive: 0x30ff70, emissiveIntensity: 0.6, depthWrite: false });
    const hv = new THREE.Mesh(new THREE.RingGeometry(0.6, 0.7, 4, 1).rotateZ(Math.PI / 4).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.8, depthWrite: false }));
    hv.position.y = 0.05; hv.visible = false; scene.add(hv); this.hover = hv;
    this.plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0); this.hit = new THREE.Vector3();
  }
  pick(ray) { if (!ray.intersectPlane(this.plane, this.hit)) return null; const x = Math.floor(this.hit.x + W / 2), z = Math.floor(this.hit.z + H / 2); return x >= 0 && z >= 0 && x < W && z < H ? { x, z } : null; }
  clear() { for (const v of this.objs.values()) this.scene.remove(v.obj); this.objs.clear(); this.frames.count = this.tops.count = 0; for (const k in this.items) this.items[k].count = 0; }
  setHover(t, color = 0xffffff) { this.hover.visible = !!t; if (t) { this.hover.position.x = wx(t.x); this.hover.position.z = wz(t.z); this.hover.material.color.setHex(color); } }
  setGhost(type, x, z, dir, ok, recipe) {
    if (!type) { this.ghost.visible = false; return; }
    const key = type + recipe;
    if (key !== this.ghostKey) {
      this.ghost.clear(); this.ghostKey = key;
      const m = type === 'belt' ? (() => { const g = new THREE.Group(); g.add(box(0.96, 0.14, 1, MAT.frame, 0, 0.07, 0)); const a = arrow(MAT.cyan); a.position.y = 0.16; a.scale.setScalar(2); g.add(a); return g; })() : makeModel(type, recipe);
      m.traverse((o) => { if (o.isMesh) { o.material = this.ghostMat; o.castShadow = false; } }); this.ghost.add(m);
    }
    this.ghost.visible = true; this.ghost.position.set(wx(x), 0.02, wz(z)); this.ghost.rotation.y = -dir * Math.PI / 2;
    this.ghostMat.color.setHex(ok ? 0x60ff90 : 0xff5050); this.ghostMat.emissive.setHex(ok ? 0x30ff70 : 0xff2020);
  }
  sync(sim, dt, time) {
    const o = this.o, seen = new Set(); let nb = 0;
    const bs = sim.mul('belt') * 2; this.tex.offset.y = (time * bs) % 1;
    const counts = {}; for (const k in this.items) counts[k] = 0;
    const put = (item, x, y, z, spin) => { const m = this.items[item], n = counts[item]; if (n >= ITEM_CAP) return; o.position.set(x, y, z); o.rotation.set(0, spin, 0); o.scale.setScalar(1); o.updateMatrix(); m.setMatrixAt(n, o.matrix); counts[item]++; };
    for (const b of sim.buildings) {
      const cx = wx(b.x), cz = wz(b.z);
      if ((b.type === 'belt' || b.type === 'bridge') && nb < CAP) {
        o.position.set(cx, 0, cz); o.rotation.set(0, -b.dir * Math.PI / 2, 0); o.scale.setScalar(1); o.updateMatrix(); this.frames.setMatrixAt(nb, o.matrix); this.tops.setMatrixAt(nb, o.matrix); nb++;
      }
      if (b.type === 'belt') { if (b.item) { const [dx, dz] = DIRS[b.dir]; put(b.item, cx + dx * (b.p - 0.5), Y_BELT + 0.02, cz + dz * (b.p - 0.5), b.id); } continue; }
      if (b.type === 'splitter' && b.item) put(b.item, cx, 0.42, cz, time * 2);
      if (b.lane) for (const l of b.lane) if (l) { const [dx, dz] = DIRS[l.d]; put(l.item, cx + dx * (l.p - 0.5), l.d % 2 === b.dir % 2 ? Y_BELT + 0.02 : 0.72, cz + dz * (l.p - 0.5), 0); }
      if (b.type === 'drill' || b.type === 'smelter' || b.type === 'assembler') { const it = b.out[0]; if (it) { const [dx, dz] = DIRS[b.dir]; put(it, cx + dx * 0.42, 0.35, cz + dz * 0.42, 0); } }
      seen.add(b.id);
      const key = b.type + (b.recipe || ''); let v = this.objs.get(b.id);
      if (v && v.key !== key) { this.scene.remove(v.obj); v = null; }
      if (!v) { const obj = makeModel(b.type, b.recipe); obj.position.set(cx, 0, cz); obj.scale.setScalar(0.01); this.scene.add(obj); v = { obj, key, grow: 0 }; this.objs.set(b.id, v); }
      v.obj.rotation.y = -b.dir * Math.PI / 2; if (v.grow < 1) { v.grow = Math.min(1, v.grow + dt * 5); const s = 1 - Math.pow(1 - v.grow, 3); v.obj.scale.set(1, s, 1); }
      const a = v.obj.userData.anim, busy = b.type === 'drill' ? !b.out.length : b.type === 'splitter' ? !!b.item : b.work;
      if (a.spin && busy) a.spin.rotation.y += dt * (b.type === 'drill' ? 9 * sim.mul('drill') : 6);
      if (a.glow) a.glow.emissiveIntensity += ((busy ? 2.4 + Math.sin(time * 9 + b.id) * 0.5 : 0.25) - a.glow.emissiveIntensity) * Math.min(1, dt * 4);
      if (a.arm) a.arm.rotation.y = busy ? Math.sin(time * 5 * sim.mul('machine') + b.id) * 1.2 : a.arm.rotation.y * 0.95;
    }
    for (const [id, v] of this.objs) if (!seen.has(id)) { this.scene.remove(v.obj); this.objs.delete(id); }
    this.frames.count = this.tops.count = nb; this.frames.instanceMatrix.needsUpdate = this.tops.instanceMatrix.needsUpdate = true;
    for (const k in this.items) { this.items[k].count = counts[k]; this.items[k].instanceMatrix.needsUpdate = true; }
  }
}

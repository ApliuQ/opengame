// First-person gun models with sway, recoil, reload dip and muzzle flash, plus tracers, blood/splinter sparks, explosions, grenades and floating power-ups.
import * as THREE from 'three';
import { POWERUPS } from '../sim/data.js';

const metal = new THREE.MeshStandardMaterial({ color: 0x1c1e22, roughness: 0.4, metalness: 0.6 }), wood = new THREE.MeshStandardMaterial({ color: 0x4a2e1a, roughness: 0.75 }), steel = new THREE.MeshStandardMaterial({ color: 0x3a3e46, roughness: 0.3, metalness: 0.8 }), skin = new THREE.MeshStandardMaterial({ color: 0x8a6650, roughness: 0.8 }), sleeve = new THREE.MeshStandardMaterial({ color: 0x3a4430, roughness: 0.9 });
const glowM = new THREE.MeshStandardMaterial({ color: 0x40ff9a, emissive: 0x40ff9a, emissiveIntensity: 2 });
const box = (w, h, d, m, x, y, z) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); return o; };
function gun(kind) {
  const g = new THREE.Group();
  if (kind === 'pistol') g.add(box(0.05, 0.06, 0.22, metal, 0, 0, -0.05), box(0.045, 0.12, 0.06, metal, 0, -0.08, 0.03));
  else if (kind === 'shotgun') g.add(box(0.06, 0.06, 0.7, metal, 0, 0, -0.25), box(0.07, 0.05, 0.3, wood, 0, -0.05, -0.3), box(0.06, 0.12, 0.25, wood, 0, -0.05, 0.12));
  else if (kind === 'smg') g.add(box(0.07, 0.09, 0.42, metal, 0, 0, -0.12), box(0.04, 0.18, 0.05, metal, 0, -0.12, -0.12), box(0.05, 0.1, 0.06, metal, 0, -0.08, 0.04));
  else if (kind === 'rifle' || kind === 'lmg') g.add(box(0.07, 0.1, 0.62, metal, 0, 0, -0.2), box(0.06, 0.12, 0.22, wood, 0, -0.03, 0.18), box(kind === 'lmg' ? 0.14 : 0.05, kind === 'lmg' ? 0.12 : 0.2, kind === 'lmg' ? 0.14 : 0.06, metal, 0, -0.13, -0.15), box(0.03, 0.03, 0.3, metal, 0, 0.02, -0.6));
  else g.add(box(0.09, 0.1, 0.4, metal, 0, 0, -0.1), box(0.11, 0.11, 0.08, glowM, 0, 0, -0.32), box(0.05, 0.13, 0.06, metal, 0, -0.1, 0.03));
  g.add(box(0.012, 0.025, 0.02, steel, 0, 0.055, -0.02), box(0.075, 0.075, 0.24, skin, 0.035, -0.12, 0.16), box(0.07, 0.07, 0.26, sleeve, -0.08, -0.1, kind === 'pistol' ? 0.05 : -0.22)); g.scale.setScalar(0.75);
  g.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.renderOrder = 10; } });
  return g;
}
export class FX {
  constructor(scene, camera) {
    this.scene = scene; this.camera = camera; this.models = {}; this.cur = null; this.t = 0; this.recoil = 0; this.flashT = 0;
    this.hand = new THREE.Group(); camera.add(this.hand);
    this.flash = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffd070, toneMapped: false, transparent: true })); this.flash.visible = false; this.hand.add(this.flash);
    this.flashL = new THREE.PointLight(0xffb050, 0, 9, 2); this.hand.add(this.flashL);
    // Offset low-right so the hotspot never sits under the crosshair at close range.
    this.torch = new THREE.SpotLight(0xfff0d8, 8, 28, 0.5, 0.8, 2); this.torch.position.set(0.28, -0.18, -0.5); this.torch.target.position.set(0.5, -1.1, -6);
    this.fill = new THREE.PointLight(0xc8d4ff, 0.6, 1.2, 2); this.fill.position.set(0.1, 0.2, -0.1); camera.add(this.fill); camera.add(this.torch, this.torch.target);
    // Tracers and sparks share one line segment pool and one points pool.
    this.trMax = 64; const tg = new THREE.BufferGeometry(); tg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.trMax * 6), 3)); this.tr = new THREE.LineSegments(tg, new THREE.LineBasicMaterial({ color: 0xffe0a0, transparent: true, opacity: 0.8, toneMapped: false })); this.tr.frustumCulled = false; scene.add(this.tr); this.trs = [];
    this.pMax = 600; const pg = new THREE.BufferGeometry(); this.pp = new Float32Array(this.pMax * 3); this.pc = new Float32Array(this.pMax * 3); pg.setAttribute('position', new THREE.BufferAttribute(this.pp, 3)); pg.setAttribute('color', new THREE.BufferAttribute(this.pc, 3));
    this.pts = new THREE.Points(pg, new THREE.PointsMaterial({ size: 0.07, vertexColors: true, transparent: true, toneMapped: false })); this.pts.frustumCulled = false; scene.add(this.pts); this.parts = [];
    this.booms = []; this.boomGeo = new THREE.SphereGeometry(1, 16, 12);
    this.gren = new THREE.InstancedMesh(new THREE.SphereGeometry(0.07, 8, 6), metal, 8); this.gren.frustumCulled = false; scene.add(this.gren);
    this.drops = new Map();
  }
  setGun(kind) {
    if (this.curKind === kind) return; this.curKind = kind; if (this.cur) this.hand.remove(this.cur);
    this.cur = this.models[kind] || (this.models[kind] = gun(kind)); this.hand.add(this.cur); this.swapT = 0.35;
    this.flash.position.set(0, 0.01, kind === 'pistol' ? -0.2 : kind === 'shotgun' ? -0.62 : -0.58); this.flashL.position.copy(this.flash.position);
  }
  shoot(kind) { this.recoil = Math.min(1.4, this.recoil + (kind === 'shotgun' ? 1 : kind === 'pistol' ? 0.6 : 0.35)); this.flashT = 0.05; }
  tracer(a, b) { this.trs.push({ a, b, t: 0.06 }); if (this.trs.length > this.trMax) this.trs.shift(); }
  burst(x, y, z, n, col, sp = 2.5, life = 0.5, up = 1.5) { const cc = new THREE.Color(col); for (let i = 0; i < n; i++) { if (this.parts.length >= this.pMax) this.parts.shift(); this.parts.push({ x, y, z, vx: (Math.random() - 0.5) * sp, vy: Math.random() * up, vz: (Math.random() - 0.5) * sp, t: life * (0.5 + Math.random() * 0.5), c: cc }); } }
  boom(x, y, z, r, col = 0xff8a30) { const m = new THREE.Mesh(this.boomGeo, new THREE.MeshBasicMaterial({ color: col, transparent: true, toneMapped: false })); m.position.set(x, y, z); this.scene.add(m); const l = new THREE.PointLight(col, 40, r * 4, 2); l.position.set(x, y + 0.5, z); this.scene.add(l); this.booms.push({ m, l, r, t: 0 }); this.burst(x, y, z, 60, 0xffb040, 8, 0.8, 6); }
  update(dt, sim, p) {
    this.t += dt; this.recoil *= Math.exp(-dt * 10); this.swapT = Math.max(0, (this.swapT || 0) - dt);
    const mv = Math.hypot(p.vx, p.vz), bob = Math.sin(this.t * (p.sprinting ? 13 : 9)) * Math.min(1, mv / 4), ads = p.ads ? 1 : 0;
    this.adsK = (this.adsK || 0) + (ads - (this.adsK || 0)) * Math.min(1, dt * 12); const k = this.adsK, rel = p.reloadT > 0 ? Math.sin(Math.PI * (1 - p.reloadT / (p.reloadDur || 1))) : 0;
    this.hand.position.set(0.22 * (1 - k) + bob * 0.012, -0.2 + 0.07 * k - Math.abs(bob) * 0.012 - rel * 0.25 - this.swapT * 0.8 + (p.sprinting ? -0.05 : 0), -0.38 + this.recoil * 0.06);
    this.hand.rotation.set(this.recoil * 0.12 + rel * 0.6 + (p.sprinting ? -0.3 : 0), (p.sprinting ? 0.5 : 0) + p.meleeT * 2, rel * 0.4);
    this.flash.visible = this.flashT > 0; this.flashL.intensity = this.flashT > 0 ? 18 : 0; this.flashT -= dt; this.flash.scale.setScalar(0.8 + Math.random() * 0.6);
    const tp = this.tr.geometry.attributes.position; let n = 0; this.trs = this.trs.filter((q) => (q.t -= dt) > 0);
    for (const q of this.trs) { tp.array.set([q.a[0], q.a[1], q.a[2], q.b[0], q.b[1], q.b[2]], n * 6); n++; } this.tr.geometry.setDrawRange(0, n * 2); tp.needsUpdate = true;
    let m = 0; this.parts = this.parts.filter((q) => (q.t -= dt) > 0);
    for (const q of this.parts) { q.vy -= 9 * dt; q.x += q.vx * dt; q.y = Math.max(0.02, q.y + q.vy * dt); q.z += q.vz * dt; this.pp.set([q.x, q.y, q.z], m * 3); this.pc.set([q.c.r, q.c.g, q.c.b], m * 3); m++; }
    this.pts.geometry.setDrawRange(0, m); this.pts.geometry.attributes.position.needsUpdate = true; this.pts.geometry.attributes.color.needsUpdate = true;
    this.booms = this.booms.filter((b) => { b.t += dt; const k = b.t / 0.5; b.m.scale.setScalar(b.r * (0.3 + k)); b.m.material.opacity = Math.max(0, 1 - k); b.l.intensity = Math.max(0, 40 * (1 - k)); if (k >= 1) { this.scene.remove(b.m, b.l); b.m.material.dispose(); return false; } return true; });
    if (!sim) return; const mm = new THREE.Matrix4(); sim.grenades.forEach((g, i) => { if (i < 8) this.gren.setMatrixAt(i, mm.makeTranslation(g.x, g.y, g.z)); }); this.gren.count = Math.min(8, sim.grenades.length); this.gren.instanceMatrix.needsUpdate = true;
    const live = new Set();
    for (const d of sim.drops) { live.add(d); let o = this.drops.get(d); if (!o) { const col = POWERUPS[d.kind].color; o = new THREE.Mesh(new THREE.OctahedronGeometry(0.28), new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 2.5 })); this.scene.add(o); this.drops.set(d, o); } o.position.set(d.x, 0.9 + Math.sin(this.t * 3) * 0.12, d.z); o.rotation.y += dt * 2; o.visible = d.t > 5 || Math.sin(this.t * 16) > 0; }
    for (const [d, o] of this.drops) if (!live.has(d)) { this.scene.remove(o); this.drops.delete(d); }
  }
}

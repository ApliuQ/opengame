// Enemies (InstancedMesh per kind and part), HP bars, towers (meshes with turret yaw) and transient shot/beam/arc effects.
import * as THREE from 'three';
import { TOWERS } from '../sim/data.js';

const std = (c, e = 0, ei = 1.5, o = {}) => new THREE.MeshStandardMaterial(Object.assign({ color: c, emissive: e, emissiveIntensity: e ? ei : 0, roughness: 0.45, metalness: 0.5 }, o));
const glow = (c) => new THREE.MeshBasicMaterial({ color: c, toneMapped: false });
// Each kind: list of parts [geometry, material, offset y, bob].
function kinds() {
  const sph = (r, w = 12, h = 8) => new THREE.SphereGeometry(r, w, h);
  return {
    crawler: [[sph(0.45).scale(1, 0.6, 1.3), std(0x7a3aa0, 0x3a0a50)], [sph(0.12, 6, 4).translate(0.18, 0.12, 0.45), glow(0xff3a3a)], [sph(0.12, 6, 4).translate(-0.18, 0.12, 0.45), glow(0xff3a3a)]],
    runner: [[new THREE.ConeGeometry(0.35, 1.2, 5).rotateX(Math.PI / 2), std(0xe0a020, 0x804000)], [new THREE.BoxGeometry(0.9, 0.06, 0.4).translate(0, 0, -0.2), glow(0xffd040)]],
    tank: [[new THREE.DodecahedronGeometry(0.85, 0).scale(1.1, 0.7, 1.3), std(0x5a6a3a, 0, 0, { flatShading: true, metalness: 0.7 })], [new THREE.BoxGeometry(1.6, 0.3, 0.5).translate(0, 0.1, 0.7), std(0x3a3a2a)], [sph(0.15, 6, 4).translate(0, 0.35, 0.95), glow(0xff6a1a)]],
    drone: [[new THREE.OctahedronGeometry(0.5, 0), std(0x40c0a0, 0x108060)], [new THREE.TorusGeometry(0.75, 0.06, 6, 24).rotateX(Math.PI / 2), glow(0x6affd0)]],
    splitter: [[sph(0.75, 10, 8), std(0xc0408a, 0x601040, 1.2, { roughness: 0.2 })], [sph(0.3, 8, 6).translate(0.45, 0.35, 0), std(0xff60b0, 0x802050)], [sph(0.3, 8, 6).translate(-0.45, 0.35, 0), std(0xff60b0, 0x802050)]],
    warden: [[new THREE.CylinderGeometry(0.4, 0.55, 0.9, 6), std(0x8a9ab0, 0, 0, { metalness: 0.9 })], [new THREE.IcosahedronGeometry(0.3, 0).translate(0, 0.75, 0), glow(0x4aa0ff)], [new THREE.TorusGeometry(0.8, 0.05, 6, 32).rotateX(Math.PI / 2).translate(0, 0.3, 0), glow(0x4aa0ff)]],
    titan: [[new THREE.DodecahedronGeometry(1.6, 1).scale(1.2, 0.9, 1.4), std(0x4a3a3a, 0x300808, 1, { flatShading: true, metalness: 0.6 })], [new THREE.ConeGeometry(0.4, 1.6, 6).rotateX(-Math.PI / 3).translate(0.9, 1.2, 0.8), std(0xd0c0a0)], [new THREE.ConeGeometry(0.4, 1.6, 6).rotateX(-Math.PI / 3).translate(-0.9, 1.2, 0.8), std(0xd0c0a0)], [sph(0.35, 8, 6).translate(0, 0.6, 1.9), glow(0xff3a10)]],
    hive: [[new THREE.CylinderGeometry(1.2, 2, 1.2, 8), std(0x3a6a5a, 0x0a3020, 1, { metalness: 0.7 })], [new THREE.TorusGeometry(2.4, 0.14, 8, 40).rotateX(Math.PI / 2), glow(0x6affb0)], [new THREE.SphereGeometry(0.8, 16, 10).translate(0, 0.8, 0), std(0x8affd0, 0x40ff90, 2)]],
    leviathan: [[new THREE.SphereGeometry(2.2, 20, 14).scale(1, 0.75, 1.6), std(0x20103a, 0x40108a, 1.2, { roughness: 0.3, metalness: 0.8 })], [new THREE.TorusKnotGeometry(1.4, 0.18, 64, 8).translate(0, 1.4, 0), glow(0xb04aff)], [sph(0.5, 10, 8).translate(0, 0.4, 3.1), glow(0xff2ae0)]]
  };
}
const AIR_Y = 2.2;
export class Units {
  constructor(scene, cap = 600) {
    this.scene = scene; this.parts = {}; this.M = new THREE.Matrix4(); this.Q = new THREE.Quaternion(); this.S = new THREE.Vector3(); this.V = new THREE.Vector3(); this.Y = new THREE.Vector3(0, 1, 0);
    for (const [k, list] of Object.entries(kinds())) {
      const n = k === 'titan' || k === 'hive' || k === 'leviathan' ? 4 : cap;
      this.parts[k] = list.map(([g, m]) => { const im = new THREE.InstancedMesh(g, m, n); im.castShadow = true; im.count = 0; im.frustumCulled = false; scene.add(im); return im; });
    }
    const barG = new THREE.PlaneGeometry(1, 0.14).translate(0.5, 0, 0);
    this.barBg = new THREE.InstancedMesh(barG, new THREE.MeshBasicMaterial({ color: 0x101018, transparent: true, opacity: 0.7, depthWrite: false }), cap); this.barBg.frustumCulled = false; this.barBg.renderOrder = 5;
    this.barFg = new THREE.InstancedMesh(barG, new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false, depthWrite: false }), cap); this.barFg.frustumCulled = false; this.barFg.renderOrder = 6;
    this.shieldM = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 14, 10), new THREE.MeshBasicMaterial({ color: 0x4aa0ff, transparent: true, opacity: 0.22, depthWrite: false, blending: THREE.AdditiveBlending }), cap); this.shieldM.frustumCulled = false;
    scene.add(this.barBg, this.barFg, this.shieldM); this.C = new THREE.Color();
    this.towers = new Map(); this.fx = []; this.flash = new Map();
  }
  syncEnemies(sim, cam, time) {
    const cnt = {}, M = this.M, Q = this.Q, S = this.S, V = this.V; let nb = 0, ns = 0;
    for (const k in this.parts) cnt[k] = 0;
    const camQ = cam.quaternion;
    for (const e of sim.enemies) {
      if (e.dead) continue;
      const list = this.parts[e.kind], i = cnt[e.kind]; if (i >= list[0].instanceMatrix.count) continue; cnt[e.kind]++;
      const sc = e.def.size || 1, y = (e.air ? AIR_Y + Math.sin(time * 3 + e.id) * 0.2 : 0.35 * sc) + (e.kind === 'crawler' ? Math.abs(Math.sin(time * 10 + e.id)) * 0.08 : 0);
      Q.setFromAxisAngle(this.Y, Math.atan2(e.fx, e.fz)); const fl = this.flash.get(e.id); const k = fl && fl > time ? 1.18 : 1;
      M.compose(V.set(e.x, y, e.z), Q, S.set(sc * k, sc * k, sc * k));
      for (const im of list) im.setMatrixAt(i, M);
      if (e.hp < e.maxHp || e.def.boss) {
        const w = Math.max(0.9, (e.def.r || 0.5) * 2.2) * (e.def.boss ? 2.2 : 1), r = Math.max(0, e.hp / e.maxHp);
        Q.copy(camQ); V.set(e.x - w / 2, y + 1.1 * sc + 0.5, e.z);
        M.compose(V, Q, S.set(w, e.def.boss ? 2 : 1, 1)); this.barBg.setMatrixAt(nb, M);
        M.compose(V, Q, S.set(w * r, e.def.boss ? 2 : 1, 1)); this.barFg.setMatrixAt(nb, M);
        this.barFg.setColorAt(nb, this.C.setHSL(r * 0.33, 1, 0.5)); nb++;
      }
      if (e.shield > 0) { M.compose(V.set(e.x, y, e.z), Q.identity(), S.setScalar(sc * 1.1 + 0.3)); this.shieldM.setMatrixAt(ns++, M); }
    }
    for (const k in this.parts) for (const im of this.parts[k]) { im.count = cnt[k]; im.instanceMatrix.needsUpdate = true; }
    this.barBg.count = this.barFg.count = nb; this.shieldM.count = ns;
    this.barBg.instanceMatrix.needsUpdate = this.barFg.instanceMatrix.needsUpdate = this.shieldM.instanceMatrix.needsUpdate = true; if (this.barFg.instanceColor) this.barFg.instanceColor.needsUpdate = true;
  }
  makeTower(t) {
    const T = TOWERS[t.type], col = T.color, g = new THREE.Group(); g.position.set(t.x, 0, t.z);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.95, 0.5, 8), std(0x50586a, 0, 0, { metalness: 0.85, roughness: 0.35 })); base.position.y = 0.25; base.castShadow = base.receiveShadow = true; g.add(base);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.82, 0.05, 6, 32).rotateX(Math.PI / 2), glow(col)); ring.position.y = 0.5; g.add(ring);
    const head = new THREE.Group(); head.position.y = 0.9; g.add(head);
    const body = std(0x9aa4b8, col, 0.4, { metalness: 0.8, roughness: 0.3 }), acc = std(col, col, 1.6);
    const add = (geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; head.add(m); return m; };
    if (t.type === 'pulse') { add(new THREE.BoxGeometry(0.8, 0.5, 0.8), body); add(new THREE.CylinderGeometry(0.1, 0.12, 1, 8).rotateX(Math.PI / 2), body, 0.18, 0.05, 0.6); add(new THREE.CylinderGeometry(0.1, 0.12, 1, 8).rotateX(Math.PI / 2), body, -0.18, 0.05, 0.6); add(new THREE.SphereGeometry(0.14, 8, 6), acc, 0, 0.3, 0); }
    else if (t.type === 'frost') { add(new THREE.CylinderGeometry(0.5, 0.6, 0.4, 6), body); const c = add(new THREE.OctahedronGeometry(0.4, 0), new THREE.MeshStandardMaterial({ color: 0xbaf4ff, emissive: col, emissiveIntensity: 1.4, transparent: true, opacity: 0.85, roughness: 0.1 }), 0, 0.7, 0); c.scale.y = 1.6; head.userData.spin = c; }
    else if (t.type === 'mortar') { add(new THREE.SphereGeometry(0.55, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), body); const b = add(new THREE.CylinderGeometry(0.22, 0.3, 1.1, 10), body, 0, 0.45, 0.2); b.rotation.x = 0.7; add(new THREE.TorusGeometry(0.24, 0.05, 6, 16), acc, 0, 0.85, 0.55).rotation.x = 0.7; }
    else if (t.type === 'rail') { add(new THREE.BoxGeometry(0.5, 0.5, 0.9), body); add(new THREE.BoxGeometry(0.12, 0.16, 2), body, 0.16, 0.05, 0.9); add(new THREE.BoxGeometry(0.12, 0.16, 2), body, -0.16, 0.05, 0.9); add(new THREE.BoxGeometry(0.06, 0.06, 1.8), acc, 0, 0.05, 0.9); }
    else if (t.type === 'tesla') { add(new THREE.CylinderGeometry(0.2, 0.45, 1.1, 8), body, 0, 0.3, 0); [0.2, 0.5, 0.8].forEach((y) => add(new THREE.TorusGeometry(0.32 - y * 0.12, 0.05, 6, 20).rotateX(Math.PI / 2), body, 0, y, 0)); head.userData.spin = add(new THREE.SphereGeometry(0.28, 14, 10), acc, 0, 1.05, 0); }
    else if (t.type === 'flak') { add(new THREE.BoxGeometry(0.9, 0.35, 0.7), body); for (const sx of [-0.28, 0.28]) { const p = add(new THREE.BoxGeometry(0.34, 0.4, 0.7), body, sx, 0.3, 0.1); p.rotation.x = -0.5; add(new THREE.CircleGeometry(0.12, 10), acc, sx, 0.48, 0.42).rotation.x = -0.5; } }
    const pips = new THREE.Group(); g.add(pips); g.userData = { head, pips, ring, lv: 0, recoil: 0 };
    this.scene.add(g); return g;
  }
  syncTowers(sim, dt, time, selId) {
    const seen = new Set();
    for (const t of sim.towers) {
      seen.add(t.id); let g = this.towers.get(t.id);
      if (!g) { g = this.makeTower(t); this.towers.set(t.id, g); g.scale.setScalar(0.01); }
      const u = g.userData; g.scale.setScalar(Math.min(1, g.scale.x + dt * 5));
      if (t.type !== 'frost' && t.type !== 'tesla') { let d = t.yaw - u.head.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); u.head.rotation.y += d * Math.min(1, dt * 14); }
      if (u.head.userData.spin) u.head.userData.spin.rotation.y = time * 2;
      u.recoil = Math.max(0, u.recoil - dt * 6); u.head.position.y = 0.9 - u.recoil * 0.12;
      u.ring.material.color.setHex(t.id === selId ? 0xffffff : TOWERS[t.type].color);
      if (u.lv !== t.lv) {
        u.lv = t.lv; u.pips.clear(); u.head.scale.setScalar(1 + (t.lv - 1) * 0.14);
        for (let i = 0; i < t.lv; i++) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.08, 0.16), glow(0xffd84a)); p.position.set(-0.25 + i * 0.25, 0.53, 0.86); u.pips.add(p); }
      }
    }
    for (const [id, g] of this.towers) if (!seen.has(id)) { this.scene.remove(g); g.traverse((o) => o.geometry && o.geometry.dispose()); this.towers.delete(id); }
  }
  // Transient effect primitives.
  beam(ax, ay, az, bx, by, bz, color, life, width = 0.08) {
    const a = new THREE.Vector3(ax, ay, az), b = new THREE.Vector3(bx, by, bz), len = a.distanceTo(b) || 0.01;
    const m = new THREE.Mesh(new THREE.CylinderGeometry(width, width, len, 6, 1, true).rotateX(Math.PI / 2).translate(0, 0, len / 2), new THREE.MeshBasicMaterial({ color, toneMapped: false, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    m.position.copy(a); m.lookAt(b); this.scene.add(m); this.fx.push({ m, life, t: life });
  }
  burst(x, y, z, r, color, life = 0.45) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 10), new THREE.MeshBasicMaterial({ color, toneMapped: false, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    m.position.set(x, y, z); this.scene.add(m); this.fx.push({ m, life, t: life, grow: r });
  }
  ring(x, z, r, color, life = 0.5) {
    const m = new THREE.Mesh(new THREE.RingGeometry(0.85, 1, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color, toneMapped: false, transparent: true, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }));
    m.position.set(x, 0.08, z); this.scene.add(m); this.fx.push({ m, life, t: life, grow: r, flat: true });
  }
  handle(ev, sim, time) {
    const g = ev.id && this.towers.get(ev.id); if (g) g.userData.recoil = 1;
    switch (ev.type) {
      case 'shot': this.beam(ev.x, 1.0, ev.z, ev.tx, ev.ty, ev.tz, 0x46e0ff, 0.08, 0.05 + ev.lv * 0.02); break;
      case 'rail': this.beam(ev.x, 1.0, ev.z, ev.tx, 0.8, ev.tz, 0xe060ff, 0.25, 0.14); break;
      case 'arc': { let px = ev.x, pz = ev.z, py = 2; for (const [x, z] of ev.pts) { const mx = (px + x) / 2 + (Math.random() - 0.5), mz = (pz + z) / 2 + (Math.random() - 0.5); this.beam(px, py, pz, mx, 1.2, mz, 0xfff27a, 0.12, 0.05); this.beam(mx, 1.2, mz, x, 0.7, z, 0xfff27a, 0.12, 0.05); px = x; pz = z; py = 0.7; } break; }
      case 'frost': this.ring(ev.x, ev.z, ev.r, 0x9ad8ff, 0.6); break;
      case 'blast': this.burst(ev.x, ev.y + 0.3, ev.z, ev.r * (ev.kind === 'strike' ? 1 : 0.8), ev.kind === 'strike' ? 0xffffff : ev.kind === 'missile' ? 0xffb04a : 0xff7a2a, ev.kind === 'strike' ? 0.8 : 0.4); if (ev.kind !== 'missile') this.ring(ev.x, ev.z, ev.r * 1.2, 0xff9a4a, 0.5); break;
      case 'strikeCall': this.ring(ev.x, ev.z, 3.2, 0xff3a3a, 0.7); this.beam(ev.x, 60, ev.z, ev.x, 0, ev.z, 0xff5050, 0.7, 0.12); break;
      case 'kill': this.burst(ev.x, ev.air ? 2.2 : 0.6, ev.z, ev.boss ? 5 : 0.9, ev.boss ? 0xff4aff : 0xc060ff, ev.boss ? 1 : 0.3); break;
      case 'shield': this.ring(ev.x, ev.z, ev.r, 0x4aa0ff, 0.6); break;
      case 'build': case 'upgrade': this.ring(ev.x, ev.z, 1.4, 0x6affd0, 0.4); break;
      case 'sell': this.burst(ev.x, 0.8, ev.z, 1.2, 0xffd84a, 0.3); break;
    }
  }
  update(dt) {
    for (const f of this.fx) {
      f.t -= dt; const k = Math.max(0, f.t / f.life);
      f.m.material.opacity = k;
      if (f.grow) { const s = f.grow * (f.flat ? 1 - k * 0.7 : 0.4 + (1 - k) * 0.8); f.m.scale.setScalar(s); }
      if (f.t <= 0) { this.scene.remove(f.m); f.m.geometry.dispose(); f.m.material.dispose(); }
    }
    this.fx = this.fx.filter((f) => f.t > 0);
    if (this.fx.length > 260) { for (const f of this.fx.splice(0, this.fx.length - 260)) { this.scene.remove(f.m); f.m.geometry.dispose(); f.m.material.dispose(); } }
  }
  clear() { for (const [, g] of this.towers) this.scene.remove(g); this.towers.clear(); for (const f of this.fx) this.scene.remove(f.m); this.fx = []; }
}

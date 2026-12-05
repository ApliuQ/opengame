// Tile meshes: rounded ivory bodies with jade backs and atlas faces; hand layout, selection lift, play/discard/draw flights and scoring pulses.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

export const W = 0.9, H = 1.2, D = 0.66, SP = 0.96, HAND_Z = 6.1, PLAY_Z = 1.6;
const ENCH_COL = { gold: 0xffc23a, jade: 0x3affb0, fire: 0xff5a1a };
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));

export class Tiles {
  constructor(scene, atlas) {
    this.scene = scene; this.atlas = atlas; this.map = new Map(); this.texCache = {};
    this.bodyGeo = new RoundedBoxGeometry(W, H, D, 3, 0.1);
    this.backGeo = new RoundedBoxGeometry(W * 1.002, H * 1.002, D * 0.42, 3, 0.1);
    this.faceGeo = new THREE.PlaneGeometry(W * 0.84, H * 0.86);
    this.backMat = new THREE.MeshPhysicalMaterial({ color: 0x1f8a5a, roughness: 0.25, clearcoat: 0.8 });
    this.hoverId = null; this.played = []; this.picks = [];
  }
  tex(t) {
    const k = t.suit + t.rank; if (this.texCache[k]) return this.texCache[k];
    const [u0, v0, u1, v1] = this.atlas.uv(t.suit, t.rank), tx = this.atlas.tex.clone();
    tx.repeat.set(u1 - u0, v1 - v0); tx.offset.set(u0, v0); tx.needsUpdate = true; return (this.texCache[k] = tx);
  }
  make(t) {
    const g = new THREE.Group();
    const bodyMat = new THREE.MeshPhysicalMaterial({ color: 0xe6dac0, roughness: 0.3, clearcoat: 0.7, clearcoatRoughness: 0.2, emissive: 0x000000 });
    const body = new THREE.Mesh(this.bodyGeo, bodyMat); body.castShadow = true; body.receiveShadow = true;
    const back = new THREE.Mesh(this.backGeo, this.backMat); back.position.z = -D * 0.31; back.castShadow = true;
    const faceMat = new THREE.MeshStandardMaterial({ map: this.tex(t), roughness: 0.35, emissive: 0xffffff, emissiveIntensity: 0, emissiveMap: this.tex(t) });
    const face = new THREE.Mesh(this.faceGeo, faceMat); face.position.z = D / 2 + 0.004;
    g.add(body, back, face); body.userData.tileId = face.userData.tileId = back.userData.tileId = t.id;
    const o = { id: t.id, t, g, body, face, bodyMat, faceMat, pos: new THREE.Vector3(0, 3, -2), rot: new THREE.Euler(), tpos: new THREE.Vector3(), trot: new THREE.Euler(), scale: 1, tscale: 1, pulse: 0, state: 'hand', life: 0, ench: null };
    g.position.copy(o.pos); this.scene.add(g); this.map.set(t.id, o); return o;
  }
  get(t) { return this.map.get(t.id) || this.make(t); }
  layoutHand(sim) {
    const n = sim.hand.length;
    sim.hand.forEach((t, i) => {
      const o = this.get(t); if (o.state !== 'hand') return;
      const sel = sim.sel.has(t.id), hov = this.hoverId === t.id;
      o.tpos.set((i - (n - 1) / 2) * SP + 0.6, H / 2 + (sel ? 0.42 : hov ? 0.12 : 0), HAND_Z + (sel ? -0.25 : 0));
      o.trot.set(-0.42, 0, 0); o.tscale = 1; o.sel = sel;
    });
  }
  // New tiles fly in from the wall; tiles no longer in hand and not animating are removed.
  sync(sim) {
    const ids = new Set(sim.hand.map((t) => t.id));
    for (const [id, o] of this.map) if (o.state === 'hand' && !ids.has(id)) this.remove(o);
    this.layoutHand(sim);
  }
  spawnFromWall(ids, sim) {
    ids.forEach((id, k) => { const t = sim.hand.find((x) => x.id === id); if (!t) return; const o = this.get(t); o.pos.set(0, 1.4 + k * 0.05, -1.5); o.rot.set(-Math.PI / 2, 0, Math.PI); o.delay = k * 0.045; o.g.position.copy(o.pos); });
  }
  play(ids, scoring) {
    this.clearPlayed(true);
    const n = ids.length;
    ids.forEach((id, i) => { const o = this.map.get(id); if (!o) return; o.state = 'played'; o.scoring = scoring.has(id); o.sel = false; o.tpos.set((i - (n - 1) / 2) * SP * 1.02 + 0.6, H / 2 + 0.05, PLAY_Z); o.trot.set(-0.3, 0, 0); o.tscale = o.scoring ? 1.05 : 0.9; o.delay = i * 0.03; this.played.push(o); });
  }
  clearPlayed(now = false) {
    for (const o of this.played) { if (now) this.remove(o); else { o.state = 'leaving'; o.tpos.set(o.tpos.x * 0.4 + 9, 2.5, -3); o.trot.set(0, 0, 1.2); o.tscale = 0.3; o.life = 0.6; } }
    this.played = [];
  }
  discard(ids) {
    ids.forEach((id, i) => { const o = this.map.get(id); if (!o) return; o.state = 'leaving'; o.tpos.set(-10 + i * 0.3, 0.5, 3); o.trot.set(-Math.PI / 2, 0, 0.8); o.tscale = 0.5; o.life = 0.55; o.delay = i * 0.04; });
  }
  pulseTile(id, s = 0.35) { const o = this.map.get(id); if (o) o.pulse = s; }
  remove(o) { this.scene.remove(o.g); o.bodyMat.dispose(); o.faceMat.dispose(); this.map.delete(o.id); }
  clear() { for (const o of [...this.map.values()]) this.remove(o); this.played = []; }
  pick(raycaster) {
    const meshes = []; for (const o of this.map.values()) if (o.state === 'hand') meshes.push(o.body, o.face);
    const h = raycaster.intersectObjects(meshes, false)[0]; return h ? h.object.userData.tileId : null;
  }
  screen(id, cam, w, h) { const o = this.map.get(id); if (!o) return null; const v = o.g.position.clone(); v.y += 0.1; v.project(cam); return { x: (v.x * 0.5 + 0.5) * w, y: (-v.y * 0.5 + 0.5) * h }; }
  update(dt, time) {
    for (const o of [...this.map.values()]) {
      if (o.delay > 0) { o.delay -= dt; continue; }
      const k = o.state === 'played' ? 10 : 14;
      o.pos.x = damp(o.pos.x, o.tpos.x, k, dt); o.pos.y = damp(o.pos.y, o.tpos.y, k, dt); o.pos.z = damp(o.pos.z, o.tpos.z, k, dt);
      o.rot.x = damp(o.rot.x, o.trot.x, k, dt); o.rot.y = damp(o.rot.y, o.trot.y, k, dt); o.rot.z = damp(o.rot.z, o.trot.z, k, dt);
      o.scale = damp(o.scale, o.tscale, k, dt); o.pulse = Math.max(0, o.pulse - dt * 1.6);
      o.g.position.copy(o.pos); if (o.state === 'played' && o.pulse > 0) o.g.position.y += o.pulse * 1.2;
      o.g.rotation.copy(o.rot); o.g.scale.setScalar(o.scale * (1 + o.pulse));
      const en = o.t.ench;
      if (en !== o.ench) { o.ench = en; o.bodyMat.color.set(en ? ENCH_COL[en] : 0xe6dac0).lerp(new THREE.Color(0xe6dac0), en ? 0.35 : 0); o.bodyMat.emissive.set(en ? ENCH_COL[en] : 0); }
      o.bodyMat.emissiveIntensity = en ? 0.25 + 0.15 * Math.sin(time * (en === 'fire' ? 9 : 3) + o.id) : 0;
      o.faceMat.emissiveIntensity = (o.sel ? 0.1 : 0) + o.pulse * 0.8;
      if (o.state === 'leaving') { o.life -= dt; if (o.life <= 0) this.remove(o); }
    }
  }
}

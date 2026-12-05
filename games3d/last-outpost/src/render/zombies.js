// Instanced zombie horde: six body-part pools posed per frame (shamble, run, sprint, climb, swing, rise from the dirt, fall and sink), hit flashes and headshot decapitation.
import * as THREE from 'three';

const PARTS = {
  torso: [new THREE.CapsuleGeometry(0.2, 0.26, 3, 8).scale(1.12, 1, 0.62), 1],
  head: [new THREE.SphereGeometry(0.14, 9, 7).scale(0.92, 1.08, 1), 1],
  arm: [new THREE.CapsuleGeometry(0.055, 0.54, 3, 6).translate(0, -0.3, 0), 2],
  leg: [new THREE.CapsuleGeometry(0.078, 0.66, 3, 6).translate(0, -0.4, 0), 2]
};
const SHIRTS = [0x4a5a3a, 0x5a3a32, 0x3a4560, 0x6a6050, 0x3a3a3a, 0x70502a], SKIN = [0x7f9a70, 0x8a9a78, 0x6f8a68], PANTS = [0x2a2e38, 0x3a3428, 0x26302a];
const m4 = new THREE.Matrix4(), r4 = new THREE.Matrix4(), l4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), c = new THREE.Color(), white = new THREE.Color(0xffffff);
export class Horde {
  constructor(scene, cap = 48) {
    this.cap = cap; this.m = {};
    for (const [k, [g, n]] of Object.entries(PARTS)) {
      const mesh = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0, flatShading: true }), cap * n);
      mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * n * 3).fill(1), 3); mesh.castShadow = true; mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.count = 0; scene.add(mesh); this.m[k] = mesh;
    }
    const eg = new THREE.BoxGeometry(0.034, 0.016, 0.02); this.eyes = new THREE.InstancedMesh(eg, new THREE.MeshBasicMaterial({ color: 0xff8a3a, toneMapped: false }), cap * 2); this.eyes.frustumCulled = false; this.eyes.count = 0; scene.add(this.eyes);
  }
  put(mesh, i, root, ox, oy, oz, rx, rz, col, flash, sx = 1, sy = 1, sz = 1) {
    e.set(rx, 0, rz); q.setFromEuler(e); l4.compose(v.set(ox, oy, oz), q, new THREE.Vector3(sx, sy, sz)); m4.multiplyMatrices(root, l4); mesh.setMatrixAt(i, m4);
    c.setHex(col); if (flash > 0) c.lerp(white, Math.min(1, flash * 6)); mesh.setColorAt(i, c);
  }
  update(sim, t) {
    let n = 0, ne = 0;
    for (const z of sim.zombies) {
      if (n >= this.cap) break; const s = z.scale, brute = z.type === 'brute', ti = Math.floor(z.tint * 997);
      const shirt = brute ? 0x5a2020 : SHIRTS[ti % SHIRTS.length], skin = brute ? 0x8a7a68 : SKIN[ti % SKIN.length], pants = PANTS[ti % PANTS.length], fl = z.hitT;
      const run = z.gait !== 'walk', ph = z.phase, sw = Math.sin(ph), cs = Math.cos(ph);
      let lean = run ? 0.32 : 0.12, fall = 0, sink = 0, armX = -1.35 + Math.sin(ph * 0.7) * 0.12, armSw = run ? 0.5 : 0.12, legSw = run ? 0.75 : 0.42;
      if (z.state === 'dead') { const k = Math.min(1, z.dieT / 0.55); fall = -k * k * 1.45; sink = Math.max(0, z.dieT - 2.6) * 0.5; legSw = 0; armSw = 0; armX = -2.2 * k; }
      else if (z.state === 'climb') { lean = 0.9 * Math.sin(Math.min(1, z.st) * Math.PI); legSw = 0.2; }
      else if (z.state === 'tear') { armX = -1.6 + Math.sin(t * 9 + z.phase) * 0.55; legSw = 0.05; }
      else if (z.state === 'rise') { lean = 0.4; armX = -2.6; }
      if (z.swingT > 0) { const k = 1 - z.swingT / 0.42; armX = -2.8 + k * 2.2; lean = 0.15 + k * 0.35; }
      if (z.stagger > 0) lean -= z.stagger * 0.8;
      e.set(fall, z.yaw, 0, 'YXZ'); q.setFromEuler(e); r4.compose(v.set(z.x, z.y - sink, z.z), q, new THREE.Vector3(s, s, s));
      // Hips at 0.8 m; torso leans forward around the hips.
      const ly = 0.8, tl = Math.sin(lean), tc = Math.cos(lean);
      this.put(this.m.leg, n * 2, r4, -0.11, ly, 0, sw * legSw, 0, pants, fl); this.put(this.m.leg, n * 2 + 1, r4, 0.11, ly, 0, -sw * legSw, 0, pants, fl);
      const tx = 0, ty = ly + 0.31 * tc, tz = 0.31 * tl; this.put(this.m.torso, n, r4, tx, ty, tz, lean, Math.sin(ph * 0.5) * 0.05, shirt, fl, brute ? 1.25 : 1, 1, brute ? 1.3 : 1);
      const sy = ly + 0.58 * tc, sz = 0.58 * tl, aw = brute ? 0.3 : 0.29;
      this.put(this.m.arm, n * 2, r4, -aw, sy, sz, armX + lean + cs * armSw, 0.08, skin, fl, brute ? 1.5 : 1, 1, brute ? 1.5 : 1);
      this.put(this.m.arm, n * 2 + 1, r4, aw, sy, sz, armX + lean - cs * armSw + 0.15, -0.08, skin, fl, brute ? 1.5 : 1, 1, brute ? 1.5 : 1);
      const hy = ly + 0.82 * tc, hz = 0.82 * tl + 0.04, hs = z.headless ? 0.001 : 1;
      this.put(this.m.head, n, r4, Math.sin(ph * 0.9) * 0.02, hy, hz, lean * 0.5 - 0.15, Math.sin(ph * 0.6) * 0.18, skin, fl, hs, hs, hs);
      if (!z.headless && z.state !== 'dead' && ne < this.cap * 2) for (const ex of [-0.05, 0.05]) { l4.compose(v.set(ex, hy + 0.025, hz + 0.128), q.identity(), one); m4.multiplyMatrices(r4, l4); this.eyes.setMatrixAt(ne++, m4); }
      n++;
    }
    for (const k in this.m) { const mesh = this.m[k]; mesh.count = n * PARTS[k][1]; mesh.instanceMatrix.needsUpdate = true; mesh.instanceColor.needsUpdate = true; }
    this.eyes.count = ne; this.eyes.instanceMatrix.needsUpdate = true;
  }
}

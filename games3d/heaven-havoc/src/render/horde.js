// GPU-instanced horde: every enemy kind is a handful of InstancedMeshes, so hundreds of soldiers cost a few draw calls.
import * as THREE from 'three';

const std = (c, o = {}) => new THREE.MeshStandardMaterial(Object.assign({ color: c, roughness: 0.55 }, o));
const KIND_PARTS = {
  soldier: [['body', 0x46587a, 0.42, 0.7, 0.42, 0.75], ['head', 0xe8c8a0, 0.26, 0.26, 0.26, 1.42], ['helm', 0xd8a030, 0.3, 0.32, 0.3, 1.66], ['plume', 0xd02a1a, 0.08, 0.3, 0.08, 1.95], ['spear', 0x8a6a40, 0.06, 2.6, 0.06, 1.1, 0.45]],
  archer: [['body', 0x3a8a6a, 0.4, 0.68, 0.4, 0.75], ['head', 0xe8c8a0, 0.25, 0.25, 0.25, 1.4], ['helm', 0x2a5a4a, 0.28, 0.28, 0.28, 1.62], ['bow', 0x6a3a1a, 0.08, 1.4, 0.08, 1.1, 0.4]],
  hound: [['body', 0xe8e4dc, 0.36, 0.34, 0.8, 0.55], ['head', 0xf0ece4, 0.26, 0.24, 0.32, 0.8, 0, 0.62], ['ear', 0x3a3a3a, 0.2, 0.12, 0.08, 1.0, 0, 0.58]],
  giant: [['body', 0x9a6a3a, 1.2, 1.5, 1.0, 1.9], ['head', 0xc89a6a, 0.6, 0.6, 0.6, 3.6], ['helm', 0xd8a030, 0.7, 0.5, 0.7, 4.05], ['axe', 0x7a7a88, 0.25, 3.2, 0.25, 2.2, 1.3]]
};
const BOX = new THREE.BoxGeometry(1, 1, 1), SPH = new THREE.SphereGeometry(1, 12, 8), CAP = new THREE.CapsuleGeometry(1, 1, 4, 10), CONE = new THREE.ConeGeometry(1, 1, 10);
const geoFor = (n) => (n === 'head' ? SPH : n === 'helm' ? CONE : n === 'body' ? CAP : BOX);

export class Horde {
  constructor(scene, cap = 460) {
    this.kinds = {}; this.m4 = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.e = new THREE.Euler(); this.v = new THREE.Vector3(); this.s = new THREE.Vector3(); this.c = new THREE.Color(); this.off = new THREE.Vector3();
    for (const k in KIND_PARTS) {
      const parts = KIND_PARTS[k].map(([n, col, sx, sy, sz, y, ox = 0, oz = 0]) => {
        const m = new THREE.InstancedMesh(geoFor(n), std(0xffffff, n === 'helm' || n === 'axe' ? { metalness: 0.7, roughness: 0.3 } : {}), k === 'giant' ? 24 : cap);
        m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.castShadow = k === 'giant'; m.count = 0; m.frustumCulled = false; scene.add(m);
        const geoScale = n === 'body' ? [sx, sy * 0.5, sz] : [sx, sy, sz];
        return { m, base: new THREE.Color(col), sc: geoScale, y, ox, oz };
      });
      this.kinds[k] = parts;
    }
    const gemMat = std(0x6ad8ff, { emissive: 0x2a9aff, emissiveIntensity: 1.6, metalness: 0.3, roughness: 0.2 });
    this.gems = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.42, 0), gemMat, 420); this.gems.count = 0; this.gems.frustumCulled = false; scene.add(this.gems);
    this.shots = new THREE.InstancedMesh(new THREE.BoxGeometry(0.08, 0.08, 1.4), std(0xffe08a, { emissive: 0xffb030, emissiveIntensity: 2 }), 200); this.shots.count = 0; this.shots.frustumCulled = false; scene.add(this.shots);
    this.peach = new THREE.InstancedMesh(new THREE.SphereGeometry(0.45, 14, 10), std(0xff9ab0, { emissive: 0xff4a7a, emissiveIntensity: 0.6 }), 40); this.peach.count = 0; scene.add(this.peach);
    this.chest = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.7, 0.7), std(0xd8a030, { metalness: 0.8, roughness: 0.3, emissive: 0x6a3a00, emissiveIntensity: 0.8 }), 20); this.chest.count = 0; scene.add(this.chest);
  }
  update(sim, time) {
    const { m4, q, e, v, s, c, off } = this, counts = {};
    for (const k in this.kinds) counts[k] = 0;
    for (const en of sim.enemies) {
      if (en.dead || en.def.boss) continue;
      const parts = this.kinds[en.kind], i = counts[en.kind]++; if (i >= parts[0].m.instanceMatrix.count) continue;
      const walk = en.speed > 0.1 ? Math.sin(time * 11 + en.id) : 0, bob = Math.abs(walk) * 0.08;
      e.set(0, en.face, walk * 0.12); q.setFromEuler(e);
      const tint = en.flash > 0 ? 1 : en.frz > 0 ? 2 : 0;
      for (const pt of parts) {
        off.set(pt.ox, pt.y + bob, pt.oz).applyQuaternion(q);
        m4.compose(v.set(en.x + off.x, off.y, en.z + off.z), q, s.set(pt.sc[0], pt.sc[1], pt.sc[2]));
        pt.m.setMatrixAt(i, m4);
        if (tint === 1) c.setRGB(3, 3, 3); else if (tint === 2) c.copy(pt.base).lerp(c.setRGB(0.5, 0.8, 1.4), 0.7); else c.copy(pt.base);
        pt.m.setColorAt(i, c);
      }
    }
    for (const k in this.kinds) for (const pt of this.kinds[k]) { pt.m.count = counts[k]; pt.m.instanceMatrix.needsUpdate = true; if (pt.m.instanceColor) pt.m.instanceColor.needsUpdate = true; }
    let n = 0; e.set(0, time * 2.5, 0); q.setFromEuler(e); s.set(1, 1, 1);
    for (const g of sim.gems) { if (n >= 420) break; const k = g.v >= 5 ? 1.8 : g.v >= 2 ? 1.3 : 1; this.gems.setMatrixAt(n++, m4.compose(v.set(g.x, 0.5 + Math.sin(time * 3 + g.id) * 0.12, g.z), q, s.set(k, k, k))); }
    this.gems.count = n; this.gems.instanceMatrix.needsUpdate = true;
    n = 0; s.set(1, 1, 1);
    for (const sh of sim.shots) { if (n >= 200) break; e.set(0, Math.atan2(sh.vx, sh.vz), 0); q.setFromEuler(e); this.shots.setMatrixAt(n++, m4.compose(v.set(sh.x, 1.2, sh.z), q, s)); }
    this.shots.count = n; this.shots.instanceMatrix.needsUpdate = true;
    let np = 0, nc = 0; e.set(0, time, 0); q.setFromEuler(e);
    for (const o of sim.drops) {
      v.set(o.x, 0.6 + Math.sin(time * 2 + o.id) * 0.15, o.z);
      if (o.kind === 'peach' && np < 40) this.peach.setMatrixAt(np++, m4.compose(v, q, s)); else if (o.kind === 'chest' && nc < 20) this.chest.setMatrixAt(nc++, m4.compose(v, q, s));
    }
    this.peach.count = np; this.chest.count = nc; this.peach.instanceMatrix.needsUpdate = true; this.chest.instanceMatrix.needsUpdate = true;
  }
}

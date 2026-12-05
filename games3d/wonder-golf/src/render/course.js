// Builds one hole as a floating island: sloped turf mesh, surface overlays, rails, blocks, cup and flag, plus animated obstacles.
import * as THREE from 'three';
import { BALL_R, CUP_R } from '../sim/physics.js';

const RES = 0.2;
const SURF_MAT = {
  sand: () => new THREE.MeshStandardMaterial({ color: 0xe8cf8a, roughness: 1 }),
  ice: () => new THREE.MeshStandardMaterial({ color: 0xcff4ff, roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.85 }),
  boost: (tex) => new THREE.MeshBasicMaterial({ map: tex, transparent: true, toneMapped: false })
};
function chevrons() {
  const c = document.createElement('canvas'); c.width = 64; c.height = 128; const g = c.getContext('2d'); g.fillStyle = '#ff7a20'; g.fillRect(0, 0, 64, 128);
  g.fillStyle = '#ffe060'; for (let y = 0; y < 128; y += 64) { g.beginPath(); g.moveTo(8, y + 44); g.lineTo(32, y + 16); g.lineTo(56, y + 44); g.lineTo(56, y + 60); g.lineTo(32, y + 32); g.lineTo(8, y + 60); g.fill(); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return t;
}
function polyGeo(poly, y) { const s = new THREE.Shape(poly.map(([x, z]) => new THREE.Vector2(x, -z))), g = new THREE.ShapeGeometry(s); g.rotateX(-Math.PI / 2); g.translate(0, y, 0); return g; }
function turf(C, theme) {
  const xs = C.h.shape.map((p) => p[0]), zs = C.h.shape.map((p) => p[1]), x0 = Math.min(...xs) - RES, z0 = Math.min(...zs) - RES;
  const W = Math.ceil((Math.max(...xs) + RES - x0) / RES), H = Math.ceil((Math.max(...zs) + RES - z0) / RES), pos = [], col = [], idx = [], c = new THREE.Color(), base = new THREE.Color(theme);
  for (let j = 0; j <= H; j++) for (let i = 0; i <= W; i++) {
    const x = x0 + i * RES, z = z0 + j * RES; pos.push(x, C.height(x, z), z);
    c.copy(base).multiplyScalar(Math.floor(z / 1.2) % 2 ? 0.86 : 1); c.offsetHSL(0, 0, (Math.sin(x * 7.1 + z * 3.3) * 0.5 + 0.5) * 0.03); col.push(c.r, c.g, c.b);
  }
  const v = (i, j) => j * (W + 1) + i;
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const x = x0 + (i + 0.5) * RES, z = z0 + (j + 0.5) * RES; if (C.inside(x, z)) idx.push(v(i, j), v(i, j + 1), v(i + 1, j), v(i + 1, j), v(i, j + 1), v(i + 1, j + 1)); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 })); m.receiveShadow = true; return m;
}
function island(C) {
  const g = new THREE.Group(), s = new THREE.Shape(C.h.shape.map(([x, z]) => new THREE.Vector2(x, -z)));
  const top = new THREE.ExtrudeGeometry(s, { depth: 0.6, bevelEnabled: true, bevelSize: 0.35, bevelThickness: 0.2, bevelSegments: 2 }); top.rotateX(-Math.PI / 2); top.translate(0, -0.83, 0);
  const soil = new THREE.Mesh(top, new THREE.MeshStandardMaterial({ color: 0x8a5a3a, roughness: 1 })); soil.receiveShadow = true; g.add(soil);
  const rock = new THREE.ExtrudeGeometry(s, { depth: 2.2, bevelEnabled: true, bevelSize: 0.1, bevelThickness: 1.4, bevelSegments: 1 }); rock.rotateX(-Math.PI / 2); rock.scale(0.82, 1, 0.82);
  const cx = (Math.min(...C.h.shape.map((p) => p[0])) + Math.max(...C.h.shape.map((p) => p[0]))) / 2, cz = (Math.min(...C.h.shape.map((p) => p[1])) + Math.max(...C.h.shape.map((p) => p[1]))) / 2;
  rock.translate(cx * 0.18, -4.6, cz * 0.18); g.add(new THREE.Mesh(rock, new THREE.MeshStandardMaterial({ color: 0x5a5060, roughness: 1, flatShading: true }))); return g;
}
function rails(C, g) {
  const box = new THREE.BoxGeometry(1, 1, 1), mat = new THREE.MeshStandardMaterial({ color: 0xf0e2c8, roughness: 0.6 }), cap = new THREE.MeshStandardMaterial({ color: 0xc8503a, roughness: 0.5 });
  const im = new THREE.InstancedMesh(box, mat, C.walls.length), ic = new THREE.InstancedMesh(box, cap, C.walls.length), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  C.walls.forEach(([x1, z1, x2, z2], i) => {
    const L = Math.hypot(x2 - x1, z2 - z1) + 0.12, h1 = C.height(x1 + (x2 - x1) * 0.01, z1 + (z2 - z1) * 0.01), h2 = C.height(x2 - (x2 - x1) * 0.01, z2 - (z2 - z1) * 0.01), lo = Math.min(h1, h2), hi = Math.max(h1, h2) + 0.22;
    q.setFromAxisAngle(up, -Math.atan2(z2 - z1, x2 - x1)); m4.compose(new THREE.Vector3((x1 + x2) / 2, (lo + hi) / 2 - 0.05, (z1 + z2) / 2), q, new THREE.Vector3(L, hi - lo + 0.1, 0.12)); im.setMatrixAt(i, m4);
    m4.compose(new THREE.Vector3((x1 + x2) / 2, hi + 0.015, (z1 + z2) / 2), q, new THREE.Vector3(L, 0.04, 0.16)); ic.setMatrixAt(i, m4);
  });
  im.castShadow = im.receiveShadow = true; g.add(im, ic);
}
export class HoleView {
  constructor(scene, C, theme) {
    this.C = C; this.g = new THREE.Group(); scene.add(this.g); const g = this.g, H = (x, z) => C.height(x, z);
    g.add(island(C), turf(C, theme)); rails(C, g); this.boostTex = null; this.bump = []; this.mills = []; this.movers = []; this.portals = []; this.t = 0;
    for (const p of C.patches) {
      if (!p.type) continue; const y = Math.max(...p.poly.map(([x, z]) => H(x, z))) + 0.006;
      if (p.type === 'water') {
        // Water sits above any ice/sand it overlaps and gets a white foam rim so hazards always read clearly.
        const cx = p.poly.reduce((a, q) => a + q[0], 0) / p.poly.length, cz = p.poly.reduce((a, q) => a + q[1], 0) / p.poly.length;
        const rim = p.poly.map(([x, z]) => [x + Math.sign(x - cx) * 0.08, z + Math.sign(z - cz) * 0.08]);
        g.add(new THREE.Mesh(polyGeo(rim, y + 0.004), new THREE.MeshBasicMaterial({ color: 0xf4fbff, toneMapped: false })));
        const m = new THREE.Mesh(polyGeo(p.poly, y + 0.008), new THREE.MeshStandardMaterial({ color: 0x2a8ad0, emissive: 0x0a3060, roughness: 0.1, metalness: 0.3, transparent: true, opacity: 0.9 })); g.add(m); this.water = (this.water || []).concat(m); continue; }
      let mat; if (p.type === 'boost') { this.boostTex = this.boostTex || chevrons(); mat = SURF_MAT.boost(this.boostTex); } else mat = SURF_MAT[p.type]();
      const geo = polyGeo(p.poly, y); if (p.type === 'boost') { const uv = geo.attributes.uv, pa = geo.attributes.position; for (let i = 0; i < uv.count; i++) { const x = pa.getX(i), z = pa.getZ(i), d = p.dir; uv.setXY(i, (x * d[1] - z * d[0]) * 0.8, (x * d[0] + z * d[1]) * 0.8); } }
      const m = new THREE.Mesh(geo, mat); m.receiveShadow = true; g.add(m);
    }
    const stone = new THREE.MeshStandardMaterial({ color: 0xb8b0c0, roughness: 0.8, flatShading: true });
    for (const b of C.blocks) { const s = new THREE.Shape(b.map(([x, z]) => new THREE.Vector2(x, -z))), geo = new THREE.ExtrudeGeometry(s, { depth: 0.4, bevelEnabled: true, bevelSize: 0.04, bevelThickness: 0.04, bevelSegments: 1 }); geo.rotateX(-Math.PI / 2); const m = new THREE.Mesh(geo, stone); m.position.y = H(b[0][0], b[0][1]); m.castShadow = true; g.add(m); }
    const [cx, cz] = C.h.cup, cy = H(cx, cz);
    const cup = new THREE.Mesh(new THREE.CircleGeometry(CUP_R, 32), new THREE.MeshBasicMaterial({ color: 0x0a0a0a })); cup.rotation.x = -Math.PI / 2; cup.position.set(cx, cy + 0.008, cz); g.add(cup);
    const rim = new THREE.Mesh(new THREE.RingGeometry(CUP_R, CUP_R + 0.03, 32), new THREE.MeshBasicMaterial({ color: 0xffffff })); rim.rotation.x = -Math.PI / 2; rim.position.set(cx, cy + 0.009, cz); g.add(rim);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.6, 8), new THREE.MeshStandardMaterial({ color: 0xffffff })); pole.position.set(cx, cy + 0.8, cz); pole.castShadow = true; g.add(pole);
    const fg = new THREE.PlaneGeometry(0.6, 0.38, 12, 4); fg.translate(0.3, 0, 0); this.flagPos = fg.attributes.position.array.slice();
    this.flag = new THREE.Mesh(fg, new THREE.MeshStandardMaterial({ color: theme, emissive: theme, emissiveIntensity: 0.4, side: THREE.DoubleSide })); this.flag.position.set(cx + 0.02, cy + 1.38, cz); this.flag.castShadow = true; g.add(this.flag);
    const [tx, tz] = C.h.tee, tee = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.02, 0.6), new THREE.MeshStandardMaterial({ color: 0x3a8a3a, roughness: 1 })); tee.position.set(tx, H(tx, tz) + 0.01, tz); tee.receiveShadow = true; g.add(tee);
    this.obstacles(C, H);
  }
  obstacles(C, H) {
    const g = this.g;
    for (const m of C.mills) {
      const y = H(m.c[0], m.c[1]), grp = new THREE.Group(); grp.position.set(m.c[0], y, m.c[1]); g.add(grp);
      const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 0.9, 12), new THREE.MeshStandardMaterial({ color: 0xfff0d8, roughness: 0.7 })); tower.position.y = 0.45; tower.castShadow = true; grp.add(tower);
      const roof = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.4, 12), new THREE.MeshStandardMaterial({ color: 0xd04a3a })); roof.position.y = 1.1; roof.castShadow = true; grp.add(roof);
      const rot = new THREE.Group(); grp.add(rot); const n = m.arms || 2, armMat = new THREE.MeshStandardMaterial({ color: 0x7a4a2a, roughness: 0.7 }), sail = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, side: THREE.DoubleSide });
      for (let k = 0; k < n; k++) { const a = (k * Math.PI * 2) / n, arm = new THREE.Mesh(new THREE.BoxGeometry(m.L, 0.12, 0.1), armMat); arm.position.set(Math.cos(a) * m.L / 2, 0.08, Math.sin(a) * m.L / 2); arm.rotation.y = -a; arm.castShadow = true; rot.add(arm);
        const s = new THREE.Mesh(new THREE.PlaneGeometry(m.L * 0.7, 0.3), sail); s.position.set(Math.cos(a) * m.L * 0.55, 0.3, Math.sin(a) * m.L * 0.55); s.rotation.y = -a; rot.add(s); }
      this.mills.push({ m, rot });
    }
    for (const m of C.movers) {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(m.half[0] * 2, 0.4, m.half[1] * 2), new THREE.MeshStandardMaterial({ color: 0xffa040, emissive: 0x803000, emissiveIntensity: 0.3, roughness: 0.5 }));
      mesh.castShadow = true; g.add(mesh); this.movers.push({ m, mesh, y: H(m.a[0], m.a[1]) + 0.2 });
    }
    for (const u of C.bumpers) {
      const grp = new THREE.Group(), y = H(u.c[0], u.c[1]); grp.position.set(u.c[0], y, u.c[1]); g.add(grp);
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(u.r, u.r * 1.05, 0.28, 24), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4 })); stem.position.y = 0.14; stem.castShadow = true; grp.add(stem);
      const top = new THREE.Mesh(new THREE.SphereGeometry(u.r * 1.1, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xff4fa0, emissive: 0xff2080, emissiveIntensity: 0.4 })); top.position.y = 0.28; top.scale.y = 0.6; grp.add(top);
      this.bump.push({ u, grp, top, k: 0 });
    }
    for (const p of C.portals) for (const [pt, col] of [[p.a, 0xb060ff], [p.b, 0x40e0ff]]) {
      const y = H(pt[0], pt[1]), ring = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.05, 10, 40), new THREE.MeshBasicMaterial({ color: col, toneMapped: false })); ring.rotation.x = -Math.PI / 2; ring.position.set(pt[0], y + 0.05, pt[1]); g.add(ring);
      const disc = new THREE.Mesh(new THREE.CircleGeometry(0.32, 32), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.45, toneMapped: false })); disc.rotation.x = -Math.PI / 2; disc.position.set(pt[0], y + 0.02, pt[1]); g.add(disc); this.portals.push({ ring, disc });
    }
  }
  pulseBumper(x, z) { let best = null, bd = 1e9; for (const b of this.bump) { const d = Math.hypot(b.u.c[0] - x, b.u.c[1] - z); if (d < bd) { bd = d; best = b; } } if (best && bd < best.u.r + BALL_R + 0.2) best.k = 1; }
  update(dt, t) {
    this.t += dt; const C = this.C;
    for (const { m, rot } of this.mills) rot.rotation.y = -C.millAngle(m, t);
    for (const { m, mesh, y } of this.movers) { const [x, z] = C.moverPos(m, t); mesh.position.set(x, y, z); }
    for (const b of this.bump) { b.k = Math.max(0, b.k - dt * 4); b.grp.scale.setScalar(1 + b.k * 0.25); b.top.material.emissiveIntensity = 0.4 + b.k * 1.5; }
    for (const p of this.portals) { p.ring.rotation.z += dt * 2; p.disc.material.opacity = 0.35 + Math.sin(this.t * 4) * 0.15; }
    if (this.boostTex) this.boostTex.offset.y -= dt * 1.5;
    const pa = this.flag.geometry.attributes.position; for (let i = 0; i < pa.count; i++) { const x = this.flagPos[i * 3]; pa.setZ(i, Math.sin(x * 9 - this.t * 6) * 0.05 * x / 0.6); } pa.needsUpdate = true;
  }
  dispose() { this.g.parent.remove(this.g); this.g.traverse((o) => { o.geometry?.dispose(); if (o.material) [].concat(o.material).forEach((m) => { m.map?.dispose(); m.dispose(); }); }); }
}

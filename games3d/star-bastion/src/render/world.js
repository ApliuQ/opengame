// Arena: metal tile grid on an alien moon, glowing path ribbons, the core crystal, rift portals, starfield, planet and nebula sky.
import * as THREE from 'three';
import { GRID, TILE, CORE } from '../sim/data.js';
import { toWorld, PATH } from '../sim/map.js';

export function buildWorld(scene, quality) {
  const half = (GRID * TILE) / 2;
  scene.fog = new THREE.FogExp2(0x070a1a, 0.0065);
  // Sky dome with nebula gradient.
  const sky = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { t: { value: 0 } },
    vertexShader: 'varying vec3 v; void main(){ v = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: `varying vec3 v; uniform float t;
      float h(vec3 p){ return fract(sin(dot(p, vec3(12.9898,78.233,45.164)))*43758.5453); }
      float n(vec3 p){ vec3 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z); }
      void main(){ float a = n(v*3.+t*.01)*.5+n(v*7.)*.3+n(v*15.)*.2; vec3 c = mix(vec3(.01,.015,.05), vec3(.18,.05,.32), smoothstep(.45,.85,a)*.8);
        c = mix(c, vec3(.02,.25,.4), smoothstep(.6,.95,n(v*4.+5.))*.5); c *= .6 + .4*smoothstep(-.2,.6,v.y); gl_FragColor = vec4(c,1.); }` }));
  scene.add(sky);
  const starG = new THREE.BufferGeometry(), sp = [];
  for (let i = 0; i < 2500; i++) { const u = Math.random() * 2 - 1, a = Math.random() * Math.PI * 2, r = Math.sqrt(1 - u * u); if (u < -0.1) continue; sp.push(r * Math.cos(a) * 800, u * 800, r * Math.sin(a) * 800); }
  starG.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
  scene.add(new THREE.Points(starG, new THREE.PointsMaterial({ color: 0xffffff, size: 1.6, sizeAttenuation: false, fog: false })));
  const planet = new THREE.Mesh(new THREE.SphereGeometry(140, 48, 32), new THREE.MeshStandardMaterial({ color: 0x3a5aa8, emissive: 0x0a1430, roughness: 0.9, fog: false }));
  planet.position.set(-380, 160, -620); scene.add(planet);
  const ringP = new THREE.Mesh(new THREE.RingGeometry(170, 250, 96), new THREE.MeshBasicMaterial({ color: 0x9ab8ff, transparent: true, opacity: 0.25, side: THREE.DoubleSide, fog: false }));
  ringP.position.copy(planet.position); ringP.rotation.set(1.2, 0.3, 0.2); scene.add(ringP);

  scene.add(new THREE.HemisphereLight(0x7a94ff, 0x201828, 0.75));
  const sun = new THREE.DirectionalLight(0xfff0e0, 2.2); sun.position.set(-30, 50, 20); sun.castShadow = true;
  const sz = quality === 'low' ? 1024 : 2048; sun.shadow.mapSize.set(sz, sz); Object.assign(sun.shadow.camera, { left: -half - 6, right: half + 6, top: half + 6, bottom: -half - 6, near: 1, far: 140 }); sun.shadow.bias = -0.0005;
  scene.add(sun);

  // Moon surface beyond the grid.
  const g = new THREE.PlaneGeometry(400, 400, 80, 80).rotateX(-Math.PI / 2), pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) { const x = pos.getX(i), z = pos.getZ(i), d = Math.max(Math.abs(x), Math.abs(z)); const k = Math.max(0, d - half - 2) / 30; pos.setY(i, -0.6 + Math.min(1, k) * (Math.sin(x * 0.11) * Math.cos(z * 0.09) * 6 + Math.sin(x * 0.03 + z * 0.05) * 9) * Math.min(1, k)); }
  g.computeVertexNormals();
  const ground = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0x35313f, roughness: 0.95, metalness: 0.05 })); ground.receiveShadow = true; scene.add(ground);

  // Buildable tile plates (instanced) + path ribbons. Rebuilt whenever paths grow.
  const plateGeo = new THREE.BoxGeometry(TILE * 0.94, 0.4, TILE * 0.94).translate(0, -0.2, 0);
  const plates = new THREE.InstancedMesh(plateGeo, new THREE.MeshStandardMaterial({ color: 0x56627e, roughness: 0.5, metalness: 0.55 }), GRID * GRID);
  plates.receiveShadow = true; scene.add(plates);
  const pathGeo = new THREE.BoxGeometry(TILE, 0.12, TILE).translate(0, -0.3, 0);
  const pathMesh = new THREE.InstancedMesh(pathGeo, new THREE.MeshStandardMaterial({ color: 0x1a2236, emissive: 0x0c3a52, roughness: 0.6, metalness: 0.3 }), GRID * GRID);
  pathMesh.receiveShadow = true; scene.add(pathMesh);
  const lineGeo = new THREE.BoxGeometry(0.18, 0.05, TILE).translate(0, -0.2, 0);
  const lines = new THREE.InstancedMesh(lineGeo, new THREE.MeshBasicMaterial({ color: 0x3ae8ff, toneMapped: false }), GRID * GRID * 2); scene.add(lines);
  const flow = new THREE.InstancedMesh(new THREE.ConeGeometry(0.28, 0.6, 3).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xff5ae0, toneMapped: false, transparent: true, opacity: 0.8 }), 400); scene.add(flow);
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(1, 1, 1), V = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0), C = new THREE.Color();
  let sim = null;
  function rebuild(s) {
    sim = s; let np = 0, nl = 0, nt = 0;
    for (let z = 0; z < GRID; z++) for (let x = 0; x < GRID; x++) {
      const v = s.map.get(x, z);
      if (v === PATH) { M.makeTranslation(toWorld(x), 0, toWorld(z)); pathMesh.setMatrixAt(np++, M); continue; }
      if (x === CORE.x && z === CORE.z) continue;
      const shade = 0.82 + ((x * 7 + z * 13) % 5) * 0.045; M.makeTranslation(toWorld(x), 0, toWorld(z)); plates.setMatrixAt(nt, M); plates.setColorAt(nt++, C.setRGB(shade, shade, shade * 1.05));
    }
    for (const p of s.map.paths) for (let i = 0; i < p.pts.length - 1; i++) {
      const a = p.pts[i], b = p.pts[i + 1], dx = b[0] - a[0], dz = b[1] - a[1], ang = Math.atan2(dx, dz);
      for (const side of [-1, 1]) { const ox = Math.cos(ang) * side * 0.85, oz = -Math.sin(ang) * side * 0.85; Q.setFromAxisAngle(Y, ang); M.compose(V.set((a[0] + b[0]) / 2 + ox, 0, (a[1] + b[1]) / 2 + oz), Q, S); if (nl < lines.count) lines.setMatrixAt(nl++, M); }
    }
    pathMesh.count = np; plates.count = nt; lines.count = nl;
    pathMesh.instanceMatrix.needsUpdate = plates.instanceMatrix.needsUpdate = lines.instanceMatrix.needsUpdate = true; if (plates.instanceColor) plates.instanceColor.needsUpdate = true;
    rifts.forEach((r, i) => { const p = s.map.paths[i]; r.visible = !!p; if (p) r.position.set(p.pts[0][0], 0, p.pts[0][1]); });
  }
  // Core crystal with orbiting rings.
  const core = new THREE.Group(); core.position.set(toWorld(CORE.x), 0, toWorld(CORE.z)); scene.add(core);
  const base = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.6, 0.8, 8), new THREE.MeshStandardMaterial({ color: 0x8090b0, metalness: 0.9, roughness: 0.3 })); base.position.y = 0.2; base.castShadow = true; core.add(base);
  const crystalMat = new THREE.MeshStandardMaterial({ color: 0x5ae8ff, emissive: 0x2ad0ff, emissiveIntensity: 2.2, metalness: 0.2, roughness: 0.15, transparent: true, opacity: 0.92 });
  const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(1, 0), crystalMat); crystal.scale.set(0.8, 1.6, 0.8); crystal.position.y = 2.4; crystal.castShadow = true; core.add(crystal);
  const orbit = [0, 1, 2].map((i) => { const m = new THREE.Mesh(new THREE.TorusGeometry(1.6 + i * 0.35, 0.05, 8, 64), new THREE.MeshBasicMaterial({ color: 0x7af0ff, toneMapped: false })); m.position.y = 2.4; core.add(m); return m; });
  const coreLight = new THREE.PointLight(0x4ae0ff, 30, 16, 1.6); coreLight.position.y = 3; core.add(coreLight);
  // Rift portals at each path spawn.
  const rifts = [0, 1, 2, 3].map(() => {
    const r = new THREE.Group(); r.visible = false; scene.add(r);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.4, 0.16, 10, 48), new THREE.MeshBasicMaterial({ color: 0xff3ad0, toneMapped: false })); ring.position.y = 1.7; r.add(ring);
    const disc = new THREE.Mesh(new THREE.CircleGeometry(1.3, 40), new THREE.MeshBasicMaterial({ color: 0x40104a, transparent: true, opacity: 0.85, side: THREE.DoubleSide })); disc.position.y = 1.7; r.add(disc);
    const l = new THREE.PointLight(0xff3ad0, 14, 10, 1.6); l.position.y = 1.7; r.add(l); r.userData = { ring, disc }; return r;
  });
  const rockMat = new THREE.MeshStandardMaterial({ color: 0x48424f, roughness: 0.9, flatShading: true });
  for (let i = 0; i < (quality === 'low' ? 40 : 110); i++) {
    const a = Math.random() * Math.PI * 2, d = half + 6 + Math.random() * 70, m = new THREE.Mesh(new THREE.DodecahedronGeometry(1 + Math.random() * 3.5, 0), rockMat);
    m.position.set(Math.cos(a) * d, -0.5, Math.sin(a) * d); m.rotation.set(Math.random(), Math.random(), Math.random()); m.scale.y = 0.6 + Math.random() * 0.8; m.castShadow = true; scene.add(m);
  }
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + (i * Math.PI) / 2, m = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.5, 14, 6), new THREE.MeshStandardMaterial({ color: 0x6a7490, metalness: 0.8, roughness: 0.4 }));
    m.position.set(Math.cos(a) * (half + 12), 7, Math.sin(a) * (half + 12)); m.castShadow = true; scene.add(m);
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.4, 12, 8), new THREE.MeshBasicMaterial({ color: 0xff4a4a, toneMapped: false })); tip.position.set(m.position.x, 14.2, m.position.z); scene.add(tip);
  }
  const P = { x: 0, z: 0, dx: 0, dz: 0 };
  return {
    rebuild, core, crystal,
    update(dt, time, hpK) {
      sky.material.uniforms.t.value = time;
      crystal.rotation.y = time * 0.8; crystal.position.y = 2.4 + Math.sin(time * 2) * 0.15; crystalMat.emissiveIntensity = 1.2 + hpK * 1.4 + Math.sin(time * 3) * 0.2;
      crystalMat.emissive.setHSL(0.53 - (1 - hpK) * 0.5, 1, 0.5); coreLight.color.copy(crystalMat.emissive);
      orbit.forEach((m, i) => { m.rotation.x = time * (0.6 + i * 0.3) + i; m.rotation.y = time * (0.4 + i * 0.2); });
      rifts.forEach((r, i) => { r.userData.ring.rotation.z = time * (2 + i); r.userData.disc.material.opacity = 0.7 + Math.sin(time * 5 + i) * 0.15; r.rotation.y = Math.sin(time * 0.3 + i) * 0.4; });
      if (!sim) return;
      let n = 0;
      for (const p of sim.map.paths) for (let d = (time * 2.2) % 4; d < p.len && n < 400; d += 4) { sim.map.posAt(p, d, P); Q.setFromAxisAngle(Y, Math.atan2(P.dx, P.dz)); M.compose(V.set(P.x, 0.02, P.z), Q, S); flow.setMatrixAt(n++, M); }
      flow.count = n; flow.instanceMatrix.needsUpdate = true;
    }
  };
}

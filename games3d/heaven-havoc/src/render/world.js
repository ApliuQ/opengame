// Heavenly courtyard: gradient sky, cloud sea, marble arena with gold rim, vermilion pillars, Southern Heaven Gate and distant palaces.
import * as THREE from 'three';
import { CFG } from '../sim/sim.js';

const Q = { low: { shadow: 1024, puffs: 300 }, medium: { shadow: 2048, puffs: 600 }, high: { shadow: 2048, puffs: 900 }, ultra: { shadow: 4096, puffs: 1400 } };
const std = (c, o = {}) => new THREE.MeshStandardMaterial(Object.assign({ color: c, roughness: 0.6 }, o));
function marbleTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 1024; const g = c.getContext('2d');
  g.fillStyle = '#7a7f8c'; g.fillRect(0, 0, 1024, 1024);
  for (let i = 0; i < 9000; i++) { g.fillStyle = `rgba(${60 + Math.random() * 80},${60 + Math.random() * 80},${70 + Math.random() * 90},${Math.random() * 0.12})`; g.fillRect(Math.random() * 1024, Math.random() * 1024, 2 + Math.random() * 30, 1 + Math.random() * 3); }
  g.strokeStyle = 'rgba(30,30,40,.5)'; g.lineWidth = 3;
  for (let i = 0; i <= 8; i++) { g.beginPath(); g.moveTo(i * 128, 0); g.lineTo(i * 128, 1024); g.stroke(); g.beginPath(); g.moveTo(0, i * 128); g.lineTo(1024, i * 128); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(7, 7); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
export function buildArena(scene, quality = 'high') {
  const q = Q[quality] || Q.high, R = CFG.arenaR;
  scene.fog = new THREE.Fog(0xf3d9b0, 90, 420);
  const sky = new THREE.Mesh(new THREE.SphereGeometry(800, 32, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: 'varying vec3 vP; void main(){ float h = vP.y; vec3 c = mix(vec3(1.0,0.86,0.62), vec3(0.36,0.55,0.92), smoothstep(0.0,0.6,h)); c = mix(vec3(1.0,0.78,0.5), c, smoothstep(-0.2,0.05,h)); gl_FragColor = vec4(c,1.0); }' }));
  scene.add(sky);
  scene.add(new THREE.HemisphereLight(0xfff0d8, 0x8a7060, 1.1));
  const sun = new THREE.DirectionalLight(0xffe2b0, 2.6); sun.castShadow = true; sun.shadow.mapSize.set(q.shadow, q.shadow);
  Object.assign(sun.shadow.camera, { left: -40, right: 40, top: 40, bottom: -40, near: 1, far: 200 }); sun.shadow.bias = -0.0005; scene.add(sun, sun.target);
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(1600, 1600, 1, 1).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ uniforms: { t: { value: 0 } }, fog: false, transparent: true,
    vertexShader: 'varying vec2 vW; void main(){ vec4 w = modelMatrix * vec4(position,1.0); vW = w.xz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `uniform float t; varying vec2 vW; float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
      void main(){ vec2 p = vW * 0.02 + vec2(t * 0.02, t * 0.01); float v = n(p) * 0.5 + n(p * 2.3) * 0.3 + n(p * 5.1) * 0.2;
        vec3 c = mix(vec3(0.72,0.66,0.66), vec3(0.88,0.85,0.84), v); float far = smoothstep(200.0, 760.0, length(vW)); gl_FragColor = vec4(mix(c, vec3(1.0,0.84,0.6), far), 1.0); }` }));
  sea.position.y = -6; scene.add(sea);
  const floor = new THREE.Mesh(new THREE.CircleGeometry(R + 1.5, 96).rotateX(-Math.PI / 2), std(0xffffff, { map: marbleTexture(), roughness: 0.35, metalness: 0.05 }));
  floor.receiveShadow = true; scene.add(floor);
  const gold = std(0xffc24a, { metalness: 0.85, roughness: 0.3, emissive: 0x6a3a00, emissiveIntensity: 0.5 }), red = std(0xb22a1e, { roughness: 0.5 }), tile = std(0x2a4a5a, { roughness: 0.55 }), jade = std(0x8ad0b0, { roughness: 0.3, metalness: 0.1 });
  const rim = new THREE.Mesh(new THREE.TorusGeometry(R + 1.5, 0.35, 8, 128).rotateX(Math.PI / 2), gold); rim.position.y = 0.15; scene.add(rim);
  const base = new THREE.Mesh(new THREE.CylinderGeometry(R + 1.6, R - 6, 6, 96, 1, true), std(0xd8cdb8, { roughness: 0.7, side: THREE.DoubleSide })); base.position.y = -3; scene.add(base);
  const inlay = new THREE.Mesh(new THREE.RingGeometry(9.6, 10.2, 96).rotateX(-Math.PI / 2), gold); inlay.position.y = 0.02; scene.add(inlay);
  const inlay2 = new THREE.Mesh(new THREE.RingGeometry(30, 30.5, 128).rotateX(-Math.PI / 2), gold); inlay2.position.y = 0.02; scene.add(inlay2);
  const pillarG = new THREE.CylinderGeometry(0.9, 1.05, 14, 16), capG = new THREE.CylinderGeometry(1.5, 1.1, 1.2, 16), baseG = new THREE.CylinderGeometry(1.4, 1.6, 0.8, 16);
  const NP = 20, occluders = [];
  for (let i = 0; i < NP; i++) {
    const a = (i / NP) * Math.PI * 2; if (Math.abs(Math.sin(a) + 1) < 0.08) continue;
    const x = Math.cos(a) * (R + 4), z = Math.sin(a) * (R + 4);
    const fade = z > 0, mats = fade ? [red, gold, jade].map((m) => Object.assign(m.clone(), { transparent: true })) : [red, gold, jade];
    const p = new THREE.Mesh(pillarG, mats[0]); p.position.set(x, 7, z); p.castShadow = true; scene.add(p);
    const c = new THREE.Mesh(capG, mats[1]); c.position.set(x, 14.4, z); scene.add(c);
    const b = new THREE.Mesh(baseG, mats[2]); b.position.set(x, 0.4, z); scene.add(b);
    if (fade) occluders.push({ x, z, mats, o: 1 });
  }
  const gate = new THREE.Group(), W = 9;
  for (const sd of [-1, 1]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.4, 22, 12), red); p.position.set(sd * W, 11, 0); p.castShadow = true; gate.add(p); }
  const beam = new THREE.Mesh(new THREE.BoxGeometry(W * 2 + 8, 2.6, 2), red); beam.position.y = 18; gate.add(beam);
  const roof = new THREE.Mesh(new THREE.CylinderGeometry(3, 14, 4, 4, 1).rotateY(Math.PI / 4), tile); roof.scale.set(1.6, 1, 0.45); roof.position.y = 21.5; gate.add(roof);
  const plaque = new THREE.Mesh(new THREE.BoxGeometry(9, 3, 0.5), gold); plaque.position.set(0, 15.2, 1.1); gate.add(plaque);
  gate.position.set(0, 0, -(R + 5)); scene.add(gate);
  const palace = new THREE.Group();
  for (let i = 0; i < 9; i++) {
    const a = -Math.PI / 2 + (i - 4) * 0.28, d = 170 + (i % 3) * 50, h = 18 + (i % 4) * 9, g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(26, h, 18), red); body.position.y = h / 2; g.add(body);
    for (let k = 0; k < 2; k++) { const r = new THREE.Mesh(new THREE.CylinderGeometry(6 - k * 2, 22 - k * 6, 6, 4, 1).rotateY(Math.PI / 4), tile); r.scale.set(1.3, 1, 0.9); r.position.y = h + 3 + k * 6; g.add(r); }
    g.position.set(Math.cos(a) * d, -14 + (i % 2) * 6, Math.sin(a) * d); g.lookAt(0, g.position.y, 0); palace.add(g);
  }
  scene.add(palace);
  const puffG = new THREE.IcosahedronGeometry(1, 1), puffs = new THREE.InstancedMesh(puffG, std(0xffffff, { roughness: 1, emissive: 0xfff0e0, emissiveIntensity: 0.25 }), q.puffs), m4 = new THREE.Matrix4(), qq = new THREE.Quaternion(), v = new THREE.Vector3(), s = new THREE.Vector3();
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < q.puffs; i++) {
    const a = rnd() * Math.PI * 2, d = R + 10 + Math.pow(rnd(), 0.7) * 260, k = 3 + rnd() * 9;
    puffs.setMatrixAt(i, m4.compose(v.set(Math.cos(a) * d, -7 + rnd() * 4, Math.sin(a) * d), qq, s.set(k * 1.6, k * 0.6, k)));
  }
  scene.add(puffs);
  return {
    sun,
    update(dt, time, focus, player) {
      sea.material.uniforms.t.value = time; sky.position.copy(focus);
      sun.position.set(focus.x + 40, 70, focus.z + 25); sun.target.position.set(focus.x, 0, focus.z);
      for (const oc of occluders) {
        let want = 1;
        if (player) {
          const ax = player.x, az = player.z, bx = focus.x - ax, bz = focus.z - az, L = bx * bx + bz * bz || 1;
          const t = Math.max(0, Math.min(1, ((oc.x - ax) * bx + (oc.z - az) * bz) / L)), dx = ax + bx * t - oc.x, dz = az + bz * t - oc.z;
          if (dx * dx + dz * dz < 16) want = 0.18;
        }
        oc.o += (want - oc.o) * Math.min(1, dt * 8);
        for (const m of oc.mats) { m.opacity = oc.o; m.depthWrite = oc.o > 0.95; }
      }
    }
  };
}

// Sky Isles backdrop: sunset sky dome, sun with soft shadows, cloud puffs orbiting outside the play area and distant floating islands with trees.
import * as THREE from 'three';

export function buildWorld(scene, quality) {
  const U = { top: { value: new THREE.Color(0x3a78d8) }, mid: { value: new THREE.Color(0xffc8a0) }, bot: { value: new THREE.Color(0x8a70c0) } };
  scene.add(new THREE.Mesh(new THREE.SphereGeometry(500, 32, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: U,
    vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: 'uniform vec3 top, mid, bot; varying vec3 vD; void main(){ float y = vD.y; vec3 c = y > 0.0 ? mix(mid, top, pow(min(1.0, y * 2.2), 0.7)) : mix(mid, bot, min(1.0, -y * 3.0)); float sun = pow(max(0.0, dot(vD, normalize(vec3(-0.5, 0.25, -0.8)))), 60.0); gl_FragColor = vec4(c + vec3(1.0, 0.85, 0.6) * sun * 1.5, 1.0); }' })));
  scene.fog = new THREE.Fog(0xf0c8b0, 40, 160);
  scene.add(new THREE.HemisphereLight(0xcfe0ff, 0x6a5040, 1.1));
  const sun = new THREE.DirectionalLight(0xfff0d8, 2.4); sun.position.set(-12, 22, -10); sun.castShadow = quality !== 'low';
  const S = sun.shadow; S.mapSize.set(quality === 'high' ? 2048 : 1024, quality === 'high' ? 2048 : 1024); S.camera.left = S.camera.bottom = -16; S.camera.right = S.camera.top = 16; S.camera.near = 1; S.camera.far = 80; S.bias = -0.0005; S.normalBias = 0.02;
  scene.add(sun, sun.target);
  const puff = new THREE.SphereGeometry(1, 12, 8), cm = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffe0d0, emissiveIntensity: 0.35, roughness: 1, flatShading: true });
  const N = quality === 'low' ? 60 : 140, clouds = new THREE.InstancedMesh(puff, cm, N), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), data = [];
  let k = 0; for (let c = 0; c < N / 7; c++) { const a = Math.random() * Math.PI * 2, r = 35 + Math.random() * 70, cx = Math.cos(a) * r, cz = Math.sin(a) * r, cy = -6 + Math.random() * 18;
    for (let p = 0; p < 7 && k < N; p++, k++) { const x = cx + (Math.random() - 0.5) * 9, z = cz + (Math.random() - 0.5) * 4; data.push({ a: Math.atan2(z, x), r: Math.hypot(x, z), y: cy + Math.random() * 1.5, s: 1.5 + Math.random() * 2.5 }); } }
  clouds.count = k; scene.add(clouds);
  const isl = new THREE.Group(), rock = new THREE.MeshStandardMaterial({ color: 0x6a5a70, flatShading: true, roughness: 1 }), grass = new THREE.MeshStandardMaterial({ color: 0x78c060, roughness: 1, flatShading: true }), leaf = new THREE.MeshStandardMaterial({ color: 0x3a9a50, flatShading: true });
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2 + Math.random() * 0.3, r = 45 + Math.random() * 60, s = 2 + Math.random() * 4, gI = new THREE.Group(); gI.position.set(Math.cos(a) * r, -8 + Math.random() * 16, Math.sin(a) * r);
    const top = new THREE.Mesh(new THREE.CylinderGeometry(s, s * 0.9, 0.6, 9), grass), base = new THREE.Mesh(new THREE.ConeGeometry(s * 0.9, s * 2.2, 9), rock); base.rotation.x = Math.PI; base.position.y = -s * 1.1 - 0.3; gI.add(top, base);
    for (let t = 0; t < 3; t++) { const tr = new THREE.Mesh(new THREE.ConeGeometry(0.5 * s / 3, 1.8 * s / 3, 7), leaf); tr.position.set((Math.random() - 0.5) * s, 0.3 + 0.9 * s / 3, (Math.random() - 0.5) * s); gI.add(tr); }
    gI.userData = { a, r, y: gI.position.y, ph: Math.random() * 6 }; isl.add(gI);
  }
  scene.add(isl);
  const seaU = { uT: { value: 0 } };
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(900, 900), new THREE.ShaderMaterial({ fog: false, uniforms: seaU, transparent: true, depthWrite: false,
    vertexShader: 'varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `uniform float uT; varying vec2 vP; float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
      void main(){ vec2 p = vP * 0.03 + vec2(uT * 0.01, 0.0); float c = n(p) * 0.5 + n(p * 2.3) * 0.3 + n(p * 5.1) * 0.2; float d = length(vP) / 450.0;
        vec3 col = mix(vec3(0.62,0.55,0.85), vec3(1.0,0.93,0.9), smoothstep(0.35, 0.75, c)); col = mix(col, vec3(0.94,0.78,0.72), smoothstep(0.2, 1.0, d)); gl_FragColor = vec4(col, 1.0); }` }));
  sea.rotation.x = -Math.PI / 2; sea.position.y = -22; scene.add(sea);
  return {
    sun,
    focus(x, z) { sun.position.set(x - 12, 22, z - 10); sun.target.position.set(x, 0, z); },
    update(dt, t) {
      for (let i = 0; i < k; i++) { const d = data[i]; d.a += dt * 0.006; m4.compose(new THREE.Vector3(Math.cos(d.a) * d.r, d.y, Math.sin(d.a) * d.r), q, new THREE.Vector3(d.s * 1.4, d.s * 0.7, d.s)); clouds.setMatrixAt(i, m4); }
      clouds.instanceMatrix.needsUpdate = true; seaU.uT.value = t;
      for (const gI of isl.children) gI.position.y = gI.userData.y + Math.sin(t * 0.4 + gI.userData.ph) * 0.5;
    }
  };
}

// Deep-space backdrop: nebula sky shader, warp starfield streaming past, a ringed planet and beat-reactive lighting.
import * as THREE from 'three';

export function buildWorld(scene, quality) {
  scene.background = new THREE.Color(0x02030a); scene.fog = new THREE.Fog(0x05061a, 40, 110);
  const U = { uT: { value: 0 }, uCol: { value: new THREE.Color(0x60d0ff) }, uBeat: { value: 0 } };
  const sky = new THREE.Mesh(new THREE.SphereGeometry(400, 32, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: U,
    vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `uniform float uT; uniform vec3 uCol; uniform float uBeat; varying vec3 vD;
      float h(vec3 p){ return fract(sin(dot(p, vec3(12.9898,78.233,37.719))) * 43758.5453); }
      float n3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
        return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z); }
      void main(){ vec3 d = vD; float n = n3(d*3.0 + vec3(0.0,0.0,uT*0.02)) * 0.6 + n3(d*7.0 - vec3(uT*0.03)) * 0.3 + n3(d*15.0) * 0.1;
        float neb = smoothstep(0.45, 0.85, n); vec3 c = vec3(0.01,0.012,0.04) + uCol * neb * (0.35 + uBeat*0.15) + vec3(0.5,0.1,0.6) * smoothstep(0.6,0.95,n) * 0.25;
        c += vec3(0.04,0.02,0.08) * (1.0 - abs(d.y)); gl_FragColor = vec4(c, 1.0); }` }));
  scene.add(sky);
  const N = quality === 'low' ? 1200 : 3000, pos = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) { const a = Math.random() * Math.PI * 2, r = 6 + Math.random() * 40; pos.set([Math.cos(a) * r, Math.sin(a) * r * 0.7 + 4, -Math.random() * 160], i * 3); }
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const stars = new THREE.Points(sg, new THREE.PointsMaterial({ size: 0.18, color: 0xcfe4ff, transparent: true, opacity: 0.9, depthWrite: false, toneMapped: false, fog: false })); scene.add(stars);
  const planet = new THREE.Mesh(new THREE.SphereGeometry(18, 48, 32), new THREE.MeshStandardMaterial({ color: 0x6a50c0, emissive: 0x2a1460, roughness: 0.7 }));
  planet.position.set(-38, 10, -95); scene.add(planet);
  const ring = new THREE.Mesh(new THREE.RingGeometry(23, 34, 96), new THREE.MeshBasicMaterial({ color: 0x9a80ff, side: THREE.DoubleSide, transparent: true, opacity: 0.18, toneMapped: false, fog: false }));
  ring.position.copy(planet.position); ring.rotation.set(1.2, 0.3, 0.2); scene.add(ring);
  const moon = new THREE.Mesh(new THREE.SphereGeometry(3, 24, 16), new THREE.MeshStandardMaterial({ color: 0xa0b0d0, roughness: 0.9 })); moon.position.set(30, 18, -80); scene.add(moon);
  scene.add(new THREE.HemisphereLight(0x8090ff, 0x200830, 0.8));
  const key = new THREE.DirectionalLight(0xffffff, 1.6); key.position.set(10, 20, 10); scene.add(key);
  const glow = new THREE.PointLight(0x60d0ff, 30, 30, 1.5); glow.position.set(0, 3, 1); scene.add(glow);
  return {
    setColor(c) { U.uCol.value.setHex(c); glow.color.setHex(c); ring.material.color.setHex(c).lerp(new THREE.Color(0x8080ff), 0.5); },
    update(dt, t, speed, beat, od) {
      U.uT.value += dt; U.uBeat.value = beat; const p = sg.attributes.position.array, v = (speed * (od ? 2.2 : 1)) * dt;
      for (let i = 2; i < p.length; i += 3) { p[i] += v; if (p[i] > 8) p[i] -= 168; } sg.attributes.position.needsUpdate = true;
      planet.rotation.y += dt * 0.05; ring.rotation.z += dt * 0.02; glow.intensity = 20 + beat * 40 + (od ? 30 : 0); stars.material.size = 0.18 + beat * 0.06 + (od ? 0.1 : 0);
    }
  };
}

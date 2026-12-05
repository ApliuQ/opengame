// Pastel diorama world: gradient sky dome, shallow animated sea, warm key light with soft shadows and drifting low-poly clouds.
import * as THREE from 'three';

export function buildWorld(scene, quality) {
  scene.background = new THREE.Color(0xbfe6f4); scene.fog = new THREE.Fog(0xcdebf4, 40, 120);
  const sky = new THREE.Mesh(new THREE.SphereGeometry(300, 32, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: 'varying vec3 vD; void main(){ float h = clamp(vD.y*1.4+0.2,0.0,1.0); vec3 c = mix(vec3(0.93,0.89,0.80), vec3(0.45,0.72,0.92), h); gl_FragColor = vec4(c,1.0); }' }));
  scene.add(sky);
  const hemi = new THREE.HemisphereLight(0xdff2ff, 0x6a7a50, 1.1); scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff0d8, 2.6); sun.castShadow = quality !== 'low'; sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -22, right: 22, top: 22, bottom: -22, near: 1, far: 80 }); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.02; scene.add(sun, sun.target);
  const seaGeo = new THREE.PlaneGeometry(400, 400, 1, 1); seaGeo.rotateX(-Math.PI / 2);
  const seaMat = new THREE.MeshStandardMaterial({ color: 0x5ab6d6, roughness: 0.25, metalness: 0.05 });
  const U = { uTime: { value: 0 } };
  seaMat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = U.uTime;
    sh.vertexShader = 'varying vec3 vWp;\n' + sh.vertexShader.replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\n vWp = (modelMatrix * vec4(transformed,1.0)).xyz;');
    sh.fragmentShader = 'uniform float uTime; varying vec3 vWp;\n' + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      float w = sin(vWp.x*0.9+uTime*0.8)*sin(vWp.z*0.8-uTime*0.6) + sin((vWp.x+vWp.z)*1.7+uTime*1.3)*0.5;
      diffuseColor.rgb += vec3(0.08,0.1,0.1) * smoothstep(0.7,1.4,w);`);
  };
  const sea = new THREE.Mesh(seaGeo, seaMat); sea.position.y = -0.22; sea.receiveShadow = true; scene.add(sea);
  const cloudMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, flatShading: true, transparent: true, opacity: 0.92 });
  const clouds = [];
  for (let i = 0; i < 14; i++) {
    const g = new THREE.Group();
    for (let k = 0; k < 4; k++) { const b = new THREE.Mesh(new THREE.IcosahedronGeometry(1 + Math.random() * 0.9, 0), cloudMat); b.position.set(k * 1.3 - 2, Math.random() * 0.5, Math.random() * 1.2); b.scale.y = 0.6; g.add(b); }
    const a = Math.random() * Math.PI * 2, d = 18 + Math.random() * 40; g.position.set(Math.cos(a) * d, 9 + Math.random() * 6, Math.sin(a) * d); g.userData.v = 0.3 + Math.random() * 0.4; scene.add(g); clouds.push(g);
  }
  return {
    sun,
    update(dt, time, target) {
      U.uTime.value = time;
      sun.position.set(target.x + 14, 26, target.z + 10); sun.target.position.copy(target);
      sea.position.x = target.x; sea.position.z = target.z; sky.position.set(target.x, 0, target.z);
      for (const c of clouds) { c.position.x += c.userData.v * dt; if (c.position.x - target.x > 60) c.position.x -= 120; }
    }
  };
}

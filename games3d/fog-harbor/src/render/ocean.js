// Gerstner-wave ocean: a camera-following grid displaced in the vertex shader of a standard PBR material, with crest foam and depth tint.
import * as THREE from 'three';

const WAVES = [[0.9, 0.42, 38, 0.55], [-0.5, 0.86, 22, 0.32], [0.2, -0.98, 13, 0.18], [-0.95, -0.3, 7, 0.09]].map(([dx, dz, L, A]) => {
  const l = Math.hypot(dx, dz), k = (Math.PI * 2) / L; return { dx: dx / l, dz: dz / l, k, A, w: Math.sqrt(9.8 * k), Q: 0.5 };
});
export function waveHeight(x, z, t, amp = 1) {
  let y = 0; for (const w of WAVES) y += w.A * amp * Math.sin(w.k * (w.dx * x + w.dz * z) - w.w * t); return y;
}
export function makeOcean(scene, quality) {
  const seg = quality === 'low' ? 140 : quality === 'medium' ? 220 : 300, size = 520;
  const geo = new THREE.PlaneGeometry(size, size, seg, seg); geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshStandardMaterial({ color: 0x1a4a5a, roughness: 0.18, metalness: 0.05, envMapIntensity: 0.9 });
  const U = { uTime: { value: 0 }, uOff: { value: new THREE.Vector2() }, uAmp: { value: 1 }, uDeep: { value: new THREE.Color(0x0a2a3a) }, uShallow: { value: new THREE.Color(0x2a8a9a) }, uFoam: { value: new THREE.Color(0xdff6ff) } };
  const wv = WAVES.map((w) => `vec4(${w.dx.toFixed(4)},${w.dz.toFixed(4)},${w.k.toFixed(5)},${w.A.toFixed(4)})`).join(',');
  const ww = WAVES.map((w) => w.w.toFixed(5)).join(',');
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = `uniform float uTime; uniform vec2 uOff; uniform float uAmp; varying float vH; varying vec2 vW;
      const vec4 WV[4] = vec4[4](${wv}); const float WW[4] = float[4](${ww});\n` + sh.vertexShader
      .replace('#include <beginnormal_vertex>', `vec2 wp = position.xz + uOff; vec3 disp = vec3(0.0); vec3 nrm = vec3(0.0, 1.0, 0.0);
        for (int i = 0; i < 4; i++) { vec4 w = WV[i]; float a = w.w * uAmp; float ph = w.z * dot(w.xy, wp) - WW[i] * uTime; float c = cos(ph), s = sin(ph);
          disp += vec3(0.5 * a * w.x * c, a * s, 0.5 * a * w.y * c); nrm += vec3(-w.x * w.z * a * c, -0.5 * w.z * a * s, -w.y * w.z * a * c); }
        vec3 objectNormal = normalize(nrm); vH = disp.y; vW = wp;`)
      .replace('#include <begin_vertex>', 'vec3 transformed = position + disp;');
    sh.fragmentShader = `uniform vec3 uDeep; uniform vec3 uShallow; uniform vec3 uFoam; uniform float uTime; varying float vH; varying vec2 vW;\n` + sh.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
        float crest = smoothstep(0.55, 1.05, vH); float n = 0.5 + 0.25 * sin(vW.x * 0.9 + uTime * 0.7) * sin(vW.y * 1.1 - uTime * 0.5) + 0.25 * sin((vW.x - vW.y) * 2.3 + uTime);
        diffuseColor.rgb = mix(uDeep, uShallow, smoothstep(-0.8, 0.9, vH)); diffuseColor.rgb = mix(diffuseColor.rgb, uFoam, crest * (0.55 + 0.45 * n));`);
  };
  const mesh = new THREE.Mesh(geo, mat); mesh.receiveShadow = true; scene.add(mesh);
  const step = size / seg;
  return {
    mesh, uniforms: U,
    update(t, cam, night, amp) {
      const sx = Math.round(cam.x / step) * step, sz = Math.round(cam.z / step) * step;
      mesh.position.set(sx, 0, sz); U.uOff.value.set(sx, sz); U.uTime.value = t; U.uAmp.value = amp;
      U.uDeep.value.setRGB(0.04 - 0.03 * night, 0.16 - 0.1 * night, 0.22 - 0.1 * night);
      U.uShallow.value.setRGB(0.16 - 0.1 * night, 0.5 - 0.3 * night, 0.56 - 0.3 * night);
      U.uFoam.value.setRGB(0.85 - 0.45 * night, 0.95 - 0.45 * night, 1 - 0.4 * night);
    }
  };
}

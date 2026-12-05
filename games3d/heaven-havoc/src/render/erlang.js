// Erlang Shen: silver-armoured humanoid with a third eye, winged helmet, black cape and a three-pointed double-edged glaive.
import * as THREE from 'three';
import { buildHumanoid, mat } from '../../../staff-legend/src/render/rig.js';

const sphere = new THREE.SphereGeometry(1, 16, 12), cone = new THREE.ConeGeometry(1, 1, 8), box = new THREE.BoxGeometry(1, 1, 1), cyl = new THREE.CylinderGeometry(1, 1, 1, 12);
function part(geo, m, sx, sy, sz, x = 0, y = 0, z = 0) {
  const p = new THREE.Mesh(geo, m); p.scale.set(sx, sy, sz); p.position.set(x, y, z); p.castShadow = true; return p;
}
function marker(parent, name, rig, x, y, z) { const o = new THREE.Object3D(); o.position.set(x, y, z); parent.add(o); rig[name] = o; }

function head(h, s, M) {
  h.add(part(sphere, M.skin, 0.15 * s, 0.17 * s, 0.15 * s, 0, 0.11 * s, 0.01 * s));
  h.add(part(sphere, M.dark, 0.155 * s, 0.1 * s, 0.15 * s, 0, 0.17 * s, -0.02 * s));
  for (const x of [-1, 1]) h.add(part(sphere, M.dark, 0.022 * s, 0.012 * s, 0.01 * s, x * 0.055 * s, 0.13 * s, 0.14 * s));
  h.add(part(sphere, M.third, 0.016 * s, 0.04 * s, 0.012 * s, 0, 0.19 * s, 0.145 * s));
  const helm = part(sphere, M.armor, 0.17 * s, 0.11 * s, 0.17 * s, 0, 0.23 * s, -0.01 * s); h.add(helm);
  h.add(part(cyl, M.gold, 0.172 * s, 0.03 * s, 0.172 * s, 0, 0.2 * s, -0.01 * s));
  const crest = part(cone, M.gold, 0.035 * s, 0.22 * s, 0.035 * s, 0, 0.42 * s, 0); h.add(crest);
  h.add(part(sphere, M.plume, 0.05 * s, 0.05 * s, 0.05 * s, 0, 0.55 * s, -0.01 * s));
  for (const x of [-1, 1]) {
    const wing = part(box, M.gold, 0.02 * s, 0.2 * s, 0.09 * s, x * 0.2 * s, 0.3 * s, -0.02 * s); wing.rotation.z = -x * 0.55; h.add(wing);
  }
}

function glaive(rig, s) {
  const M = rig.mats, w = new THREE.Group(); rig.j.handR.add(w); rig.weapon = w;
  const L = 2.5 * s;
  w.add(part(cyl, M.dark, 0.03 * s, L, 0.03 * s));
  w.add(part(cyl, M.gold, 0.05 * s, 0.12 * s, 0.05 * s, 0, L / 2, 0));
  w.add(part(cone, M.steel, 0.07 * s, 0.5 * s, 0.025 * s, 0, L / 2 + 0.31 * s, 0));
  for (const x of [-1, 1]) {
    const b = part(cone, M.steel, 0.045 * s, 0.3 * s, 0.02 * s, x * 0.1 * s, L / 2 + 0.17 * s, 0); b.rotation.z = -x * 0.25; w.add(b);
  }
  w.add(part(sphere, M.plume, 0.06 * s, 0.08 * s, 0.06 * s, 0, L / 2 - 0.08 * s, 0));
  w.add(part(cone, M.gold, 0.04 * s, 0.16 * s, 0.04 * s, 0, -L / 2 - 0.06 * s, 0)).rotation.x = Math.PI;
  w.rotation.x = Math.PI / 2;
  marker(w, 'tip', rig, 0, L / 2 + 0.55 * s, 0); marker(w, 'tail', rig, 0, -L / 2, 0); marker(w, 'mid', rig, 0, L * 0.3, 0);
}

export function makeErlang() {
  const armor = mat(0xc9ced8, { metalness: 0.85, roughness: 0.28 });
  const gold = mat(0xd9a43a, { metalness: 0.85, roughness: 0.3, emissive: 0x3a2400, emissiveIntensity: 0.4 });
  const M = {
    fur: armor, armor, gold, bracer: gold, skin: mat(0xe8c4a0), dark: mat(0x15141a), steel: mat(0xe4ecf4, { metalness: 0.95, roughness: 0.18 }),
    cloth: mat(0x1d2440, { roughness: 0.85 }), pants: mat(0x22232c, { roughness: 0.8 }), wrap: gold,
    eye: new THREE.MeshStandardMaterial({ color: 0xffd060, emissive: 0xffc040, emissiveIntensity: 2 }),
    third: new THREE.MeshStandardMaterial({ color: 0xff3020, emissive: 0xff2010, emissiveIntensity: 3.5 }),
    plume: mat(0xc0281e, { roughness: 0.9 }),
    cape: new THREE.MeshStandardMaterial({ color: 0x1a1a24, roughness: 0.9, side: THREE.DoubleSide })
  };
  const r = buildHumanoid({ scale: 1.3, mats: M, head, bulk: 1.1, weapon: glaive });
  r.mats = M; return r;
}

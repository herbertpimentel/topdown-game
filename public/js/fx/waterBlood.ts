// Sangue na água: em vez de mancha fixa, uma nuvem na superfície que se espalha, clareia e some.
import * as THREE from 'three';
import { S } from '../core/state.js';
import { WATER, wetAt, PI, TAU } from '/shared/core.js';
import { R, pick, isTouch } from '../core/util.js';
import { planeGeo } from '../render/materials.js';
import { wAdd } from '../world/worldState.js';

const MAX = isTouch ? 40 : 90;
// nuvem de bordas macias e irregulares
function cloudTex(rgb) {
  const s = 128, c = document.createElement('canvas'); c.width = c.height = s; const g = c.getContext('2d');
  for (let i = 0; i < 16; i++) {
    const a = R(0, TAU), d = R(0, 30), r = R(14, 32), x = 64 + Math.cos(a) * d, y = 64 + Math.sin(a) * d, gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, `rgba(${rgb},.4)`); gr.addColorStop(1, `rgba(${rgb},0)`); g.fillStyle = gr; g.fillRect(0, 0, s, s);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
let tex = null;
const drop = k => { k.m.removeFromParent(); k.m.material.dispose(); };
// skip: o próprio objeto que caiu, para ele não contar como apoio
export const overWater = (x, z, y, skip = null) => S.pools.some(p => x > p.x0 && x < p.x1 && z > p.z0 && z < p.z1) && wetAt(x, z, y, skip ? S.obsList.filter(o => o !== skip) : S.obsList) > 0;
// s: tamanho que a mancha teria no chão; quanto maior, mais tempo leva para se dissolver
export function waterBlood(x, z, s, dark = false) {
  tex ||= { red: [0, 1, 2].map(() => cloudTex('120,8,8')), dark: [0, 1].map(() => cloudTex('62,58,16')) };
  const m = new THREE.Mesh(planeGeo, new THREE.MeshStandardMaterial({ map: pick(dark ? tex.dark : tex.red), transparent: true, opacity: 0, depthWrite: false, roughness: 1 }));
  m.rotation.set(-PI / 2, 0, R(0, TAU)); m.position.set(x, WATER.level + .014 + Math.random() * .01, z); m.scale.set(s, s, 1); m.renderOrder = 4; m.userData.mark = 1; wAdd(m);
  S.stains.push({ m, s, t: 0, d: Math.min(8, 1.4 + s * 3.5) * R(.85, 1.15), vx: R(-.06, .06), vz: R(-.06, .06), spin: R(-.12, .12) }); if (S.stains.length > MAX) drop(S.stains.shift());
}
export function updateWaterBlood(dt) {
  for (let i = S.stains.length - 1; i >= 0; i--) {
    const q = S.stains[i], k = (q.t += dt) / q.d; if (k >= 1) { drop(q); S.stains.splice(i, 1); continue; }
    const s = q.s * (.7 + 2 * Math.sqrt(k)); q.m.scale.set(s, s, 1); q.m.position.x += q.vx * dt; q.m.position.z += q.vz * dt; q.m.rotation.z += q.spin * dt;
    q.m.material.opacity = Math.min(1, q.t * 8) * Math.pow(1 - k, 1.4) * .95;
  }
}

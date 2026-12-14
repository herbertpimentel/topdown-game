// Posicionamento de modelos dos kits 3D (encaixe pela caixa), quarteirões e postes.
import { S } from '../core/state.js';
import * as THREE from 'three';
import { PI } from '/shared/core.js';
import { planeGeo } from '../render/materials.js';
import { wAdd, cube } from './worldState.js';
import { KIT, ASSETS } from '../assets/assets.js';

/* ---------- cidade com kits 3D ---------- */
function kitPlace(src, x, y, z, k, ry, L) {
  // centraliza pelo bbox (x/z) e apoia a base no chão; k pode ser escalar ou [kx, ky, kz]
  if (!src) return null; const m = src.clone(true), K = Array.isArray(k) ? k : [k, k, k], S = src.userData.size, mn = src.userData.min; ry = ry || 0;
  m.scale.set(K[0], K[1], K[2]); m.rotation.y = ry;
  const cx = (mn.x + S.x / 2) * K[0], cz = (mn.z + S.z / 2) * K[2], c = Math.cos(ry), s = Math.sin(ry);
  m.position.set(x - (cx * c + cz * s), y - mn.y * K[1], z - (-cx * s + cz * c)); wAdd(m); if (L) L.push(m); return m;
}
// encaixa o modelo numa caixa w×h×d (já girada): base no chão, centro no meio
const KA = n => ASSETS.kit[n], STAIR_R = window.STAIR_R ?? 0;
// repete um modelo ao longo do lado comprido da caixa (paredes, cercas, gôndolas)
function tileRow(names, x, y, z, w, h, d, unit, L, rx = 0, rz = PI / 2) {
  const hz = w >= d, len = hz ? w : d, n = Math.max(1, Math.round(len / unit)), nm = [].concat(names);
  for (let i = 0; i < n; i++) { const of = -len / 2 + (i + .5) * len / n; kitFit(KA(nm[(Math.random() * nm.length) | 0]), hz ? x + of : x, y, hz ? z : z + of, hz ? len / n : w, h, hz ? d : len / n, hz ? rx : rz, L); }
}
function tileGrid(name, x, y, z, w, h, d, unit, L, ry = 0) {
  const nx = Math.max(1, Math.round(w / unit)), nz = Math.max(1, Math.round(d / unit));
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) kitFit(KA(name), x - w / 2 + (i + .5) * w / nx, y, z - d / 2 + (j + .5) * d / nz, w / nx, h, d / nz, ry, L);
}
function kitFit(src, x, y, z, w, h, d, ry, L, keep) {
  if (!src) return null; const S = src.userData.size, q = Math.abs(Math.sin(ry || 0)) > .5, W = q ? d : w, D = q ? w : d;
  let kx = W / S.x, kz = D / S.z, ky = h ? h / S.y : Math.min(kx, kz);
  if (keep) { const u = Math.min(kx, kz); kx = kz = u; if (!h) ky = u; }
  return kitPlace(src, x, y, z, [kx, ky, kz], ry, L);
}
// quarteirão: preenche a área do prédio com prédios do kit (alturas variadas); bordas finas do mapa crescem para fora
function skyline(o, L, r0) {
  let { x, z, w, d } = o; const pk = arr => arr[r0() * arr.length | 0];
  if (w < 1.6 && Math.abs(x) > 15) { x += Math.sign(x) * 4.5; w = 10; }
  if (d < 1.6 && Math.abs(z) > 70) { z += Math.sign(z) * 4.5; d = 10; }
  cube(x, .08, z, w, .16, d, '#34323a', null, L);
  const nx = Math.max(1, Math.round(w / 6)), nz = Math.max(1, Math.round(d / 6)), cw = w / nx, cd = d / nz, ind = r0() < .35;
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
    const src = ASSETS.kit[pk(ind ? KIT.ind : KIT.com)]; if (!src) continue; const S = src.userData.size;
    let k = Math.min(cw / S.x, cd / S.z) * .97; k = Math.min(k, 11 / S.y); const ry = (r0() < .5 ? 0 : PI) * (S.x > S.z * 1.2 || S.z > S.x * 1.2 ? 1 : (r0() * 4 | 0) / 2);
    kitPlace(src, x - w / 2 + cw * (i + .5), 0, z - d / 2 + cd * (j + .5), k, ry, L);
  }
}
// poste com braço apontando para a rua, lâmpada acesa e reflexo no chão molhado
const glowTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.4, 'rgba(255,255,255,.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
S.lampGlows = []; S.lampSpots = [];
function streetLamp(o, L, r0) {
  const dx = Math.abs(o.x) > 3 ? -Math.sign(o.x) : 0, dz = dx ? 0 : 1, ry = Math.atan2(-dx, -dz), src = ASSETS.kit[r0() < .5 ? 'roads/light-curved' : 'roads/light-square'];
  const k = 6.4; kitPlace(src, o.x, 0, o.z, k, ry, L);
  const tx = o.x + dx * 1.15, tz = o.z + dz * 1.15, ty = src ? src.userData.size.y * k - .35 : 4;
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(.18, 10, 8), new THREE.MeshBasicMaterial({ color: 0xfff0c8 })); bulb.position.set(tx, ty, tz); wAdd(bulb); L.push(bulb);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffc070, transparent: true, opacity: .55, blending: THREE.AdditiveBlending, depthWrite: false })); halo.scale.set(2.2, 2.2, 1); halo.position.set(tx, ty, tz); wAdd(halo); L.push(halo);
  // reflexo comprido no asfalto molhado (estica na direção da câmera)
  const ref = new THREE.Mesh(planeGeo, new THREE.MeshBasicMaterial({ map: glowTex, color: 0xffb860, transparent: true, opacity: .5, blending: THREE.AdditiveBlending, depthWrite: false })); ref.rotation.x = -PI / 2; ref.scale.set(1.6, 6.5, 1); ref.position.set(tx, .03, tz + 2.6); wAdd(ref);
  const pool = new THREE.Mesh(planeGeo, new THREE.MeshBasicMaterial({ map: glowTex, color: 0xffa850, transparent: true, opacity: .35, blending: THREE.AdditiveBlending, depthWrite: false })); pool.rotation.x = -PI / 2; pool.scale.set(7, 7, 1); pool.position.set(tx, .025, tz); wAdd(pool);
  S.lampGlows.push(halo, ref, pool); S.lampSpots.push({ x: tx, y: ty - .2, z: tz });
}
// decoração sem colisão: cones, luz de obra, arbustos, bueiro, papéis, calçada com meio-fio, toldos, letreiros e neon

export { kitPlace, KA, STAIR_R, tileRow, tileGrid, kitFit, skyline, glowTex, streetLamp };

// Carga dos modelos do jogo. Tudo vem da biblioteca (library.js: um FBX e um JSON por objeto, em assets-src).
// ASSETS.kit guarda modelos avulsos registrados por fora da biblioteca, pelo nome (userData.size e userData.min = caixa).
import * as THREE from 'three';
import { GRAD } from '../render/materials.js';
import { loadAssets } from './library.js';

const ASSETS = { kit: {} }, toonCache = new Map();
function toonify(root) {
  root.traverse(o => {
    if (!o.isMesh) return; o.castShadow = true; o.receiveShadow = true;
    const m = o.material; let t = toonCache.get(m.uuid);
    if (!t) { t = new THREE.MeshToonMaterial({ map: m.map || null, color: m.color ? m.color.clone() : 0xffffff, gradientMap: GRAD, vertexColors: m.vertexColors, transparent: m.transparent || m.opacity < 1, opacity: m.opacity, side: m.side, depthWrite: !(m.transparent || m.opacity < 1) }); toonCache.set(m.uuid, t); }
    o.material = t;
  });
  return root;
}
export { ASSETS, loadAssets, toonify };

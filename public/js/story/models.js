// Modelos da narrativa (public/assets/historia, gerados por tools/story-assets.mjs). Entram na biblioteca como 'historia/<nome>'.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { GRAD } from '../render/materials.js';
import { ASSETS } from '../assets/assets.js';

const cache = new Map();   // um material por nome: todos os modelos dividem a mesma paleta
function material(m) {
  const key = m.name + m.color.getHexString(); if (cache.has(key)) return cache.get(key);
  const glow = m.userData.raw?.glow, o = { color: m.color, transparent: m.opacity < 1, opacity: m.opacity, depthWrite: m.opacity >= 1 }, t = glow ? new THREE.MeshBasicMaterial(o) : new THREE.MeshToonMaterial({ ...o, gradientMap: GRAD });
  t.name = m.name; cache.set(key, t); return t;
}
export async function loadStoryModels() {
  const loader = new GLTFLoader(), names = await (await fetch('/assets/historia/lista.json')).json();
  await Promise.all(names.map(async n => {
    const g = (await loader.loadAsync(`/assets/historia/${n}.glb`)).scene; g.traverse(m => { if (m.isMesh) { m.material = material(m.material); m.castShadow = m.receiveShadow = true; } });
    const b = new THREE.Box3().setFromObject(g); g.userData.size = b.getSize(new THREE.Vector3()); g.userData.min = b.min.clone(); ASSETS.kit['historia/' + n] = g;
  }));
}
// cópia pronta para a cena; tint troca o material cor1
export function storyModel(name, tint = null) {
  const src = ASSETS.kit['historia/' + name]; if (!src) return null; const g = src.clone(true);
  if (tint) { const t = new THREE.MeshToonMaterial({ color: tint, gradientMap: GRAD }); g.traverse(m => { if (m.isMesh && m.material.name === 'cor1') m.material = t; }); }
  return g;
}

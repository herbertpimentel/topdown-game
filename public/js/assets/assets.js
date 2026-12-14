// Biblioteca de assets: lista dos kits Kenney, carregamento dos GLB e conversão para toon.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { PI } from '/shared/core.js';
import { GRAD } from '../render/materials.js';

/* ---------- personagens: bonecos cartunescos montados por peças (avatar.js); armas e carros Kenney (CC0) ---------- */
// armas: Weapon Pack da Kenney (CC0), low-poly de armas reais
const GUN = { pistol: 'pistol', smg: 'uzi', rifle: 'machinegun', shotgun: 'shotgun', sniper: 'sniper', lmg: 'machinegunLauncher', rpg: 'rocketlauncher', enemy: 'uziLong', ally: 'machinegun' };
const GUN_FLIP = window.GUN_FLIP ?? 0, GUN_DY = .55;
const GUN_LEN = { pistol: .42, smg: .55, rifle: .8, shotgun: .75, sniper: 1.05, lmg: .95, rpg: 1, enemy: .75, ally: .75 };
const CARS = [];
// kits de cidade da Kenney (CC0): prédios, carros, postes, obras, árvores
const MODULAR = ['block', 'door', 'door-window', 'window', 'windows', 'window-large', 'window-awnings', 'window-wide', 'window-door-window', 'window-balcony', 'window-sill',
  'windows-sills', 'window-wide-sill', 'windows-round', 'window-left-sill', 'window-right-sill'].map(k => 'modular/building-' + k)
  .concat(['roof-flat-top', 'detail-ac-a', 'detail-ac-b', 'roof-flat-detail-a', 'roof-flat-detail-b', 'roof-flat-detail-c'].map(k => 'modular/' + k));
// KayKit City Builder Bits (CC0, Kay Lousberg): prédios coloridos, carros e mobiliário de rua
const KAY = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'].map(k => `building_${k}_withoutBase`)
  .concat(['car_sedan', 'car_taxi', 'car_police', 'car_hatchback', 'car_stationwagon', 'streetlight', 'trafficlight_A', 'trafficlight_B', 'dumpster', 'bench', 'bush', 'firehydrant', 'trash_A', 'trash_B', 'box_A', 'box_B', 'watertower']);
const KIT = {
  mod: MODULAR,
  com: [...'abcdefghijklmn'].map(k => 'commercial/building-' + k).concat(['commercial/building-skyscraper-a', 'commercial/building-skyscraper-b', 'commercial/building-skyscraper-c']),
  ind: [...'abcdfhkmpq'].map(k => 'industrial/building-' + k),
  cars: ['car_sedan', 'car_taxi', 'car_police', 'car_hatchback', 'car_stationwagon'].map(k => 'kay/' + k),
  props: ['roads/light-curved', 'roads/light-square', 'roads/construction-cone', 'roads/construction-barrier', 'roads/construction-light', 'suburban/tree-large', 'suburban/tree-small', 'nature/tree_oak', 'nature/tree_default', 'nature/tree_detailed', 'nature/plant_bushLarge', 'nature/plant_bush', 'nature/plant_bushDetailed', 'suburban/planter', 'suburban/fence-1x4',
    'building/wall', 'building/plating-wide', 'building/door-rotate-square-a', 'building/door-rotate-square-b', 'roads/dumpster', 'roads/road-straight', 'roads/road-side', 'roads/traffic-light', 'roads/electricity-pole', 'roads/road-sign-empty', 'commercial/detail-parasol-a', 'furniture/bench',
    'shop/shelf-boxes', 'shop/shelf-bags', 'shop/freezers-standing', 'shop/cash-register', 'shop/display-cans',
    'survival/box', 'survival/box-large', 'survival/box-large-open', 'survival/barrel', 'survival/chest', 'survival/fence',
    'building/column-wide', 'building/stairs-closed', 'building/floor', 'furniture/chair', 'furniture/kitchenCabinet', 'furniture/trashcan', 'roads/construction-fence', 'roads/tile-high', 'industrial/shipping-container-a', 'industrial/shipping-container-b', 'industrial/shipping-container-c', 'shop/wall-window', 'commercial/detail-awning-wide', 'roads/light-square']
};
const ASSETS = { guns: {}, cars: {}, kit: {} }; let assetsReady = false;
const toonCache = new Map();
function toonify(root) {
  root.traverse(o => {
    if (!o.isMesh) return; o.castShadow = true; o.receiveShadow = true;
    const m = o.material; let t = toonCache.get(m.uuid);
    if (!t) { t = new THREE.MeshToonMaterial({ map: m.map || null, color: m.color ? m.color.clone() : 0xffffff, gradientMap: GRAD, transparent: m.transparent || m.opacity < 1, opacity: m.opacity, side: m.side, depthWrite: !(m.transparent || m.opacity < 1) }); toonCache.set(m.uuid, t); }
    o.material = t;
  });
  return root;
}
async function loadAssets() {
  const loader = new GLTFLoader(), load = u => loader.loadAsync(u);
  await Promise.all([
    ...Object.entries(GUN).map(async ([w, b]) => { const g = await load(`/assets/kenney/weapons/${b}.glb`), sc = toonify(g.scene), grp = new THREE.Group(); if (GUN_FLIP) sc.rotation.y = PI; const bb = new THREE.Box3().setFromObject(sc); sc.position.y = -bb.min.y - (bb.max.y - bb.min.y) * GUN_DY; grp.add(sc); ASSETS.guns[w] = grp; }),
    load('/assets/kenney/weapons/grenade.glb').then(g => { const sc = toonify(g.scene), k = .28 / new THREE.Box3().setFromObject(sc).getSize(new THREE.Vector3()).y; sc.scale.setScalar(k / .9); const gg = new THREE.Group(); gg.add(sc); ASSETS.grenade = gg; }),
    ...KAY.map(async v => { const g = await load(`/assets/kaykit/city/${v}.gltf`); toonify(g.scene); const b = new THREE.Box3().setFromObject(g.scene); g.scene.userData.size = b.getSize(new THREE.Vector3()); g.scene.userData.min = b.min.clone(); ASSETS.kit['kay/' + v] = g.scene; }),
    ...Object.values(KIT).flat().filter(v => !v.startsWith('kay/')).map(async v => { const g = await load(`/assets/kenney/${v}.glb`); toonify(g.scene); const b = new THREE.Box3().setFromObject(g.scene); g.scene.userData.size = b.getSize(new THREE.Vector3()); g.scene.userData.min = b.min.clone(); ASSETS.kit[v] = g.scene; })
  ]);
  for (const [w, g] of Object.entries(ASSETS.guns)) { const b = new THREE.Box3().setFromObject(g); g.userData.s = GUN_LEN[w] / (b.max.z - b.min.z); g.userData.z0 = b.min.z * g.userData.s; }
  assetsReady = true;
}

export { GUN_LEN, KIT, ASSETS, loadAssets };

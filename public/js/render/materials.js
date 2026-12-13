// Materiais e geometrias compartilhados (toon shading).
import { S } from '../core/state.js';
import * as THREE from 'three';
import { ZONES, PI } from '/shared/core.js';
import { scene } from './renderer.js';
import { floorTex, asphaltTex } from './textures.js';

/* ---------- materiais e geometrias ---------- */
const geoBox = new THREE.BoxGeometry(1, 1, 1), planeGeo = new THREE.PlaneGeometry(1, 1), cylGeo = new THREE.CylinderGeometry(.34, .34, 1, 14);
const GRAD = (() => { const t = new THREE.DataTexture(new Uint8Array([95, 95, 95, 255, 175, 175, 175, 255, 255, 255, 255, 255]), 3, 1); t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return t; })();
const matCache = {};
const mat = (c, o = {}) => { const k = c + JSON.stringify(o); return matCache[k] || (matCache[k] = new THREE.MeshToonMaterial({ color: c, gradientMap: GRAD, ...o })); };
const PM = {
  blood: new THREE.MeshStandardMaterial({ color: 0x6e0808, roughness: .3 }), casing: new THREE.MeshStandardMaterial({ color: 0xe0b450, metalness: .6, roughness: .3, emissive: 0x4a3008 }), shell: new THREE.MeshStandardMaterial({ color: 0xb02a1e, roughness: .5 }),
  dark: mat('#2a2826'), wood: mat('#8d6c45'), grey: mat('#6f7173'), glass: mat('#9fd0e8')
};
const CRC = ['#a9814f', '#bf955f', '#8d6c45', '#d7d0c2', '#cfc6b4'], PC = ['#c23b2a', '#e0c341', '#3a6fb0', '#e8e8e8', '#3d8a4f', '#d77a2b', '#8a3b8f'];
const blobGeo = new THREE.CircleGeometry(.42, 20), blobMat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: .3, depthWrite: false });
const ringGeo = new THREE.RingGeometry(.52, .62, 28), gGeo = new THREE.SphereGeometry(.13, 10, 8), rGeo = new THREE.BoxGeometry(.13, .13, .55), trGeo = new THREE.BoxGeometry(.035, .035, 1);
const floorT = floorTex(); floorT.repeat.set(60 / 4, 184 / 4);
const tileM = new THREE.MeshToonMaterial({ map: floorT, gradientMap: GRAD }), asphaltM = new THREE.MeshToonMaterial({ map: asphaltTex(), gradientMap: GRAD });
S.ZN = ZONES.map(z => z.n); S.LEVEL = 'galpao'; S.lampLights = [];
const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 184), tileM);
floor.rotation.x = -PI / 2; floor.receiveShadow = true; scene.add(floor);
const carpetM = new THREE.MeshToonMaterial({ color: 0x9c3a2a, gradientMap: GRAD }), paintM = new THREE.MeshToonMaterial({ color: 0xf0c23a, gradientMap: GRAD });
const glassMat = new THREE.MeshPhongMaterial({ color: 0x9fd0e8, transparent: true, opacity: .28, shininess: 90, specular: 0xffffff, depthWrite: false });
const fenceMat = new THREE.MeshBasicMaterial({ color: 0xb8c0c8, transparent: true, opacity: .22, depthWrite: false });
const exitMat = new THREE.MeshBasicMaterial({ color: 0x58ff9a, transparent: true, opacity: .35, depthWrite: false });

export { geoBox, planeGeo, cylGeo, GRAD, mat, PM, blobGeo, blobMat, ringGeo, gGeo, rGeo, trGeo, tileM, asphaltM, floor, carpetM, paintM, exitMat };

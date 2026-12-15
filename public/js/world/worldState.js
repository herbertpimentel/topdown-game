// Grupo do mundo na cena e helpers para criar malhas simples.
import { S } from '../core/state.js';
import * as THREE from 'three';
import { PI } from '/shared/core.js';
import { scene } from '../render/renderer.js';
import { geoBox, planeGeo, mat } from '../render/materials.js';

/* ---------- estado do mundo no cliente ---------- */
S.world = new THREE.Group(); scene.add(S.world); S.fadeList = []; S.decoMeshes = [];
S.obsMap = new Map(); S.obsList = []; S.charMap = new Map(); S.pickMap = new Map(); S.fireMap = new Map(); S.gMap = new Map(); S.rMap = new Map();
S.parts = []; S.rested = []; S.decals = []; S.grows = []; S.rings = []; S.tracers = []; S.labels = []; S.EXIT = { x: 0, z: -75 };
S.myId = 0; S.myChar = 0; S.roster = []; let nameEls = new Map();
function wAdd(m) { S.world.add(m); return m; }
function cube(x, y, z, w, h, d, c, o, list) { const m = new THREE.Mesh(geoBox, mat(c, o)); m.scale.set(w, h, d); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; wAdd(m); if (list) list.push(m); return m; }
function flat(x, z, w, d, m, y) { const p = new THREE.Mesh(planeGeo, m); p.scale.set(w, d, 1); p.rotation.x = -PI / 2; p.position.set(x, y, z); p.receiveShadow = true; return wAdd(p); }

export { nameEls, wAdd, cube, flat };

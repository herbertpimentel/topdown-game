// Decoração sem colisão: cones, arbustos, calçadas, toldos, letreiros e neon.
import { S } from '../core/state.js';
import * as THREE from 'three';
import { PI, TAU } from '/shared/core.js';
import { R, pick } from '../core/util.js';
import { geoBox, planeGeo, GRAD, mat } from '../render/materials.js';
import { wAdd } from './worldState.js';
import { kitPlace, tileGrid, kitFit, glowTex } from './kit.js';
import { ASSETS } from '../assets/assets.js';

const texCache = {};
function signTex(text, neon, bg) {
  const key = text + neon + bg; if (texCache[key]) return texCache[key];
  const c = document.createElement('canvas'); c.width = 512; c.height = 128; const g = c.getContext('2d');
  if (bg !== 'none') { g.fillStyle = bg || '#2a2420'; g.fillRect(0, 0, 512, 128); g.strokeStyle = '#e8d8b0'; g.lineWidth = 8; g.strokeRect(6, 6, 500, 116); }
  let fs = 74; g.font = `bold ${fs}px Arial Black, Impact, sans-serif`; while (g.measureText(text).width > 460 && fs > 20) { fs -= 4; g.font = `bold ${fs}px Arial Black, Impact, sans-serif`; } g.textAlign = 'center'; g.textBaseline = 'middle';
  if (neon) { g.shadowColor = neon; g.shadowBlur = 26; g.fillStyle = neon; g.fillText(text, 256, 68); g.shadowBlur = 8; g.fillStyle = '#ffffff'; g.globalAlpha = .7; g.fillText(text, 256, 68); }
  else { g.fillStyle = '#f4efe2'; g.fillText(text, 256, 68); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return texCache[key] = t;
}
const stripeTex = (c1, c2) => { const k = 'st' + c1 + c2; if (texCache[k]) return texCache[k]; const c = document.createElement('canvas'); c.width = 128; c.height = 8; const g = c.getContext('2d'); for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? c2 : c1; g.fillRect(i * 16, 0, 16, 8); } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; return texCache[k] = t; };
const walkTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); g.fillStyle = '#8f8a82'; g.fillRect(0, 0, 128, 128); for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) { const v = 128 + Math.random() * 30 | 0; g.fillStyle = `rgb(${v},${v - 4},${v - 10})`; g.fillRect(i * 64 + 3, j * 64 + 3, 58, 58); } const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return t; })();
const manholeTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); g.fillStyle = '#26262a'; g.beginPath(); g.arc(64, 64, 62, 0, TAU); g.fill(); g.strokeStyle = '#4a4a50'; g.lineWidth = 5; for (let i = -40; i <= 40; i += 16) { g.beginPath(); g.moveTo(64 + i, 14); g.lineTo(64 + i, 114); g.stroke(); g.beginPath(); g.moveTo(14, 64 + i); g.lineTo(114, 64 + i); g.stroke(); } g.lineWidth = 7; g.beginPath(); g.arc(64, 64, 58, 0, TAU); g.stroke(); return new THREE.CanvasTexture(c); })();
function buildDeco(D) {
  const { k, x, z, y = 0, a = 0 } = D, w = D.w || 1, d = D.d || 1;
  const rotXZ = (lx, lz) => [x + lx * Math.cos(a) + lz * Math.sin(a), z - lx * Math.sin(a) + lz * Math.cos(a)];
  if (k === 'cone') kitPlace(ASSETS.kit['roads/construction-cone'], x, y, z, 6.5, a);
  else if (k === 'work_light') { kitPlace(ASSETS.kit['roads/construction-light'], x, y, z, 6.5, a); const h = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffa020, transparent: true, opacity: .7, blending: THREE.AdditiveBlending, depthWrite: false })); h.scale.set(1.2, 1.2, 1); h.position.set(x, y + 1.45, z); wAdd(h); S.blinkers.push(h); }
  else if (k === 'bush') { const src = ASSETS.kit[pick(['kay/bush', 'kay/bush', 'nature/plant_bushLarge'])]; kitPlace(src, x, y, z, (D.s || 1) * 1.4 / src.userData.size.x, R(0, TAU)); }
  else if (k === 'planter_box') { const src = ASSETS.kit['suburban/planter']; kitPlace(src, x, y, z, (D.s || 1) * 1.6 / src.userData.size.x, a); }
  else if (k === 'manhole') { const m = new THREE.Mesh(new THREE.CircleGeometry(.55, 24), new THREE.MeshToonMaterial({ map: manholeTex, gradientMap: GRAD })); m.rotation.x = -PI / 2; m.position.set(x, y + .012, z); m.receiveShadow = true; wAdd(m); }
  else if (k === 'paper') { for (let i = 0; i < (D.s || 3); i++) { const m = new THREE.Mesh(planeGeo, mat('#e8e2d4')); m.scale.set(.32, .42, 1); m.rotation.set(-PI / 2, 0, R(0, TAU)); m.position.set(x + R(-1.5, 1.5), y + .015, z + R(-1.5, 1.5)); m.receiveShadow = true; wAdd(m); } }
  else if (k === 'sidewalk') { tileGrid('roads/tile-high', x, y, z, w, .16, d, 2); }
  else if (k === 'awning') { const hz = Math.abs(Math.cos(a)) > .5, n = Math.max(1, Math.round(w / 2.4)); for (let i = 0; i < n; i++) { const of = -w / 2 + (i + .5) * w / n, px = x + of * Math.cos(a), pz = z - of * Math.sin(a); kitFit(ASSETS.kit['commercial/detail-awning-wide'], px, (y || 2.7) - .8, pz, hz ? w / n : d, 1, hz ? d : w / n, a); } }
  else if (k === 'sign' || k === 'neon') {
    const neon = k === 'neon' ? D.c || '#ff4a7a' : null, m = new THREE.Mesh(planeGeo, k === 'neon' ? new THREE.MeshBasicMaterial({ map: signTex(D.t || 'ABERTO', neon, 'none'), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }) : new THREE.MeshToonMaterial({ map: signTex(D.t || 'LOJA', null, D.c), gradientMap: GRAD }));
    m.scale.set(w, w / 4, 1); m.position.set(x, y || 3, z); m.rotation.set(-.35, a, 0, 'YXZ'); wAdd(m); if (neon) S.blinkers.push(m);
  }
  else if (k === 'bench') kitFit(ASSETS.kit['kay/bench'] || ASSETS.kit['furniture/bench'], x, y, z, 1.8, .7, .7, a);
  else if (k === 'traffic_light') kitFit(ASSETS.kit[pick(['kay/trafficlight_A', 'kay/trafficlight_B'])] || ASSETS.kit['roads/traffic-light'], x, y, z, .9, 4.2, .8, a, null, 1);
  else if (k === 'pole') kitFit(ASSETS.kit['roads/electricity-pole'], x, y, z, 2.6, 5.5, 1, a);
  else if (k === 'road_sign') kitFit(ASSETS.kit['roads/road-sign-empty'], x, y, z, .3, 2.6, .3, a);
  else if (k === 'parasol') kitFit(ASSETS.kit['commercial/detail-parasol-a'], x, y, z, 2.2, 2.6, 2.4, a);
  else if (k === 'road') tileGrid('roads/road-straight', x, y, z, w, .02, d, D.u || 4, null, D.r ? PI / 2 : 0);
  else if (k === 'pavement') tileGrid('roads/tile-low', x, y, z, w, .03, d, D.u || 2);
  else if (k === 'bench') { const [bx, bz] = rotXZ(0, 0); const g = new THREE.Group(); g.position.set(bx, y, bz); g.rotation.y = a; wAdd(g); for (const [px, py, pz, sw, sh, sd, c] of [[0, .45, 0, 1.6, .08, .45, '#8a5a32'], [0, .75, -.2, 1.6, .3, .06, '#8a5a32'], [-.7, .22, 0, .08, .45, .4, '#2a2a2e'], [.7, .22, 0, .08, .45, .4, '#2a2a2e']]) { const m = new THREE.Mesh(geoBox, mat(c)); m.scale.set(sw, sh, sd); m.position.set(px, py, pz); m.castShadow = true; g.add(m); } }
  else if (k === 'hydrant') kitFit(ASSETS.kit['kay/firehydrant'], x, y, z, .55, .85, .5, a);
  else if (k === 'trash_can') kitFit(ASSETS.kit[pick(['kay/trash_A', 'kay/trash_B'])] || ASSETS.kit['furniture/trashcan'], x, y, z, .8, 1, .8, a, null, 1);
}

export { buildDeco };

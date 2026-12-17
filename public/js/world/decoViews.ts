// Decoração sem colisão: cones, arbustos, calçadas, toldos, letreiros e neon.
import { S } from '../core/state.js';
import * as THREE from 'three';
import { TAU } from '/shared/core.js';
import { R } from '../core/util.js';
import { planeGeo, GRAD } from '../render/materials.js';
import { wAdd } from './worldState.js';
import { put, row, grid, any } from './place.js';
import { buildGrass } from './grass.js';
import { attachSockets } from './sockets.js';
import { buildTilted } from './tilted.js';
import { has, nodeOf, sizeOf } from '../assets/library.js';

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
// Peças simples: nome da decoração -> modelo. Com variações (_a, _b), uma é sorteada
const ONE = { cone: 'rua/cone', work_light: 'rua/luz_obra', bush: 'rua/arbusto', planter_box: 'rua/floreira', manhole: 'rua/bueiro', bench: 'rua/banco', traffic_light: 'rua/semaforo', pole: 'rua/poste_eletrico', road_sign: 'rua/placa_transito', parasol: 'rua/guarda_sol', hydrant: 'rua/hidrante', trash_can: 'rua/lixeira' };
// pisos em módulos: [modelo, altura]
const FLOOR = { sidewalk: ['rua/calcada', .16], pavement: ['rua/piso', .03], road: ['rua/asfalto', .02] };
// measure: o editor precisa das medidas mesmo sem inclinação
function buildDeco(D, measure = false) { if (D.tilt || measure) buildTilted(D, make); else make(D); }
function make(D) {
  const { k, x, z, y = 0, a = 0 } = D, w = D.w || 1, d = D.d || 1;
  if (ONE[k]) { const g = put(any(ONE[k], Math.random()), x, y, z, k === 'bush' ? R(0, TAU) : a); if (g && D.s) g.scale.setScalar(D.s); attachSockets(g); }
  else if (FLOOR[k]) { (S.floors ||= []).push({ x, z, w, d, y: y + FLOOR[k][1] }); grid(FLOOR[k][0], x, y, z, w, FLOOR[k][1], d, null); }   // S.floors: altura do chão para os rastros de pneu
  else if (k === 'tall_grass') buildGrass(D);
  else if (k === 'paper') for (let i = 0; i < (D.s || 3); i++) put('rua/papel', x + R(-1.5, 1.5), y + .01, z + R(-1.5, 1.5), R(0, TAU));
  else if (k === 'awning') { const hz = Math.abs(Math.cos(a)) > .5; row('rua/toldo', x, (y || 2.7) - .8, z, hz ? w : d, 1, hz ? d : w, null, { yaw: a, tint: D.c ? { cor1: D.c } : null }); }
  else if (k === 'sign') {
    const s = w / sizeOf('rua/placa')[0], g = put('rua/placa', x, y || 3, z, a); if (!g) return; g.rotation.set(-.35, a, 0, 'YXZ'); g.scale.setScalar(s);
    const t = nodeOf(g, 'texto'), m = t && t.children.find(q => q.isMesh); if (!m) return;   // o texto é desenhado na frente da peça "texto"
    const b = m.geometry.boundingBox, f = new THREE.Mesh(planeGeo, new THREE.MeshToonMaterial({ map: signTex(D.t || 'LOJA', null, D.c), gradientMap: GRAD })); f.scale.set(b.max.x - b.min.x, b.max.y - b.min.y, 1); f.position.set((b.max.x + b.min.x) / 2, (b.max.y + b.min.y) / 2, b.max.z + .004); t.add(f);
  }
  else if (k === 'neon') {
    const m = new THREE.Mesh(planeGeo, new THREE.MeshBasicMaterial({ map: signTex(D.t || 'ABERTO', D.c || '#ff4a7a', 'none'), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    m.scale.set(w, w / 4, 1); m.position.set(x, y || 3, z); m.rotation.set(-.35, a, 0, 'YXZ'); wAdd(m); S.blinkers.push(m);
  }
  else if (has(k)) put(k, x, y, z, a);   // qualquer modelo da biblioteca pelo nome
}

export { buildDeco };

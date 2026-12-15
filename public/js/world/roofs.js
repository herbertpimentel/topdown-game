// Telhado dos ambientes (lojas, ônibus, delegacia, sala do galpão) e o que some junto com eles.
//   fora          -> telhado opaco: cobre móveis, itens e gente
//   dentro        -> o telhado fica transparente até desaparecer
//   atrás da loja -> o telhado tapa o personagem: fica translúcido, e o conteúdo some para não entregar o interior
// A transição e o teste de "tapa o personagem" são os da oclusão (occlusion.js); aqui fica só a regra dos ambientes.
// É tudo visual: o telhado não tem colisão e cada jogador vê os ambientes conforme o próprio personagem.
import { S } from '../core/state.js';
import * as THREE from 'three';
import { planeGeo, mat } from '../render/materials.js';
import { camera } from '../render/renderer.js';
import { wAdd, cube } from './worldState.js';
import { bake, kitPlace, KA } from './kit.js';
import { addOccluder } from './occlusion.js';

const STYLE = {
  loja: { top: '#56525f', edge: '#8a8490', drop: .62, rise: .3, ac: true },
  bus: { top: '#a9a39a', edge: '#8f897f', drop: .4, rise: .04 }
};
const ENTER = -.1, LEAVE = .5;   // margem em volta da planta: entra já passando da porta, sai meio metro depois (não pisca na soleira)
S.rooms = [];

function buildRoof(r) {
  const s = STYLE[r.k] || STYLE.loja, n0 = S.world.children.length, T = .42, y0 = r.h - s.drop, y1 = r.h + s.rise, cy = (y0 + y1) / 2, hh = y1 - y0;
  cube(r.x, r.h + .03, r.z, r.w, .06, r.d, s.top);
  // a testeira desce até a altura da porta e fecha o vão acima das vitrines
  for (const q of [-1, 1]) { cube(r.x, cy, r.z + q * r.d / 2, r.w + T, hh, T, s.edge); cube(r.x + q * r.w / 2, cy, r.z, T, hh, r.d - T, s.edge); }
  if (s.ac) for (const [n, u, v] of [['detail-ac-a', -.28, -.2], ['detail-ac-b', .27, .22]]) kitPlace(KA('modular/' + n), r.x + u * r.w, r.h + .06, r.z + v * r.d, 2.6, 0);
  else for (const u of [-.25, .25]) cube(r.x + u * r.w, r.h + .12, r.z, r.w > r.d ? 1.1 : .8, .14, r.w > r.d ? .8 : 1.1, s.edge);
  const L = []; bake(S.world.children.slice(n0), L, '#ffffff'); return L;
}
export function addRooms(rows) {
  for (const q of rows || []) {
    const r = { ...q, in: false, show: 1, vis: 1 }, s = STYLE[r.k] || STYLE.loja;
    r.lid = { x: r.x, z: r.z, w: r.w + .4, d: r.d + .4, y0: r.h - s.drop, h: r.h + s.rise };   // caixa do telhado, para a mira
    r.box = new THREE.Box3(new THREE.Vector3(r.x - r.lid.w / 2, r.lid.y0, r.z - r.lid.d / 2), new THREE.Vector3(r.x + r.lid.w / 2, r.lid.h, r.z + r.lid.d / 2));
    r.k = addOccluder(null, buildRoof(r), { roof: r });
    // piso escuro que cobre manchas e marcas do chão enquanto o conteúdo está escondido
    r.veil = new THREE.Mesh(planeGeo, mat('#26232c').clone()); r.veil.material.transparent = true; r.veil.rotation.x = -Math.PI / 2; r.veil.scale.set(r.w, r.d, 1); r.veil.position.set(r.x, (r.y || 0) + .07, r.z); r.veil.visible = false; wAdd(r.veil);
    S.rooms.push(r);
  }
}
const within = (r, x, z, y, m) => Math.abs(x - r.x) < r.w / 2 + m && Math.abs(z - r.z) < r.d / 2 + m && y > (r.y || 0) - .5 && y < r.h - .3;
// ambiente de que o prop é conteúdo (as paredes da volta ficam de fora)
export const roomOf = o => S.rooms.find(r => within(r, o.x, o.z, o.y0 || 0, -.4));
// ambiente em cuja fachada a placa está pregada (a placa some com o telhado)
export const facadeOf = D => S.rooms.find(r => within(r, D.x, D.z, r.y || 0, .6));
// ambiente fechado (sem o jogador) em que o ponto está
export const shutRoom = (x, z, y = 0) => S.rooms.find(r => !r.in && within(r, x, z, y, 0));
// o conteúdo daquele ponto está escondido (telhado translúcido, visto de trás)
export const tucked = (x, z, y = 0) => { const r = shutRoom(x, z, y); return !!r && r.vis < .5; };
// um telhado fechado está entre a câmera e o ponto?
const ray = new THREE.Ray(), H = new THREE.Vector3();
export function roofed(x, y, z) {
  if (tucked(x, z, y)) return true;
  ray.origin.copy(camera.position); ray.direction.set(x, y, z).sub(camera.position); const L = ray.direction.length(); ray.direction.divideScalar(L);
  return S.rooms.some(r => !r.in && r.k.op > .5 && ray.intersectBox(r.box, H) && H.distanceTo(camera.position) < L);
}
export function updateRooms(dt, x, y, z) {
  for (const r of S.rooms) {
    r.in = within(r, x, z, y, r.in ? LEAVE : ENTER);
    // saindo pela frente o telhado fecha por cima do conteúdo; o conteúdo só some se o telhado precisar abrir
    if (r.in) r.show = 1; else if (r.k.hide) r.show = 0; else if (r.k.op > .97) r.show = 1;
    if (r.vis !== r.show) { r.vis += (r.show - r.vis) * Math.min(1, dt * 14); if (Math.abs(r.vis - r.show) < .03) r.vis = r.show; r.veil.visible = r.vis < 1; r.veil.material.opacity = 1 - r.vis; }
  }
  for (const p of S.pickMap.values()) p.g.visible = !tucked(p.x, p.z, p.y);
}

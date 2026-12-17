// Ligações das paredes modulares: olha quem se encontra em cada ponta e escolhe a peça (quina, T, cruz ou ponta).
// Quando um trecho cai, o vizinho ganha a ponta quebrada.
import { S } from '../core/state.js';
import { put } from './place.js';

const KIND = { wall: 'estrutura/parede', cwall: 'estrutura/concreto' }, LINK = new Set(['wall', 'cwall', 'window', 'door']), H = Math.PI / 2;
let nodes = new Map(), count = 0;
export const resetWalls = () => { nodes = new Map(); count = 0; };
const DIR = ['x', 'Z', 'X', 'z'];   // +x, -z, -x, +z: para onde o +x do modelo aponta com 0, 1, 2 e 3 giros
// lados com vizinho -> [peça, giros]
function shape(has, broken) {
  const n = DIR.filter(d => has[d]).length; if (n === 4) return ['cruz', 0];
  if (n === 3) return ['t', { Z: 0, X: 1, z: 2, x: 3 }[DIR.find(d => !has[d])]];
  if (n === 2) { if (has.x && has.X || has.z && has.Z) return null; return ['quina', has.x ? (has.z ? 0 : 1) : has.Z ? 2 : 3]; }
  return [broken ? 'quebrada' : 'ponta', { X: 0, z: 1, x: 2, Z: 3 }[DIR.find(d => has[d])]];
}
function refresh(k) {
  if (k.mesh) { S.world.remove(k.mesh); const L = k.owner.meshes, i = L.indexOf(k.mesh); if (i >= 0) L.splice(i, 1); k.mesh = null; }
  const live = k.links.filter(q => S.obsMap.get(q.o.id) === q.o); if (live.length < k.links.length) k.broken = true; k.links = live;
  const wall = live.find(q => KIND[q.o.t]); if (!wall) return; const has = {}; for (const q of live) has[q.dir] = true;
  const r = shape(has, k.broken); if (!r) return; const o = wall.o, hh = o.h - o.y0, name = `${KIND[o.t]}_${r[0]}`;
  k.owner = o; k.mesh = put(name, k.x, o.y0, k.z, r[1] * H, null, o.meshes); if (!k.mesh) return; k.mesh.scale.y = hh / 3.2; for (const q of o.occ || []) q.op = -1;   // reaplica a transparência na peça nova
}
export function linkWalls(list) {
  const touched = new Set();
  for (const o of list) {
    if (!LINK.has(o.t) || o.tilt || o.t === 'wall' && o.m === 'solid') continue; const hz = o.w >= o.d, l = (hz ? o.w : o.d) / 2;
    for (const s of [-1, 1]) { const x = hz ? o.x + s * l : o.x, z = hz ? o.z : o.z + s * l, key = [x, z, o.y0].map(v => Math.round(v * 10)).join(); let k = nodes.get(key); if (!k) nodes.set(key, k = { x, z, links: [], mesh: null, broken: false }); k.links.push({ o, dir: hz ? (s < 0 ? 'x' : 'X') : s < 0 ? 'z' : 'Z' }); touched.add(k); }
  }
  for (const k of touched) refresh(k); count = S.obsList.length;
}
export function updateWalls() { if (S.obsList.length >= count) { count = S.obsList.length; return; } count = S.obsList.length; for (const k of nodes.values()) if (k.links.some(q => S.obsMap.get(q.o.id) !== q.o)) refresh(k); }

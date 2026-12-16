// Põe modelos da biblioteca no mundo. Regra de tamanho: o JSON diz para que caixa o modelo foi feito (size); se a caixa do
// objeto na fase for a mesma, o modelo entra sem esticar nada. Fileiras e pisos usam módulos (_1m, _2m, _4m).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { spawn, has, sizeOf, pickVariant } from '../assets/library.js';
import { S } from '../core/state.js';
import { wAdd } from './worldState.js';

const H = Math.PI / 2, odd = yaw => Math.abs(Math.sin(yaw)) > .5, snap = k => Math.abs(k - 1) < .01 ? 1 : k;
// giro que alinha o modelo à caixa w x d: usa o giro do prefab, e troca de eixo se a caixa estiver virada
export function yawOf(o, size) {
  let y = -(o.rot || 0) * H; const long = (odd(y) ? size[2] : size[0]) >= (odd(y) ? size[0] : size[2]);
  if (Math.abs(size[0] - size[2]) > .05 && Math.abs(o.w - o.d) > .05 && long !== o.w > o.d) y += H; return y;
}
// cria o modelo (sem pôr no mundo). box: [largura, altura, profundidade] no mundo, ou null para o tamanho natural
export function make(name, x, y, z, yaw = 0, box = null, tint = null) {
  const g = spawn(name, { tint }); if (!g) return null; g.position.set(x, y, z); g.rotation.y = yaw;
  if (box) { const s = sizeOf(name), [w, d] = odd(yaw) ? [box[2], box[0]] : [box[0], box[2]]; g.scale.set(snap(w / s[0]), box[1] ? snap(box[1] / s[1]) : 1, snap(d / s[2])); }
  return g;
}
export function put(name, x, y, z, yaw, box, L, tint) { const g = make(name, x, y, z, yaw, box, tint); if (g) { wAdd(g); if (L) L.push(g); } return g; }

// módulos de um comprimento: 5 m -> 2 + 2 + 1. O que sobrar (fases fora da grade) é diluído em todos
export function modules(base, len) {
  const M = [4, 2, 1].filter(m => has(`${base}_${m}m`)); if (!M.length) return [];
  const min = M[M.length - 1], out = []; let left = Math.max(min, Math.round(len / min) * min); for (const m of M) while (left >= m - 1e-6) { out.push(m); left -= m; }
  const k = len / out.reduce((a, b) => a + b, 0); let at = -len / 2; return out.map(m => { const l = m * k, r = { name: `${base}_${m}m`, at: at + l / 2, len: l }; at += l; return r; });
}
// fileira ao longo do lado comprido da caixa, unida numa malha por material
export function row(base, x, y, z, w, h, d, L, { yaw = null, tint = null } = {}) {
  const hz = w >= d, ry = yaw ?? (hz ? 0 : H), G = modules(base, hz ? w : d).map(m => make(m.name, hz ? x + m.at : x, y, hz ? z : z + m.at, ry, hz ? [m.len, h, d] : [w, h, m.len], tint));
  return fuse(G, L, [x, y, z]);
}
export function grid(base, x, y, z, w, h, d, L, { yaw = 0, tint = null } = {}) {
  const G = []; for (const a of modules(base, w)) for (const b of modules(base, d)) G.push(make(a.name, x + a.at, y, z + b.at, yaw, [a.len, h, b.len], tint)); return fuse(G, L, [x, y, z]);
}
// une modelos parados em uma malha por material, com a origem em at
export function fuse(groups, L, at = [0, 0, 0], add = true) {
  const G = new Map(), off = new THREE.Matrix4().makeTranslation(-at[0], -at[1], -at[2]), M = new THREE.Matrix4(), out = [];
  for (const g of groups) { if (!g) continue; g.updateMatrixWorld(true); g.traverse(m => { if (!m.isMesh) return; const geo = m.geometry.clone().applyMatrix4(M.multiplyMatrices(off, m.matrixWorld)); const key = m.material.uuid + Object.keys(geo.attributes).sort(); let q = G.get(key); if (!q) G.set(key, q = { mt: m.material, cast: m.castShadow, geos: [] }); q.geos.push(geo); }); }
  for (const { mt, cast, geos } of G.values()) { const geo = geos.length > 1 ? mergeGeometries(geos) : geos[0], m = new THREE.Mesh(geo, mt); m.position.set(...at); m.castShadow = cast; m.receiveShadow = true; m.userData.baked = 1; if (add) wAdd(m); if (L) L.push(m); out.push(m); }
  return out;
}
// tira objetos soltos do mundo e devolve tudo unido, uma malha por material (e por trecho de chunk metros, se chunk > 0)
export function bake(parts, L, chunk = 0) {
  const G = new Map();
  for (const p of parts) {
    p.updateMatrixWorld(true);
    p.traverse(m => {
      if (!m.isMesh) return; const geo = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone(); geo.applyMatrix4(m.matrixWorld); for (const k of Object.keys(geo.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) geo.deleteAttribute(k);
      const key = [m.material.uuid, Object.keys(geo.attributes).sort(), chunk ? Math.floor(m.matrixWorld.elements[14] / chunk) : 0].join('|'); let g = G.get(key); if (!g) G.set(key, g = { mt: m.material, geos: [], cast: m.castShadow }); g.geos.push(geo);
    });
    S.world.remove(p);
  }
  for (const { mt, geos, cast } of G.values()) { const m = new THREE.Mesh(geos.length > 1 ? mergeGeometries(geos) : geos[0], mt); m.castShadow = cast; m.receiveShadow = true; m.userData.baked = 1; wAdd(m); L.push(m); }
}
export const any = (base, r) => pickVariant(base, r);

// Decalque moldado à superfície: em vez de um plano colado num ponto, a mancha é PROJETADA nas malhas que estiverem
// dentro de uma caixa (a de projeção). Cada triângulo atingido é recortado pelas seis faces da caixa; o que sobra vira a
// geometria da mancha, que dobra nas quinas, acompanha degraus e acaba onde a superfície acaba.
import * as THREE from 'three';
import { S } from '../core/state.js';

const X = new THREE.Vector3(), B = new THREE.Matrix4(), D = new THREE.Matrix4(), I = new THREE.Matrix4(), M = new THREE.Matrix4();
const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), tn = new THREE.Vector3(), e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), sphere = new THREE.Sphere();
const CELL = 2;
// malha grande (decoração unida em trechos): índice de triângulos por célula do chão, feito uma vez
function cells(g) {
  if (g.userData.cells) return g.userData.cells; const P = g.attributes.position, ix = g.index, n = (ix ? ix.count : P.count) / 3, map = new Map();
  for (let t = 0; t < n; t++) {
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let k = 0; k < 3; k++) { const i = ix ? ix.getX(t * 3 + k) : t * 3 + k, x = P.getX(i), z = P.getZ(i); x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    for (let i = Math.floor(x0 / CELL); i <= Math.floor(x1 / CELL); i++) for (let j = Math.floor(z0 / CELL); j <= Math.floor(z1 / CELL); j++) { const key = i * 100003 + j; let L = map.get(key); if (!L) map.set(key, L = []); L.push(t); }
  }
  return g.userData.cells = map;
}
function nearTris(g, p, r) {
  const map = cells(g), out = new Set(); for (let i = Math.floor((p.x - r) / CELL); i <= Math.floor((p.x + r) / CELL); i++) for (let j = Math.floor((p.z - r) / CELL); j <= Math.floor((p.z + r) / CELL); j++) { const L = map.get(i * 100003 + j); if (L) for (const t of L) out.add(t); }
  return out;
}
// recorta o polígono (pontos no espaço da caixa, de -.5 a .5) por uma face
let poly = [], next = [];
function clip(axis, s) {
  next.length = 0; const n = poly.length;
  for (let i = 0; i < n; i++) {
    const p = poly[i], q = poly[(i + 1) % n], dp = .5 - p[axis] * s, dq = .5 - q[axis] * s;
    if (dp >= 0) next.push(p);
    if ((dp >= 0) !== (dq >= 0)) { const k = dp / (dp - dq); next.push([p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k, p[2] + (q[2] - p[2]) * k]); }
  }
  [poly, next] = [next, poly];
}
// o retângulo sem as águas: a mancha do chão acaba na beira da piscina
function dryRects(x0, z0, x1, z1) {
  let L = [[x0, z0, x1, z1]];
  for (const p of S.pools) L = L.flatMap(q => {
    const a = Math.max(q[0], p.x0), b = Math.min(q[2], p.x1), c = Math.max(q[1], p.z0), e = Math.min(q[3], p.z1); if (a >= b || c >= e) return [q];
    return [[q[0], q[1], a, q[3]], [b, q[1], q[2], q[3]], [a, q[1], b, c], [a, e, b, q[3]]].filter(k => k[2] - k[0] > 1e-4 && k[3] - k[1] > 1e-4);
  });
  return L;
}
// meshes: malhas candidatas; pos: centro; vX, vY, n: base da marca (n = normal, para fora); sx, sy: tamanho; depth: quanto a
// caixa entra e sai da superfície; plane: altura do piso liso a incluir (ou null). Devolve a geometria (coordenadas relativas
// a pos) ou null se não tocou em nada.
export function projectDecal(meshes, pos, vX, vY, n, sx, sy, depth, plane = null, lift = .008) {
  B.makeBasis(vX, vY, n).setPosition(pos); D.copy(B).scale(X.set(sx, sy, depth)); I.copy(D).invert();
  const P = [], N = [], U = [], R = Math.hypot(sx, sy, depth) / 2;
  const tri = (A, Bp, C) => {   // pontos no mundo
    tn.crossVectors(e1.subVectors(Bp, A), e2.subVectors(C, A)); const L = tn.length(); if (L < 1e-9) return; tn.divideScalar(L); if (tn.dot(n) < .18) return;   // de costas ou de perfil: não mancha
    poly = [A, Bp, C].map(q => { X.copy(q).applyMatrix4(I); return [X.x, X.y, X.z]; });
    for (let k = 0; k < 3; k++) { if (poly.every(q => q[k] > .5) || poly.every(q => q[k] < -.5)) return; clip(k, 1); if (poly.length < 3) return; clip(k, -1); if (poly.length < 3) return; }
    const put = q => { X.set(q[0], q[1], q[2]).applyMatrix4(D).addScaledVector(tn, lift).sub(pos); P.push(X.x, X.y, X.z); N.push(tn.x, tn.y, tn.z); U.push(q[0] + .5, q[1] + .5); };
    for (let i = 1; i < poly.length - 1; i++) { put(poly[0]); put(poly[i]); put(poly[i + 1]); }
  };
  if (plane !== null) { const r = R + .05, at = (x, z) => new THREE.Vector3(x, plane, z);
    for (const [x0, z0, x1, z1] of dryRects(pos.x - r, pos.z - r, pos.x + r, pos.z + r)) { const p0 = at(x0, z0), p2 = at(x1, z1); tri(p0, at(x0, z1), p2); tri(p0.clone(), p2.clone(), at(x1, z0)); } }
  for (const m of meshes) {
    const g = m.geometry; if (!g.boundingSphere) g.computeBoundingSphere(); m.updateWorldMatrix(true, false);
    sphere.copy(g.boundingSphere).applyMatrix4(m.matrixWorld); if (sphere.center.distanceTo(pos) > sphere.radius + R) continue;
    const V = g.attributes.position, ix = g.index, cnt = (ix ? ix.count : V.count) / 3; M.multiplyMatrices(I, m.matrixWorld);
    const E = M.elements, one = t => {
      // descarte rápido no espaço da caixa, sem criar nada
      let o0 = 63; const id = [0, 0, 0];
      for (let k = 0; k < 3; k++) { const i = id[k] = ix ? ix.getX(t * 3 + k) : t * 3 + k, x = V.getX(i), y = V.getY(i), z = V.getZ(i), u = E[0] * x + E[4] * y + E[8] * z + E[12], v = E[1] * x + E[5] * y + E[9] * z + E[13], w = E[2] * x + E[6] * y + E[10] * z + E[14]; o0 &= (u > .5 ? 1 : 0) | (u < -.5 ? 2 : 0) | (v > .5 ? 4 : 0) | (v < -.5 ? 8 : 0) | (w > .5 ? 16 : 0) | (w < -.5 ? 32 : 0); }
      if (o0) return;
      tri(a.fromBufferAttribute(V, id[0]).applyMatrix4(m.matrixWorld), b.fromBufferAttribute(V, id[1]).applyMatrix4(m.matrixWorld), c.fromBufferAttribute(V, id[2]).applyMatrix4(m.matrixWorld));
    };
    if (cnt > 1500 && m.userData.baked) for (const t of nearTris(g, pos, R)) one(t); else for (let t = 0; t < cnt; t++) one(t);
  }
  if (!P.length) return null;
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); return g;
}
// malhas do cenário que podem receber uma mancha (sem brilhos, marcas e peças escondidas)
export function solidMeshes(roots, out = []) {
  const walk = q => { if (q.visible === false || q.userData.mark) return; if (q.isMesh && !q.userData.void && !(q.material && q.material.blending === THREE.AdditiveBlending)) out.push(q); for (const k of q.children) walk(k); };
  for (const r of roots) walk(r); return out;
}
// tudo o que está perto de um ponto: props (pela caixa) e decoração
export function meshesNear(x, y, z, r) {
  const roots = []; for (const o of S.obsList) if (Math.abs(x - o.x) < o.w / 2 + r && Math.abs(z - o.z) < o.d / 2 + r && y > (o.y0 || 0) - r && y < Math.max(o.h, o.hv || 0) + r) roots.push(...o.meshes);
  for (const m of S.decoMeshes) if (m.parent) roots.push(m); return solidMeshes(roots);
}

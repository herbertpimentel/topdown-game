// Formas primitivas dos placeholders. Uma peça é P(forma, material, x, y, z, sx, sy, sz, rx, ry, rz), igual ao que o
// avatar usava; um nó é N(nome, pivô, peças, filhos). O material é um nome do PAL (o mesmo nome aparece no FBX).
import * as THREE from 'three';
const PI = Math.PI;
export const SPH = new THREE.SphereGeometry(1, 12, 8), HSPH = new THREE.SphereGeometry(1, 12, 5, 0, PI * 2, 0, PI / 2), CYL = new THREE.CylinderGeometry(1, 1, 1, 12), CONE = new THREE.ConeGeometry(1, 1, 10), BOX = 'box',
  TORUS = new THREE.TorusGeometry(1, .38, 6, 12), cap = (r, l) => new THREE.CapsuleGeometry(r, l, 3, 10);

export const PAL = {
  // cores trocadas pelo jogo
  pele: '#e8b48e', cabelo: '#5a3a22', cor1: '#3a78c8', cor2: '#c8a03a',
  // estrutura
  tijolo: '#a95a42', tijolo_escuro: '#8a4634', concreto: '#bdb7ac', concreto_escuro: '#8f8a80', cimento: '#d6d0c4', reboco: '#c9b79c', piso: '#8f8a82', piso_claro: '#a8a39a', asfalto: '#34363d', faixa: '#e0b84a', laje: '#56525f', beiral: '#8a8490',
  madeira: '#a8763f', madeira_clara: '#c2935a', madeira_escura: '#6b4427', madeira_dentro: '#4a2f1c',
  metal: '#7d868e', metal_claro: '#aeb6bd', metal_escuro: '#3c4650', aco: '#5d7f93', aco_escuro: '#46616f', preto: '#1b1c20', borracha: '#17171a', cinza: '#6f7173', latao: '#c9a24a',
  vermelho: '#d23a24', vermelho_escuro: '#8a2a22', laranja: '#e8742a', amarelo: '#e8b23a', verde: '#2f6a45', azul: '#2f6fb8', branco: '#e8e6e0', creme: '#d8cbb3', interior: '#b9d6e6',
  tronco: '#6a4a2e', folha: '#4f8a3a', folha_escura: '#3a6a30', terra: '#5a4028', estofado: '#3b3a44', papel: '#e8e2d4', oliva: '#4f5534', oliva_escuro: '#3c4a2a', couro: '#7a5a3a', tinta: '#b8452f',
  vidro: { color: '#bfe6f5', opacity: .35 }, luz: { color: '#fff0c8', glow: 1 }, farol: { color: '#fff6dc', glow: 1 }, lanterna: { color: '#ff4030', glow: 1 }, sinal_verde: { color: '#4aff7a', glow: 1 }, sinal_amarelo: { color: '#ffc83a', glow: 1 }, sirene_azul: { color: '#3a7aff', glow: 1 }, texto: '#2a2420',
  // rosto
  olho: '#fbfbf6', pupila: '#141414', pupila_zumbi: '#c8281e', boca: '#4a1a1a', labio: '#5a2a24', dente: '#f4f0e0', ferida: '#7a2a22', podre: '#5a6a50', sobrancelha_zumbi: '#3a3a30', cinto: '#2a2420', colete: '#1c2128', colete_claro: '#2a3038', lenco: '#c84a3a'
};
export const matDef = n => { const p = PAL[n] || PAL[n.replace(/_\d+$/, '')]; if (!p) throw new Error('material sem cor: ' + n); if (typeof p !== 'string') return p; const k = /_(\d+)$/.exec(n); if (!k || PAL[n]) return { color: p }; const c = [1, 3, 5].map(i => Math.min(255, Math.round(parseInt(p.slice(i, i + 2), 16) * k[1] / 100))); return { color: '#' + c.map(v => v.toString(16).padStart(2, '0')).join('') }; };

const e = new THREE.Euler(), q = new THREE.Quaternion();
export const P = (geo, mat, x = 0, y = 0, z = 0, sx = 1, sy = sx, sz = sx, rx = 0, ry = 0, rz = 0) => ({ geo, mat, m: new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), q.clone().setFromEuler(e.clone().set(rx, ry, rz)), new THREE.Vector3(sx, sy, sz)) });
// caixa pelo centro (x, z) e pela base y
export const B = (mat, x, y, z, w, h, d, rx = 0, ry = 0, rz = 0) => P(BOX, mat, x, y + h / 2, z, w, h, d, rx, ry, rz);
// caixa por limites
export const X = (mat, x0, x1, y0, y1, z0, z1) => P(BOX, mat, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, x1 - x0, y1 - y0, z1 - z0);
export const N = (n, at, s = [], k = []) => ({ n, at, s, k });

const FACES = [[[1, 0, 0], [0, 0, -1]], [[-1, 0, 0], [0, 0, 1]], [[0, 1, 0], [1, 0, 0]], [[0, -1, 0], [1, 0, 0]], [[0, 0, 1], [1, 0, 0]], [[0, 0, -1], [-1, 0, 0]]];
function mesh(shapes) {
  const verts = [], map = new Map(), faces = [], v = new THREE.Vector3(), nn = new THREE.Vector3();
  const vid = (p, tag) => { const k = tag + p.toArray().map(c => Math.round(c * 1e5)).join(); let i = map.get(k); if (i === undefined) { map.set(k, i = verts.length); verts.push(p.toArray().map(c => +c.toFixed(6))); } return i; };
  shapes.forEach((s, si) => {
    const nm = new THREE.Matrix3().getNormalMatrix(s.m), norm = n => { nn.copy(n).applyMatrix3(nm).normalize(); return nn.toArray().map(c => +c.toFixed(5)); };
    if (s.geo === BOX) {
      for (const [n, t] of FACES) {
        const N0 = new THREE.Vector3(...n), T = new THREE.Vector3(...t), U = new THREE.Vector3().crossVectors(N0, T), no = norm(N0);
        const c = [[-1, -1], [1, -1], [1, 1], [-1, 1]]; faces.push({ mat: s.mat, idx: c.map(([a, b]) => vid(v.copy(N0).addScaledVector(T, a).addScaledVector(U, b).multiplyScalar(.5).applyMatrix4(s.m), si + '|')), normals: c.map(() => no), uvs: c.map(([a, b]) => [(a + 1) / 2, (b + 1) / 2]) });
      }
      return;
    }
    const g = s.geo.index ? s.geo.toNonIndexed() : s.geo, A = g.attributes;
    for (let t = 0; t < A.position.count; t += 3) {
      const idx = [0, 1, 2].map(i => vid(v.fromBufferAttribute(A.position, t + i).applyMatrix4(s.m), si + '|')); if (new Set(idx).size < 3) continue;   // polo da esfera
      faces.push({ mat: s.mat, idx, normals: [0, 1, 2].map(i => norm(new THREE.Vector3().fromBufferAttribute(A.normal, t + i))), uvs: [0, 1, 2].map(i => [A.uv.getX(t + i), A.uv.getY(t + i)]) });
    }
  });
  return { verts, faces };
}
// árvore de nós -> formato do fbxWriter
export function toModel(name, root) {
  const nodes = [], materials = {};
  const walk = (n, parent) => { for (const s of n.s) materials[s.mat] ||= matDef(s.mat); nodes.push({ name: n.n, parent, pos: n.at, mesh: n.s.length ? mesh(n.s) : null }); for (const k of n.k) walk(k, n.n); };
  walk(Array.isArray(root) ? N(name, [0, 0, 0], root) : root, null); return { nodes, materials };
}

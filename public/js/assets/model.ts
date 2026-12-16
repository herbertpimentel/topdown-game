// Modelo neutro: transforma a cena lida de um FBX ou GLB em nós simples, iguais venha de onde vier (Blender, Maya, 3ds Max).
// Cada nó fica só com nome, pai e pivô; escala e rotação vão para a geometria. Assim "girar a porta em y" significa a mesma
// coisa em qualquer arquivo. Roda no navegador e no build (Node).
//   raw = { nodes: [{ name, parent, pos: [x, y, z], prims: [{ geo, mat }] }], points: { nome: [x, y, z] } }
//   mat = { name, color: [r, g, b] (linear), opacity, glow, map }
import * as THREE from 'three';

const clean = n => (n || '').replace(/\.\d+$|_\d{3}$/, '');   // madeira.001 e porta_001 (cópias do Blender) são a original
function readMat(m) {
  if (m.userData && m.userData.raw) return { ...m.userData.raw, map: m.map || null };
  const e = m.emissive, glow = !!(e && Math.max(e.r, e.g, e.b) * (m.emissiveIntensity ?? 1) > .05);
  return { name: clean(m.name), color: m.color ? [m.color.r, m.color.g, m.color.b] : [1, 1, 1], opacity: m.transparent || m.opacity < 1 ? m.opacity : 1, glow, map: m.map || null };
}
function cut(geo, start, count) {
  const g = new THREE.BufferGeometry(), ix = geo.index;
  for (const k of ['position', 'normal', 'uv']) {
    const A = geo.attributes[k]; if (!A) continue; const s = A.itemSize, out = new Float32Array(count * s);
    for (let i = 0; i < count; i++) { const j = ix ? ix.getX(start + i) : start + i; for (let c = 0; c < s; c++) out[i * s + c] = A.getComponent(j, c); }
    g.setAttribute(k, new THREE.BufferAttribute(out, s));
  }
  if (!g.attributes.normal) g.computeVertexNormals();
  if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
  return g;
}
const flip = g => { for (const A of Object.values(g.attributes)) { const s = A.itemSize, a = A.array; for (let t = 0; t < A.count; t += 3) for (let c = 0; c < s; c++) { const i = (t + 1) * s + c, j = (t + 2) * s + c, v = a[i]; a[i] = a[j]; a[j] = v; } } };
export function flatten(scene, { unit = 1, zUp = false } = {}) {
  const base = new THREE.Matrix4().makeScale(unit, unit, unit); if (zUp) base.premultiply(new THREE.Matrix4().makeRotationX(-Math.PI / 2));
  scene.updateMatrixWorld(true); const nodes = [], points = {}, used = new Set();
  const walk = (o, parent, at) => {
    if (o.isLight || o.isCamera) return;
    const M = base.clone().multiply(o.matrixWorld), p = new THREE.Vector3().setFromMatrixPosition(M), sub = o.isMesh && parent && parent.group === o.parent && o.parent.userData.n;   // pedaço de uma malha com vários materiais (GLB)
    let me = parent;
    if ((o !== scene || o.name) && !sub) {   // o FBXLoader devolve o próprio objeto quando ele é o único da cena
      let name = clean(o.name) || 'no'; while (used.has(name)) name += '_'; 
      if (!o.isMesh && !o.children.length && !o.userData.n) { points[name.replace(/^ponto_/, '')] = p.toArray().map(v => +v.toFixed(5)); return; }
      used.add(name); me = { name, parent: parent ? parent.name : null, pos: p.clone().sub(at).toArray(), prims: [], group: o, at: p }; nodes.push(me);
    }
    if (o.isMesh) {
      const L = new THREE.Matrix4().makeTranslation(-me.at.x, -me.at.y, -me.at.z).multiply(M), n = (o.geometry.index || o.geometry.attributes.position).count, mats = [].concat(o.material);
      for (const g of mats.length > 1 && o.geometry.groups.length ? o.geometry.groups : [{ start: 0, count: n, materialIndex: 0 }]) {
        const geo = cut(o.geometry, g.start, Math.min(g.count, n - g.start)), m = mats[g.materialIndex] || mats[0]; geo.applyMatrix4(L); if (L.determinant() < 0) flip(geo); me.prims.push({ geo, mat: readMat(m) });
      }
    }
    for (const k of [...o.children]) walk(k, me, me ? me.at : at);
  };
  walk(scene, null, new THREE.Vector3()); for (const n of nodes) { delete n.group; delete n.at; }
  return { nodes, points };
}
// unidade e eixo ficam no cabeçalho do FBX, e o FBXLoader não os repassa
function header(buf, key) {
  const b = new Uint8Array(buf), T = new TextEncoder().encode(key), dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  for (let i = 0; i < Math.min(b.length, 200000) - T.length; i++) {
    if (b[i] !== T[0] || b[i - 5] !== 83 || dv.getUint32(i - 4, true) !== T.length || T.some((c, k) => b[i + k] !== c)) continue;
    let p = i + T.length; for (let k = 0; k < 3; k++) { if (b[p] !== 83) return null; p += 5 + dv.getUint32(p + 1, true); } return b[p] === 73 ? dv.getInt32(p + 1, true) : b[p] === 68 ? dv.getFloat64(p + 1, true) : null;
  }
  return null;
}
export function parseFbx(FBXLoader, buffer, path = '') {
  const scene = new FBXLoader().parse(buffer, path);
  return flatten(scene, { unit: (header(buffer, 'UnitScaleFactor') ?? scene.userData.unitScaleFactor ?? 1) / 100, zUp: header(buffer, 'UpAxis') === 2 });
}

// aplica escala, giro (graus) e deslocamento do JSON. Devolve nós novos
export function place(raw, J = {}) {
  const s = J.scale ?? 1, K = Array.isArray(s) ? s : [s, s, s], R = (J.rotation || [0, 0, 0]).map(v => v * Math.PI / 180), O = new THREE.Vector3(...(J.offset || [0, 0, 0]));
  if (K.every(v => v === 1) && R.every(v => !v) && !O.lengthSq()) return raw;
  const L = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...R)).multiply(new THREE.Matrix4().makeScale(...K)), v = new THREE.Vector3();
  const pt = (p, root) => { v.set(...p).applyMatrix4(L); if (root) v.add(O); return v.toArray(); };
  const points = {}; for (const [k, p] of Object.entries(raw.points)) points[k] = pt(p, true);
  return { points, nodes: raw.nodes.map(n => ({ ...n, pos: pt(n.pos, !n.parent), prims: n.prims.map(q => ({ ...q, geo: q.geo.clone().applyMatrix4(L) })) })) };
}

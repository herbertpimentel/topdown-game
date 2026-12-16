// Escreve um GLB a partir do modelo neutro (public/js/assets/model.js). Vértices iguais são unidos para o arquivo ficar menor.
export async function writeGlb(raw, imageOf) {
  const J = { asset: { version: '2.0', generator: 'GameTopDown' }, scene: 0, scenes: [{ nodes: [] }], nodes: [], meshes: [], materials: [], accessors: [], bufferViews: [], buffers: [{ byteLength: 0 }] }, chunks = []; let off = 0;
  const view = (buf, target) => { const pad = (4 - buf.length % 4) % 4; J.bufferViews.push({ buffer: 0, byteOffset: off, byteLength: buf.length, ...(target && { target }) }); chunks.push(buf, Buffer.alloc(pad)); off += buf.length + pad; return J.bufferViews.length - 1; };
  const acc = (arr, type, target, mm) => { const b = Buffer.from(arr.buffer, arr.byteOffset, arr.byteLength), n = { SCALAR: 1, VEC2: 2, VEC3: 3 }[type]; J.accessors.push({ bufferView: view(b, target), componentType: arr instanceof Uint16Array ? 5123 : arr instanceof Uint32Array ? 5125 : 5126, count: arr.length / n, type, ...mm }); return J.accessors.length - 1; };
  const mats = new Map(), imgs = new Map();
  const matId = async m => {
    const key = JSON.stringify([m.name, m.color, m.opacity, m.glow, m.map && m.map.uuid]); if (mats.has(key)) return mats.get(key);
    const o = { name: m.name, pbrMetallicRoughness: { baseColorFactor: [...m.color, m.opacity], metallicFactor: 0, roughnessFactor: 1 }, extras: { raw: { name: m.name, color: m.color, opacity: m.opacity, glow: m.glow } }, ...(m.opacity < 1 && { alphaMode: 'BLEND' }) };
    if (m.map) { let t = imgs.get(m.map.uuid); if (t === undefined) { const im = await imageOf(m.map); t = null; if (im) { J.images ||= []; J.textures ||= []; J.samplers ||= [{}]; J.images.push({ mimeType: im.mime, bufferView: view(im.data) }); J.textures.push({ source: J.images.length - 1, sampler: 0 }); t = J.textures.length - 1; } else console.warn('aviso  textura não encontrada:', m.map.userData.url); imgs.set(m.map.uuid, t); } if (t !== null) o.pbrMetallicRoughness.baseColorTexture = { index: t }; }
    J.materials.push(o); mats.set(key, J.materials.length - 1); return J.materials.length - 1;
  };
  const idx = new Map();
  for (const n of raw.nodes) {
    const node = { name: n.name, translation: n.pos, extras: { n: 1 } }, id = J.nodes.length; J.nodes.push(node); idx.set(n.name, node); if (n.parent) (idx.get(n.parent).children ||= []).push(id); else J.scenes[0].nodes.push(id);
    const byMat = new Map(); for (const p of n.prims) { const m = await matId(p.mat); (byMat.get(m) || byMat.set(m, []).get(m)).push(p.geo); }
    if (!byMat.size) continue; const prims = [];
    for (const [m, geos] of byMat) {
      const hasUv = !!J.materials[m].pbrMetallicRoughness.baseColorTexture, map = new Map(), P = [], N = [], U = [], I = [];
      for (const g of geos) { const { position: p, normal: q, uv: u } = g.attributes; for (let i = 0; i < p.count; i++) { const v = [p.getX(i), p.getY(i), p.getZ(i)], k = [q.getX(i), q.getY(i), q.getZ(i)], t = [u.getX(i), 1 - u.getY(i)], key = [...v, ...k, ...(hasUv ? t : [])].map(x => Math.round(x * 1e4)).join(); let j = map.get(key); if (j === undefined) { map.set(key, j = P.length / 3); P.push(...v); N.push(...k); U.push(...t); } I.push(j); } }
      const mm = { min: [0, 1, 2].map(c => Math.min(...P.filter((_, i) => i % 3 === c)) ), max: [0, 1, 2].map(c => Math.max(...P.filter((_, i) => i % 3 === c))) }, f32 = new Float32Array(P); for (const k of ['min', 'max']) mm[k] = mm[k].map(Math.fround);
      prims.push({ attributes: { POSITION: acc(f32, 'VEC3', 34962, mm), NORMAL: acc(new Float32Array(N), 'VEC3', 34962), ...(hasUv && { TEXCOORD_0: acc(new Float32Array(U), 'VEC2', 34962) }) }, indices: acc(P.length / 3 > 65535 ? new Uint32Array(I) : new Uint16Array(I), 'SCALAR', 34963), material: m });
    }
    node.mesh = J.meshes.length; J.meshes.push({ name: n.name, primitives: prims });
  }
  // pontos (nulos do FBX): nós sem malha e sem a marca "n"
  for (const [k, p] of Object.entries(raw.points)) { J.scenes[0].nodes.push(J.nodes.length); J.nodes.push({ name: 'ponto_' + k, translation: p }); }
  if (!J.materials.length) delete J.materials; if (!J.meshes.length) delete J.meshes;
  J.buffers[0].byteLength = off; let js = Buffer.from(JSON.stringify(J)); js = Buffer.concat([js, Buffer.alloc((4 - js.length % 4) % 4, 32)]); const bin = Buffer.concat(chunks), h = Buffer.alloc(20), h2 = Buffer.alloc(8);
  h.write('glTF', 0); h.writeUInt32LE(2, 4); h.writeUInt32LE(28 + js.length + bin.length, 8); h.writeUInt32LE(js.length, 12); h.write('JSON', 16); h2.writeUInt32LE(bin.length, 0); h2.write('BIN\0', 4);
  return Buffer.concat([h, js, h2, bin]);
}

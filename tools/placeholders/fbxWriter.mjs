// Escreve FBX binário 7.4 (o ASCII não abre no Blender). Só o que os placeholders precisam: nós com nome e pivô, malhas,
// materiais lisos e nulos (pontos). Unidade: metro; Y para cima; a frente do objeto é +z.
export const CREATOR = 'GameTopDown placeholder';   // marca que diz que o arquivo ainda é um placeholder gerado

const I = v => ['I', v], D = v => ['D', v], L = v => ['L', v], S = v => ['S', v], C = v => ['C', v], R = v => ['R', v], di = a => ['d', a], ii = a => ['i', a];
const E = (id, props = [], kids = []) => ({ id, props, kids });
const nm = (name, cls) => S(`${name}\x00\x01${cls}`);

class Buf {
  constructor() { this.b = Buffer.alloc(1 << 16); this.n = 0; }
  need(k) { if (this.n + k > this.b.length) { const b = Buffer.alloc(Math.max(this.b.length * 2, this.n + k)); this.b.copy(b, 0, 0, this.n); this.b = b; } }
  u8(v) { this.need(1); this.b.writeUInt8(v, this.n); this.n += 1; }
  u32(v) { this.need(4); this.b.writeUInt32LE(v, this.n); this.n += 4; }
  i32(v) { this.need(4); this.b.writeInt32LE(v, this.n); this.n += 4; }
  f64(v) { this.need(8); this.b.writeDoubleLE(v, this.n); this.n += 8; }
  i64(v) { this.need(8); this.b.writeBigInt64LE(BigInt(v), this.n); this.n += 8; }
  raw(v) { this.need(v.length); Buffer.from(v).copy(this.b, this.n); this.n += v.length; }
}
function prop(o, [t, v]) {
  o.raw(Buffer.from(t));
  if (t === 'I') o.i32(v); else if (t === 'D') o.f64(v); else if (t === 'L') o.i64(v); else if (t === 'C') o.u8(v ? 1 : 0);
  else if (t === 'S' || t === 'R') { const b = Buffer.isBuffer(v) ? v : Buffer.from(v, 'utf8'); o.u32(b.length); o.raw(b); }
  else { o.u32(v.length); o.u32(0); o.u32(v.length * (t === 'd' ? 8 : 4)); for (const x of v) t === 'd' ? o.f64(x) : o.i32(x); }
}
function elem(o, e) {
  const at = o.n; o.u32(0); o.u32(e.props.length); o.u32(0); o.u8(e.id.length); o.raw(e.id);
  const p0 = o.n; for (const p of e.props) prop(o, p); o.b.writeUInt32LE(o.n - p0, at + 8);
  for (const k of e.kids) elem(o, k);
  if (e.kids.length || !e.props.length) o.raw(Buffer.alloc(13));
  o.b.writeUInt32LE(o.n, at);
}
const P = (name, type, sub, flag, ...v) => E('P', [S(name), S(type), S(sub), S(flag), ...v]);
const vec = (name, type, [x, y, z], sub = '') => P(name, type, sub, 'A', D(x), D(y), D(z));
const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);

// nodes: [{ name, parent (nome) | null, pos: [x,y,z] relativo ao pai, mesh: { verts, faces: [{ idx, normals, uvs, mat }] } | null }]
// materials: { nome: { color: '#rrggbb', opacity, glow } }
export function writeFbx({ nodes, materials }) {
  let id = 1000; const uid = () => ++id, objs = [], conns = [], matIds = {}, nodeIds = {};
  const oo = (a, b) => conns.push(E('C', [S('OO'), L(a), L(b)]));
  for (const [name, m] of Object.entries(materials)) {
    const k = matIds[name] = uid(), c = rgb(m.color);
    objs.push(E('Material', [L(k), nm(name, 'Material'), S('')], [E('Version', [I(102)]), E('ShadingModel', [S('Phong')]), E('MultiLayer', [I(0)]),
      E('Properties70', [], [vec('DiffuseColor', 'Color', c), P('DiffuseFactor', 'Number', '', 'A', D(1)), vec('EmissiveColor', 'Color', m.glow ? c : [0, 0, 0]), P('EmissiveFactor', 'Number', '', 'A', D(m.glow ? 1 : 0)),
        vec('SpecularColor', 'Color', [.05, .05, .05]), P('Shininess', 'Number', '', 'A', D(5)), P('TransparencyFactor', 'Number', '', 'A', D(1 - (m.opacity ?? 1))), P('Opacity', 'Number', '', 'A', D(m.opacity ?? 1))])]));
  }
  let nGeo = 0, nAttr = 0;
  for (const n of nodes) {
    const k = nodeIds[n.name] = uid();
    objs.push(E('Model', [L(k), nm(n.name, 'Model'), S(n.mesh ? 'Mesh' : 'Null')], [E('Version', [I(232)]),
      E('Properties70', [], [P('RotationActive', 'bool', '', '', I(1)), P('InheritType', 'enum', '', '', I(1)), vec('Lcl Translation', 'Lcl Translation', n.pos), vec('Lcl Rotation', 'Lcl Rotation', [0, 0, 0]), vec('Lcl Scaling', 'Lcl Scaling', [1, 1, 1])]),
      E('Shading', [C(true)]), E('Culling', [S('CullingOff')])]));
    oo(k, n.parent ? nodeIds[n.parent] : 0);
    if (!n.mesh) { const a = uid(); nAttr++; objs.push(E('NodeAttribute', [L(a), nm(n.name, 'NodeAttribute'), S('Null')], [E('TypeFlags', [S('Null')]), E('Properties70', [], [P('Size', 'double', 'Number', '', D(10))])])); oo(a, k); continue; }
    const { verts, faces } = n.mesh, g = uid(), used = [...new Set(faces.map(f => f.mat))], idx = [], nor = [], uv = [], mi = []; nGeo++;
    for (const f of faces) { f.idx.forEach((v, i) => { idx.push(i === f.idx.length - 1 ? -v - 1 : v); nor.push(...f.normals[i]); uv.push(...f.uvs[i]); }); mi.push(used.indexOf(f.mat)); }
    objs.push(E('Geometry', [L(g), nm(n.name, 'Geometry'), S('Mesh')], [E('Properties70'), E('GeometryVersion', [I(124)]), E('Vertices', [di(verts.flat())]), E('PolygonVertexIndex', [ii(idx)]),
      E('LayerElementNormal', [I(0)], [E('Version', [I(101)]), E('Name', [S('')]), E('MappingInformationType', [S('ByPolygonVertex')]), E('ReferenceInformationType', [S('Direct')]), E('Normals', [di(nor)])]),
      E('LayerElementUV', [I(0)], [E('Version', [I(101)]), E('Name', [S('UVMap')]), E('MappingInformationType', [S('ByPolygonVertex')]), E('ReferenceInformationType', [S('IndexToDirect')]), E('UV', [di(uv)]), E('UVIndex', [ii(uv.slice(0, uv.length / 2).map((_, i) => i))])]),
      E('LayerElementMaterial', [I(0)], [E('Version', [I(101)]), E('Name', [S('')]), E('MappingInformationType', [S(used.length > 1 ? 'ByPolygon' : 'AllSame')]), E('ReferenceInformationType', [S('IndexToDirect')]), E('Materials', [ii(used.length > 1 ? mi : [0])])]),
      E('Layer', [I(0)], [E('Version', [I(100)]), ...['Normal', 'UV', 'Material'].map(t => E('LayerElement', [], [E('Type', [S('LayerElement' + t)]), E('TypedIndex', [I(0)])]))])]));
    oo(g, k); for (const m of used) oo(matIds[m], k);
  }
  const count = (t, n) => n ? [E('ObjectType', [S(t)], [E('Count', [I(n)])])] : [], nMat = Object.keys(materials).length, doc = uid();
  const top = [
    E('FBXHeaderExtension', [], [E('FBXHeaderVersion', [I(1003)]), E('FBXVersion', [I(7400)]), E('EncryptionType', [I(0)]),
      E('CreationTimeStamp', [], [E('Version', [I(1000)]), ...['Year', 'Month', 'Day', 'Hour', 'Minute', 'Second', 'Millisecond'].map((k, i) => E(k, [I([2000, 1, 1, 0, 0, 0, 0][i])]))]), E('Creator', [S(CREATOR)])]),
    E('FileId', [R(Buffer.from('28b32aebb624ccc2bfc8b02aa92bfcf1', 'hex'))]), E('CreationTime', [S('1970-01-01 10:00:00:000')]), E('Creator', [S(CREATOR)]),
    E('GlobalSettings', [], [E('Version', [I(1000)]), E('Properties70', [], [...[['UpAxis', 1], ['UpAxisSign', 1], ['FrontAxis', 2], ['FrontAxisSign', 1], ['CoordAxis', 0], ['CoordAxisSign', 1], ['OriginalUpAxis', -1], ['OriginalUpAxisSign', 1]].map(([k, v]) => P(k, 'int', 'Integer', '', I(v))),
      P('UnitScaleFactor', 'double', 'Number', '', D(100)), P('OriginalUnitScaleFactor', 'double', 'Number', '', D(100))])]),
    E('Documents', [], [E('Count', [I(1)]), E('Document', [L(doc), S(''), S('Scene')], [E('Properties70'), E('RootNode', [L(0)])])]), E('References'),
    E('Definitions', [], [E('Version', [I(100)]), E('Count', [I(1 + nodes.length + nMat + nGeo + nAttr)]), ...count('GlobalSettings', 1), ...count('Model', nodes.length), ...count('Geometry', nGeo), ...count('NodeAttribute', nAttr), ...count('Material', nMat)]),
    E('Objects', [], objs), E('Connections', [], conns), E('Takes', [], [E('Current', [S('')])])];
  const o = new Buf(); o.raw(Buffer.from('Kaydara FBX Binary  \x00\x1a\x00', 'latin1')); o.u32(7400); for (const e of top) elem(o, e); o.raw(Buffer.alloc(13));
  o.raw(Buffer.from('fabcab09d0c8d466b176fb831cf7267e', 'hex')); o.u32(0); o.raw(Buffer.alloc(16 - o.n % 16)); o.u32(7400); o.raw(Buffer.alloc(120)); o.raw(Buffer.from('f85a8c6adef5d97eece90ce3758f290b', 'hex'));
  return o.b.subarray(0, o.n);
}

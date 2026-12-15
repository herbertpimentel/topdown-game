// Veículos: vidros que trincam e estouram e pneus que furam.
// Os carros do kit são uma malha só; aqui os triângulos de vidro (pela região da textura) saem da lataria e viram
// painéis separados, um por janela. Quebrado, o painel some e aparece o vão escuro com cacos presos na borda.
// É tudo visual e local: cada cliente recebe os mesmos tiros e quebra as mesmas peças.
// Portas, capô e porta-malas também são recortados da lataria (CUTS), mas só quando alguém abre a peça pela primeira vez:
// carro fechado continua sendo uma malha só.
import { S } from '../core/state.js';
import * as THREE from 'three';
import { R } from '../core/util.js';
import { mat } from '../render/materials.js';
import { glassChip } from '../render/textures.js';
import { FX, C } from '../render/particles.js';
import { particle, puff } from '../fx/effects.js';
import { crumbleSfx, tireSfx } from '../audio/sfx.js';
import { dv, pv } from '../audio/audio.js';
import { dropMarksOn, marksOn } from '../fx/marks.js';
import { geoBox } from '../render/materials.js';
import { defOf } from '/shared/core.js';
import { movePart, hinge } from './openables.js';

const GLASS_UV = (u, v) => u < .25 && v > .75;   // canto do vidro na textura do City Builder Bits
const VOID = new THREE.MeshBasicMaterial({ color: 0x0b0c0f }), SHARD = new THREE.MeshPhongMaterial({ color: 0xcfe6ee, shininess: 140, specular: 0xffffff, transparent: true, opacity: .75, side: THREE.DoubleSide });
const cache = new Map(), v = new THREE.Vector3(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
let moving = [];
export const resetVehicles = () => { moving = []; };

const sub = (g, tris) => {
  const o = new THREE.BufferGeometry(), n = g.index ? g.toNonIndexed() : g;
  for (const k of ['position', 'normal', 'uv']) { const A = n.attributes[k], s = A.itemSize, out = new Float32Array(tris.length * 3 * s); tris.forEach((t, i) => { for (let j = 0; j < 3; j++) for (let c = 0; c < s; c++) out[(i * 3 + j) * s + c] = A.getComponent(t * 3 + j, c); }); o.setAttribute(k, new THREE.BufferAttribute(out, s)); }
  return o;
};
// cacos presos na moldura: dentes ao longo das arestas de fora do painel, apontando para o meio
function rim(g) {
  const P = g.attributes.position, N = g.attributes.normal, key = i => [P.getX(i), P.getY(i), P.getZ(i)].map(x => Math.round(x * 2000)).join(), E = new Map(), mid = new THREE.Vector3(), out = [], nn = [];
  for (let i = 0; i < P.count; i++) mid.add(v.fromBufferAttribute(P, i)); mid.divideScalar(P.count);
  for (let t = 0; t < P.count; t += 3) for (let k = 0; k < 3; k++) { const i = t + k, j = t + (k + 1) % 3, a = key(i), b = key(j), id = a < b ? a + '|' + b : b + '|' + a; E.set(id, E.has(id) ? null : [i, j]); }
  for (const e of E.values()) {
    if (!e) continue; const a = new THREE.Vector3().fromBufferAttribute(P, e[0]), b = new THREE.Vector3().fromBufferAttribute(P, e[1]), n = new THREE.Vector3().fromBufferAttribute(N, e[0]), L = a.distanceTo(b), m = Math.max(2, Math.round(L / .022));
    for (let i = 0; i < m; i++) {
      if (Math.random() < .3) continue; const p0 = a.clone().lerp(b, i / m), p1 = a.clone().lerp(b, (i + 1) / m), tip = p0.clone().lerp(p1, Math.random()).lerp(mid, R(.08, .42));
      for (const p of [p0, p1, tip]) { p.addScaledVector(n, .002); out.push(p.x, p.y, p.z); nn.push(n.x, n.y, n.z); }
    }
  }
  const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(out, 3)); o.setAttribute('normal', new THREE.Float32BufferAttribute(nn, 3)); return o;
}
// separa vidro e lataria de um modelo (uma vez por modelo)
function split(g0) {
  let r = cache.get(g0.uuid); if (r) return r;
  const g = g0.index ? g0.toNonIndexed() : g0, P = g.attributes.position, U = g.attributes.uv, body = [], glass = [];
  for (let t = 0; t < P.count / 3; t++) { const u = (U.getX(t * 3) + U.getX(t * 3 + 1) + U.getX(t * 3 + 2)) / 3, w = (U.getY(t * 3) + U.getY(t * 3 + 1) + U.getY(t * 3 + 2)) / 3; (GLASS_UV(u, w) ? glass : body).push(t); }
  // painéis: triângulos de vidro que dividem vértice e olham para o mesmo lado
  const key = i => [P.getX(i), P.getY(i), P.getZ(i)].map(x => Math.round(x * 2000)).join(), left = new Set(glass), panes = [], nor = t => { const n = g.attributes.normal; return new THREE.Vector3(n.getX(t * 3), n.getY(t * 3), n.getZ(t * 3)); };
  while (left.size) {
    const first = left.values().next().value, n0 = nor(first), T = [first], keys = new Set(); left.delete(first); for (let k = 0; k < 3; k++) keys.add(key(first * 3 + k));
    for (let grew = true; grew;) { grew = false; for (const t of left) { if (nor(t).dot(n0) < .8 || ![0, 1, 2].some(k => keys.has(key(t * 3 + k)))) continue; left.delete(t); T.push(t); for (let k = 0; k < 3; k++) keys.add(key(t * 3 + k)); grew = true; } }
    const pg = sub(g, T); pg.computeBoundingBox(); panes.push({ g: pg, rim: rim(pg), front: n0.z > .4, n: n0 });
  }
  r = { body: sub(g, body), panes }; cache.set(g0.uuid, r); return r;
}

// clona o modelo já com painéis e rodas soltas. wrecked: carcaça queimada (sem vidro, pneus arriados)
export function buildCar(o, src, wrecked, kind) {
  const m = src.clone(true), car = o.car = { kind, hull: null, root: m, panes: [], wheels: [], drop: 0, base: null }; let hull = null;
  m.traverse(k => { if (!k.isMesh) return; if (/wheel/.test(k.name)) car.wheels.push({ m: k, flat: 0, tgt: 0, y0: k.position.y }); else if (!hull || k.geometry.attributes.position.count > hull.geometry.attributes.position.count) hull = k; });
  if (hull && hull.geometry.attributes.uv) {
    const r = split(hull.geometry); hull.geometry = r.body; car.hull = hull;
    for (const p of r.panes) {
      const pane = new THREE.Mesh(p.g, hull.material), hole = new THREE.Mesh(p.g, VOID), rest = new THREE.Mesh(p.rim, SHARD); pane.receiveShadow = true; hole.visible = rest.visible = false; hull.add(pane, hole, rest);
      const k = { m: pane, hole, rest, hp: p.front ? 2 : 1, front: p.front, n: p.n }; pane.userData.pane = k; hole.userData.void = 1; rest.userData.mark = 1; car.panes.push(k); if (wrecked) { pane.visible = false; hole.visible = true; }
    }
  }
  for (const w of car.wheels) { w.m.userData.wheel = w; if (wrecked) w.flat = w.tgt = 1; }
  return m;
}
// depois de posicionado no mundo: guarda a pose de base (o carro arria a partir dela)
export function settleCar(o) { const c = o.car; c.base = { p: c.root.position.clone(), q: c.root.quaternion.clone() }; if (c.wheels.some(w => w.flat)) pose(o); openableCar(o); }

/* ---------- peças que abrem ---------- */
// Cada peça é o pedaço da lataria dentro de boxes ([x0, x1, y0, y1, z0, z1], na escala do modelo) e virado para o lado face.
//   at, axis, ang   dobradiça e giro; pane: lado dos vidros que vão junto; inside: o que aparece no vão [x, y, z, w, h, d, cor]
// Todos os carros do kit têm a mesma frente e as mesmas portas; só a traseira muda.
const SEAT = '#3b3a44', ENGINE = [[0, .06, .31, .17, .07, .15, '#5b6068'], [0, .098, .31, .09, .012, .11, '#b8452f'], [-.125, .05, .37, .05, .06, .06, '#23252b'], [.12, .055, .24, .05, .05, .08, '#8c9199']];
const side = (s, z) => ({ face: [s, 0, 0], at: [s * .185, .1, z], axis: 'y', ang: -s * 1.15, pane: [s, 0, 0] });   // boxes do lado x > 0; o outro lado espelha
const door = (s, front) => front
  ? { ...side(s, .14), boxes: [[.1, .3, .045, .288, -.038, .14]], inside: [[s * .09, .05, .02, .11, .05, .13, SEAT], [s * .09, .12, -.045, .11, .13, .035, SEAT]] }
  : { ...side(s, -.042), boxes: [[.1, .3, .045, .13, -.148, -.042], [.1, .3, .13, .288, -.256, -.042]], inside: [[s * .09, .05, -.15, .13, .05, .12, SEAT], [s * .09, .12, -.215, .13, .13, .035, SEAT]] };
const TRUNK_IN = z => [[-.07, .05, z, .1, .06, .08, '#6b5a3a'], [.09, .035, z, .1, .03, .1, '#1b1c20']];
const HATCH = (z, cut) => ({ face: [0, .45, -.9], boxes: [[-.176, .176, .06, .33, -.5, cut]], at: [0, .3, cut], axis: 'x', ang: 1.2, pane: [0, .4, -.9], inside: TRUNK_IN(z) });
const COMMON = {
  capo: { face: [0, .8, .6], boxes: [[-.176, .176, .097, .2, .172, .447]], wide: true, at: [0, .132, .175], axis: 'x', ang: -.95, inside: ENGINE },
  porta_malas: { face: [0, .7, -.7], boxes: [[-.176, .176, .1, .2, -.46, -.264]], wide: true, at: [0, .135, -.266], axis: 'x', ang: 1.15, inside: TRUNK_IN(-.36) },
  porta_fe: door(1, true), porta_fd: door(-1, true), porta_te: door(1, false), porta_td: door(-1, false)
};
const CUTS = { car_hatchback: { ...COMMON, porta_malas: HATCH(-.31, -.287) }, car_stationwagon: { ...COMMON, porta_malas: HATCH(-.37, -.365) } };

// corta os triângulos pelas caixas: { part, rest }. Interpola posição, normal e uv nas arestas cortadas
const ATTR = [['position', 3], ['normal', 3], ['uv', 2]];
function carve(g, cut) {
  const A = ATTR.map(([k]) => g.attributes[k]), n = A[0].count, vert = i => A.flatMap((a, j) => Array.from({ length: ATTR[j][1] }, (_, c) => a.getComponent(i, c))), isle = cut.wide ? islands(g) : null;
  const part = [], rest = [], f = new THREE.Vector3(...cut.face).normalize(), put = (out, P) => { for (let i = 1; i < P.length - 1; i++) out.push(P[0], P[i], P[i + 1]); };
  for (let t = 0; t < n; t += 3) {
    let left = [[vert(t), vert(t + 1), vert(t + 2)]]; const u = left[0], nx = u.reduce((s, q) => s + q[3] * f.x + q[4] * f.y + q[5] * f.z, 0) / 3;
    if (nx > .2 && !(isle && isle[t / 3] < .25)) for (const b of cut.boxes) {
      const box = f.x < -.5 ? [-b[1], -b[0], ...b.slice(2)] : b, next = [];
      for (let P of left) {
        for (let k = 0; k < 6 && P.length; k++) { const ax = k >> 1, s = k & 1 ? 1 : -1, [inn, out] = split2(P, ax, box[k], s); if (out.length) next.push(out); P = inn; }
        if (P.length) put(part, P);
      }
      left = next;
    }
    for (const P of left) put(rest, P);
  }
  const make = L => { const o = new THREE.BufferGeometry(); let off = 0; for (const [k, s] of ATTR) { const a = new Float32Array(L.length * s); L.forEach((q, i) => { for (let c = 0; c < s; c++) a[i * s + c] = q[off + c]; }); o.setAttribute(k, new THREE.BufferAttribute(a, s)); off += s; } return o; };
  return { part: make(part), rest: make(rest) };
}
// divide o polígono por um plano: [lado de dentro, lado de fora]
function split2(P, ax, at, s) {
  const d = P.map(p => (at - p[ax]) * s), inn = [], out = []; if (d.every(v => v >= -1e-6)) return [P, []]; if (d.every(v => v <= 1e-6)) return [[], P];
  P.forEach((p, i) => { const j = (i + 1) % P.length; if (d[i] >= 0) inn.push(p); if (d[i] <= 0) out.push(p); if (d[i] * d[j] < 0) { const k = d[i] / (d[i] - d[j]), m = p.map((v, c) => v + (P[j][c] - v) * k); inn.push(m); out.push(m); } });
  return [inn.length > 2 ? inn : [], out.length > 2 ? out : []];
}
// medida do pedaço solto a que cada triângulo pertence: largura, por padrão (o arco da roda e a lataria são pedaços separados da malha)
function islands(g, ax = 0, of = b => b[1] - b[0]) {
  const P = g.attributes.position, id = new Map(), up = [], root = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }, V = [];
  for (let i = 0; i < P.count; i++) { const k = [P.getX(i), P.getY(i), P.getZ(i)].map(x => Math.round(x * 2000)).join(); if (!id.has(k)) { id.set(k, up.length); up.push(up.length); } V.push(id.get(k)); }
  for (let t = 0; t < V.length; t += 3) { up[root(V[t])] = root(V[t + 1]); up[root(V[t + 2])] = root(V[t + 1]); }
  const box = new Map(); V.forEach((v, i) => { const r = root(v), b = box.get(r) || [1e9, -1e9], x = P.getComponent(i, ax); box.set(r, [Math.min(b[0], x), Math.max(b[1], x)]); });
  return Array.from({ length: V.length / 3 }, (_, t) => of(box.get(root(V[t * 3]))));
}
const carved = new Map(), INSIDE = new THREE.MeshBasicMaterial({ color: 0x191a20, side: THREE.BackSide }), LINING = mat('#2c2d35', { side: THREE.BackSide });
// solta a peça da lataria deste carro: grupo na dobradiça com o pedaço, o forro, os vidros e as marcas que estavam nela
function detach(o, cut) {
  const c = o.car, hull = c.hull, key = [hull.geometry.uuid, cut.at, cut.face].join(); let r = carved.get(key); if (!r) carved.set(key, r = carve(hull.geometry, cut));
  hull.geometry = r.rest; if (!c.inner) { c.inner = new THREE.Mesh(r.rest, INSIDE); hull.add(c.inner); } c.inner.geometry = r.rest;   // por dentro a lataria é escura
  const g = new THREE.Group(), at = v.set(...cut.at).clone(), skin = new THREE.Mesh(r.part, hull.material), back = new THREE.Mesh(r.part, LINING); g.position.copy(at); g.userData.part = 1; hull.add(g);
  for (const m of [skin, back]) { m.position.copy(at).negate(); g.add(m); } skin.castShadow = skin.receiveShadow = true;
  const inBox = p => cut.boxes.some(b => { const x = cut.face[0] < 0 ? -p.x : p.x; return x > b[0] && x < b[1] && p.y > b[2] && p.y < b[3] && p.z > b[4] && p.z < b[5]; }), P = cut.pane && new THREE.Vector3(...cut.pane);
  if (P) for (const k of c.panes) if (k.n.dot(P) > .6 && inBox(k.m.geometry.boundingBox.getCenter(new THREE.Vector3()))) for (const m of [k.m, k.hole, k.rest]) { g.add(m); m.position.copy(at).negate(); }
  hull.updateWorldMatrix(true, true); for (const m of marksOn(o)) if (inBox(hull.worldToLocal(m.getWorldPosition(new THREE.Vector3())))) g.attach(m);
  for (const [x, y, z, w, h, d, col] of cut.inside || []) { const m = new THREE.Mesh(geoBox, o.t === 'wreck' ? hull.material : mat(col)); m.position.set(x, y, z); m.scale.set(w, h, d); m.receiveShadow = true; hull.add(m); }
  return g;
}
function openableCar(o) {
  const D = defOf(o); if (!D || !o.car.hull) return; const cuts = CUTS[o.car.kind] || COMMON;
  D.parts.forEach((p, i) => { const cut = cuts[p.id]; let pose = null; if (cut) movePart(o, i, a => pose(a), () => { pose = hinge(detach(o, cut), cut.axis, cut.ang); }); });
}

// tampa da caçamba: o pedaço solto de cima do modelo, com a dobradiça atrás. Também só é recortada na primeira abertura
const lids = new Map();
export function openLid(o, m) {
  let body = null; m.traverse(k => { if (k.isMesh && !body) body = k; }); if (!body) return; let pose = null;
  movePart(o, 0, a => pose(a), () => {
    const g0 = body.geometry; let r = lids.get(g0.uuid);
    if (!r) { const g = g0.index ? g0.toNonIndexed() : g0, top = islands(g, 1, b => b[1]), all = top.map((_, t) => t), y = Math.max(...top) - .01; r = { lid: sub(g, all.filter(t => top[t] > y)), rest: sub(g, all.filter(t => top[t] <= y)) }; for (const q of [r.lid, r.rest]) q.computeBoundingBox(); lids.set(g0.uuid, r); }
    const b = r.lid.boundingBox, at = new THREE.Vector3(0, b.min.y, b.min.z), g = new THREE.Group(); body.geometry = r.rest; g.position.copy(at); g.userData.part = 1; body.add(g);
    for (const mt of [body.material, LINING]) { const k = new THREE.Mesh(r.lid, mt); k.position.copy(at).negate(); k.castShadow = k.receiveShadow = true; g.add(k); }
    const c = r.rest.boundingBox, pit = new THREE.Mesh(geoBox, VOID); pit.scale.set((c.max.x - c.min.x) * .86, .01, (c.max.z - c.min.z) * .84); pit.position.set(0, c.max.y - .012, 0); body.add(pit);   // boca escura
    pose = hinge(g, 'x', -1.75);
  });
}

/* ---------- vidro ---------- */
function shatter(o, k, dx, dz) {
  if (!k.m.visible) return; k.m.visible = false; k.hole.visible = k.rest.visible = true; dropMarksOn(k.m);
  const b = k.m.geometry.boundingBox, n = v.copy(k.n).transformDirection(k.m.matrixWorld).clone(), at = new THREE.Vector3();
  const sx = Math.abs(n.x) > Math.abs(n.z) ? Math.sign(n.x) : 0, sz = sx ? 0 : Math.sign(n.z), out = (a, s) => s ? s * Math.max(.5, a * s) : a;   // os cacos caem para fora da caixa do carro, senão parariam no teto dela
  for (let i = 0; i < 26; i++) {
    at.set(R(b.min.x, b.max.x), R(b.min.y, b.max.y), R(b.min.z, b.max.z)); k.m.localToWorld(at); if (sx) at.x = o.x + sx * (o.w / 2 + .06); else at.z = o.z + sz * (o.d / 2 + .06);
    particle('chunk', at.x, at.y, at.z, out(n.x * R(.4, 2.6) - dx * R(-.3, 1.2) + R(-.7, .7), sx), R(.3, 2.4), out(n.z * R(.4, 2.6) - dz * R(-.3, 1.2) + R(-.7, .7), sz), glassChip, R(.025, .07));
    if (i < 8) FX.emit(at.x, at.y, at.z, n.x * R(1, 3), R(.5, 2), n.z * R(1, 3), R(.15, .35), .1, .02, C.white, [.7, .9, 1], 1, 4, 3);
  }
  crumbleSfx('glass', dv(at.x, at.z) + 6, pv(at.x));
}
/* ---------- pneu ---------- */
function burst(o, w, x, y, z) {
  if (w.tgt) return false; w.tgt = 1; if (!moving.includes(o)) moving.push(o);
  puff(x, y, z, 9, [.75, .75, .75], [.55, .55, .55], .12, 1.1, .7, .55, 2.6);
  for (let i = 0; i < 7; i++) particle('chunk', x, y, z, R(-2.5, 2.5), R(1, 3.5), R(-2.5, 2.5), mat('#17171a'), R(.05, .11));
  tireSfx(dv(x, z), pv(x)); return true;
}
// cada canto desce o quanto o seu pneu murchou; a carroceria se apoia neles
function pose(o) {
  const c = o.car, s = c.root.scale.y; let mean = 0, roll = 0, pitch = 0;
  for (const w of c.wheels) { const r = w.m.geometry.boundingBox || (w.m.geometry.computeBoundingBox(), w.m.geometry.boundingBox), d = (r.max.y - r.min.y) / 2 * .34 * w.flat, p = w.m.position; w.m.scale.set(1 + .25 * w.flat, 1 - .34 * w.flat, 1 + .06 * w.flat); mean += d / 4; roll += d * Math.sign(p.x) / (4 * Math.abs(p.x)); pitch += d * Math.sign(p.z) / (4 * Math.abs(p.z)); }
  c.root.position.copy(c.base.p); c.root.position.y -= mean * s; c.root.quaternion.copy(c.base.q).multiply(q.setFromEuler(new THREE.Euler(pitch, 0, -roll)));
}
export function updateVehicles(dt) {
  for (let i = moving.length - 1; i >= 0; i--) {
    const o = moving[i]; let busy = false; for (const w of o.car.wheels) if (w.flat < w.tgt) { w.flat = Math.min(w.tgt, w.flat + dt * (1.6 + 3 * (1 - w.flat))); busy = true; }
    pose(o); if (!busy || S.obsMap.get(o.id) !== o) moving.splice(i, 1);
  }
}

/* ---------- de fora ---------- */
// bala parou numa peça do carro. Devolve 'glass' (trincou ou estourou), 'tire' ou null (lataria)
export function carHit(o, obj, p, dx, dz) {
  if (obj.userData.void) return 'void';   // janela já sem vidro: a bala entra no carro
  const k = obj.userData.pane, w = obj.userData.wheel;
  if (k) { if (--k.hp <= 0) { shatter(o, k, dx, dz); return 'broken'; } return 'glass'; }
  if (w) return burst(o, w, p.x, p.y, p.z) ? 'tire' : null;
  return null;
}
// explosão: estoura os vidros em volta e fura os pneus mais perto
export function blastCars(x, z, r) {
  for (const o of S.obsList) {
    if (!o.car || o.t !== 'car') continue; const d = Math.hypot(Math.max(Math.abs(x - o.x) - o.w / 2, 0), Math.max(Math.abs(z - o.z) - o.d / 2, 0)); if (d > r * 1.8) continue;
    const L = Math.hypot(o.x - x, o.z - z) || 1; for (const k of o.car.panes) if (d < r || Math.random() < .7) shatter(o, k, (o.x - x) / L, (o.z - z) / L);
    if (d < r * .8) for (const w of o.car.wheels) if (Math.random() < .5) { w.m.getWorldPosition(v); burst(o, w, v.x, v.y, v.z); }
  }
}
// coronhada ou chute: quebra a janela que estiver ao alcance
export function smashNear(x, z, dx, dz) {
  let best = null, bd = 1; for (const o of S.obsList) { if (!o.car || o.t !== 'car' || Math.abs(x - o.x) > o.w / 2 + 1 || Math.abs(z - o.z) > o.d / 2 + 1) continue; for (const k of o.car.panes) { if (!k.m.visible) continue; k.m.geometry.boundingBox.getCenter(v); k.m.localToWorld(v); const d = Math.hypot(v.x - x, v.z - z); if (d < bd) { bd = d; best = [o, k]; } } }
  if (best) shatter(best[0], best[1], dx, dz);
}

// Veículos: vidros que trincam e estouram, faróis e lanternas que acendem e quebram, pneus que furam e peças que abrem.
// O modelo (veiculos/*) já vem separado pelos nomes das peças: vidro_* são os vidros, roda_* as rodas, e as partes que abrem
// estão em "parts" no JSON, com os mesmos ids de shared/interactables.js. Quebrado, o vidro some e aparece o vão escuro com
// cacos presos na borda. É tudo visual e local: cada cliente recebe os mesmos tiros e quebra as mesmas peças.
import { S } from '../core/state.js';
import * as THREE from 'three';
import { R } from '../core/util.js';
import { mat } from '../render/materials.js';
import { glassChip } from '../render/textures.js';
import { FX, C } from '../render/particles.js';
import { particle, puff } from '../fx/effects.js';
import { crumbleSfx, tireSfx } from '../audio/sfx.js';
import { dv, pv } from '../audio/audio.js';
import { dropMarksOn } from '../fx/marks.js';
import { defOf, inBox, boxDist } from '/shared/core.js';
import { movePart } from './openables.js';
import { glowTex } from './sockets.js';
import { resetSkids } from '../fx/skids.js';
import { partPose } from '../assets/library.js';

const VOID = new THREE.MeshBasicMaterial({ color: 0x0b0c0f }), SHARD = new THREE.MeshPhongMaterial({ color: 0xcfe6ee, shininess: 140, specular: 0xffffff, transparent: true, opacity: .75, side: THREE.DoubleSide }), BURNT = mat('#2a2522');
const cache = new Map(), v = new THREE.Vector3(), v2 = new THREE.Vector3(), q = new THREE.Quaternion();
let moving = [];
export const resetVehicles = () => { moving = []; resetSkids(); };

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
// lado de fora de um vidro: a direção com mais área, apontando para longe do meio do carro. Guarda também os cacos da borda
function paneInfo(m, root) {
  let r = cache.get(m.geometry.uuid); if (r) return r;
  const P = m.geometry.attributes.position, N = m.geometry.attributes.normal, dirs = [], n = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (let t = 0; t < P.count; t += 3) {
    a.fromBufferAttribute(P, t); b.fromBufferAttribute(P, t + 1).sub(a); c.fromBufferAttribute(P, t + 2).sub(a); const area = b.cross(c).length(); n.fromBufferAttribute(N, t);
    let d = dirs.find(k => k.n.dot(n) > .9); if (!d) dirs.push(d = { n: n.clone(), area: 0, T: [] }); d.area += area; d.T.push(t);
  }
  const toCar = root.matrixWorld.clone().invert().multiply(m.matrixWorld), mid = m.geometry.boundingBox.getCenter(new THREE.Vector3()).applyMatrix4(toCar).sub(v.set(0, .7, 0)), big = Math.max(...dirs.map(d => d.area));
  const out = dirs.filter(d => d.area > big * .8).map(d => ({ d, n: d.n.clone().transformDirection(toCar) })).sort((x, y) => y.n.dot(mid) - x.n.dot(mid))[0];
  const g = new THREE.BufferGeometry(); for (const k of ['position', 'normal']) { const A = m.geometry.attributes[k].array, o = new Float32Array(out.d.T.length * 9); out.d.T.forEach((t, i) => o.set(A.subarray(t * 3, t * 3 + 9), i * 9)); g.setAttribute(k, new THREE.BufferAttribute(o, 3)); }
  cache.set(m.geometry.uuid, r = { n: out.d.n, rim: rim(g), front: out.n.z > .4 }); return r;
}
// prepara o modelo já posicionado: vidros, rodas e peças que abrem. t === 'wreck': carcaça queimada (sem vidro, pneus arriados)
export function setupCar(o, root) {
  const burnt = o.t === 'wreck', car = o.car = { root, panes: [], lamps: [], wheels: [], base: null }, glass = [], wheels = []; root.updateMatrixWorld(true);
  root.traverse(g => { const n = g.userData.node || ''; if (/^(vidro|farol|lanterna)_/.test(n)) glass.push(g); else if (n.startsWith('roda_')) wheels.push(g); });
  if (burnt) root.traverse(m => { if (m.isMesh) m.material = BURNT; });
  for (const g of glass) for (const pane of g.children.filter(m => m.isMesh)) {
    const r = paneInfo(pane, root), hole = new THREE.Mesh(pane.geometry, VOID), rest = new THREE.Mesh(r.rim, SHARD), k = { m: pane, hole, rest, hp: r.front ? 2 : 1, front: r.front, n: r.n };
    const lm = /^(farol|lanterna)_/.exec(g.userData.node); if (lm) { k.hp = 1; k.front = lm[1] === 'farol'; k.lamp = { front: k.front, on: null, lit: pane.material, p: g.getWorldPosition(new THREE.Vector3()).applyMatrix4(root.matrixWorld.clone().invert()) }; car.lamps.push(k); }
    g.add(hole, rest); hole.visible = rest.visible = false; hole.userData.void = 1; rest.userData.mark = 1; pane.userData.pane = k; car.panes.push(k); if (burnt) { pane.visible = false; hole.visible = true; }
  }
  for (const g of wheels) {
    const b = new THREE.Box3(); g.traverse(m => { if (m.isMesh) b.union(m.geometry.boundingBox); });
    const w = { m: g, r: (b.max.y - b.min.y) / 2, flat: burnt ? 1 : 0, tgt: burnt ? 1 : 0 }; g.traverse(m => { if (m.isMesh) m.userData.wheel = w; }); car.wheels.push(w);
  }
  car.base = { p: root.position.clone(), q: root.quaternion.clone() }; if (burnt) pose(o);   // o carro arria a partir da pose de base
  if (!burnt) setLamps(o, false, false);
  const D = defOf(o); if (D) D.parts.forEach((p, i) => { const f = partPose(root, p.id); if (f) movePart(o, i, f); });
}

/* ---------- vidro ---------- */
function shatter(o, k, dx, dz) {
  if (!k.m.visible) return; k.m.visible = false; k.hole.visible = k.rest.visible = true; dropMarksOn(k.m);
  const b = k.m.geometry.boundingBox, n = v.copy(k.n).transformDirection(k.m.matrixWorld).clone(), at = new THREE.Vector3();
  const sx = Math.abs(n.x) > Math.abs(n.z) ? Math.sign(n.x) : 0, sz = sx ? 0 : Math.sign(n.z), out = (a, s) => s ? s * Math.max(.5, a * s) : a;   // os cacos caem para fora da caixa do carro, senão parariam no teto dela
  for (let i = 0; i < (k.lamp ? 9 : 26); i++) {
    at.set(R(b.min.x, b.max.x), R(b.min.y, b.max.y), R(b.min.z, b.max.z)); k.m.localToWorld(at); if (o.yaw !== undefined) at.addScaledVector(n, .1); else if (sx) at.x = o.x + sx * (o.w / 2 + .06); else at.z = o.z + sz * (o.d / 2 + .06);
    particle('chunk', at.x, at.y, at.z, out(n.x * R(.4, 2.6) - dx * R(-.3, 1.2) + R(-.7, .7), sx), R(.3, 2.4), out(n.z * R(.4, 2.6) - dz * R(-.3, 1.2) + R(-.7, .7), sz), glassChip, R(.025, .07));
    if (i < 8) FX.emit(at.x, at.y, at.z, n.x * R(1, 3), R(.5, 2), n.z * R(1, 3), R(.15, .35), .1, .02, C.white, [.7, .9, 1], 1, 4, 3);
  }
  crumbleSfx('glass', dv(at.x, at.z) + 6, pv(at.x));
}
/* ---------- faróis e lanternas ---------- */
const OFF = { true: new THREE.MeshPhongMaterial({ color: 0xaeb4b8, shininess: 140, specular: 0xffffff }), false: new THREE.MeshPhongMaterial({ color: 0x6a1712, shininess: 100, specular: 0x884444 }) };
export const lampOk = k => k.m.visible;
// beams: faróis e lanternas acesos; brake: luz de freio
export function setLamps(o, beams, brake) {
  for (const k of o.car ? o.car.lamps : []) {
    const L = k.lamp, v = !lampOk(k) ? 0 : L.front ? (beams ? 1 : 0) : brake ? 1 : beams ? .4 : 0; if (L.on === v) continue; L.on = v; k.m.material = v ? L.lit : OFF[L.front]; delete k.m.userData.own;
    if (!L.glow) { if (!v) continue; L.glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: L.front ? 0xfff0d0 : 0xff2a1a, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); L.glow.userData.mark = 1; L.glow.position.copy(L.p); L.glow.position.z += L.front ? .12 : -.12; o.car.root.add(L.glow); }
    L.glow.visible = v > 0; L.glow.material.opacity = L.front ? .85 : .3 + v * .6; L.glow.scale.setScalar(L.front ? 1.1 : .5 + v * .6);
  }
}
// batida: quebra faróis e lanternas perto do contato e, na pancada forte, os vidros daquele lado. v: velocidade contra o obstáculo
export function crashGlass(o, x, z, v) {
  if (!o || !o.car || o.t !== 'car' || v < 7) return; const L = Math.hypot(x - o.x, z - o.z) || 1, dx = (o.x - x) / L, dz = (o.z - z) / L;
  for (const k of o.car.panes) { k.m.getWorldPosition(v2); if (!k.lamp) { k.m.geometry.boundingBox.getCenter(v2); k.m.localToWorld(v2); } if (Math.hypot(v2.x - x, v2.z - z) < (k.lamp ? Math.max(1.15, o.hw * .6) : v > 11 ? 1.7 : 0)) shatter(o, k, dx, dz); }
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
  for (const w of c.wheels) { const d = w.r * .34 * w.flat, p = w.m.position; w.m.scale.set(1 + .25 * w.flat, 1 - .34 * w.flat, 1 + .06 * w.flat); mean += d / c.wheels.length; roll += d * Math.sign(p.x) / (4 * Math.abs(p.x)); pitch += d * Math.sign(p.z) / (4 * Math.abs(p.z)); }
  c.root.position.copy(c.base.p); c.root.position.y -= mean * s; c.root.quaternion.copy(c.base.q).multiply(q.setFromEuler(new THREE.Euler(pitch, 0, -roll)));
}
// carro andando: posição e ângulo livres. a: { steer, spin, roll, pitch } (ver driving.js)
const LEAN = new THREE.Quaternion(), E = new THREE.Euler(), UP = new THREE.Vector3(0, 1, 0);
export function poseCar(o, x, z, yaw, a = null) {
  const c = o.car; if (!c) return; c.base.p.x = x; c.base.p.z = z; c.base.q.setFromAxisAngle(UP, yaw);
  if (c.lean) { const v = new THREE.Vector3(0, c.lean.from, 0).applyQuaternion(c.lean.q).applyQuaternion(c.base.q); c.base.p.set(x + v.x, c.lean.y + v.y, z + v.z); c.base.q.multiply(c.lean.q); }   // tombado pelo editor de fases (tilt.js)
  if (a) { c.base.q.multiply(LEAN.setFromEuler(E.set(a.pitch, 0, a.roll))); for (const w of c.wheels) w.m.rotation.set(w.flat ? 0 : a.spin / w.r % (Math.PI * 2), w.m.position.z > 0 ? a.steer : 0, 0, 'YXZ'); }
  pose(o);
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
    if (!o.car || o.t !== 'car') continue; const d = boxDist(o, x, z); if (d > r * 1.8) continue;
    const L = Math.hypot(o.x - x, o.z - z) || 1; for (const k of o.car.panes) if (d < r || Math.random() < .7) shatter(o, k, (o.x - x) / L, (o.z - z) / L);
    if (d < r * .8) for (const w of o.car.wheels) if (Math.random() < .5) { w.m.getWorldPosition(v); burst(o, w, v.x, v.y, v.z); }
  }
}
// coronhada ou chute: quebra a janela que estiver ao alcance
export function smashNear(x, z, dx, dz) {
  let best = null, bd = 1; for (const o of S.obsList) { if (!o.car || o.t !== 'car' || !inBox(o, x, z, 1)) continue; for (const k of o.car.panes) { if (!k.m.visible) continue; k.m.geometry.boundingBox.getCenter(v); k.m.localToWorld(v); const d = Math.hypot(v.x - x, v.z - z); if (d < bd) { bd = d; best = [o, k]; } } }
  if (best) shatter(best[0], best[1], dx, dz);
}

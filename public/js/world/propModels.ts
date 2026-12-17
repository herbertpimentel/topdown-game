// Que modelo representa cada prop e como ele entra na caixa de colisão dele. Para trocar a aparência de um objeto, troque o
// FBX em assets-src; aqui só muda quando um tipo novo de prop aparece.
//   one    um modelo só, esticado até a caixa se ela não for a do JSON (size)
//   row    módulos enfileirados no lado comprido (parede, cerca, balcão)
//   grid   módulos lado a lado (plataforma, degrau)
import { S } from '../core/state.js';
import * as THREE from 'three';
import { PI, TAU, defOf, defId, cableEnds, cableY, LADDER } from '/shared/core.js';
import { ringGeo, mat } from '../render/materials.js';
import { wAdd, cube } from './worldState.js';
import { put, row, grid, any, yawOf } from './place.js';
import { attachSockets } from './sockets.js';
import { buildBlock } from './buildings.js';
import { setupCar } from './vehicles.js';
import { movePart } from './openables.js';
import { buildWater } from './water.js';
import { has, names, sizeOf, pickTint, partPose, nodeOf } from '../assets/library.js';

const H = PI / 2;
function one(name, o, L, { yaw = null, box = true, tint = null } = {}) {
  const g = put(name, o.x, o.y0, o.z, yaw ?? yawOf(o, sizeOf(name)), box ? [o.w, o.h - o.y0, o.d] : null, L, tint); attachSockets(g, o, L); return g;
}
const line = (base, o, L) => row(base, o.x, o.y0, o.z, o.w, o.h - o.y0, o.d, L);
// liga as partes do JSON às partes do interagível (mesmos ids)
function open(o, g, sign = 1) { const D = defOf(o); if (D && g) D.parts.forEach((p, i) => { const f = partPose(g, p.id, sign); if (f) movePart(o, i, f); }); }
// modelo da família com as medidas mais parecidas com as da caixa
function closest(dir, o) {
  const long = Math.max(o.w, o.d), short = Math.min(o.w, o.d), far = n => { const [w, h, d] = sizeOf(n), r = (a, b) => Math.abs(Math.log(a / b)); return r(Math.max(w, d), long) + r(Math.min(w, d), short) + r(h, o.h - o.y0); };
  return names(dir).sort((a, b) => far(a) - far(b))[0];
}

// peça feita aqui mesmo (travessias não têm FBX): malha própria, descartada junto com a fase
const own = (geo, m, L, x = 0, y = 0, z = 0) => { const q = new THREE.Mesh(geo, m); q.position.set(x, y, z); q.castShadow = q.receiveShadow = true; q.userData.baked = 1; wAdd(q); L.push(q); return q; };
const BUILD = {
  wall: (o, L) => line(o.m === 'solid' ? 'estrutura/muro' : 'estrutura/parede', o, L),
  cwall: (o, L) => line('estrutura/concreto', o, L),
  window: (o, L) => line('estrutura/janela', o, L),
  bus: (o, L) => line('veiculos/onibus', o, L),
  shelf: (o, L) => line('objetos/prateleira', o, L),
  rail: (o, L) => line('estrutura/guarda_corpo', o, L),
  fence: (o, L) => { const hz = o.w >= o.d; row('rua/cerca', o.x, o.y0, o.z, hz ? o.w : .2, o.h - o.y0, hz ? .2 : o.d, L); },
  barrier: (o, L) => o.w > 2.5 && o.d > 2.5 ? one('objetos/canteiro', o, L) : line(o.m === 'wood' ? 'objetos/balcao' : 'objetos/barreira', o, L),
  plat: (o, L) => grid('estrutura/plataforma', o.x, o.y0, o.z, o.w, o.h - o.y0, o.d, L),
  porch: (o, L) => grid('estrutura/degrau', o.x, o.y0, o.z, o.w, o.h - o.y0, o.d, L),
  stairs: (o, L) => one('estrutura/escada', o, L, { yaw: o.ax === 'z' ? (o.dir > 0 ? 0 : PI) : o.dir * H }),   // o modelo sobe para +z
  water: (o, L) => buildWater(o, L),
  beam(o, L) {   // tábua, ou perfil de aço em I. O que conta é o topo, onde se pisa
    const hz = o.w >= o.d, len = hz ? o.w : o.d, wd = hz ? o.d : o.w, h = o.h - o.y0, part = (l, a, b, y, c, at = 0) => own(new THREE.BoxGeometry(hz ? l : a, b, hz ? a : l), mat(c), L, o.x + (hz ? at : 0), o.y0 + y, o.z + (hz ? 0 : at));
    if (o.m === 'wood') { part(len, wd, h, h / 2, '#a8763f'); for (const k of [-1, 1]) part(.08, wd + .02, h + .02, h / 2, '#6f7173', k * (len / 2 - .12)); return; }
    const t = Math.min(.06, h * .3); part(len, wd, t, h - t / 2, '#c9962e'); part(len, wd * .22, h - t * 2, h / 2, '#8a6420'); part(len, wd, t, t / 2, '#b08226');
  },
  post(o, L) {
    const r = Math.min(o.w, o.d) / 2, h = o.h - o.y0; own(new THREE.CylinderGeometry(r * .62, r * .75, h, 12), mat('#5b5046'), L, o.x, o.y0 + h / 2, o.z); own(new THREE.BoxGeometry(r * 3, .08, r * 3), mat('#6f7173'), L, o.x, o.y0 + .04, o.z);
    own(new THREE.CylinderGeometry(r * .95, r * .95, .14, 12), mat('#c9962e'), L, o.x, o.h - .28, o.z); own(new THREE.SphereGeometry(r * .7, 12, 8), mat('#6f7173'), L, o.x, o.h, o.z);
  },
  cable(o, L) {
    const E = cableEnds(o), n = Math.max(6, Math.ceil(E.L)), P = []; for (let i = 0; i <= n; i++) { const s = E.L * i / n; P.push(new THREE.Vector3(E.ax + E.dx * s, cableY(E, s), E.az + E.dz * s)); }
    own(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(P), n * 3, E.ay - E.by > .04 * E.L ? .028 : .038, 6), mat(E.ay - E.by > .04 * E.L ? '#2c2f33' : '#b08a52'), L);   // tirolesa de aço; travessia reta de corda
    for (const p of [P[0], P[n]]) own(new THREE.SphereGeometry(.08, 10, 8), mat('#6f7173'), L, p.x, p.y, p.z);
  },
  ladder(o, L) {   // dois montantes que passam do alto (para as mãos), degraus a cada 30 cm e suportes na parede
    const s = o.dir < 0 ? -1 : 1, ax = o.ax === 'x', W = (ax ? o.d : o.w) / 2, y0 = o.y0 || 0, H2 = o.h - y0, up = .85, steel = mat('#c9962e'), dark = mat('#5d6268'), at = (a, f) => ax ? [o.x + f * s, o.z + a] : [o.x + a, o.z + f * s];   // a: de lado; f: para a frente
    const bar = (geo, m, a, y, f) => { const [x, z] = at(a, f), q = own(geo, m, L, x, y, z); if (ax) q.rotation.y = H; return q; };
    for (const k of [-1, 1]) {
      bar(new THREE.BoxGeometry(.05, H2 + up, .07), steel, k * W, y0 + (H2 + up) / 2, 0); bar(new THREE.BoxGeometry(.05, .05, .3), steel, k * W, o.h + up, -.13);   // a curva do corrimão, para o lado do piso
      for (let y = y0 + .5; y < o.h; y += 1.5) bar(new THREE.BoxGeometry(.04, .04, .14), dark, k * W, y, -.08);
    }
    const r = new THREE.CylinderGeometry(.02, .02, W * 2, 8).rotateZ(H); for (let y = y0 + LADDER.rung; y < o.h + .01; y += LADDER.rung) bar(r, dark, 0, y, 0);
  },
  asset: (o, L) => has(o.model) ? one(o.model, o, L) : cube(o.x, (o.h + o.y0) / 2, o.z, o.w, o.h - o.y0, o.d, '#c04ac0', null, L),   // caixa roxa: o modelo saiu do projeto
  pillar: (o, L) => one('estrutura/pilar', o, L),
  door(o, L) {   // dobradiça no -x do modelo: gira o modelo para ela cair no lado certo, e abre para longe de quem empurra (o.dir: 1 ou -1 no eixo da espessura)
    const hz = o.w > o.d, left = o.hinge < 0, len = hz ? o.w : o.d, yaw = hz ? (left ? 0 : PI) : left ? -H : H, g = one(len > 1.5 ? 'estrutura/porta_2m' : 'estrutura/porta_1m', o, L, { yaw });
    const f = g && nodeOf(g, 'folha'), P = g && [1, -1].map(s => partPose(g, defOf(o).parts[0].id, s)), base = hz === left ? 0 : 1; if (!f) return;
    movePart(o, 0, a => P[o.dir < 0 ? 1 - base : base](a));
    o.piv = new THREE.Group(); o.piv.rotation.y = -yaw; o.piv.position.y = -f.position.y; f.add(o.piv);   // dobradiça alinhada ao mundo: o que se prende nela (cadeado) gira com a folha
  },
  crate: (o, L) => one(closest('objetos/caixote', o), o, L),
  container: (o, L, r) => one('objetos/container', o, L, { tint: pickTint('objetos/container', r) }),
  barrel: (o, L, r) => one('objetos/barril', o, L, { yaw: (r() * 4 | 0) * H }),
  pump: (o, L) => one('objetos/bomba_gasolina', o, L),
  dump: (o, L) => open(o, one(Math.max(o.w, o.d) > 1 ? 'objetos/cacamba' : 'objetos/lixeira_fogo', o, L)),
  cache(o, L) {
    const g = one('objetos/bau', o, L), f = g && partPose(g, 'tampa');
    o.ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0x7dffae, transparent: true, opacity: .5, depthWrite: false })); o.ring.rotation.x = -H; o.ring.scale.setScalar(1.5); o.ring.position.set(o.x, o.y0 + .03, o.z); wAdd(o.ring);
    movePart(o, 0, a => { f && f(a); if (a > 0) S.world.remove(o.ring); });
  },
  car(o, L, r) {
    const all = names('veiculos/car_'), want = 'veiculos/' + o.model, n = o.model && has(want) ? want : all[r() * all.length | 0], g = put(n, o.x, o.y0, o.z, yawOf(o, sizeOf(n)), [o.w, 0, o.d], L, pickTint(n, r)); if (g) { setupCar(o, g); attachSockets(g, o, L); }
  },
  wreck: (o, L, r) => BUILD.car(o, L, r),
  seat: (o, L) => one('moveis/seat', o, L),
  tree(o, L, r) { const n = any('rua/arvore', r()), g = one(n, o, L, { yaw: r() * TAU, box: false }); if (g) g.scale.setScalar((o.h - o.y0) / sizeOf(n)[1]); },
  roadblock: (o, L) => one('rua/cavalete', o, L),
  lamp(o, L) { const dx = Math.abs(o.x) > 3 ? -Math.sign(o.x) : 0; one('rua/poste', o, L, { yaw: Math.atan2(dx ? 0 : -1, dx), box: false }); },   // o braço (+x) aponta para a rua
  bldg: (o, L, r) => buildBlock(o, L, r)
};
export function buildProp(o, L, r) {
  if (o.visualModel) {
    if (!has(o.visualModel)) return cube(o.x, (o.h + o.y0) / 2, o.z, o.w, o.h - o.y0, o.d, '#c04ac0', null, L);
    const g = one(o.visualModel, o, L); if (g && (o.t === 'car' || o.t === 'wreck')) setupCar(o, g); else open(o, g); return g;
  }
  const look = 'moveis/' + defId(o);
  if (has(look)) return open(o, one(look, o, L));   // móvel: o nome do modelo é o do interagível
  if (BUILD[o.t]) return BUILD[o.t](o, L, r);
  console.warn('prop sem modelo:', o.t, o.use || ''); cube(o.x, (o.h + o.y0) / 2, o.z, o.w, o.h - o.y0, o.d, '#c04ac0', null, L);   // caixa roxa: falta o modelo
}

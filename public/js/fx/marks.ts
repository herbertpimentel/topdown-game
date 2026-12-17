// Marcas que ficam no cenário por um tempo, como as cápsulas no chão: furo de bala conforme o material (parede, carro,
// caixote, vidro, asfalto...) e sangue espirrado no que estiver atrás de quem foi atingido.
// O raio é contra o MODELO 3D, não a caixa de colisão, e a marca é projetada na malha (project.js): dobra nas quinas e
// acaba onde a superfície acaba. Some junto se o prop for destruído.
import * as THREE from 'three';
import { S } from '../core/state.js';
import { passable, rayBox, boxDist, PI, TAU } from '/shared/core.js';
import { R, pick, isTouch } from '../core/util.js';
import { planeGeo } from '../render/materials.js';
import { bloodMats, ichorMats } from '../render/textures.js';
import { wAdd } from '../world/worldState.js';
import { overWater, waterBlood } from './waterBlood.js';
import { projectDecal, solidMeshes, meshesNear } from './project.js';
import { carHit } from '../world/vehicles.js';

/* ---------- texturas dos furos (desenhadas uma vez em canvas) ---------- */
function holeTex(kind) {
  const s = 64, c = document.createElement('canvas'); c.width = c.height = s; const g = c.getContext('2d'), m = s / 2;
  const disc = (r, col) => { g.fillStyle = col; g.beginPath(); g.arc(m, m, r, 0, TAU); g.fill(); };
  if (kind === 'metal' || kind === 'sheet') {
    // amassado brilhante com o furo escuro no meio
    const gr = g.createRadialGradient(m, m, 2, m, m, 20); gr.addColorStop(0, 'rgba(240,242,246,1)'); gr.addColorStop(.6, 'rgba(205,210,216,.95)'); gr.addColorStop(.8, 'rgba(90,95,100,.6)'); gr.addColorStop(1, 'rgba(90,95,100,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(m, m, 20, 0, TAU); g.fill(); disc(7.5, 'rgba(14,14,16,1)');
  } else if (kind === 'glass') {
    // estrela de rachaduras
    g.strokeStyle = 'rgba(240,250,255,.85)'; g.lineWidth = 1.2;
    for (let i = 0; i < 9; i++) { const a = R(0, TAU), L = R(14, 30); g.beginPath(); g.moveTo(m, m); g.lineTo(m + Math.cos(a) * L * .5 + R(-3, 3), m + Math.sin(a) * L * .5 + R(-3, 3)); g.lineTo(m + Math.cos(a) * L, m + Math.sin(a) * L); g.stroke(); }
    g.beginPath(); g.arc(m, m, 9, 0, TAU); g.stroke(); disc(3.5, 'rgba(30,40,46,.9)');
  } else {
    // concreto, tijolo e madeira: lascado claro em volta, poeira, furo escuro
    const chip = { wood: '200,160,110', brick: '220,150,120', asphalt: '120,120,126' }[kind] || '225,222,214', hole = kind === 'wood' ? '40,26,14' : '28,26,24';
    for (let i = 0; i < 16; i++) { const a = R(0, TAU), d = R(6, 19); g.fillStyle = `rgba(${chip},${R(.7, 1)})`; g.beginPath(); g.arc(m + Math.cos(a) * d, m + Math.sin(a) * d, R(2.5, 6), 0, TAU); g.fill(); }   // tamanho e contraste pensados para a câmera do alto
    const gr = g.createRadialGradient(m, m, 3, m, m, 14); gr.addColorStop(0, `rgba(${hole},.9)`); gr.addColorStop(1, `rgba(${hole},0)`); g.fillStyle = gr; g.beginPath(); g.arc(m, m, 14, 0, TAU); g.fill();
    disc(6.5, `rgba(${hole},1)`);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const HOLE = {}, holeMat = k => {
  const key = ['metal', 'sheet', 'glass', 'wood', 'brick', 'asphalt'].includes(k) ? k : 'concrete';
  return HOLE[key] || (HOLE[key] = new THREE.MeshStandardMaterial({ map: holeTex(key), transparent: true, depthWrite: false, roughness: .9, polygonOffset: true, polygonOffsetFactor: -4 }));
};

// fio de sangue escorrendo: fino em cima, gota embaixo
function dripMat(rgb) {
  const c = document.createElement('canvas'); c.width = 32; c.height = 128; const g = c.getContext('2d');
  g.fillStyle = `rgba(${rgb},.9)`; g.beginPath(); g.moveTo(13, 0); g.lineTo(19, 0); g.quadraticCurveTo(18, 70, 22, 108); g.arc(16, 112, 7, 0, PI); g.quadraticCurveTo(14, 70, 13, 0); g.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({ map: t, transparent: true, depthWrite: false, roughness: .25, polygonOffset: true, polygonOffsetFactor: -3 });
}
const DRIP = { red: dripMat('105,6,6'), dark: dripMat('58,54,14') };

/* ---------- colar, envelhecer e sumir ---------- */
export const LIFE = { hole: [14, 18], blood: [24, 32] };   // segundos no cenário
const FADE = 1.5, MAX = isTouch ? 140 : 360;
let all = [], later = [];
const ray = new THREE.Raycaster(), vA = new THREE.Vector3(), vB = new THREE.Vector3(), vN = new THREE.Vector3(), vX = new THREE.Vector3(), vY = new THREE.Vector3(), basis = new THREE.Matrix4(), nm = new THREE.Matrix3();
function drop(k) { k.m.removeFromParent(); k.m.geometry.dispose(); if (k.own) k.m.material.dispose(); }
// base da marca numa superfície de normal n; up: para onde aponta o "alto" dela (só importa para manchas compridas)
function frame(n, up) {
  if (up) vY.copy(up); else vY.set(R(-1, 1), R(-1, 1), R(-1, 1));
  vY.addScaledVector(n, -vY.dot(n)); if (vY.lengthSq() < 1e-4) vY.set(n.y, n.z, n.x).addScaledVector(n, -(n.y * n.x + n.z * n.y + n.x * n.z)); vY.normalize(); vX.crossVectors(vY, n);
}
// o: prop atingido (ou null: chão); obj: malha exata (painel de vidro, roda), para a marca sumir com ela
function stick(o, mat, pt, n, sx, sy, life, up = null, obj = null) {
  frame(n, up); const big = Math.max(sx, sy), flat = !o && pt.y < .1;
  const meshes = o ? solidMeshes(o.meshes) : meshesNear(pt.x, pt.y, pt.z, big / 2), g = projectDecal(meshes, pt, vX, vY, n, sx, sy, Math.min(.8, Math.max(.16, big * .8)), flat ? 0 : null, .006 + (all.length % 20) * .0004);
  if (!g) return null;
  const m = new THREE.Mesh(g, mat); m.position.copy(pt); m.renderOrder = 2; m.receiveShadow = true; m.userData.mark = 1; wAdd(m);
  let part = obj; while (part && !part.userData.part) part = part.parent;
  if (part) part.attach(m); else if (o && o.car) o.car.root.attach(m); else if (o && o.rig) o.rig.attach(m);   // porta ou peça que abre: a marca gira com ela; carro: desce junto quando o pneu murcha
  const k = { m, prop: o ? o.id : 0, o, obj, t: R(life[0], life[1]) }; all.push(k); if (all.length > MAX) drop(all.shift());
  if (o && o.occ && o.occ.length) k.occ = o.occ.find(q => q.box.containsPoint(pt)) || o.occ[0];
  return k;
}
// ponto e normal na malha do prop ao longo do raio; sem malha ali (modelo menor que a caixa), usa a face da caixa
function surface(o, from, dir, far) {
  ray.set(from, dir); ray.far = far; let best = null;
  for (const root of o.meshes) root.traverse(q => {
    if (!q.isMesh || !q.visible || q.userData.mark || (q.material && q.material.blending === THREE.AdditiveBlending)) return;
    const h = ray.intersectObject(q, false)[0]; if (h && h.face && (!best || h.distance < best.distance)) best = h;
  });
  if (best) { vN.copy(best.face.normal).applyNormalMatrix(nm.getNormalMatrix(best.object.matrixWorld)); if (vN.dot(dir) > 0) vN.negate(); return { p: best.point.clone(), n: vN.clone(), obj: best.object }; }
  return null;
}
function boxFace(o, x, y, z) {
  if (y > o.h - .03) return { p: new THREE.Vector3(x, o.h, z), n: new THREE.Vector3(0, 1, 0) };
  const d = [[Math.abs(x - (o.x - o.w / 2)), -1, 0], [Math.abs(x - (o.x + o.w / 2)), 1, 0], [Math.abs(z - (o.z - o.d / 2)), 0, -1], [Math.abs(z - (o.z + o.d / 2)), 0, 1]].sort((a, b) => a[0] - b[0])[0];
  return { p: new THREE.Vector3(d[1] ? o.x + d[1] * o.w / 2 : x, y, d[2] ? o.z + d[2] * o.d / 2 : z), n: new THREE.Vector3(d[1], 0, d[2]) };
}
// prop onde a bala parou (o servidor manda só o ponto)
function propAt(x, z, y) {
  let best = null, bd = .25;
  for (const o of S.obsList) {
    if (passable(o) || y < (o.y0 || 0) - .05 || y > o.h + .05) continue;
    const d = boxDist(o, x, z); if (d < bd) { bd = d; best = o; }
  }
  return best;
}
const UP = new THREE.Vector3(0, 1, 0), FLOOR = new THREE.Vector3(0, 1, 0);

/* ---------- API ---------- */
const HOLE_SIZE = { glass: [.5, .7], metal: [.24, .31], sheet: [.24, .31] };
// furo onde a bala parou. dir: direção 3D da bala; floor: acertou o chão. Devolve { p: ponto exato no modelo, m: material }
export function bulletHole(x, y, z, dir, mat, floor) {
  const size = k => R(...(HOLE_SIZE[k] || [.3, .4])); let s = size(mat);
  if (floor) { vA.set(x, .01, z); const p = vA.clone(); stick(null, holeMat(mat), p, FLOOR, s, s * R(1.2, 1.7), LIFE.hole, dir); return { p, m: mat }; }   // raspão: comprido no sentido do tiro
  const o = propAt(x, z, y); if (!o) return null;
  vA.set(x, y, z).addScaledVector(dir, -.5); const h = surface(o, vA, dir, 2.2) || boxFace(o, x, y, z);
  if (o.car && h.obj) { const r = carHit(o, h.obj, h.p, dir.x, dir.z); if (r === 'void') return { p: h.p, m: 'metal' }; if (r === 'broken' || r === 'tire') return { p: h.p, m: r === 'tire' ? 'rubber' : 'glass' }; if (r === 'glass') { mat = 'glass'; s = size(mat); } }
  stick(o, holeMat(mat), h.p, h.n, s, s, LIFE.hole, null, h.obj); return { p: h.p, m: mat };
}
// jato de sangue: gotas saem na direção da bala, abrem em leque, caem com a gravidade e mancham o que encontrarem
// (parede, carro, caixote ou chão). power 1 = pistola, 3 = escopeta de perto.
export function bloodSpray(x, y, z, dx, dz, power = 1, dark = false, floor = 0) {
  const near = S.obsList.filter(o => !passable(o) && Math.abs(o.x - x) < o.w / 2 + 5 && Math.abs(o.z - z) < o.d / 2 + 5), mats = dark ? ichorMats : bloodMats, n = Math.round(3 + power * 3);
  for (let i = 0; i < n; i++) {
    // a primeira gota é a saída da bala: reta, rápida e grossa
    const main = i === 0, fan = main ? .04 : .5, a = Math.atan2(dx, dz) + R(-fan, fan), v = (main ? 11 : R(2.5, 8)) * (.8 + power * .15), vy = main ? .2 : R(-.8, 2.4), ux = Math.sin(a), uz = Math.cos(a);
    const tf = (vy + Math.sqrt(vy * vy + 19.6 * Math.max(.05, y - floor))) / 9.8, reach = Math.min(v * tf, 4.5);   // onde cairia no chão
    let hit = null, ht = reach;
    for (const o of near) { const t = rayBox(x, z, ux, uz, o); if (t >= ht) continue; const h = y + vy * t / v - 4.9 * (t / v) ** 2; if (h > (o.y0 || 0) && h < o.h) { ht = t; hit = o; } }
    const size = (main ? R(.45, .7) : R(.12, .34)) * (.75 + power * .2), T = ht / v;
    later.push({ t: T, f: () => {
      if (!hit) { if (v * tf > 4.5) return; if (overWater(x + ux * ht, z + uz * ht, floor)) return waterBlood(x + ux * ht, z + uz * ht, size, dark); vA.set(x + ux * ht, floor + .01, z + uz * ht); vB.set(ux, 0, uz); stick(null, pick(mats), vA.clone(), FLOOR, size * .7, size * R(1.1, 1.9), LIFE.blood, vB); return; }
      if (!S.obsMap.has(hit.id)) return;
      const h = y + vy * T - 4.9 * T * T; vB.set(ux, (vy - 9.8 * T) / v, uz).normalize(); vA.set(x + ux * ht, h, z + uz * ht).addScaledVector(vB, -.4);
      const s = surface(hit, vA, vB, 1.8) || boxFace(hit, x + ux * ht, h, z + uz * ht); stick(hit, pick(mats), s.p, s.n, size, size * R(.9, 1.3), LIFE.blood, null, s.obj);
      if (Math.abs(s.n.y) > .5) return;
      for (let k = main ? 1 + (power > 1.5) * 2 : +(size > .28 && Math.random() < .5); k > 0; k--) {   // escorre devagar parede abaixo
        const L = Math.min(R(.25, .5) * (.7 + power * .3), s.p.y - .05); if (L < .1) continue;
vB.set(s.n.z, 0, -s.n.x); const p = s.p.clone().addScaledVector(vB, R(-.3, .3) * size); p.y -= L / 2;
        const q = stick(hit, dark ? DRIP.dark : DRIP.red, p, s.n, R(.05, .09), L, LIFE.blood, UP, s.obj); if (q) { sortDown(q.m.geometry); q.drip = { t: 0, d: R(1.2, 3) }; q.m.geometry.setDrawRange(0, 0); }
      }
    } });
  }
}
// o fio escorre revelando a geometria de cima para baixo: corta em faixas e ordena pela altura
function sortDown(g) {
  const P = g.attributes.position, T = []; for (let t = 0; t < P.count; t += 3) T.push([Math.max(P.getY(t), P.getY(t + 1), P.getY(t + 2)), t]); T.sort((a, b) => b[0] - a[0]);
  for (const k of ['position', 'normal', 'uv']) { const A = g.attributes[k], s = A.itemSize, out = new Float32Array(A.array.length); T.forEach(([, t], i) => out.set(A.array.subarray(t * s, (t + 3) * s), i * 3 * s)); g.setAttribute(k, new THREE.BufferAttribute(out, s)); }
}
// peça que se soltou ou quebrou (painel de vidro): as marcas dela vão junto
export function dropMarksOn(obj) { all = all.filter(k => k.obj !== obj || (drop(k), false)); }
export function updateMarks(dt) {
  for (let i = later.length - 1; i >= 0; i--) { const q = later[i]; q.t -= dt; if (q.t <= 0) { later.splice(i, 1); q.f(); } }
  for (let i = all.length - 1; i >= 0; i--) {
    const k = all[i]; k.t -= dt;
    if (k.drip) { const d = k.drip, n = k.m.geometry.attributes.position.count; d.t += dt; const e = 1 - (1 - Math.min(1, d.t / d.d)) ** 2; k.m.geometry.setDrawRange(0, Math.ceil(n / 3 * e) * 3); if (d.t >= d.d) k.drip = null; }
    if (k.occ) k.m.visible = k.occ.op > .6;   // na parede que ficou translúcida, a marca some junto
    if (k.t > FADE) continue;
    if (k.t <= 0) { drop(k); all.splice(i, 1); continue; }
    if (!k.own) { k.m.material = k.m.material.clone(); k.own = true; } k.m.material.opacity = k.t / FADE;   // desbota no fim
  }
}
export const marksOn = o => all.filter(k => k.o === o).map(k => k.m);
// prop destruído: as marcas vão junto
export function clearMarks(id) { all = all.filter(k => k.prop !== id || (drop(k), false)); }
// mundo novo: o grupo da cena já foi trocado
export function resetMarks() { for (const k of all) if (k.own) k.m.material.dispose(); all = []; later = []; }
export const markCount = () => all.length;

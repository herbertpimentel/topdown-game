// Marcas que ficam: furo de bala em parede, carro e caixote (conforme o material), sangue espirrado na parede
// atrás de quem foi atingido e rastro de sangue de quem rasteja. As marcas ficam presas ao prop e somem com ele.
import * as THREE from 'three';
import { S } from '../core/state.js';
import { passable, rayBox, PI, TAU } from '/shared/core.js';
import { R, pick, isTouch } from '../core/util.js';
import { planeGeo } from '../render/materials.js';
import { bloodMats } from '../render/textures.js';
import { wAdd } from '../world/worldState.js';

/* ---------- texturas dos furos (desenhadas uma vez em canvas) ---------- */
function holeTex(kind) {
  const s = 64, c = document.createElement('canvas'); c.width = c.height = s; const g = c.getContext('2d'), m = s / 2;
  const disc = (r, col) => { g.fillStyle = col; g.beginPath(); g.arc(m, m, r, 0, TAU); g.fill(); };
  if (kind === 'metal' || kind === 'sheet') {
    // amassado brilhante com o furo escuro no meio
    const gr = g.createRadialGradient(m, m, 2, m, m, 20); gr.addColorStop(0, 'rgba(230,232,236,.95)'); gr.addColorStop(.5, 'rgba(160,165,172,.7)'); gr.addColorStop(1, 'rgba(90,95,100,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(m, m, 20, 0, TAU); g.fill(); disc(5, 'rgba(18,18,20,1)');
  } else if (kind === 'glass') {
    // estrela de rachaduras
    g.strokeStyle = 'rgba(240,250,255,.85)'; g.lineWidth = 1.2;
    for (let i = 0; i < 9; i++) { const a = R(0, TAU), L = R(14, 30); g.beginPath(); g.moveTo(m, m); g.lineTo(m + Math.cos(a) * L * .5 + R(-3, 3), m + Math.sin(a) * L * .5 + R(-3, 3)); g.lineTo(m + Math.cos(a) * L, m + Math.sin(a) * L); g.stroke(); }
    g.beginPath(); g.arc(m, m, 9, 0, TAU); g.stroke(); disc(3.5, 'rgba(30,40,46,.9)');
  } else {
    // concreto, tijolo e madeira: lascado claro em volta, poeira, furo escuro
    const chip = kind === 'wood' ? '200,160,110' : kind === 'brick' ? '220,150,120' : '225,222,214', hole = kind === 'wood' ? '40,26,14' : '28,26,24';
    for (let i = 0; i < 10; i++) { const a = R(0, TAU), d = R(3, 13); g.fillStyle = `rgba(${chip},${R(.35, .7)})`; g.beginPath(); g.arc(m + Math.cos(a) * d, m + Math.sin(a) * d, R(2, 5), 0, TAU); g.fill(); }
    const gr = g.createRadialGradient(m, m, 3, m, m, 14); gr.addColorStop(0, `rgba(${hole},.9)`); gr.addColorStop(1, `rgba(${hole},0)`); g.fillStyle = gr; g.beginPath(); g.arc(m, m, 14, 0, TAU); g.fill();
    disc(4.5, `rgba(${hole},1)`);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const HOLE = {}, holeMat = k => {
  const key = ['metal', 'sheet', 'glass', 'wood', 'brick'].includes(k) ? k : 'concrete';
  return HOLE[key] || (HOLE[key] = new THREE.MeshStandardMaterial({ map: holeTex(key), transparent: true, depthWrite: false, roughness: key === 'metal' ? .3 : .9, metalness: key === 'metal' || key === 'sheet' ? .5 : 0, polygonOffset: true, polygonOffsetFactor: -4 }));
};

/* ---------- onde colar ---------- */
const MAX = isTouch ? 160 : 420, all = [], byProp = new Map();
// face do prop mais perto do ponto (x, z): normal para fora e posição colada nela
function face(o, x, z) {
  const d = [[Math.abs(x - (o.x - o.w / 2)), -1, 0], [Math.abs(x - (o.x + o.w / 2)), 1, 0], [Math.abs(z - (o.z - o.d / 2)), 0, -1], [Math.abs(z - (o.z + o.d / 2)), 0, 1]].sort((a, b) => a[0] - b[0])[0];
  return { nx: d[1], nz: d[2], x: d[1] ? o.x + d[1] * o.w / 2 : Math.max(o.x - o.w / 2, Math.min(o.x + o.w / 2, x)), z: d[2] ? o.z + d[2] * o.d / 2 : Math.max(o.z - o.d / 2, Math.min(o.z + o.d / 2, z)) };
}
function stick(o, mat, x, y, z, size, rot = R(0, TAU)) {
  const f = face(o, x, z), m = new THREE.Mesh(planeGeo, mat);
  m.position.set(f.x + f.nx * .012, y, f.z + f.nz * .012); m.rotation.set(0, Math.atan2(f.nx, f.nz), 0); m.rotateZ(rot); m.scale.set(size, size, 1); m.renderOrder = 2; wAdd(m);
  all.push(m); m.userData.prop = o.id; let L = byProp.get(o.id); if (!L) byProp.set(o.id, L = []); L.push(m);
  while (all.length > MAX) { const q = all.shift(); S.world.remove(q); const l = byProp.get(q.userData.prop); if (l) l.splice(l.indexOf(q), 1); }
  return m;
}
// prop onde a bala parou (o servidor manda só o ponto)
function propAt(x, z, y) {
  let best = null, bd = .25;
  for (const o of S.obsList) {
    if (passable(o) || y < (o.y0 || 0) - .05 || y > o.h + .05) continue;
    const dx = Math.max(Math.abs(x - o.x) - o.w / 2, 0), dz = Math.max(Math.abs(z - o.z) - o.d / 2, 0), d = Math.hypot(dx, dz); if (d < bd) { bd = d; best = o; }
  }
  return best;
}

/* ---------- API ---------- */
// furo de bala onde o tiro parou
export function bulletHole(x, z, y, mat) {
  if (!S.obsList) return; const o = propAt(x, z, y); if (!o) return;
  stick(o, holeMat(mat), x, y, z, mat === 'glass' ? R(.3, .45) : mat === 'metal' || mat === 'sheet' ? R(.12, .17) : R(.14, .2));
}
// sangue espirrado na parede atrás de quem levou o tiro (a bala atravessa e o sangue segue a direção dela)
export function bloodOnWall(x, z, y, dx, dz, big) {
  if (!S.obsList) return; let best = null, bt = big ? 3.2 : 2.2;
  for (const o of S.obsList) { if (passable(o) || o.h < y || (o.y0 || 0) > y) continue; const t = rayBox(x, z, dx, dz, o); if (t < bt) { bt = t; best = o; } }
  if (!best) return;
  const k = 1 - bt / (big ? 3.2 : 2.2); stick(best, pick(bloodMats), x + dx * bt, y - R(0, .15), z + dz * bt, (big ? R(.7, 1.1) : R(.35, .6)) * (.6 + k * .6));
  // escorrendo: duas gotas compridas abaixo da mancha
  if (big || Math.random() < .4) for (let i = 0; i < 2; i++) { const m = stick(best, pick(bloodMats), x + dx * bt + R(-.12, .12) * Math.abs(dz), y - R(.25, .5), z + dz * bt + R(-.12, .12) * Math.abs(dx), .14, 0); m.scale.set(R(.06, .1), R(.4, .7), 1); }
}
// prop destruído: as marcas caem junto
export function clearMarks(id) {
  const L = byProp.get(id); if (!L) return; byProp.delete(id);
  for (const m of L) { S.world.remove(m); const i = all.indexOf(m); if (i >= 0) all.splice(i, 1); }
}

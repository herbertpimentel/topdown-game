// O que sai do lugar com pancada: postes, árvores e cercas que tombam (props com "falls", em shared/props.js) e enfeites
// pequenos (cone, lixeira, banco, hidrante...) que voam, quicam e param deitados quando um carro passa ou algo explode.
// É visual e local: os enfeites não têm colisão no servidor. Caixotes e tambores são props de verdade (ver movables.js).
import { S } from '../core/state.js';
import * as THREE from 'three';
import { PI, TAU, G, inBox, boxDist, collide, propType, clamp, groundAt, WATER, tiltHalf } from '/shared/core.js';
import { tiltQuat } from './tilted.js';
import { R } from '../core/util.js';
import { SM, FX, C } from '../render/particles.js';
import { overWater } from '../fx/waterBlood.js';
import { puff, sparks, particle, plopFx } from '../fx/effects.js';
import { mat } from '../render/materials.js';
import { marksOn, dropMarksOn } from '../fx/marks.js';
import { thudSfx, crumbleSfx } from '../audio/sfx.js';
import { dv, pv } from '../audio/audio.js';

// enfeites: m peso (kg), box meias medidas [x, y, z], snd material do som; fall: tomba pela base; flat: só amassa (arbusto)
export const KNOCK = {
  cone: { m: 3, box: [.2, .4, .2], snd: 'wood' }, trash_can: { m: 14, box: [.34, .47, .34], snd: 'sheet' }, bench: { m: 45, box: [.9, .35, .28], snd: 'wood' }, hydrant: { m: 70, box: [.2, .42, .2], snd: 'metal', water: 14 },
  planter_box: { m: 160, box: [.8, .33, .3], snd: 'concrete' }, work_light: { m: 9, box: [.2, .72, .2], snd: 'metal' }, parasol: { m: 16, box: [.9, 1.2, .9], r: .35, snd: 'sheet' },
  road_sign: { fall: 2.5, r: .15, snd: 'sheet' }, traffic_light: { fall: 4.1, r: .18, snd: 'metal' }, pole: { fall: 5.4, r: .2, snd: 'wood' }, bush: { flat: 1, r: .55 }
};
const MAX = 60;   // peças caídas guardadas no chão
let loose = [], fallen = [], falls = [], waters = [];
export const resetKnocked = () => { loose = []; fallen = []; falls = []; waters = []; };
const v = new THREE.Vector3(), q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0);

// junta as peças num grupo com a origem em (x, y, z)
function rig(list, x, y, z, yaw = 0, tilt = null) { const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = yaw; if (tilt) g.quaternion.multiply(tiltQuat(tilt)); S.world.add(g); g.updateMatrixWorld(true); for (const m of list) g.attach(m); return g; }
// registra um enfeite que pode sair do lugar. list: o modelo e os brilhos dele
export function addLoose(k, D, list) { if (KNOCK[k] && list.length) loose.push({ k, K: KNOCK[k], x: D.x, z: D.z, y: D.y || 0, a: D.a || 0, tilt: D.tilt, list, s: D.s || 1, live: false }); }

/* ---------- tombar ---------- */
// até que ângulo dá para cair naquela direção: para na quina ou no alto do que estiver no caminho
function restAngle(x, z, y, dx, dz, H, skip) {
  let a = PI / 2 - .02;
  for (const o of S.obsList) {
    if (o === skip || o.open || o.drv || o.held || o.t === 'stairs' || o.h - y < .35 || (o.y0 || 0) > y + 1) continue;
    for (let s = .5; s < H; s += .25) if (inBox(o, x + dx * s, z + dz * s)) { const h = o.h - y; a = Math.min(a, Math.hypot(s, h) < H ? Math.atan2(s, h) : Math.asin(Math.min(1, s / H))); break; }
  }
  return Math.max(.12, a);
}
// list: malhas da peça; H altura; v: velocidade da batida
function tip(list, x, y, z, dx, dz, H, speed, snd, { skip = null, thick = .08, lights = [] } = {}) {
  S.lampGlows = S.lampGlows.filter(m => !lights.includes(m)); lights = lights.filter(m => m.visible);   // daqui em diante a lâmpada é da queda
  const g = rig(list, x, y, z), f = { g, dx, dz, H, a: 0, w: clamp(speed * .16, .45, 2.4), slide: Math.min(1.6, speed * .09), snd, thick, lights, t: 0, max: restAngle(x, z, y, dx, dz, H, skip), hits: 0 };
  falls.push(f); keep(g); return f;
}
function keep(g) { fallen.push(g); if (fallen.length > MAX) S.world.remove(fallen.shift()); }
// prop destruído que tomba. Devolve false se ele não é desse tipo
export function toppleProp(o, dx, dz, speed = 0) {
  const kind = propType(o).falls; if (!kind || o.tilt || !o.meshes.length) return false; const H = o.h - o.y0; let nx = dx, nz = dz;
  if (kind === 'panel') { const hz = o.w >= o.d, s = Math.sign(hz ? dz : dx) || (Math.random() < .5 ? -1 : 1); nx = hz ? 0 : s; nz = hz ? s : 0; }
  else if (!nx && !nz) { const a = R(0, TAU); nx = Math.sin(a); nz = Math.cos(a); }
  tip([...o.meshes, ...marksOn(o)], o.x, o.y0, o.z, nx, nz, H, speed, o.m === 'wood' ? 'wood' : o.m === 'chain' ? 'sheet' : 'metal', { skip: o, thick: kind === 'panel' ? Math.min(o.w, o.d) / 2 : o.t === 'tree' ? .5 : .1, lights: o.meshes.filter(m => m.isSprite) });
  const d = dv(o.x, o.z), p = pv(o.x);
  if (o.t === 'tree') { crumbleSfx('wood', d, p); for (let i = 0; i < 14; i++) particle('chunk', o.x + R(-.8, .8), o.y0 + R(H * .4, H * .9), o.z + R(-.8, .8), nx * R(0, 3) + R(-1.5, 1.5), R(0, 2.5), nz * R(0, 3) + R(-1.5, 1.5), mat('#4f8a3a'), R(.05, .12)); }
  else { crumbleSfx('metal', d, p); sparks(o.x, .4, o.z, -nx, -nz, 12); }
  puff(o.x, .2, o.z, 5, C.dust0, C.dust1, .4, 1.4, .8, .4, 1.4); return true;
}
function updateFalls(dt) {
  for (let i = falls.length - 1; i >= 0; i--) {
    const f = falls[i]; f.t += dt; f.w += 1.5 * G / f.H * Math.sin(Math.max(.06, f.a)) * dt; f.a += f.w * dt;
    if (f.slide > .01) { const s = f.slide * Math.min(1, dt * 5); f.slide -= s; f.g.position.x += f.dx * s; f.g.position.z += f.dz * s; }   // a base arrancada escorrega
    for (const l of f.lights) l.visible = f.t < .9 && Math.random() < .55;   // a lâmpada pisca e apaga
    if (f.a >= f.max) {
      f.a = f.max; const hard = f.w * f.H; f.w *= -.22; const base = f.g.position, n = Math.max(2, Math.round(f.H));
      if (hard > 1) { const tx = base.x + f.dx * f.H * .6, tz = base.z + f.dz * f.H * .6; thudSfx(f.snd, dv(tx, tz), pv(tx)); if (!f.hits++) { S.shake = Math.min(1, S.shake + Math.max(0, .25 - dv(tx, tz) * .012)); if (f.max > 1.3) for (let k = 1; k <= n; k++) if (overWater(base.x + f.dx * f.H * k / n, base.z + f.dz * f.H * k / n, base.y)) plopFx(base.x + f.dx * f.H * k / n, base.z + f.dz * f.H * k / n, .35, hard); else puff(base.x + f.dx * f.H * k / n, base.y + .1, base.z + f.dz * f.H * k / n, 3, C.dust0, C.dust1, .3, 1.3, .9, .4, 1.4); } }
      if (hard < .8) { for (const l of f.lights) l.visible = false; falls.splice(i, 1); }
    }
    f.g.quaternion.setFromAxisAngle(v.set(f.dz, 0, -f.dx), f.a); f.g.position.y = (f.y0 ??= f.g.position.y) + f.thick * Math.sin(f.a);
  }
}

/* ---------- enfeites que voam ---------- */
// ux, uz: direção; speed: de quem bateu; side: -1 a 1, para que lado do para-choque ele estava
function launch(b, ux, uz, speed, side = R(-1, 1), up = 1) {
  const K = b.K, light = 1 / (1 + (K.m || 1) / 90); for (const m of b.list) m.traverse(k => { if (k.isMesh) dropMarksOn(k); });
  for (const f of S.fadeList) if (f.deco === b.list) f.gone = true;
  if (K.flat) { loose.splice(loose.indexOf(b), 1); for (const m of b.list) m.scale.set(m.scale.x * 1.25, m.scale.y * .3, m.scale.z * 1.25); for (let i = 0; i < 12; i++) particle('chunk', b.x + R(-.4, .4), b.y + R(.1, .6), b.z + R(-.4, .4), ux * R(1, speed * .5) + R(-1, 1), R(1, 3), uz * R(1, speed * .5) + R(-1, 1), mat('#4f8a3a'), R(.04, .1)); thudSfx('wood', dv(b.x, b.z) + 8, pv(b.x)); return; }
  if (K.fall) { loose.splice(loose.indexOf(b), 1); const l = Math.hypot(1, side * .4), dx = (ux + uz * side * .4) / l, dz = (uz - ux * side * .4) / l; tip(b.list, b.x, b.y, b.z, dx, dz, K.fall * b.s, speed, K.snd, { lights: b.list.filter(m => m.isSprite) }); thudSfx(K.snd, dv(b.x, b.z), pv(b.x)); sparks(b.x, b.y + .3, b.z, -dx, -dz, 5); return; }
  if (!b.g) { b.h = K.box.map(n => n * b.s); b.g = rig(b.list, b.x, b.y + tiltHalf(b.tilt, b.h)[1], b.z, b.a, b.tilt); keep(b.g); b.p = b.g.position; b.v = new THREE.Vector3(); b.w = new THREE.Vector3(); if (K.water) waters.push({ x: b.x, y: b.y, z: b.z, t: K.water }); for (const m of b.list) if (m.isSprite) b.lamp = m; }
  const s = speed * (.65 + .6 * light) * R(.9, 1.1), j = side * .45, l = Math.hypot(1, j);
  b.v.set((ux + uz * j) / l * s, Math.min(7, 1 + speed * R(.18, .4) * light) * up, (uz - ux * j) / l * s);
  const r = Math.max(.2, Math.min(...b.h)), spin = Math.min(16, s / r * .45); b.w.set(uz * spin + R(-2, 2), R(-5, 5) * light, -ux * spin + R(-2, 2)); b.live = true; b.hitT = .25; b.wet = false;
  thudSfx(K.snd, dv(b.x, b.z), pv(b.x)); if (b.lamp) b.lamp.visible = Math.random() < .5;
}
const E = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
// quanto a peça, do jeito que está virada, se estende para baixo do centro
function extent(b) { let e = 0; for (let i = 0; i < 3; i++) { E[i].set(i === 0 ? 1 : 0, i === 1 ? 1 : 0, i === 2 ? 1 : 0).applyQuaternion(b.g.quaternion); e += Math.abs(E[i].y) * b.h[i]; } return e; }
function fly(b, dt) {
  const n = Math.max(1, Math.ceil(b.v.length() * dt / .25)), h = dt / n, p = b.p, r = b.K.r || Math.max(b.h[0], b.h[2]);
  for (let i = 0; i < n; i++) {
    const ox = p.x, oz = p.z; b.v.y -= G * h; p.addScaledVector(b.v, h); const wl = b.w.length(); if (wl > .01) b.g.quaternion.premultiply(q.setFromAxisAngle(v.copy(b.w).divideScalar(wl), wl * h));
    // parede, caixote, carro: volta pelo lado em que bateu
    const e = extent(b), c = { x: p.x, z: p.z, y: Math.max(0, p.y - e) }; collide(c, Math.min(r, .5), S.obsList);
    const nx = c.x - p.x, nz = c.z - p.z, L = Math.hypot(nx, nz); if (L > 1e-4) { const k = (b.v.x * nx + b.v.z * nz) / L; p.x = c.x; p.z = c.z; if (k < 0) { b.v.x -= nx / L * k * 1.35; b.v.z -= nz / L * k * 1.35; if (k < -2) thudSfx(b.K.snd, dv(p.x, p.z), pv(p.x)); } }
    // na água: respinga ao entrar, perde embalo e a borda segura. Leve boia, pesado vai para o fundo
    let floor = b.y + e; if (b.wet && p.y - e < -.05 && !overWater(p.x, p.z, 0)) { p.x = ox; p.z = oz; b.v.x *= -.2; b.v.z *= -.2; }
    if (p.y < floor && overWater(p.x, p.z, 0)) {
      floor = b.K.m > 30 ? groundAt(p.x, p.z, 0, S.obsList, 0) + e : WATER.level + e * .3;
      if (!b.wet && p.y - e < WATER.level) { b.wet = true; plopFx(p.x, p.z, Math.max(b.h[0], b.h[2]), -b.v.y); b.v.y *= .3; }
      if (b.wet) { const k = Math.exp(-3 * h); b.v.x *= k; b.v.z *= k; b.v.y = Math.max(b.v.y, -1.5); }
    }
    if (p.y > floor) continue;
    p.y = floor; if (b.v.y < -1.6) { thudSfx(b.K.snd, dv(p.x, p.z) + 4, pv(p.x)); b.v.y *= -.34; } else b.v.y = 0;
    // no chão: o atrito freia, e o giro vira rolamento na direção em que anda
    const sp = Math.hypot(b.v.x, b.v.z), k = Math.max(0, sp - 5.5 * h) / (sp || 1); b.v.x *= k; b.v.z *= k; const ro = Math.min(1, h * 9), rr = Math.max(.15, e); b.w.x += (b.v.z / rr - b.w.x) * ro; b.w.z += (-b.v.x / rr - b.w.z) * ro; b.w.y *= 1 - Math.min(1, h * 3);
    if (sp > 2.5) continue;
    // devagar, assenta no lado mais próximo (peça comprida não para em pé na ponta)
    let best = 0; for (let a = 1; a < 3; a++) if (Math.abs(E[a].y) / b.h[a] > Math.abs(E[best].y) / b.h[best]) best = a; const up = E[best].multiplyScalar(Math.sign(E[best].y) || 1), off = up.angleTo(UP);
    if (off > .001) { q.setFromUnitVectors(up, UP); b.g.quaternion.premultiply(new THREE.Quaternion().slerp(q, Math.min(1, h * 10))); } b.w.multiplyScalar(1 - Math.min(1, h * 6));
    if (sp < .15 && off < .02) { b.live = false; if (b.lamp) b.lamp.visible = false; break; }
  }
  b.x = p.x; b.z = p.z;
}
// carros andando empurram o que encontram
function sweep() {
  for (const o of S.obsList) {
    if (!o.car || o.t !== 'car' || o.yaw === undefined) continue; const vx = o === S.drive ? o.vx : (o.fw || 0) * Math.sin(o.yaw), vz = o === S.drive ? o.vz : (o.fw || 0) * Math.cos(o.yaw), sp = Math.hypot(vx, vz); if (sp < .6) continue;
    const ux = vx / sp, uz = vz / sp, reach = Math.max(o.w, o.d) / 2 + 1;
    for (let i = loose.length - 1; i >= 0; i--) {
      const b = loose[i]; if (Math.abs(b.x - o.x) > reach || Math.abs(b.z - o.z) > reach || (b.g && b.p.y - b.y > o.h) || b.hitT > 0) continue;
      const r = b.K.r || Math.min(b.K.box[0], b.K.box[2]) * b.s; if (boxDist(o, b.x, b.z) >= r) continue; const ex = b.x - o.x, ez = b.z - o.z; if (ex * ux + ez * uz < 0) continue;
      if (b.live && b.v.x * ux + b.v.z * uz > sp) continue; launch(b, ux, uz, sp, clamp((ex * uz - ez * ux) / o.hw, -1, 1)); if (b.K.m > 30 || b.K.fall) S.shake = Math.min(1, S.shake + (o === S.drive ? .12 : 0));
    }
  }
}
// explosão: joga para longe o que estiver em volta
export function blastLoose(x, z, r) {
  for (let i = loose.length - 1; i >= 0; i--) { const b = loose[i], dx = b.x - x, dz = b.z - z, d = Math.hypot(dx, dz); if (d < r * 1.3 && !(b.K.fall && d > r * .7)) launch(b, dx / (d || 1), dz / (d || 1), (1 - d / (r * 1.3)) * 14 + 2, 0, 1.5); }
}
export function updateKnocked(dt) {
  sweep(); updateFalls(dt); for (const b of loose) if (b.live) { b.hitT -= dt; fly(b, Math.min(dt, .05)); }
  // hidrante arrancado: a água jorra e vai perdendo força
  for (let i = waters.length - 1; i >= 0; i--) { const w = waters[i]; if ((w.t -= dt) <= 0) { waters.splice(i, 1); continue; } if (dv(w.x, w.z) > 32) continue; const k = Math.min(1, w.t / 3); for (let n = 0; n < 3; n++) SM.emit(w.x + R(-.08, .08), w.y + .1, w.z + R(-.08, .08), R(-.9, .9) * k, R(6, 8.5) * k, R(-.9, .9) * k, R(.9, 1.4), .18, R(.5, .8), [.85, .93, 1], [.6, .75, .85], .5, .3, 9); }
}

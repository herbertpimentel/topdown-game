// Efeitos visuais: traçantes, partículas, decalques, impacto por material, explosão e destruição.
import { S } from '../core/state.js';
import * as THREE from 'three';
import { impactSfx, rockMetalSfx, crumbleSfx, splashSfx, plopSfx, blastSplashSfx, landSfx } from '../audio/sfx.js';
import { WD, MELEE, PI, TAU, groundAt, THROWS, throwable, WATER, wetAt } from '/shared/core.js';
import { R, pick, SKULL } from '../core/util.js';
import { bloodMats, ichorMats, scorchMats, rubbleMats, glassChip } from '../render/textures.js';
import { xf } from '../render/lights.js';
import { FX, SM, C } from '../render/particles.js';
import { geoBox, planeGeo, mat, PM, ringGeo, trGeo } from '../render/materials.js';
import { wAdd, floorAt } from '../world/worldState.js';
import { flashFx, sparkFx } from './gunFx.js';
import { ASSETS } from '../assets/assets.js';
import { spawn, has } from '../assets/library.js';
import { dv, pv, boom } from '../audio/audio.js';
import { view } from '../net/net.js';
import { overWater, waterBlood } from './waterBlood.js';
import { projectDecal, meshesNear } from './project.js';
import { blastCars } from '../world/vehicles.js';
import { toppleProp, blastLoose } from '../world/knocked.js';

/* ---------- efeitos ---------- */
S.FY = 0; // altura do chão onde o efeito acontece (mezanino, caixotes)
function tracer(x1, z1, x2, z2, w = 1) {
  const len = Math.hypot(x2 - x1, z2 - z1); if (len < .3) return;
  const m = new THREE.Mesh(trGeo, new THREE.MeshBasicMaterial({ color: 0xfff0c0, transparent: true, opacity: .95, blending: THREE.AdditiveBlending, depthWrite: false }));
  m.position.set((x1 + x2) / 2, S.FY + 1.2, (z1 + z2) / 2); m.scale.set(w, w, len); m.lookAt(x2, S.FY + 1.2, z2); wAdd(m); S.tracers.push({ m, t: .06 + w * .02, d: .06 + w * .02 });
}
function particle(k, x, y, z, vx, vy, vz, material, size) {
  const m = new THREE.Mesh(geoBox, material || PM[k]);
  if (k === 'casing') m.scale.set(.055, .055, .15); else if (k === 'shell') m.scale.set(.09, .09, .2); else if (size) m.scale.set(size * R(.6, 1.4), size * R(.5, 1), size * R(.6, 1.4)); else m.scale.setScalar(R(.04, .08));
  m.castShadow = k !== 'blood'; m.position.set(x, y, z); m.rotation.set(R(0, TAU), R(0, TAU), 0); wAdd(m);
  S.parts.push({ m, k: k === 'shell' ? 'casing' : k, shell: k === 'shell', vx, vy, vz, sx: R(-12, 12), sz: R(-12, 12), fl: groundAt(x, z, y - .2, S.obsList, 0) });
}
const ICHOR = new THREE.MeshToonMaterial({ color: 0x5a5414 });   // gota do sangue escuro dos infectados
let decalN = 0;
const dX = new THREE.Vector3(), dY = new THREE.Vector3(), dN = new THREE.Vector3(0, 1, 0), dP = new THREE.Vector3();
// na água não há mancha: sangue se dissolve na superfície (waterBlood.js), queimado e entulho não ficam.
// mancha no chão, moldada a ele: sobe na calçada, acompanha degrau, pega a base do que estiver embaixo e acaba na beira do mezanino
function decal(x, z, s, grow, mats = bloodMats) {
  if (overWater(x, z, S.FY)) { if (mats === bloodMats || mats === ichorMats) waterBlood(x, z, s, mats === ichorMats); return; }
  const a = R(0, TAU); dY.set(Math.sin(a), 0, Math.cos(a)); dX.crossVectors(dY, dN); dP.set(x, S.FY, z);
  const g = projectDecal(meshesNear(x, S.FY, z, s / 2), dP, dX, dY, dN, s, s, .7, S.FY < .05 ? 0 : null, .009 + (decalN++ % 40) * .0003); if (!g) return;
  const m = new THREE.Mesh(g, pick(mats)); m.position.copy(dP); m.scale.set(grow ? .1 : 1, 1, grow ? .1 : 1); m.userData.mark = 1; m.receiveShadow = true; m.renderOrder = 1; wAdd(m); S.decals.push(m);
  if (grow) S.grows.push({ m, t: 0 }); if (S.decals.length > 260) { const q = S.decals.shift(); S.world.remove(q); q.geometry.dispose(); }
}
function sparks(x, y, z, dx, dz, n = 5) { for (let i = 0; i < n; i++) FX.emit(x, y, z, -dx * R(2, 7) + R(-2.5, 2.5), R(0, 4), -dz * R(2, 7) + R(-2.5, 2.5), R(.12, .3), .16, .05, C.spark0, C.spark1, 1, 1, 12); }
function puff(x, y, z, n, c0, c1, s0, s1, life, a = .5, spd = 1) { for (let i = 0; i < n; i++) SM.emit(x + R(-.1, .1), y, z + R(-.1, .1), R(-spd, spd), R(0, spd * .6), R(-spd, spd), R(life * .7, life * 1.3), s0, s1, c0, c1, a, 2.2, -.2); }
function muzzleFx(x, z, a, s, y = 0) {   // y: altura do cano no modelo (sem ela, a de quem atira de pé)
  const dx = Math.sin(a), dz = Math.cos(a), h = y || S.FY + 1.2;
  flashFx(x + dx * .15, h + .02, z + dz * .15, a, s);
  // nuvem de pólvora que fica pairando no cano
  for (let i = 0; i < 2; i++) SM.emit(x + dx * R(.1, .5), h, z + dz * R(.1, .5), dx * R(.3, 1.4) + R(-.3, .3), R(.2, .7), dz * R(.3, 1.4) + R(-.3, .3), R(.7, 1.3), .25 * s, R(1, 1.6) * s, C.gun0, C.gun1, .28, 2.5, -.25);
  FX.emit(x, h, z, 0, 0, 0, .05, 1.1 * s, .7 * s, C.white, C.fire0, 1);
  for (let i = 0; i < 3; i++) FX.emit(x, h, z, dx * R(6, 14) + R(-1, 1), R(-.3, .3), dz * R(6, 14) + R(-1, 1), R(.04, .08), .35 * s, .15, C.fire0, C.fire1, 1, 6);
  SM.emit(x + dx * .2, h, z + dz * .2, dx * R(1, 2.5), R(.2, .6), dz * R(1, 2.5), R(.4, .8), .2 * s, R(.8, 1.3) * s, C.gun0, C.gun1, .3, 3, -.3);
}
function ringFx(x, z, r, op = .9, col = 0xffc890, dur = .32) {
  const m = new THREE.Mesh(new THREE.RingGeometry(.85, 1, 48), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false }));
  m.rotation.x = -PI / 2; m.position.set(x, S.FY + .1, z); wAdd(m); S.rings.push({ m, t: 0, r, op, dur });
}
// corpo entrando na água: coroa de gotas, névoa e anéis. v: velocidade da entrada (m/s); mine: previsto aqui (o aviso do servidor não repete)
let mySplash = 0;
function splashFx(x, z, v, mine) {
  const now = performance.now(); if (mine) mySplash = now; else if (now - mySplash < 700 && Math.hypot(x - view.x, z - view.z) < 2.5) return;
  const k = Math.min(1, v / 11), y = WATER.level, W = [.86, .96, 1], B = [.5, .8, .88];
  for (let i = 0; i < 10 + 34 * k; i++) { const a = R(0, TAU), s = R(.6, 1.6 + 2.2 * k); SM.emit(x + Math.cos(a) * .3, y + .05, z + Math.sin(a) * .3, Math.cos(a) * s, R(1.5, 2.5 + 4.5 * k), Math.sin(a) * s, R(.45, .9), R(.07, .14), .05, W, B, .95, .3, 11); }
  for (let i = 0; i < 3 + 6 * k; i++) SM.emit(x + R(-.3, .3), y + .1, z + R(-.3, .3), R(-.6, .6), R(.6, 1.6), R(-.6, .6), R(.5, .9), .3, .8 + k, W, B, .35, 2.2, 1.5);
  S.FY = y - .085; ringFx(x, z, 1.3 + 1.6 * k, .7, 0xd8f6ff, .7); ringFx(x, z, 2.2 + 2.4 * k, .4, 0xbfeaf2, 1.3); S.FY = 0; splashSfx(k, dv(x, z), pv(x)); if (mine) S.shake = Math.min(1, S.shake + .12 + .25 * k);
}
// objeto caindo na água. s: raio dele em metros (cápsula .04, pedra .12, caixote .6); v: velocidade da queda
let plopN = 0, plopT = 0;
function plopFx(x, z, s, v = 5) {
  const now = performance.now(); if (now - plopT > 500) { plopT = now; plopN = 0; } if (s < .1 && plopN++ > 10) return;   // muitos estilhaços de uma vez: só alguns respingam
  const k = Math.min(1, s * 1.4) * Math.min(1.2, .5 + v / 10), y = WATER.level, W = [.86, .96, 1], B = [.5, .8, .88];
  for (let i = 0; i < 3 + 34 * k; i++) { const a = R(0, TAU), q = R(.4, 1) * s, u = R(.2, .7 + 2.2 * k); SM.emit(x + Math.cos(a) * q, y + .05, z + Math.sin(a) * q, Math.cos(a) * u, R(1, 2.2 + 4 * k), Math.sin(a) * u, R(.35, .55 + .35 * k), R(.09, .14 + .16 * k), .06, W, B, .95, .3, 11); }
  if (k > .25) for (let i = 0; i < 6 * k; i++) SM.emit(x + R(-s, s), y + .1, z + R(-s, s), R(-.5, .5), R(.5, 1.5), R(-.5, .5), R(.4, .8), .25, .5 + k, W, B, .32, 2.2, 1.5);
  const fy = S.FY; S.FY = y - .085; ringFx(x, z, .25 + s + 1.1 * k, .6, 0xd8f6ff, .55); if (s >= .1) ringFx(x, z, .6 + s + 2 * k, .35, 0xbfeaf2, 1.1); S.FY = fy; plopSfx(Math.min(1, k), dv(x, z), pv(x));
}
// bolhas subindo da boca de quem está submerso
function bubbleFx(x, y, z) { const top = WATER.level - y; if (top <= 0) return; for (let i = 0; i < 4; i++) { const v = R(.9, 1.4); SM.emit(x + R(-.1, .1), y + R(0, .12), z + R(-.1, .1), R(-.12, .12), v, R(-.12, .12), Math.min(2, top / v), R(.05, .09), R(.1, .16), [.9, .98, 1], [.8, .95, 1], .8, 0, 0); } }
// peça solta p (fl: chão dela) que se mexeu de y0 até a posição at: na água respinga, perde embalo e afunda até o fundo
function waterFall(p, at, y0, s) {
  if (!S.pools.length || at.y > .3) return;
  if (p.wet) { p.vy = Math.max(p.vy, -1.4); return; }
  if (!overWater(at.x, at.z, Math.min(at.y, 0))) { if (p.fl < 0) p.fl = 0; return; }   // saiu de cima da água e caiu na borda
  if (!(p.fl < 0)) p.fl = groundAt(at.x, at.z, Math.min(at.y, 0), S.obsList, 0); if (at.y >= WATER.level) return;
  p.wet = p.snd = 1; if (y0 >= WATER.level) plopFx(at.x, at.z, s, -p.vy); p.vx *= .25; p.vz *= .25; p.vy *= .3;
}
// explosão na água: coluna que sobe e cai em gotas, coroa em volta, névoa, espuma e ondas. r: raio da explosão
function blastSplashFx(x, z, r, sc) {
  const y = WATER.level, W = [.86, .96, 1], B = [.5, .8, .88];
  for (let i = 0; i < 80 * sc; i++) { const a = R(0, TAU), s = R(0, 1.7) * sc, q = R(0, .5); SM.emit(x + Math.cos(a) * q, y + R(.05, .5), z + Math.sin(a) * q, Math.cos(a) * s, R(4, 13) * Math.sqrt(sc), Math.sin(a) * s, R(1, 2), R(.26, .55), .12, W, B, .95, .2, 11); }
  for (let i = 0; i < 60 * sc; i++) { const a = R(0, TAU), s = R(3, 7) * sc; SM.emit(x + Math.cos(a) * .6, y + .05, z + Math.sin(a) * .6, Math.cos(a) * s, R(2.5, 6.5), Math.sin(a) * s, R(.7, 1.3), R(.2, .4), .1, W, B, .95, .3, 11); }
  for (let i = 0; i < 18 * sc; i++) SM.emit(x + R(-.6, .6), y + R(.2, 1.6), z + R(-.6, .6), R(-1.3, 1.3), R(1.5, 5), R(-1.3, 1.3), R(.9, 1.7), .7 * sc, R(1.8, 3) * sc, W, B, .42, 1.8, 1.8);
  for (let i = 0; i < 22 * sc; i++) { const a = R(0, TAU), q = R(0, r * .35), s = R(.3, 1.4); SM.emit(x + Math.cos(a) * q, .04, z + Math.sin(a) * q, Math.cos(a) * s, 0, Math.sin(a) * s, R(1.4, 2.6), .4, R(.8, 1.4), W, B, .4, 1, 0); }
  const fy = S.FY; S.FY = y - .085; ringFx(x, z, r * .7, .9, 0xe6fbff, .55); ringFx(x, z, r * 1.2, .6, 0xd8f6ff, 1.1); ringFx(x, z, r * 1.7, .35, 0xbfeaf2, 1.9); S.FY = fy; blastSplashSfx(sc, dv(x, z), pv(x));
}
// pés no chão depois de uma queda de h metros
function landFx(x, y, z, h, mine) {
  const k = Math.min(1, (h - .8) / 4); for (let i = 0; i < 5 + 12 * k; i++) { const a = R(0, TAU), s = R(.8, 1.6 + 2 * k); SM.emit(x + Math.cos(a) * .25, y + .08, z + Math.sin(a) * .25, Math.cos(a) * s, R(.1, .5), Math.sin(a) * s, R(.35, .7), .16, .5 + .5 * k, C.dust0, C.dust1, .3 + .25 * k, 3, -.15); }
  landSfx(k, dv(x, z), pv(x)); if (mine) S.shake = Math.min(1, S.shake + .1 + .6 * k);
}
// at: janela de ejeção da arma no modelo; sem ela, um ponto à frente de quem atira em (x, z)
function casingFx(x, z, a, shell, at) { const rx = Math.cos(a), rz = -Math.sin(a), p = at || { x: x + rx * .2 + Math.sin(a) * .3, y: S.FY + 1.2, z: z + rz * .2 + Math.cos(a) * .3 }; particle(shell ? 'shell' : 'casing', p.x, p.y, p.z, rx * R(1.8, 3.4) + R(-.4, .4), R(2, 3.2), rz * R(1.8, 3.4) + R(-.4, .4)); }
function label(text, follow, x, z, dur, cls) {
  const el = document.createElement('div'); el.className = 'lbl' + (cls ? ' ' + cls : ''); if (cls === 'sk') el.innerHTML = SKULL; else el.textContent = text;
  document.body.appendChild(el); S.labels.push({ el, f: follow, x, z, t: dur, d: dur });
}
// impacto de bala conforme o material atingido
const DEB = { wood: ['#8d6c45', '#a8763f'], brick: ['#a95a42', '#c27358'], concrete: ['#b9b4aa', '#8f8a80'], metal: ['#4a5058', '#7d838a'], sheet: ['#5b6168', '#2f6a45'], glass: ['#cfeaf6', '#9fd0e8'], rubber: ['#17171a', '#2a2a2e'], asphalt: ['#3a3c44', '#55575f'], tile: ['#b4aca0', '#8f887e'], chain: ['#8a8f94'], solid: ['#8a8480', '#6f6a66'] };
// impacto de bala por material: lascas, poeira, faíscas e clarão, sempre voltando contra a direção do tiro
const DUST = { asphalt: [[.36, .36, .39], [.26, .26, .29]], tile: [[.68, .65, .6], [.52, .5, .46]], wood: [[.55, .42, .28], [.42, .32, .2]], brick: [[.66, .42, .32], [.52, .34, .27]], concrete: [[.66, .64, .6], [.52, .5, .47]], solid: [[.62, .6, .56], [.5, .48, .45]] };
const IMPACT = {
  asphalt: { chips: 5, size: .05, up: 3.5, dust: 4, dustS: [.2, .9], sparks: 4 },
  tile: { chips: 6, size: .06, up: 3.5, dust: 4, dustS: [.2, 1], sparks: 2 },
  wood: { chips: 6, size: .08, up: 3.5, dust: 4, dustS: [.25, .9], sparks: 0 },
  brick: { chips: 6, size: .09, up: 3, dust: 6, dustS: [.3, 1.4], sparks: 2 },
  concrete: { chips: 5, size: .08, up: 3, dust: 7, dustS: [.3, 1.6], sparks: 3 },
  solid: { chips: 4, size: .07, up: 3, dust: 6, dustS: [.3, 1.4], sparks: 3 },
  metal: { chips: 0, sparks: 16, flash: .55 },
  sheet: { chips: 0, sparks: 11, flash: .4 },
  chain: { chips: 0, sparks: 5, flash: .25 },
  rubber: { chips: 3, size: .06, up: 3, sparks: 0 },
  glass: { chips: 12, size: .05, up: 4.5, sparks: 0, glint: 1 }
};
function impactFx(m, x, z, dx, dz, y = S.FY + R(.9, 1.4)) {
  const I = IMPACT[m] || IMPACT.solid, deb = DEB[m] || DEB.solid;
  for (let i = 0; i < I.chips; i++) particle('chunk', x, y, z, -dx * R(1.5, 5) + R(-1.8, 1.8), R(1, I.up), -dz * R(1.5, 5) + R(-1.8, 1.8), m === 'glass' ? glassChip : mat(pick(deb)), I.size);
  if (I.dust) { const [c0, c1] = DUST[m] || DUST.solid; for (let i = 0; i < I.dust; i++) SM.emit(x - dx * .2, y, z - dz * .2, -dx * R(.6, 2.2) + R(-.5, .5), R(.1, .8), -dz * R(.6, 2.2) + R(-.5, .5), R(.6, 1.1), I.dustS[0], I.dustS[1], c0, c1, .6, 2.2, -.2); }
  if (I.sparks) sparks(x, y, z, dx, dz, I.sparks);
  if (I.flash) FX.emit(x - dx * .1, y, z - dz * .1, 0, 0, 0, .07, I.flash, .15, C.white, C.spark0, 1, 0, 0);
  if (I.glint) for (let i = 0; i < 6; i++) FX.emit(x, y, z, -dx * R(1, 3) + R(-1, 1), R(.5, 2.5), -dz * R(1, 3) + R(-1, 1), R(.15, .3), .09, .02, C.white, [.7, .9, 1], 1, 4, 2);
  sparkFx(x - dx * .05, y, z - dz * .05, m === 'metal' ? 1.1 : m === 'glass' ? .9 : .75, m === 'wood' ? 0xffd8a0 : m === 'glass' ? 0xd8f0ff : 0xffffff);
  impactSfx(m, dv(x, z), pv(x));
}
// acerto em personagem: jato de sangue na direção do tiro, névoa, gotas e mancha no chão (infectado sangra escuro)
const GORE = { red: [[.45, 0, 0], [.22, 0, 0]], dark: [[.22, .2, .04], [.1, .09, .02]] };
function bloodFx(hx, y, hz, dx, dz, dark, hy = 1.1, power = 1) {
  y += hy - 1.1;   // altura do acerto (perna, barriga, peito, cabeça)
  sparkFx(hx, y + 1.1, hz, .55, dark ? 0xc8ff90 : 0xffc0a0);
  const [c0, c1] = dark ? GORE.dark : GORE.red;
  for (let i = 0; i < 6 + power * 5; i++) particle('blood', hx, y + 1.1, hz, dx * R(1.5, 5) + R(-1.2, 1.2), R(.5, 3), dz * R(1.5, 5) + R(-1.2, 1.2), dark ? ICHOR : undefined);
  for (let i = 0; i < 5; i++) SM.emit(hx, y + 1.1, hz, dx * R(.8, 2.8) + R(-.5, .5), R(0, .6), dz * R(.8, 2.8) + R(-.5, .5), R(.35, .6), .3, R(.8, 1.3), c0, c1, .8, 3);
  for (let i = 0; i < 3; i++) SM.emit(hx, y + 1.1, hz, -dx * R(.5, 1.5) + R(-.4, .4), R(0, .4), -dz * R(.5, 1.5) + R(-.4, .4), R(.25, .4), .2, .6, c0, c1, .6, 3);
  FX.emit(hx, y + 1.1, hz, 0, 0, 0, .06, .35, .1, [1, .6, .5], c0, .9, 0, 0);
  decal(hx + dx * R(.4, 1.6), hz + dz * R(.4, 1.6), R(.4, .9), true, dark ? ichorMats : bloodMats);
}
function explodeFx(x, z, r, sc) {
  blastCars(x, z, r); blastLoose(x, z, r);
  const wet = wetAt(x, z, S.FY, S.obsList); if (wet) { S.FY = WATER.level; blastSplashFx(x, z, r, sc); }
  if (wet < 2) fireballFx(x, z, r, sc, wet); else FX.emit(x, S.FY + .2, z, 0, 0, 0, .16, r * 1.1 * sc, r * 1.6 * sc, C.white, [.3, .75, .85], .8);   // submersa: só o clarão atravessa a água
  xf.position.set(x, S.FY + 2.5, z); xf.intensity = (wet === 2 ? 35 : 110) * sc;
  const dp = Math.hypot(x - view.x, z - view.z); S.flashV = Math.min(.35, S.flashV + (wet === 2 ? .08 : .25) * sc * Math.max(0, 1 - dp / 25));
  S.shake = Math.min(1.4, S.shake + Math.max(.1, 1.2 - dp / 20) * sc); if (dp < 20) S.hitstop = Math.max(S.hitstop, .06); boom(dp, wet === 2 ? sc * .6 : sc); S.stress += Math.max(0, 10 - dp / 3);
  for (let i = S.rested.length - 1; i >= 0; i--) { const p = S.rested[i], dx = p.m.position.x - x, dz = p.m.position.z - z, d = Math.hypot(dx, dz); if (d < r * 1.3) { const k = (1 - d / (r * 1.3)) * 9 + 1; S.rested.splice(i, 1); S.parts.push({ m: p.m, k: p.k, vx: dx / (d || 1) * k + R(-1, 1), vy: R(2, 6) * k / 6 + 2, vz: dz / (d || 1) * k + R(-1, 1), sx: R(-12, 12), sz: R(-12, 12) }); } }
}
// bola de fogo, faíscas, fumaça e estilhaços. wet: na superfície da água não há entulho nem chão para queimar
function fireballFx(x, z, r, sc, wet) {
  FX.emit(x, S.FY + .8, z, 0, 0, 0, .14, r * 2.2 * sc, r * 2.8 * sc, C.white, C.fire0, 1);
  for (let i = 0; i < 30 * sc; i++) { const a = R(0, TAU), s = R(1.5, 7) * sc; FX.emit(x + R(-.3, .3), S.FY + R(.3, 1), z + R(-.3, .3), Math.sin(a) * s, R(1, 6), Math.cos(a) * s, R(.35, .85), R(.8, 1.5) * sc, R(2, 3.6) * sc, C.fire0, C.fire1, 1, 3.2, -1); }
  for (let i = 0; i < 36 * sc; i++) { const a = R(0, TAU), s = R(4, 13); FX.emit(x, S.FY + .8, z, Math.sin(a) * s, R(2, 9), Math.cos(a) * s, R(.5, 1.5), .16, .05, C.spark0, C.spark1, 1, .6, 10); }
  for (let i = 0; i < 24 * sc; i++) { const a = R(0, TAU), s = R(.4, 3.2); SM.emit(x + R(-.5, .5), S.FY + R(.4, 1.4), z + R(-.5, .5), Math.sin(a) * s, R(.4, 2), Math.cos(a) * s, R(2.2, 4.5), R(1, 2) * sc, R(3.5, 6.5) * sc, C.smoke0, C.smoke1, .78, 1.1, -.35); }
  if (!wet) for (let i = 0; i < 10; i++) { const a = R(0, TAU), s = R(3, 9); particle('chunk', x, S.FY + .5, z, Math.sin(a) * s, R(3, 9), Math.cos(a) * s, PM.dark, R(.08, .2)); }
  if (!wet) { ringFx(x, z, r * 1.6); decal(x, z, r * .9, false, scorchMats); }
}
// v: velocidade de quem derrubou
function destroyFx(id, dx, dz, v = 0) {
  const o = S.obsMap.get(id); if (!o) return; S.obsMap.delete(id); const i = S.obsList.indexOf(o); if (i >= 0) S.obsList.splice(i, 1);
  if (o.ring) S.world.remove(o.ring);
  if (toppleProp(o, dx, dz, v)) { S.shake = Math.min(1, S.shake + .08); return; }
  for (const m of o.meshes) S.world.remove(m);
  // destroços conforme o material: tijolo e concreto viram entulho e muita poeira, vidro estilhaça, metal solta faísca
  const deb = DEB[o.m] || DEB.solid, dist = Math.hypot(o.x - view.x, o.z - view.z), vol = Math.max(.3, o.w * o.d * (o.h - (o.y0 || 0)));
  if (!['brick', 'concrete', 'glass'].includes(o.m)) for (let k = 0, n = Math.min(16, 5 + vol * 3); k < n; k++) particle('chunk', o.x + R(-.5, .5) * o.w, R(o.y0 || 0, o.h), o.z + R(-.5, .5) * o.d, dx * R(1, 5) + R(-2, 2), R(2, 6), dz * R(1, 5) + R(-2, 2), mat(pick(deb)), R(.12, .34));
  if (o.m === 'brick' || o.m === 'concrete') {
    const n = Math.min(26, 8 + vol * 4); for (let k = 0; k < n; k++) particle('chunk', o.x + R(-.5, .5) * o.w, R(o.y0 || 0, o.h), o.z + R(-.5, .5) * o.d, dx * R(1, 6) + R(-2, 2), R(1, 5), dz * R(1, 6) + R(-2, 2), mat(pick(deb)), R(.12, .32));
    puff(o.x, 1.2, o.z, 18, C.dust0, C.dust1, 1, 3.4, 2.2, .7, 2.6); S.FY = o.y0 || 0; decal(o.x, o.z, Math.max(o.w, o.d) * .9, false, rubbleMats); S.FY = 0;
    crumbleSfx(o.m, dist, pv(o.x));
  } else if (o.m === 'glass') {
    for (let k = 0; k < 30; k++) particle('chunk', o.x + R(-.5, .5) * o.w, R(.6, o.h), o.z + R(-.5, .5) * o.d, dx * R(1, 4) + R(-1.5, 1.5), R(.5, 3), dz * R(1, 4) + R(-1.5, 1.5), glassChip, R(.04, .1));
    crumbleSfx('glass', dist, pv(o.x));
  } else if (o.m === 'metal' || o.m === 'sheet') { sparks(o.x, 1, o.z, -dx, -dz, 14); puff(o.x, .8, o.z, 8, C.dust0, C.dust1, .8, 2.4, 1.2, .5, 2); crumbleSfx(o.m, dist, pv(o.x)); }
  else { puff(o.x, .8, o.z, 10, C.dust0, C.dust1, .8, 2.6, 1.4, .55, 2.2); crumbleSfx(o.m, dist, pv(o.x)); }
  S.shake = Math.min(1, S.shake + .12);
}
const rockGeo = new THREE.DodecahedronGeometry(.11, 0);
const rockMesh = () => { const m = new THREE.Mesh(rockGeo, mat('#8d8a84')); m.scale.set(1.15, .8, 1); m.castShadow = true; return m; };
// garrafa e lata arremessáveis; i: posição em THROWS
const canGeo = new THREE.CylinderGeometry(.065, .065, .2, 10), botGeo = new THREE.CylinderGeometry(.07, .07, .2, 8), neckGeo = new THREE.CylinderGeometry(.025, .045, .14, 8), botMat = new THREE.MeshStandardMaterial({ color: 0x3f8f5a, roughness: .15, transparent: true, opacity: .82 });
function throwMesh(i) {
  if (!i) return rockMesh(); const g = new THREE.Group(), add = (geo, m, y) => { const q = new THREE.Mesh(geo, m); q.position.y = y; q.castShadow = true; g.add(q); };
  if (i === 1) { add(botGeo, botMat, -.04); add(neckGeo, botMat, .12); } else { add(canGeo, mat('#c23b32'), 0); const t = new THREE.Mesh(canGeo, mat('#c9ced2')); t.scale.set(.92, 1.06, .92); g.add(t); } return g;
}
// bateu: poeira ou cacos, som do material e uma ondulação curta no chão (barulho, não explosão)
function rockFx(x, z, y, m, kind = 0, loud = 1) {
  S.FY = Math.max(0, y - .13); ringFx(x, z, .5 + .5 * loud, .22 * loud, 0xfff0b0, .3); S.FY = 0; const d = dv(x, z) * .6;
  if (kind === 1) { for (let k = 0; k < 14; k++) particle('chunk', x, y, z, R(-2.4, 2.4), R(.8, 3), R(-2.4, 2.4), k % 2 ? botMat : glassChip, R(.03, .08)); return crumbleSfx('glass', d, pv(x)); }
  if (!kind) puff(x, y, z, 3, C.dust0, C.dust1, .08, .3, .35, .3, .6);
  if (!kind && ['metal', 'sheet', 'chain'].includes(m)) rockMetalSfx(d + (1 - loud) * 8, pv(x)); else impactSfx(m, d + (1 - loud) * 8, pv(x));
}
const RING_Y = .045;   // folga do anel sobre o chão: passa da terra do mato e das manchas
// from: arma largada por quem morreu; voa da mão dele até o chão
function addPickup(id, kind, x, z, y = 0, from = null) {
  const key = kind.startsWith('q:') && ASSETS.kit['historia/' + ((S.itemModels || {})[kind.slice(2)] || kind.slice(2))];   // item de história
  const g = new THREE.Group(); const col = key ? 0x7fe0ff : WD[kind] ? 0xffd36b : { ammo: 0xb7dc7a, med: 0xff7a7a, grenade: 0xc8e07a, rock: 0xd8d4c8, bottle: 0x7fd6a0, can: 0xe08a80, knife: 0xffd36b, bat: 0xffd36b, pipe: 0xffd36b }[kind];
  const ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: .6, depthWrite: false })); ring.rotation.x = -PI / 2; ring.position.y = Math.max(0, floorAt(x, z, .62) - y) + RING_Y; g.add(ring);   // acima do piso mais alto que o anel toca (beira de calçada)
  const item = new THREE.Group(); g.add(item);
  if (key) { const m = key.clone(true), q = key.userData.size, k = .5 / Math.max(q.x, q.y, q.z); m.scale.setScalar(k); m.position.y = .12 - key.userData.min.y * k; item.add(m); }
  else if (WD[kind] || MELEE[kind]) { const m = spawn('armas/' + kind); if (m) { m.scale.setScalar(1.25); m.position.y = .22; m.rotation.z = .25; item.add(m); } }
  else if (kind === 'grenade') { for (const sx of [-1, 1]) { const m = spawn('armas/granada'); m.position.set(sx * .16, .14, 0); item.add(m); } }
  else if (throwable(kind)) { const i = THROWS.findIndex(t => t.id === kind), m = throwMesh(i); m.position.y = i ? .17 : .1; m.scale.multiplyScalar(1.4); item.add(m); }
  else item.add(spawn(has('itens/' + kind) ? 'itens/' + kind : 'itens/med'));
  g.rotation.y = R(0, TAU); g.position.set(x, y, z); wAdd(g); S.pickMap.set(id, { kind, at: performance.now() + (from ? 600 : 0), g, ring, item, x, z, y, lift: Math.max(0, floorAt(x, z) - y), t: R(0, 6), toss: from && { t: 0, x: from.x, z: from.z, r: R(-9, 9) } });
}

export { sparks, bloodFx, tracer, particle, decal, ICHOR, puff, muzzleFx, ringFx, splashFx, plopFx, bubbleFx, waterFall, landFx, casingFx, label, impactFx, explodeFx, destroyFx, addPickup, throwMesh, rockFx };

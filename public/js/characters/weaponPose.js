// Como o personagem usa cada arma: pose mirando e correndo, coice, recarga e saque. A pose do corpo fica em avatar.js.
import * as THREE from 'three';
import { DIM, reach } from './avatar.js';
import { has, spawn } from '../assets/library.js';

const PI = Math.PI, lerp = (a, b, k) => a + (b - a) * k, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), smooth = k => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); };
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));

/* ---------- perfis ----------
   g e r: posição e giro da arma mirando (metros e rad, a partir da base do peito, com a arma já nivelada).
   grip e fore: onde vão a mão direita e a esquerda, no espaço da arma [z, y]. blade: quanto o ombro esquerdo vem à frente.
   run: pose correndo, presa ao peito (free: só a mão direita segura e o braço esquerdo balança). rise: quanto o cano sobe no tiro.
   rack: mão que recarrega a câmara depois do tiro ('pump' esquerda, 'bolt' direita).
   load: recarga ('mag', 'shells' ou 'rocket'); mag: encaixe do pente e bolt: alavanca, no espaço da arma [x, y, z]; work: pose da arma enquanto mexe nela */
const PORT = { g: [.17, .1, .21], r: [-.62, -.8, .15] };   // arma cruzada no peito, cano para cima e para a esquerda
const LONG = { g: [.1, .31, .2], r: [0, 0, 0], grip: [.105, -.06], fore: [.38, 0], blade: .48, rise: 1, run: PORT, load: 'mag', mag: [0, -.08, .26], bolt: [.045, .07, .16], work: { g: [.1, .22, .2], r: [-.36, -.3, .5] }, stow: { g: [.2, .4, -.1], r: [-1.25, -.5, .7] } };
export const HOLD = {
  rifle: LONG, enemy: LONG, ally: LONG,
  pistol: { ...LONG, g: [.04, .33, .42], grip: [-.06, -.05], fore: [-.05, -.075], foreX: -.035, blade: .12, rise: 2.6, run: { g: [.24, .1, .24], r: [-.75, -.12, 0], free: 1 }, mag: [0, -.11, -.06], bolt: [0, .085, .01], work: { g: [.07, .3, .32], r: [-.5, -.35, .4] }, stow: { g: [.26, -.06, .02], r: [1.25, 0, 0] } },
  smg: { ...LONG, g: [.09, .3, .22], grip: [0, -.06], fore: [.2, -.01], blade: .34, rise: .9, run: { g: [.15, .12, .24], r: [-.7, -.75, .15] }, mag: [0, -.1, .115], bolt: [.04, .08, .08] },
  shotgun: { ...LONG, fore: [.38, .01], rise: 1.1, rack: 'pump', load: 'shells', mag: [0, -.03, .22], work: { g: [.1, .24, .2], r: [-.22, -.35, .85] } },
  sniper: { ...LONG, g: [.1, .32, .2], fore: [.4, -.02], blade: .55, rise: .9, rack: 'bolt', run: { g: [.17, .07, .22], r: [-.72, -.78, .15] }, mag: [0, -.08, .35] },
  lmg: { ...LONG, g: [.16, .2, .21], fore: [.36, 0], blade: .5, rise: .6, run: { g: [.19, .06, .2], r: [.28, -.62, .1] }, mag: [-.03, -.06, .24], bolt: [.05, .07, .18], work: { g: [.1, .1, .25], r: [-.12, -.4, .3] } },
  rpg: { ...LONG, g: [.23, .42, .07], grip: [.085, -.06], fore: [.33, 0], blade: .3, rise: .8, run: { g: [.22, .4, .04], r: [-.42, -.05, 0], free: 1 }, load: 'rocket', work: { g: [.16, .16, .02], r: [-.5, -.3, .1] } }
};
export const holdOf = st => HOLD[st.hold] || LONG;
const ASIDE = { g: [-.15, .1, .25], r: [.45, -.5, .2] };   // a mão esquerda afasta a arma enquanto a direita bate, arremessa ou usa

/* ---------- coice ---------- */
// molas para o recuo (z), a subida do cano (p), o desvio lateral (y) e a torção (r). Cada tiro dá um impulso; a rajada acumula
const RC = { z: [330, 25], p: [150, 15], y: [170, 14], r: [150, 12] }, rcOf = A => A.rc || (A.rc = { z: 0, p: 0, y: 0, r: 0, vz: 0, vp: 0, vy: 0, vr: 0, t: 9 });
export function kickGun(A, kick = .06, hold = 'rifle') {
  const c = rcOf(A), v = 1 + kick * 14, H = HOLD[hold] || LONG;
  c.vz += v; c.vp += v * 1.15 * H.rise; c.vy += (Math.random() - .5) * v * .9; c.vr += (Math.random() - .5) * v * 1.4 + kick * 3; c.t = 0;
}
export function stepKick(A, dt) {
  const c = rcOf(A); c.t += dt; const n = Math.ceil(dt * 120), h = n ? dt / n : 0;
  for (let i = 0; i < n; i++) for (const k in RC) { const [K, B] = RC[k]; c['v' + k] += (-K * c[k] - B * c['v' + k]) * h; c[k] += c['v' + k] * h; }
  c.z = clamp(c.z, -.03, .15); c.p = clamp(c.p, -.15, .75); return c;
}

/* ---------- recarga ---------- */
// O som (audio/sfx.js) tem tempo marcado: tira o pente logo no começo, encaixa em 50% e puxa o ferrolho em 82%. A mão acompanha.
// caminho da mão esquerda: [t, espaço ('g' arma, 'c' peito), x, y, z]. Eventos: [t, nome]
const POUCH = [-.21, -.1, .13];
function track(H) {
  if (H.trk) return H.trk; const F = [H.foreX || 0, H.fore[1], H.fore[0]], g = (t, p, dx = 0, dy = 0, dz = 0) => [t, 'g', p[0] + dx, p[1] + dy, p[2] + dz], c = (t, p) => [t, 'c', ...p], M = H.mag, B = H.bolt;
  if (H.load === 'shells') {
    const K = [g(0, F)], E = []; for (const t of [.075, .36, .645]) { K.push(c(t - .045, POUCH), g(t, M, 0, -.07, -.03), g(t + .05, M, 0, 0, .05), g(t + .09, M, 0, -.05)); E.push([t + .04, 'shell']); }
    K.push(g(.85, F), g(.895, F, 0, 0, -.12), g(.94, F), g(1, F)); E.push([.9, 'bolt']); return H.trk = { K, E, held: [[.03, .115], [.315, .4], [.6, .685]] };
  }
  if (H.load === 'rocket') return H.trk = { K: [g(0, F), c(.16, [-.2, .42, -.14]), c(.26, [-.2, .44, -.16]), g(.46, [0, .06, .72]), g(.54, [0, .06, .56]), g(.62, [.02, .06, .56]), g(.8, F), g(1, F)], E: [[.53, 'in'], [.84, 'bolt']], held: [[.22, .56]] };
  const K = [g(0, F), g(.045, M), g(.06, M), g(.13, M, -.02, -.17, -.02), c(.27, POUCH), c(.33, POUCH), g(.45, M, -.01, -.16, .02), g(.505, M), g(.57, M, 0, -.07), g(.61, M), g(.68, M, 0, -.02)];
  if (H.rack !== 'bolt') K.push(g(.765, B), g(.79, B), g(.83, B, 0, .01, -.11), g(.86, B, .01, .03, -.04)); K.push(g(.94, F), g(1, F));
  return H.trk = { K, E: [[.1, 'drop'], [.5, 'in'], [.61, 'slap'], [.825, 'bolt']], held: [[.05, .1], [.3, .5]] };
}
const MAG = { pistol: [.03, .11, .045], smg: [.03, .2, .05], rifle: [.035, .16, .07], sniper: [.035, .15, .07], lmg: [.11, .16, .16], shotgun: [.03, .03, .07] }, MM = {}, BOX = new THREE.BoxGeometry(1, 1, 1);
const mmat = c => MM[c] || (MM[c] = new THREE.MeshToonMaterial({ color: c }));
// objeto que vai na mão durante a recarga: pente, cartucho ou foguete
export function magMesh(hold) {
  if (hold === 'rpg' && has('armas/foguete')) return spawn('armas/foguete');
  const d = MAG[hold] || MAG.rifle, m = new THREE.Mesh(BOX, mmat(hold === 'shotgun' ? 0xb8322a : hold === 'lmg' ? 0x4a5230 : 0x5b6268)); m.scale.set(...d); m.castShadow = true; return m;
}
const IMP = { drop: [0, -1.4, 1], in: [-.5, 2.6, -1.6], slap: [0, 1.3, 0], bolt: [1.5, -.8, 2], shell: [0, 1.2, -1] };   // tranco na arma em cada passo [z, p, r]

/* ---------- estado do quadro ---------- */
// chamado antes do tronco. Devolve os pesos: gw correndo, as arma afastada, kr recarregando, ke sacando, rx descansando, blade
export function gunState(A, st, dt, run) {
  const G = A.gs || (A.gs = { gw: 0, as: 0, kr: 0, ke: 0, rx: 0, blade: 0, calm: 9, p: -1, cl: 0 }), H = G.H = holdOf(st), gun = st.gun ? 1 : 0, rc = G.rc = stepKick(A, dt);
  G.busy = !!(st.act && st.actT < 1 && st.act !== 'kick' && st.act !== 'heave'); const rl = gun && !G.busy && st.rl >= 0 && st.rl < 1 ? st.rl : -1;
  if (rl >= 0) for (const [t, e] of track(H).E) if (G.p < t && rl >= t && rl - t < .12) { const q = IMP[e]; rc.vz += q[0]; rc.vp += q[1]; rc.vr += q[2]; (A.gev || (A.gev = [])).push(e); }
  G.p = rl; G.q = rl >= 0 ? rl : G.q ?? 0; G.kr = damp(G.kr, rl >= 0 && rl < .93 ? 1 : 0, 13, dt);
  G.ke = gun && st.eq < 1 ? 1 - st.eq : 0; if (st.shoot) G.ke *= .4;
  G.gw = damp(G.gw, gun && run && !st.shoot && !G.busy && rl < 0 ? 1 : 0, st.shoot ? 26 : 9, dt); G.as = damp(G.as, gun && G.busy ? 1 : 0, 22, dt);
  G.calm = st.shoot || rc.t < .2 ? 0 : G.calm + dt; G.rx = damp(G.rx, G.calm > 1.6 && rl < 0 ? 1 : 0, st.shoot ? 26 : 4, dt);
  G.blade = damp(G.blade, gun ? H.blade * (1 - G.gw) * (1 - G.as) : 0, 12, dt); if (!gun && A.magM) A.magM.visible = false; return G;
}
// a arma aponta para a mira? (o clarão sai do cano do modelo; senão, do ponto calculado)
export const gunUp = A => !A.gs || A.gs.gw < .3 && A.gs.as < .3 && A.gs.ke < .5;

const tmp = [0, 0, 0, 0, 0, 0], gP = new THREE.Vector3(), gQ = new THREE.Quaternion(), gE = new THREE.Euler(0, 0, 0, 'YXZ'), qC = new THREE.Quaternion(), qCi = new THREE.Quaternion(), qW = new THREE.Quaternion(), hV = new THREE.Vector3(), hL = new THREE.Vector3(), hA = new THREE.Vector3(), hB = new THREE.Vector3(), q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), e1 = new THREE.Euler(0, 0, 0, 'YXZ');
const mixPose = (P, k) => { if (k > .001) for (let i = 0; i < 3; i++) { tmp[i] = lerp(tmp[i], P.g[i], k); tmp[i + 3] = lerp(tmp[i + 3], P.r[i], k); } };
const onGun = (A, x, y, z, v = hV) => v.set(x, y, z).applyQuaternion(A.gunHold.quaternion).add(A.gunHold.position);
const keyAt = (A, k, v) => k[1] === 'g' ? onGun(A, k[2], k[3], k[4], v) : v.set(k[2], k[3], k[4]);
// recarga: gira a arma para mostrar o encaixe e, no fim, o ferrolho
function workPose(H, G) {
  mixPose(H.work, G.kr); if (H.load !== 'mag') return; const b = smooth((G.q - .62) / .1) * (1 - smooth((G.q - .86) / .08)) * G.kr; tmp[5] -= b * .75; tmp[3] += b * .16; tmp[4] += b * .15;
}
// mãos na arma já posicionada: direita no cabo, esquerda no guarda-mão ou no caminho da recarga. pr, pl: para onde apontam os cotovelos
export function handsOnGun(A, st, G, pr, pl, foreMax = 9, fix) {
  const H = G.H, [AL, AR] = A.arms, rc = G.rc, k0 = H.rack ? Math.sin(clamp((rc.t - (H.rack === 'pump' ? .2 : .32)) / (H.rack === 'pump' ? .32 : .46), 0, 1) * PI) * (1 - G.gw) : 0;
  let bolt = H.rack === 'bolt' ? k0 : 0; const pump = H.rack === 'pump' ? k0 : 0, q = G.q;
  if (H.rack === 'bolt' && G.kr > .05) bolt = Math.max(bolt, Math.sin(clamp((q - .02) / .12, 0, 1) * PI), Math.sin(clamp((q - .78) / .14, 0, 1) * PI));
  let h = onGun(A, .01 + bolt * .05, H.grip[1] + bolt * .12, H.grip[0] + bolt * .09); reach(AR, h.x, h.y, h.z, ...pr);
  h = onGun(A, H.foreX || 0, H.fore[1], Math.min(foreMax, H.fore[0]) - pump * .11, hL);
  if (G.kr > .01) {
    const { K, held } = track(H); let i = 0; while (i < K.length - 2 && K[i + 1][0] < q) i++; const a = K[i], b = K[i + 1], k = smooth((q - a[0]) / (b[0] - a[0]));
    hA.copy(keyAt(A, a, hA)).lerp(keyAt(A, b, hB), k); if (a[1] !== b[1]) hA.z += Math.sin(k * PI) * .06; hL.lerp(hA, G.kr);
    if (!A.magM || A.magK !== st.hold) { A.magM?.removeFromParent(); A.magM = magMesh(st.hold); A.magK = st.hold; A.gunHold.add(A.magM); }
    const on = G.p >= 0 && held.some(([t0, t1]) => q >= t0 && q < t1); A.magM.visible = on; if (on) { A.magM.position.copy(hL).sub(A.gunHold.position).applyQuaternion(q0.copy(A.gunHold.quaternion).invert()); if (H.load === 'mag') A.magM.position.y += .02; if (H.load === 'rocket') A.magM.position.z += .12; }
  } else if (A.magM) A.magM.visible = false;
  fix?.(hL); reach(AL, hL.x, hL.y, hL.z, ...pl);   // fix: ajuste do alvo da mão esquerda (deitado, para não entrar no chão)
}
// arma na posição pedida no espaço do personagem (usada deitado). inv: inverso de corpo*peito
export function placeGun(A, G, inv, x, y, z, rx, ry, rz) {
  const rc = G.rc; gE.set(rx - rc.p * .6, ry + rc.y * .7, rz + rc.r * .7); A.gunHold.position.set(x, y + rc.p * .03, z - rc.z * .8).applyMatrix4(inv); A.gunHold.quaternion.setFromEuler(gE).premultiply(q0.setFromRotationMatrix(inv));
}

/* ---------- de pé ou agachado ---------- */
// m: { gap, beat, mv, r, breath, lean, lk, sg, run } do passo (avatar.js). Coronha no ombro, arma nivelada por mais que o tronco incline
export function poseGun(A, st, dt, m) {
  const G = A.gs, H = G.H, rc = G.rc, [AL, AR] = A.arms, { gw, as, ke } = G, hold = A.gunHold;
  const cl = G.cl = damp(G.cl, st.limp && !st.shoot && !m.run && G.p < 0 ? 1 : 0, st.shoot || G.p >= 0 ? 22 : 5, dt), low = Math.max(G.rx, cl) * (1 - gw) * (1 - G.kr);   // mancando sem atirar: a mão de apoio aperta a coxa
  for (let i = 0; i < 3; i++) { tmp[i] = H.g[i]; tmp[i + 3] = H.r[i]; }
  tmp[1] -= .045 * low; tmp[3] += .2 * low; tmp[4] -= .1 * low; mixPose(H.run, gw); workPose(H, G); mixPose(ASIDE, as);
  // saque: a arma sai do coldre ou das costas, passa um pouco do ponto e assenta
  if (ke > 0) { const t = 1 - ke, o = t - 1, back = 1 + 2.4 * o * o * o + 1.4 * o * o; mixPose(H.stow, 1 - back); }
  // balanço do passo: de leve mirando; correndo, a arma pula com o corpo e acompanha os ombros (a pistola vai com o braço)
  const fr = H.run.free && H.blade < .2 ? gw : 0, w = lerp(.22, 1, gw) * m.mv;
  tmp[0] += m.gap * .03 * w; tmp[1] += -m.beat * .028 * w - m.gap * .07 * fr + m.breath * .6; tmp[2] -= m.gap * .15 * fr; tmp[3] += m.beat * .09 * w - m.gap * .25 * fr; tmp[5] += m.gap * .13 * w;
  const rk = H.rack ? Math.sin(clamp((rc.t - .2) / .4, 0, 1) * PI) * (1 - gw) * (1 - G.kr) : 0; tmp[3] -= rk * .1; tmp[5] += rk * (H.rack === 'pump' ? .12 : -.22); tmp[1] -= rk * .02;
  gE.set(tmp[3] - rc.p - m.lean * (1 - gw), tmp[4] + rc.y, tmp[5] + rc.r); gQ.setFromEuler(gE); gP.set(tmp[0], tmp[1] + rc.p * .05, tmp[2] - rc.z);
  // do espaço do corpo para o do peito: mirando, nivelada; correndo, presa ao peito. O ombro desce com o tronco, e a coronha desce junto
  qC.copy(A.chest.quaternion); qCi.copy(qC).invert(); qW.identity().slerp(qC, gw); gQ.premultiply(qW); gP.applyQuaternion(qW);
  hV.set(0, DIM.sh[1], 0).applyQuaternion(qC); gP.x += hV.x * (1 - gw); gP.y += (hV.y - DIM.sh[1]) * (1 - gw); gP.z += hV.z * (1 - gw);
  hold.position.copy(gP.applyQuaternion(qCi)); hold.quaternion.copy(gQ.premultiply(qCi));
  handsOnGun(A, st, G, [.9, -1.1, -.5], [-.55, -1.2, -.2]);
  // a mão esquerda solta a arma: correndo com uma mão só, sacando, mancando ou trocando a arma de mão para bater
  const free = H.run.free ? gw : 0, sw = m.gap * m.mv, join = ke > 0 ? smooth((ke - .25) / .3) : 0;
  if (cl > .01) { q0.copy(AL.sh.quaternion); const e = AL.el.rotation.x; reach(AL, m.sg * .12, -.1, .17, -.55, -1.2, -.2); q1.copy(AL.sh.quaternion); AL.sh.quaternion.copy(q0).slerp(q1, cl); AL.el.rotation.set(lerp(e, AL.el.rotation.x, cl), 0, 0); }
  const off = Math.max(free, join); if (off > .01) { const e = AL.el.rotation.x; q1.setFromEuler(e1.set(-sw * .95 + .12 - join * .25, 0, .18)); AL.sh.quaternion.slerp(q1, off); AL.el.rotation.set(lerp(e, lerp(-.9, -1.55, m.r) - Math.max(0, sw) * .4, off), 0, 0); }
  if (as > .01) {
    let h = onGun(A, -.01, H.grip[1], H.grip[0]); if (as > .5) reach(AL, h.x, h.y, h.z, -.55, -1.2, -.2);
    const t = st.actT, k = G.busy ? Math.sin(t * PI) : 0, [x, z, e] = st.act === 'throw' ? [t < .45 ? -2.6 * t / .45 : -2.6 + (t - .45) * 3.2, -.2, -.6] : st.act === 'punch' ? [-1.55 * k - .1, -.1, -1.5 * (1 - k) - .05] : [-1.2 * k, -.1, -.4], e0 = AR.el.rotation.x;
    AR.sh.quaternion.slerp(q1.setFromEuler(e1.set(x, 0, z)), as); AR.el.rotation.set(lerp(e0, e, as), 0, 0); if (st.act === 'punch') A.chest.rotation.y += .4 * k;
  }
}

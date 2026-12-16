// Poses no chão. São três jeitos bem diferentes de se arrastar:
//   pronePose    rastejar tático: de bruços, corpo colado no chão, cotovelos e joelhos alternando, arma pronta na frente
//   downPose     ferido com arma: de costas, meio sentado, empurra com a perna boa e puxa com um braço; a outra perna vai arrastada
//   crawlPose    ferido de bruços (civil): puxa com um braço só, o outro aperta a barriga; o infectado crava as duas mãos
import * as THREE from 'three';
import { DIM, reach, footTo } from './avatar.js';
import { gunState, handsOnGun, placeGun } from './weaponPose.js';

const PI = Math.PI, TAU = PI * 2, lerp = (a, b, k) => a + (b - a) * k, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), smooth = k => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); };
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const mC = new THREE.Matrix4(), qI = new THREE.Quaternion(), V = new THREE.Vector3(), W = new THREE.Vector3(), qz = new THREE.Quaternion();
// daqui para baixo os pontos são no espaço do personagem (pés em y 0, olha para +z); chest() converte para o peito, onde os braços são resolvidos
function chest(A) { A.body.updateMatrix(); A.chest.updateMatrix(); mC.multiplyMatrices(A.body.matrix, A.chest.matrix).invert(); qI.setFromRotationMatrix(mC); }
const hand = (A, i, x, y, z, px, py, pz) => { V.set(x, y, z).applyMatrix4(mC); W.set(px, py, pz).applyQuaternion(qI); reach(A.arms[i], V.x, V.y, V.z, W.x, W.y, W.z); };
const mO = new THREE.Matrix4(), above = v => { v.applyMatrix4(mO.copy(mC).invert()); v.y = Math.max(v.y, .06); v.applyMatrix4(mC); };   // mão nunca abaixo do chão
const pole = (x, y, z) => { W.set(x, y, z).applyQuaternion(qI); return [W.x, W.y, W.z]; };
// perna de bruços: k 0 esticada .. 1 joelho puxado para o lado. Joelho e tornozelo são postos na altura do chão, então a canela nunca fica no ar
const mL = new THREE.Matrix4(), mB = new THREE.Matrix4(), HIP = new THREE.Vector3(), d1 = new THREE.Vector3(), d2 = new THREE.Vector3(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), qL = new THREE.Quaternion(), KNEE = .075, ANKLE = .065;
// direção no chão (ang a partir de "para trás", abrindo para o lado sx) que desce de y0 até y1 num osso de comprimento len
const along = (v, sx, ang, y0, y1, len) => { const dy = clamp((y1 - y0) / len, -.9, .9), h = Math.sqrt(1 - dy * dy); return v.set(sx * Math.sin(ang) * h, dy, -Math.cos(ang) * h); };
function frog(A, i, k) {
  const L = A.legs[i], sx = i ? 1 : -1, a = .1 + 1.05 * k, b = .14 + 1.6 * k; A.body.updateMatrix(); A.hips.updateMatrix(); mL.multiplyMatrices(A.body.matrix, A.hips.matrix); qL.setFromRotationMatrix(mL).invert();
  HIP.copy(L.th.position).applyMatrix4(mL); along(d1, sx, a, HIP.y, KNEE, DIM.thigh); along(d2, sx, a - b, HIP.y + d1.y * DIM.thigh, ANKLE, DIM.shin);
  const c = clamp(d1.dot(d2), -1, 1); Y.copy(d1).negate(); Z.copy(d2).addScaledVector(d1, -c).normalize().negate(); X.crossVectors(Y, Z);
  L.th.quaternion.setFromRotationMatrix(mB.makeBasis(X, Y, Z)).premultiply(qL); L.kn.rotation.set(Math.acos(c), 0, 0);
  // pé deitado sobre o lado de dentro, com a ponta para trás e para fora
  Z.set(sx * .55, -.06, -1).normalize(); Y.set(sx * .75, -.65, 0); X.crossVectors(Y, Z).normalize(); Y.crossVectors(Z, X);
  L.ft.quaternion.setFromRotationMatrix(mB.makeBasis(X, Y, Z)).premultiply(qL); qz.copy(L.th.quaternion).multiply(L.kn.quaternion).invert(); L.ft.quaternion.premultiply(qz);
}

// st: { vx, vz (no espaço do personagem), gun, hold, shoot, rl, eq }
export function pronePose(A, st, dt) {
  const sp = Math.hypot(st.vx, st.vz), mv = A.prM = damp(A.prM || 0, sp > .15 ? 1 : 0, 9, dt), dir = st.vz < -.2 ? -1 : 1; if (sp > .15) A.ph += sp * dt / .5 * PI * dir;
  const s = Math.sin(A.ph), c = Math.cos(A.ph), G = gunState(A, st, dt, false), rc = G.rc, br = Math.sin(performance.now() / 700) * .008, work = mv * (1 - (st.shoot ? 1 : 0)), ck = A.prC = damp(A.prC || 0, work, 8, dt);
  A.mv = 0; A.runK = 0; A.legYaw = 0;
  // o corpo serpenteia: quadril para um lado, ombros para o outro, a barriga quase sem sair do chão
  const wig = s * .07 * mv; A.body.rotation.set(PI / 2, s * .1 * mv, wig); A.body.position.set(wig * .8, .128 + Math.abs(c) * .015 * mv, -.98 - rc.z * .35);
  A.hips.rotation.set(0, -s * .12 * mv, -s * .2 * mv); A.chest.rotation.set(-.42 + br - rc.z * .5 + .08 * ck, s * .1 * mv, s * .16 * mv); A.head.rotation.set(-.82 + .12 * ck + G.kr * .35, 0, -s * .12 * mv - .06);
  frog(A, 0, lerp(.08, smooth(.5 - s * .62), mv)); frog(A, 1, lerp(.42, smooth(.5 + s * .62), mv));   // parado: uma perna dobrada para o lado, que firma o corpo
  chest(A);
  if (st.gun) {
    const H = G.H, pk = G.kr, dr = G.ke, fz = H.blade < .2 ? .52 : .33;   // cotovelos no chão, arma no ombro; andando, ela vai deitada sobre os antebraços
    placeGun(A, G, mC, (H.blade < .2 ? .03 : .09) + s * .03 * ck, .34 - .1 * ck + .04 * pk - .12 * dr, fz + c * .07 * ck - .06 * pk - .25 * dr, -.02 - .16 * ck - .25 * pk + .5 * dr, -.32 * ck - .25 * pk, .55 * ck + .6 * pk * (G.q < .65 ? 1 : -.3));
    handsOnGun(A, st, G, pole(1.1, -1.4 + .4 * s * ck, -.2), pole(-1.1, -1.4 - .4 * s * ck, -.2), .3, above);
  } else for (const i of [0, 1]) { const sx = i ? 1 : -1, q = sx * s * mv; hand(A, i, sx * .24, .05 + Math.max(0, sx * c) * .09 * mv, .5 + q * .2, sx, -.5, -.3); }
}

/* ---------- ferido ---------- */
// puxão: o corpo avança de uma vez e depois para, ofegante. Devolve 0..1 (esforço) e onde está o apoio
const heave = u => { const k = smooth(u / .42); return { k, pull: u < .42 ? Math.sin(u / .42 * PI) : 0 }; };
const phase = (A, st, dt, len) => { const sp = Math.hypot(st.vx, st.vz), on = sp > .15; if (on) A.ph += sp * dt / len * TAU; A.dnM = damp(A.dnM || 0, on ? 1 : 0, 7, dt); return (A.ph / TAU % 1 + 1) % 1; };
export function downPose(A, st, dt) {
  const u = phase(A, st, dt, .62), mv = A.dnM, { k, pull } = heave(u), G = gunState(A, st, dt, false), rc = G.rc, now = performance.now(), pant = Math.sin(now / 230), sh = A.dnS = damp(A.dnS || 0, st.shoot ? 1 : 0, st.shoot ? 22 : 5, dt), e = pull * mv;
  A.mv = 0; A.runK = 0; A.legYaw = 0;
  A.body.rotation.set(-1.2 + e * .12, 0, e * .07); A.body.position.set(0, -.07 + e * .035, .72 + (k - u) * .12 * mv); A.hips.rotation.set(.1 * e, 0, -.08 * e); A.hips.position.y = DIM.hip;
  A.chest.rotation.set(.5 + pant * .025 - e * .2 - rc.z * 1.2, .12 - .12 * sh, .07 * e + Math.sin(now / 900) * .03); A.head.rotation.set(.5 + pant * .03 - e * .55 + G.kr * .2, -.1, .08 + e * .1);
  // perna boa: planta o calcanhar perto do quadril e empurra até esticar; a ferida só vai junto, mole e aberta
  const z = lerp(.42, lerp(.74, .36, u < .42 ? 1 - k : smooth((u - .42) / .5)), mv), lift = u > .42 ? Math.sin((u - .42) / .58 * PI) * .1 * mv : 0; footTo(A, 0, -.14, .09 + lift, z, -.12, -.2);
  footTo(A, 1, .27, .122, .7 - .03 * e, -1 + .04 * pant, .55);   // calcanhar arrastando, ponta para cima e caída para fora
  chest(A);
  if (st.gun) {
    // atirando, as duas mãos na arma; sem atirar, só a direita, tremendo, e a esquerda puxa o chão atrás do corpo
    const w = (1 - sh) * (1 - G.kr), wob = Math.sin(now / 310) * .05 * w, H = G.H; placeGun(A, G, mC, .07 + wob * .4, .44 - .07 * w + e * .04, .28, .02 + .22 * w + wob - .3 * G.kr, -.06 * w - .25 * G.kr, .1 * w + .5 * G.kr);
    handsOnGun(A, st, G, pole(1, -1, -.3), pole(-1, -1, 0), .3); if (w > .25) hand(A, 0, -.36, .05 + lift * .8, lerp(-.28, lerp(-.12, -.44, u < .42 ? 1 - k : smooth((u - .42) / .5)), mv), -1, .3, -.6);
  } else { hand(A, 0, -.36, .05 + lift * .8, lerp(-.28, lerp(-.12, -.44, u < .42 ? 1 - k : smooth((u - .42) / .5)), mv), -1, .3, -.6); const h = [.05, .06, .17]; reach(A.arms[1], ...h, 1, -.4, -.4); }
}
export function crawlPose(A, st, dt) {
  const z = !!st.zombie, u = phase(A, st, dt, z ? .8 : .55), mv = A.dnM, { k, pull } = heave(u), e = pull * mv, now = performance.now(), pant = Math.sin(now / 260);
  A.mv = 0; A.runK = 0; A.legYaw = 0;
  if (z) {   // infectado: crava uma mão de cada vez, ombros altos, cabeça caçando; as pernas vão mortas
    const s = Math.sin(A.ph), c = Math.cos(A.ph); A.body.rotation.set(1.42, s * .14, s * .08); A.body.position.set(0, .12, -.9); A.hips.rotation.set(0, 0, -s * .14); A.chest.rotation.set(-.5 - Math.abs(c) * .1, s * .18, s * .2); A.head.rotation.set(-.8, s * .2, Math.sin(A.ph * .5) * .3);
    frog(A, 0, .05 + .05 * s); frog(A, 1, .05 - .05 * s); chest(A); for (const i of [0, 1]) { const sx = i ? 1 : -1, q = sx * s; hand(A, i, sx * .24, .04 + Math.max(0, sx * c) * .2, .52 + q * .26, sx, .5, -.5); } return;
  }
  // de bruços, meio de lado: estica o braço direito, crava e arrasta o corpo; a testa cai no fim de cada puxão
  A.body.rotation.set(1.5, -.2 + e * .12, .05 - e * .06); A.body.position.set(.02, .13 + e * .015, -.9 + (k - u) * .14 * mv); A.hips.rotation.set(0, .15, .1 - e * .12);
  A.chest.rotation.set(-.16 - e * .24 + pant * .02, -.1, -.12 + e * .2); A.head.rotation.set(-.35 - e * .5 + pant * .03, .1, .15 - e * .1);
  frog(A, 0, lerp(.25, u < .42 ? .75 * (1 - k) : .75 * smooth((u - .42) / .5), mv)); frog(A, 1, .04);   // uma perna empurra, a outra vai morta
  chest(A); const fz = lerp(.45, lerp(.28, .72, u < .42 ? 1 - k : smooth((u - .42) / .5)), mv), up = u > .42 ? Math.sin((u - .42) / .58 * PI) * .12 * mv : 0;
  hand(A, 1, .2, .04 + up, fz, 1, .5, -.4); reach(A.arms[0], .04, .05, .16, -1, -.3, .2);   // a esquerda aperta o ferimento
}

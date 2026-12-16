// Ragdoll ativo: o corpo vira 16 pontos ligados por "ossos" (Verlet) e os músculos tentam manter o personagem de pé.
//
//   - Nada de animação de morte pronta: o tiro empurra o ponto atingido, a gravidade e o chão fazem o resto.
//   - Músculos: cada ponto é puxado para a pose de pé (ou meio agachada, conforme enfraquece). A força
//     cai com o tempo, tremendo; enquanto há força, o corpo dá passos para recuperar o equilíbrio (cambaleia).
//   - Tiro na cabeça: o corpo cai mole na hora. Tiro na perna: a perna cede antes do resto.
//   - Parede perto: a mão procura a parede, se agarra e escorrega até o chão.
//   - Escopeta colada: quase sem músculo, o corpo inteiro é arremessado.
//
// O ragdoll é só visual (cada cliente simula o seu). O servidor continua dono da posição do corpo para itens e regras.
import * as THREE from 'three';
import { S } from '../core/state.js';
import { passable } from '/shared/core.js';
import { DIM } from './avatar.js';

// pontos do corpo
const P = { pelvis: 0, hipL: 1, hipR: 2, belly: 3, neck: 4, shL: 5, shR: 6, head: 7, elL: 8, elR: 9, handL: 10, handR: 11, kneeL: 12, kneeR: 13, footL: 14, footR: 15 };
const N = 16;
const RAD = [.13, .08, .08, .12, .08, .08, .08, .2, .06, .06, .06, .06, .07, .07, .05, .05];
// pose de pé e pose "cedendo" (joelhos dobrando, tronco caindo para a frente), no espaço do personagem (olha para +z)
const STAND = [[0, .8, 0], [-.095, .78, 0], [.095, .78, 0], [0, 1, .14], [0, 1.3, 0], [-.235, 1.21, 0], [.235, 1.21, 0], [0, 1.6, .03], [-.27, .95, .06], [.27, .95, .06], [-.22, .7, .12], [.22, .7, .12], [-.1, .41, .04], [.1, .41, .04], [-.1, .05, 0], [.1, .05, 0]];
const SAG = [[0, .5, -.08], [-.095, .48, -.08], [.095, .48, -.08], [0, .7, .1], [0, 1, .12], [-.235, .93, .08], [.235, .93, .08], [0, 1.28, .22], [-.28, .7, .16], [.28, .7, .16], [-.22, .5, .26], [.22, .5, .26], [-.12, .36, .28], [.12, .36, .28], [-.12, .05, 0], [.12, .05, 0]];
const LEG_PTS = [P.kneeL, P.kneeR, P.footL, P.footR, P.hipL, P.hipR];
// ossos: [a, b, rigidez]
const TORSO = [P.pelvis, P.hipL, P.hipR, P.belly, P.neck, P.shL, P.shR];
const BONES = [[P.hipL, P.kneeL, 1], [P.kneeL, P.footL, 1], [P.hipR, P.kneeR, 1], [P.kneeR, P.footR, 1], [P.shL, P.elL, 1], [P.elL, P.handL, 1], [P.shR, P.elR, 1], [P.elR, P.handR, 1],
  [P.neck, P.head, 1], [P.shL, P.head, .25], [P.shR, P.head, .25], [P.belly, P.head, .2]];
for (let i = 0; i < TORSO.length; i++) for (let j = i + 1; j < TORSO.length; j++) BONES.push([TORSO[i], TORSO[j], 1]);

const G = -15, SUB = 1 / 90, ITER = 6;
const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), m4 = new THREE.Matrix4();
const qT = new THREE.Quaternion(), qTi = new THREE.Quaternion(), qA = new THREE.Quaternion(), qB = new THREE.Quaternion(), qI = new THREE.Quaternion();
const Q0 = new THREE.Quaternion();
const active = new Set();

// base ortonormal com Y no osso (a peça do avatar pende em -y) e X puxado do X do pai
function boneQuat(out, dirY, refX) {
  Y.copy(dirY).normalize(); X.copy(refX).addScaledVector(Y, -refX.dot(Y)); if (X.lengthSq() < 1e-6) X.set(1, 0, 0); X.normalize(); Z.crossVectors(X, Y);
  return out.setFromRotationMatrix(m4.makeBasis(X, Y, Z));
}

export class Ragdoll {
  // c: personagem do cliente; opt: { dx, dz (direção do tiro), force, zone ('head'|'chest'|'belly'|'legs'|null), hy, down (vai ficar caído vivo) }
  constructor(c, opt) {
    this.c = c; this.A = c.A; this.t = 0; this.acc = 0; this.sleep = false; this.opt = opt;
    const A = c.A, par = c.g.parent; c.g.updateMatrixWorld(true);
    const wp = (o, x = 0, y = 0, z = 0) => par.worldToLocal(o.localToWorld(new THREE.Vector3(x, y, z)));
    const L = A.legs, R = A.arms;
    this.p = [wp(A.hips), wp(L[0].th), wp(L[1].th), wp(A.chest, 0, .12, .15), wp(A.head), wp(R[0].sh), wp(R[1].sh), wp(A.head, 0, .28, 0),
      wp(R[0].el), wp(R[1].el), wp(R[0].el, 0, -.28, 0), wp(R[1].el, 0, -.28, 0), wp(L[0].kn), wp(L[1].kn), wp(L[0].kn, 0, -.36, 0), wp(L[1].kn, 0, -.36, 0)];
    this.len = BONES.map(([a, b]) => this.p[a].distanceTo(this.p[b]));
    // velocidade inicial: a do personagem andando + o empurrão do tiro no ponto atingido
    const f = opt.force || 2, dx = opt.dx || 0, dz = opt.dz || 0, vx = c.vx || 0, vz = c.vz || 0;
    const hit = { head: [P.head, P.neck], chest: [P.neck, P.belly, P.shL, P.shR], belly: [P.belly, P.pelvis], legs: [P.kneeL, P.kneeR] }[opt.zone] || [P.belly, P.neck];
    const blast = f >= 9;   // escopeta colada ou explosão: arremessa
    this.pp = this.p.map((p, i) => {
      let k = blast ? .55 : .08; if (hit.includes(i)) k = blast ? .9 : .45;
      const ix = (vx + dx * f * k) * SUB, iz = (vz + dz * f * k) * SUB, iy = (blast ? f * .22 : 0) * SUB;
      return p.clone().sub(v1.set(ix, iy, iz));
    });
    // músculos: força inicial e quanto tempo resistem
    const head = opt.zone === 'head' || opt.lying;   // já estava no chão: não tenta ficar de pé, só amolece
    this.s0 = head ? .04 : blast ? .12 : opt.down ? .95 : 1;
    this.T = head ? .15 : blast ? .35 : (.75 + Math.random() * .7) * (opt.down ? 1.2 : 1);
    this.legWeak = opt.zone === 'legs' ? 2.2 : 1;   // perna atingida cede antes
    this.heading = c.ang || 0; this.floor = c.floorY ?? (c.y || 0); this.yOff = Math.min(0, this.p[P.pelvis].y - this.floor - STAND[P.pelvis][1]);   // postura baixa: a pose de pé acompanha
    this.steps = 0; this.stepCd = .12; this.step = null; this.grip = null;
    // obstáculos perto (paredes, carros, caixotes) para colidir e se agarrar
    this.obs = (S.obsList || []).filter(o => !passable(o) && Math.abs(o.x - c.x) < o.w / 2 + 4 && Math.abs(o.z - c.z) < o.d / 2 + 4);
    this.wall = this.findWall(dx, dz);
    active.add(this); if (active.size > 24) { const old = active.values().next().value; old.sleep = true; active.delete(old); }
  }
  // parede no caminho do empurrão (ou colada no corpo): a mão vai procurar apoio nela
  findWall(dx, dz) {
    const c = this.c; let best = null, bd = 1.4;
    for (const o of this.obs) {
      if (o.h < this.floor + 1.3 || (o.y0 || 0) > this.floor + .6) continue;
      const cx = Math.max(o.x - o.w / 2, Math.min(o.x + o.w / 2, c.x)), cz = Math.max(o.z - o.d / 2, Math.min(o.z + o.d / 2, c.z));
      const ox = cx - c.x, oz = cz - c.z, d = Math.hypot(ox, oz); if (d < .01) continue;
      const along = (ox * dx + oz * dz) / d, score = d - along * .5; if (score < bd) { bd = score; best = { x: cx, z: cz, nx: -ox / d, nz: -oz / d }; }
    }
    return best;
  }
  strength() {
    // reflexo: nos primeiros instantes os músculos ainda seguram firme; depois cedem tremendo
    const t0 = this.s0 > .5 ? .2 : 0, k = Math.max(0, Math.min(1, (this.t - t0) / (this.T - t0))), tremor = .85 + .15 * Math.sin(this.t * 31) * Math.sin(this.t * 7.3);
    return this.s0 * Math.pow(1 - k, 1.4) * tremor;
  }
  update(dt) {
    if (this.sleep) return; this.t += dt; this.acc = Math.min(this.acc + dt, .05);
    while (this.acc >= SUB) { this.acc -= SUB; this.sub(SUB); }
    // dormir: sem músculo e quase parado
    if (this.t > this.T + 2.5) { let e = 0; for (let i = 0; i < N; i++) e += this.p[i].distanceToSquared(this.pp[i]); if (e < 1e-7 || this.t > 9) { this.sleep = true; active.delete(this); } }
  }
  sub(h) {
    const p = this.p, pp = this.pp, s = this.strength(), sL = Math.pow(Math.max(0, s), this.legWeak), floor = this.floor;
    // integração de Verlet
    for (let i = 0; i < N; i++) {
      const a = p[i], b = pp[i], vx = (a.x - b.x) * .995, vy = (a.y - b.y) * .995, vz = (a.z - b.z) * .995;
      b.copy(a); a.x += vx; a.y += vy + G * h * h; a.z += vz;
    }
    // músculos: puxam cada ponto para a pose de pé (que vai cedendo) em volta dos pés
    if (s > .01) {
      const fx = (p[P.footL].x + p[P.footR].x) / 2, fz = (p[P.footL].z + p[P.footR].z) / 2, sn = Math.sin(this.heading), cs = Math.cos(this.heading), sag = 1 - s;
      for (let i = 0; i < N; i++) {
        if (i === P.footL || i === P.footR) continue;
        const A = STAND[i], B = SAG[i], lx = A[0] + (B[0] - A[0]) * sag, ly = A[1] + (B[1] - A[1]) * sag, lz = A[2] + (B[2] - A[2]) * sag;
        const tx = fx + lx * cs + lz * sn, tz = fz - lx * sn + lz * cs, ty = floor + ly + this.yOff * (1 - sag), k = Math.min(1, 26 * h * (LEG_PTS.includes(i) ? sL : s));
        const ddx = (tx - p[i].x) * k, ddy = (ty - p[i].y) * k, ddz = (tz - p[i].z) * k;   // 30% vira velocidade: mola amortecida
        p[i].x += ddx; p[i].y += ddy; p[i].z += ddz; pp[i].x += ddx * .7; pp[i].y += ddy * .7; pp[i].z += ddz * .7;
      }
      this.balance(h, s, fx, fz);
      // mão vai até a parede e se agarra
      if (this.wall && !this.grip) {
        const w = this.wall, hi = p[P.handL].distanceToSquared(v1.set(w.x, 0, w.z)) < p[P.handR].distanceToSquared(v1) ? P.handL : P.handR;
        v2.set(w.x + w.nx * .06, Math.max(floor + .7, p[hi].y), w.z + w.nz * .06); p[hi].lerp(v2, Math.min(1, 14 * h * s));
        if (p[hi].distanceTo(v2) < .1) this.grip = { i: hi, x: v2.x, y: v2.y, z: v2.z, t: 0 };
      }
    }
    if (this.grip) { const g = this.grip; g.t += h; g.y -= h * (.25 + (1 - s) * .8); if (g.y < floor + .35 || g.t > 2.2) { this.grip = null; this.wall = null; } else { p[g.i].set(g.x, g.y, g.z); pp[g.i].set(g.x, g.y + h * .3, g.z); } }
    // pé dando passo (kinemático)
    if (this.step) { const st = this.step; st.t += h; const k = Math.min(1, st.t / .2), i = st.i; p[i].set(st.x0 + (st.x1 - st.x0) * k, floor + .05 + Math.sin(k * Math.PI) * .14, st.z0 + (st.z1 - st.z0) * k); pp[i].copy(p[i]); if (k >= 1) this.step = null; }
    // ossos
    for (let it = 0; it < ITER; it++) {
      for (let b = 0; b < BONES.length; b++) {
        const [i, j, k] = BONES[b], a = p[i], c = p[j], L = this.len[b];
        v1.subVectors(c, a); const d = v1.length() || 1e-6, diff = (d - L) / d * .5 * k;
        a.addScaledVector(v1, diff); c.addScaledVector(v1, -diff);
      }
      this.hinge(); this.collide(s);
    }
  }
  // equilíbrio: se o quadril sai de cima dos pés, dá um passo para não cair (enquanto há força)
  balance(h, s, fx, fz) {
    this.stepCd -= h; if (this.step || this.stepCd > 0 || s < .3 || this.steps > 4) return;
    const p = this.p, ox = p[P.pelvis].x - fx, oz = p[P.pelvis].z - fz, d = Math.hypot(ox, oz); if (d < .2) return;
    const ux = ox / d, uz = oz / d, dl = (p[P.footL].x - fx) * ux + (p[P.footL].z - fz) * uz, dr = (p[P.footR].x - fx) * ux + (p[P.footR].z - fz) * uz, i = dl < dr ? P.footL : P.footR;
    const side = i === P.footL ? -1 : 1, sn = Math.sin(this.heading), cs = Math.cos(this.heading), reach = Math.min(.55, d * 1.6);
    this.step = { i, t: 0, x0: p[i].x, z0: p[i].z, x1: p[P.pelvis].x + ux * reach * .4 + side * .1 * cs, z1: p[P.pelvis].z + uz * reach * .4 - side * .1 * sn };
    this.steps++; this.stepCd = .16;
  }
  // joelho só dobra para a frente
  hinge() {
    const p = this.p; v1.subVectors(p[P.shR], p[P.shL]); v2.subVectors(p[P.neck], p[P.pelvis]); Z.crossVectors(v1, v2).normalize();
    for (const [hp, kn, ft] of [[P.hipL, P.kneeL, P.footL], [P.hipR, P.kneeR, P.footR]]) {
      const mx = (p[hp].x + p[ft].x) / 2, my = (p[hp].y + p[ft].y) / 2, mz = (p[hp].z + p[ft].z) / 2;
      const d = (p[kn].x - mx) * Z.x + (p[kn].y - my) * Z.y + (p[kn].z - mz) * Z.z; if (d < .01) p[kn].addScaledVector(Z, .01 - d);
    }
  }
  collide(s) {
    const p = this.p, pp = this.pp, floor = this.floor;
    for (let i = 0; i < N; i++) {
      const a = p[i], r = RAD[i];
      if (a.y < floor + r) {
        a.y = floor + r;
        // atrito: pé com músculo gruda no chão; o resto escorrega e para
        const fr = (i === P.footL || i === P.footR) && s > .2 ? 1 : .22; pp[i].x += (a.x - pp[i].x) * fr; pp[i].z += (a.z - pp[i].z) * fr;
      }
      for (const o of this.obs) {
        const x0 = o.x - o.w / 2 - r, x1 = o.x + o.w / 2 + r, z0 = o.z - o.d / 2 - r, z1 = o.z + o.d / 2 + r, y0 = (o.y0 || 0), y1 = o.h + r;
        if (a.x <= x0 || a.x >= x1 || a.z <= z0 || a.z >= z1 || a.y <= y0 || a.y >= y1) continue;
        const dx0 = a.x - x0, dx1 = x1 - a.x, dz0 = a.z - z0, dz1 = z1 - a.z, dy = y1 - a.y, m = Math.min(dx0, dx1, dz0, dz1, dy);
        if (m === dy) { a.y = y1; pp[i].x += (a.x - pp[i].x) * .22; pp[i].z += (a.z - pp[i].z) * .22; }
        else if (m === dx0) a.x = x0; else if (m === dx1) a.x = x1; else if (m === dz0) a.z = z0; else a.z = z1;
        if (m !== dy) pp[i].y += (a.y - pp[i].y) * .3;   // raspa na parede: desce mais devagar
      }
    }
  }
  // copia os pontos para os ossos do avatar (o grupo do personagem fica na origem do mundo)
  apply() {
    const c = this.c, A = this.A, p = this.p;
    c.g.position.set(0, 0, 0); c.g.rotation.set(0, 0, 0); c.g.scale.set(1, 1, 1); A.root.position.set(0, 0, 0); A.root.quaternion.identity(); A.body.position.set(0, 0, 0); A.body.quaternion.identity();
    v1.subVectors(p[P.shR], p[P.shL]).add(v2.subVectors(p[P.hipR], p[P.hipL])); const right = v1.clone();
    boneQuat(qT, v2.subVectors(p[P.neck], p[P.pelvis]), right); qTi.copy(qT).invert();
    const tx = v1.set(1, 0, 0).applyQuaternion(qT).clone();
    A.hips.position.copy(p[P.pelvis]); A.hips.quaternion.copy(qT);
    A.chest.position.copy(p[P.pelvis]).addScaledVector(v2.set(0, 1, 0).applyQuaternion(qT), .04); A.chest.quaternion.copy(qT);
    boneQuat(qA, v2.subVectors(p[P.head], p[P.neck]), tx); A.head.quaternion.copy(qTi).multiply(qA);
    for (let s = 0; s < 2; s++) {
      const L = A.legs[s], hp = s ? P.hipR : P.hipL, kn = s ? P.kneeR : P.kneeL, ft = s ? P.footR : P.footL;
      boneQuat(qA, v2.subVectors(p[hp], p[kn]), tx); L.th.quaternion.copy(qTi).multiply(qA);
      boneQuat(qB, v2.subVectors(p[kn], p[ft]), tx); L.kn.quaternion.copy(qA.invert()).multiply(qB); L.ft.quaternion.slerp(Q0, .12);   // o pé solta aos poucos
      const R = A.arms[s], sh = s ? P.shR : P.shL, el = s ? P.elR : P.elL, hd = s ? P.handR : P.handL;
      boneQuat(qA, v2.subVectors(p[sh], p[el]), tx); R.sh.quaternion.copy(qTi).multiply(qA);
      boneQuat(qB, v2.subVectors(p[el], p[hd]), tx); R.el.quaternion.copy(qA.invert()).multiply(qB);
    }
  }
  get pelvis() { return this.p[P.pelvis]; }
  get settled() { return this.t > this.T + .25; }
}

/* ---------- transição do ragdoll para uma pose (caído atirando, rastejando, levantando) ---------- */
const parts = A => [A.body, A.hips, A.chest, A.head, A.legs[0].th, A.legs[0].kn, A.legs[0].ft, A.legs[1].th, A.legs[1].kn, A.legs[1].ft, A.arms[0].sh, A.arms[0].el, A.arms[1].sh, A.arms[1].el];
// guarda a pose atual (do ragdoll, com o grupo na origem) já convertida para o grupo na posição final.
// Só o quadril e o peito estão em coordenadas do mundo (o resto do esqueleto é relativo a eles), então só eles
// são levados para o espaço do grupo. Antes a conversão inteira ia para o "body": a mistura interpolava uma
// posição de dezenas de metros junto com a rotação e o corpo dava um arco enorme pelo mapa durante a transição.
export function captureBlend(c, gx, gy, gz, ang) {
  const A = c.A; c.g.position.set(gx, gy, gz); c.g.rotation.set(0, ang, 0); c.g.scale.set(1, 1, 1); c.g.updateMatrix();
  m4.copy(c.g.matrix).invert(); qI.setFromRotationMatrix(m4);
  A.body.position.set(0, 0, 0); A.body.quaternion.identity();
  for (const o of [A.hips, A.chest]) { o.position.applyMatrix4(m4); o.quaternion.premultiply(qI); }
  return { t: 0, from: parts(A).map(o => [o.position.clone(), o.quaternion.clone()]) };
}
// guarda a pose atual como está (personagem vivo, ex.: levantando do chão)
export function capturePose(c) { return { t: 0, from: parts(c.A).map(o => [o.position.clone(), o.quaternion.clone()]) }; }
// volta o esqueleto ao estado neutro antes da animação normal (o ragdoll e as poses deitadas mexem em tudo)
export function resetRig(A) {
  A.root.position.set(0, 0, 0); A.root.quaternion.identity(); A.body.position.set(0, 0, 0); A.body.rotation.set(0, 0, 0);
  A.hips.position.set(0, DIM.hip, 0); A.hips.rotation.set(0, 0, 0); A.chest.position.set(0, DIM.hip + .04, 0); A.chest.rotation.set(0, 0, 0); A.head.rotation.set(0, 0, 0);
  for (const L of A.legs) { L.th.rotation.set(0, 0, 0); L.kn.rotation.set(0, 0, 0); L.ft.rotation.set(0, 0, 0); }
  for (const R of A.arms) R.el.rotation.set(0, 0, 0);
  A.gunHold.position.set(...DIM.gun); A.gunHold.rotation.set(0, 0, 0);
}
// depois da pose do quadro: mistura com a pose guardada (k: 0 = guardada, 1 = pose nova)
export function applyBlend(c, B, k) {
  const e = k * k * (3 - 2 * k), L = parts(c.A);
  for (let i = 0; i < L.length; i++) { const o = L[i], [p0, q0] = B.from[i]; o.position.lerpVectors(p0, o.position, e); qI.copy(q0).slerp(o.quaternion, e); o.quaternion.copy(qI); }
}

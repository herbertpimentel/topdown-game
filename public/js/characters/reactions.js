// Reações do corpo vivo, somadas por cima da animação: tranco do tiro (molas), mancar, cambalear na parede
// e as marcas de bala que ficam no corpo.
import * as THREE from 'three';

/* ---------- tranco do tiro: molas amortecidas por região ---------- */
// cada mola: valor e velocidade. O tiro dá um impulso; a mola volta sozinha (os músculos segurando o corpo).
const K = 170, DAMP = 13;
function spring(o, k, dt) { o.v += (-K * o.x - DAMP * o.v) * dt; o.x += o.v * dt; }
const blank = () => ({ pitch: { x: 0, v: 0 }, roll: { x: 0, v: 0 }, yaw: { x: 0, v: 0 }, head: { x: 0, v: 0 }, dip: { x: 0, v: 0 }, leg: { x: 0, v: 0 }, legI: 0 });

// zone: 'head' | 'chest' | 'belly' | 'legs' | null (explosão, golpe); lx/lz: direção do tiro no espaço do personagem
export function hitImpulse(c, zone, lx, lz, power, armor) {
  const R = c.react || (c.react = blank()), p = Math.min(2.2, .6 + power * .12) * (armor ? 1.25 : 1);
  if (zone === 'head') { R.head.v += lz * 9 * p - 3 * p; R.yaw.v += (Math.random() - .5) * 8 * p; }
  else if (zone === 'legs') { R.leg.v += 7 * p; R.legI = Math.random() < .5 ? 0 : 1; R.dip.v += 1.6 * p; }
  else { R.pitch.v += lz * 7 * p; R.roll.v += -lx * 6 * p; R.yaw.v += (Math.random() - .5) * 6 * p; if (zone === 'belly') { R.pitch.v += 3 * p; R.dip.v += .8 * p; } }
}

// st: estado da animação (para o mancar); flags do servidor: 1024 manca, 2048 perna direita, 4096 cambaleando
export function applyReactions(c, A, dt, moving) {
  const R = c.react;
  if (R) {
    for (const k of ['pitch', 'roll', 'yaw', 'head', 'dip', 'leg']) spring(R[k], K, dt);
    A.chest.rotation.x += R.pitch.x; A.chest.rotation.z += R.roll.x; A.chest.rotation.y += R.yaw.x; A.head.rotation.x += R.head.x;
    A.body.position.y -= Math.max(0, R.dip.x) * .5;
    const L = A.legs[R.legI]; L.kn.rotation.x += Math.max(0, R.leg.x) * 1.4; L.th.rotation.x -= Math.max(0, R.leg.x) * .6;
  }
  // mancando: a perna ferida quase não dobra e o corpo afunda e inclina quando o peso cai nela
  if (c.flags & 1024) {
    const side = c.flags & 2048 ? 1 : 0, L = A.legs[side], ph = Math.sin(A.ph) * (side ? -1 : 1), w = moving ? Math.max(0, ph) : .35;
    L.kn.rotation.x *= .35; A.body.position.y -= w * .09; A.chest.rotation.z += (side ? -1 : 1) * w * .16; A.chest.rotation.x += w * .08;
  }
  // cambaleando contra a parede: corpo jogado para trás, braço abrindo para se apoiar, joelhos cedendo
  c.stagK = Math.max(0, Math.min(1, (c.stagK || 0) + ((c.flags & 4096) || c.wallT > 0 ? dt * 6 : -dt * 3)));
  if (c.wallT > 0) c.wallT -= dt;
  if (c.stagK > 0) {
    const k = c.stagK, wob = Math.sin(performance.now() / 90) * .05;
    A.chest.rotation.x -= .38 * k; A.head.rotation.x -= .25 * k; A.body.position.y -= .12 * k;
    for (const L of A.legs) { L.th.rotation.x -= .35 * k; L.kn.rotation.x += .7 * k; }
    const arm = A.arms[c.wallSide ?? 1]; arm.sh.rotation.x += (.7 + wob) * k; arm.sh.rotation.z += (arm.sx > 0 ? 1 : -1) * 1.1 * k; arm.el.rotation.x -= .2 * k;
  }
}

/* ---------- marcas de bala no corpo ---------- */
const woundGeo = new THREE.CircleGeometry(.032, 10), scuffGeo = new THREE.CircleGeometry(.045, 10);
const woundMat = new THREE.MeshBasicMaterial({ color: 0x4a0606, polygonOffset: true, polygonOffsetFactor: -2 });
const woundRim = new THREE.MeshBasicMaterial({ color: 0x8a1010, polygonOffset: true, polygonOffsetFactor: -1, transparent: true, opacity: .85 });
const scuffMat = new THREE.MeshBasicMaterial({ color: 0x9aa0a8, polygonOffset: true, polygonOffsetFactor: -2 });
const rimGeo = new THREE.CircleGeometry(.055, 10);
// [grupo do osso, centro, raio] de cada região
const SPOT = { head: A => [A.head, [0, .27, .02], .24], chest: A => [A.chest, [0, .25, 0], .16], belly: A => [A.chest, [0, .07, 0], .15], legs: (A, i) => [A.legs[i].th, [0, -.17, 0], .08] };
const vC = new THREE.Vector3(), vP = new THREE.Vector3(), vN = new THREE.Vector3(), Zp = new THREE.Vector3(0, 0, 1);
// dx, dz: direção da bala no mundo; hy: altura do acerto (para escolher a perna); armor: risco cinza no colete
export function addWound(c, zone, dx, dz, armor) {
  const A = c.A, f = SPOT[zone]; if (!f) return;
  const [grp, ctr, r] = f(A, Math.random() < .5 ? 0 : 1); c.g.updateMatrixWorld(true);
  vC.set(ctr[0], ctr[1], ctr[2]); grp.localToWorld(vC);
  vP.set(vC.x - dx * r + (Math.random() - .5) * r * .8, vC.y + (Math.random() - .5) * r * .9, vC.z - dz * r + (Math.random() - .5) * r * .8);
  grp.worldToLocal(vP); vN.copy(vP).sub(vC.set(ctr[0], ctr[1], ctr[2])).normalize();
  const torso = zone === 'chest' || zone === 'belly', pos = vC.add(vP.set(vN.x * r * 1.05, vN.y * r * 1.05, vN.z * r * (torso ? .86 : 1.05))), q = new THREE.Quaternion().setFromUnitVectors(Zp, vN);
  const add = (geo, mat, s = 1) => { const m = new THREE.Mesh(geo, mat); m.position.copy(pos); m.quaternion.copy(q); m.scale.setScalar(s * (.8 + Math.random() * .5)); grp.add(m); return m; };
  const L = c.wounds || (c.wounds = []);
  if (armor) L.push(add(scuffGeo, scuffMat)); else { L.push(add(rimGeo, woundRim)); L.push(add(woundGeo, woundMat)); }
  while (L.length > 24) { const m = L.shift(); m.parent && m.parent.remove(m); }
}

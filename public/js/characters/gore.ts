// Desmembramento (visual). O servidor diz que membro foi arrancado (evento 'gb'); aqui o membro some do corpo, uma cópia
// dele sai voando, o toco fica à mostra e esguicha por uns segundos.
import { S } from '../core/state.js';
import * as THREE from 'three';
import { R } from '../core/util.js';
import { DIM, baseMaterial, isBody } from './avatar.js';
import { particle, decal, ICHOR, waterFall } from '../fx/effects.js';
import { bloodMats, ichorMats } from '../render/textures.js';
import { fleshSfx } from '../audio/sfx.js';
import { dv, pv } from '../audio/audio.js';
import { SM } from '../render/particles.js';

const FLESH = new THREE.MeshToonMaterial({ color: 0x8a0f0f }), DARK = new THREE.MeshToonMaterial({ color: 0x4b4a18 }), BONE = new THREE.MeshToonMaterial({ color: 0xeee4cf });
const stumpGeo = new THREE.SphereGeometry(1, 12, 8), boneGeo = new THREE.CylinderGeometry(.018, .022, .07, 8);
const RED = new THREE.MeshToonMaterial({ color: 0x8c0a0a });
let spurts = [], limbs = [];
export const resetGore = () => { spurts = []; limbs = []; };

// peça de cada membro: [grupo a esconder, grupo onde fica o toco, posição do toco, raio]. hi: na raiz; senão no joelho ou cotovelo
function part(A, i, hi) {
  if (i === 0) return [A.head, A.chest, [0, DIM.neck - .03, 0], .075];
  if (i < 3) { const a = A.arms[i - 1]; return hi ? [a.sh, A.chest, DIM.sh.length ? [a.sx * (DIM.sh[0] - .05), DIM.sh[1], 0] : [0, 0, 0], .08] : [a.el, a.sh, [0, -DIM.upper, 0], .062]; }
  const L = A.legs[i - 3]; return hi ? [L.th, A.hips, [(i === 3 ? -1 : 1) * .095, -.03, 0], .1] : [L.kn, L.th, [0, -DIM.thigh, 0], .08];
}
function stump(par, pos, r, dark, flip) {
  const g = new THREE.Group(), f = new THREE.Mesh(stumpGeo, dark ? DARK : FLESH), b = new THREE.Mesh(boneGeo, BONE); f.scale.set(r, r * .55, r); b.position.y = (flip ? 1 : -1) * r * .5; g.add(f, b); g.position.set(...pos); par.add(g); return g;
}
export function severLimb(c, i, hi, dx, dz, force = 3) {
  const A = c.A, bit = 1 << i; if ((c.gone || 0) & bit) return; c.gone = (c.gone || 0) | bit;
  const [grp, par, pos, r] = part(A, i, hi), dark = c.kind === 1 && c.col === 2, up = i === 0; if (!grp.visible) return;
  c.g.updateMatrixWorld(true);
  // cópia do membro com o pivô no meio dele, para girar e deitar direito
  const G = new THREE.Group(), k = grp.clone(true), w = new THREE.Vector3(), q = new THREE.Quaternion(); grp.matrixWorld.decompose(w, q, new THREE.Vector3());
  k.traverse(m => { if (m.isMesh && isBody(m)) m.material = baseMaterial(m); });   // estava piscando branco do acerto
  const len = i === 0 ? -.24 : hi ? (i < 3 ? .27 : .37) : (i < 3 ? .14 : .2); k.position.set(0, len, 0); k.quaternion.identity(); k.scale.setScalar(1); stump(k, [0, 0, 0], r * .95, dark, !up);
  G.add(k); G.quaternion.copy(q); G.position.copy(w).add(new THREE.Vector3(0, -len, 0).applyQuaternion(q)); S.world.add(G);
  grp.visible = false; if (i === 0) A.helmet = null;
  const st = stump(par, pos, r, dark, up), f = Math.min(9, 2 + force * .7);
  limbs.push({ m: G, vx: dx * f * R(.6, 1.1) + R(-1.2, 1.2), vy: R(2.2, 4) + f * .25, vz: dz * f * R(.6, 1.1) + R(-1.2, 1.2), spin: new THREE.Vector3(R(-9, 9), R(-5, 5), R(-9, 9)), fl: c.floorY ?? (c.y || 0), r: i === 0 ? .2 : .07, t: 26, dark, drip: 0, head: i === 0 });
  spurts.push({ c, g: st, t: i === 0 ? 2.6 : 3.2, up: up ? 1 : 0, dark, acc: 0 });
  const p = st.getWorldPosition(new THREE.Vector3()); for (let n = 0; n < 16; n++) particle('blood', p.x, p.y, p.z, dx * R(1, 6) + R(-2, 2), R(1, 4.5), dz * R(1, 6) + R(-2, 2), dark ? ICHOR : RED);
  for (let n = 0; n < 5; n++) SM.emit(p.x, p.y, p.z, dx * R(.5, 2.5) + R(-.7, .7), R(0, 1), dz * R(.5, 2.5) + R(-.7, .7), R(.4, .7), .25, R(.8, 1.4), dark ? [.22, .2, .04] : [.45, 0, 0], dark ? [.1, .09, .02] : [.22, 0, 0], .75, 3);
  fleshSfx(dv(p.x, p.z), pv(p.x)); fleshSfx(dv(p.x, p.z) + 4, pv(p.x));
  if (i === 1 || i === 2) { if (c.gun && !c.dead) c.gun.visible = false; }
}
// já estava sem o membro quando apareceu para você (ou o evento se perdeu): só esconde e põe o toco
export function setGone(c, bits) {
  if (!bits || bits === (c.gone || 0)) return;
  for (let i = 0; i < 5; i++) if (bits & (1 << i) && !((c.gone || 0) & (1 << i))) { const [grp, par, pos, r] = part(c.A, i, false); grp.visible = false; if (i === 0) c.A.helmet = null; stump(par, pos, r, c.kind === 1 && c.col === 2, i === 0); }
  c.gone = bits;
}
const v = new THREE.Vector3(), dq = new THREE.Quaternion(), e = new THREE.Euler(), UP = new THREE.Vector3(0, 1, 0), ax = new THREE.Vector3();
export function updateGore(dt) {
  for (let i = spurts.length - 1; i >= 0; i--) {
    const s = spurts[i]; s.t -= dt; s.acc += dt; if (s.t <= 0 || !s.c.g.parent) { spurts.splice(i, 1); continue; }
    if (s.acc < .035 || s.c.g.visible === false) continue; s.acc = 0;
    const beat = Math.max(0, Math.sin(s.t * 9)) * Math.min(1, s.t / 2.2); if (beat < .15) continue;   // esguicha no ritmo do coração, cada vez mais fraco
    s.g.getWorldPosition(v); ax.set(0, s.up ? 1 : -1, 0).transformDirection(s.g.matrixWorld);
    for (let n = 0; n < 2; n++) particle('blood', v.x, v.y, v.z, ax.x * 3 * beat + R(-.6, .6), ax.y * 3.4 * beat + R(.2, 1.2), ax.z * 3 * beat + R(-.6, .6), s.dark ? ICHOR : RED);
  }
  for (let i = limbs.length - 1; i >= 0; i--) {
    const p = limbs[i], m = p.m; p.t -= dt; if (p.t <= 0 || !m.parent || limbs.length - i > 40) { m.removeFromParent(); limbs.splice(i, 1); continue; }
    if (p.t < .6) m.scale.setScalar(p.t / .6);
    if (p.rest) continue;
    const y0 = m.position.y; p.vy -= 18 * dt; m.position.x += p.vx * dt; m.position.y += p.vy * dt; m.position.z += p.vz * dt; waterFall(p, m.position, y0, p.head ? .18 : .22);
    dq.setFromEuler(e.set(p.spin.x * dt, p.spin.y * dt, p.spin.z * dt)); m.quaternion.premultiply(dq);
    if ((p.drip += dt) > .05) { p.drip = 0; particle('blood', m.position.x, m.position.y, m.position.z, p.vx * .3 + R(-.4, .4), R(0, 1), p.vz * .3 + R(-.4, .4), p.dark ? ICHOR : RED); }
    if (m.position.y < p.fl + p.r) {
      m.position.y = p.fl + p.r; const hard = -p.vy; p.vy = hard * .28; p.vx *= .55; p.vz *= .55; p.spin.multiplyScalar(.45);
      if (hard > 2) { S.FY = p.fl; decal(m.position.x, m.position.z, R(.3, .55), false, p.dark ? ichorMats : bloodMats); S.FY = 0; }
      if (hard < 1.6) {   // assentou: deita o osso no chão e forma uma poça pequena
        p.rest = 1; if (!p.head) { ax.set(0, 1, 0).applyQuaternion(m.quaternion); v.set(ax.x, 0, ax.z); if (v.lengthSq() < 1e-4) v.set(1, 0, 0); m.quaternion.premultiply(dq.setFromUnitVectors(ax, v.normalize())); }
        S.FY = p.fl; decal(m.position.x, m.position.z, R(.5, .8), true, p.dark ? ichorMats : bloodMats); S.FY = 0;
      }
    }
  }
}

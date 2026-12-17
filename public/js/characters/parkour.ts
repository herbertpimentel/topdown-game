// Corpo em travessia: subir (perna, mãos ou pendurado), saltar, cair, pousar, cabo, escada vertical, viga e nado. As regras e a posição vêm de
// shared/movement.js e traverse.js; aqui só a pose. Mãos e pés vão por IK até pontos de verdade (a beirada, o cabo, o topo),
// então ficam no lugar enquanto o corpo passa por eles.
// Espaço do personagem: pés em y 0, olha para +z, braço direito em +x. i: 0 esquerda, 1 direita.
import * as THREE from 'three';
import { DIM, reach, footTo } from './avatar.js';
import { capturePose } from './ragdoll.js';
import { S } from '../core/state.js';
import { HANG_K, ZIP, WATER, LADDER, ladderFrame } from '/shared/core.js';
import { rungSfx } from '../audio/sfx.js';
import { dv, pv } from '../audio/audio.js';
import { mat } from '../render/materials.js';

const PI = Math.PI, TAU = PI * 2, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), mix = (a, b, k) => a + (b - a) * k, smooth = k => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); };
const seg = (k, a, b) => smooth((k - a) / (b - a)), bump = (k, a, b) => k <= a || k >= b ? 0 : Math.sin((k - a) / (b - a) * PI), damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const mC = new THREE.Matrix4(), qI = new THREE.Quaternion(), V = new THREE.Vector3(), W = new THREE.Vector3();
function chest(A) { A.body.updateMatrix(); A.chest.updateMatrix(); mC.multiplyMatrices(A.body.matrix, A.chest.matrix).invert(); qI.setFromRotationMatrix(mC); }
const hand = (A, i, x, y, z, px, py, pz) => { V.set(x, y, z).applyMatrix4(mC); W.set(px, py, pz).applyQuaternion(qI); reach(A.arms[i], V.x, V.y, V.z, W.x, W.y, W.z); };
// tronco: deslocamento e inclinação do corpo inteiro, do peito e da cabeça
function trunk(A, x, y, z, rx, { ry = 0, rz = 0, cx = 0, cy = 0, cz = 0, hx = 0, hy = 0, hz = 0, hip = 0, hipY = 0 } = {}) {
  A.body.position.set(x, y, z); A.body.rotation.set(rx, ry, rz); A.hips.rotation.set(hip, hipY, 0); A.chest.rotation.set(cx, cy, cz); A.head.rotation.set(hx, hy, hz); A.mv = A.runK = 0; A.legYaw = 0;
}
const SOLE = .08;
// altura do corpo para o quadril não entrar no topo depois que a perna passou (w: quanto já passou)
const above = (off, top, w) => mix(off, Math.max(off, top + .34 - DIM.hip), w);

/* ---------- subir ---------- */
// E: borda no espaço do personagem { y: altura do topo, z: distância até a parede }
function legUp(A, k, E, lead) {
  // a perna da frente sobe e pisa em cima; o corpo vai para cima dela, a mão empurra o joelho e a outra perna acompanha
  const o = lead ? 0 : 1, s = lead ? 1 : -1, plant = seg(k, .02, .3), push = seg(k, .3, .75), follow = seg(k, .5, .92), st = 1 - seg(k, .72, 1);
  trunk(A, s * .05 * st * plant, above(-.1 * bump(k, 0, .5) - .16 * bump(k, .25, .95), E.y, seg(k, .3, .5) * st), .1 * plant * st, .16 * bump(k, .05, .95), { cx: .42 * bump(k, 0, .95), cy: -s * .22 * bump(k, .1, .9), hx: -.28 * bump(k, 0, .95), hip: .1 * st });
  const top = E.y + SOLE, z1 = Math.max(E.z + .16, .04);
  footTo(A, lead, s * .11, mix(SOLE, top, seg(k, .04, .3)) + .1 * bump(k, .04, .36), mix(.02, z1, plant) * st + .05 * (1 - st), -.35 * bump(k, 0, .28) + .12 * push * st, s * .1);
  // o pé de trás fica onde estava até a perna da frente esticar; depois passa raspando a borda
  const gz = mix(-.12, E.z - .1, seg(k, .1, .45)), low = E.ground + SOLE; footTo(A, o, -s * .11, mix(low + .08 * seg(k, .25, .5), top, follow) + .16 * bump(k, .5, .95), mix(gz - .12 * push, .02, follow), mix(.7 * seg(k, .2, .5), 0, follow), -s * .1);
  chest(A); const kn = seg(k, .12, .35) * (1 - seg(k, .6, .85));
  const by = A.body.position.y, high = smooth((E.y - .55) / .3 + seg(k, .3, .6)) * smooth((E.y - .12) / .2) * seg(k, .04, .2) * (1 - seg(k, .5, .68)), sw = bump(k, .4, 1);
  // a mão do lado da perna aperta o joelho; a outra se apoia em cima, se for alto, e depois balança para a frente
  hand(A, lead, s * mix(.27, .16, kn), by + mix(.8, clamp(E.y + .42, .78, .98), kn), mix(.08, Math.max(.22, z1 + .02), kn) - .12 * sw * (1 - kn), s, -.5, -.8);
  hand(A, o, -s * mix(.28, .24, high), mix(by + .82 + .1 * sw, E.y + .04, high), mix(.1 + .2 * sw, E.z + .14, high), -s, -.4, -.8);
}
function handsUp(A, k, E, lead) {
  // palmas em cima, um salto curto, braços esticam, o joelho entra pela lateral e o corpo levanta
  const s = lead ? 1 : -1, o = lead ? 0 : 1, load = bump(k, 0, .22), press = seg(k, .2, .5), knee = seg(k, .42, .62), rise = seg(k, .62, .95), on = 1 - seg(k, .74, .92), top = E.y, zt = E.z + .13;
  trunk(A, -s * .05 * knee * on, above(-.22 * load - .34 * knee * (1 - rise) + .02 * press * on, E.y, knee * on), -.06 * press * on + .03 * rise, (.3 * press + .25 * knee) * (1 - rise), { cx: .2 * load + .5 * knee * (1 - rise) + .12 * press, cz: -s * .1 * knee * on, hx: -.35 * on + .1 * rise, hip: .2 * press * (1 - rise) });
  const wall = E.z - .09, f0 = mix(SOLE, Math.min(top - .5, .25), press), z1 = Math.max(.06, E.z + .22) * on;
  footTo(A, lead, s * mix(.11, .2, knee * on), mix(f0, top + SOLE, knee) + .1 * bump(k, .42, .64), mix(mix(0, wall, press), z1, knee), mix(.5 * press, .1 * on, knee), s * .4 * knee * on);
  footTo(A, o, -s * .1, mix(mix(SOLE, top - 1.05 + .1 * Math.sin(k * 30) * press, press), top + SOLE, seg(k, .64, .92)) + .14 * bump(k, .64, .95), mix(mix(0, wall - .08, press), .0, seg(k, .64, .92)), .7 * press * (1 - rise), 0);
  chest(A); for (const i of [0, 1]) { const x = i ? 1 : -1, free = i === lead ? seg(k, .7, .86) : seg(k, .78, .95), up = seg(k, .0, .16); hand(A, i, x * mix(.24, .27, free), mix(mix(.85, top + .03, up), .78, free), mix(mix(.1, zt, up), .08, free), x * 1, mix(-.5, .25, press * on), -.7); }
}
function hangUp(A, k, E, lead, air) {
  // agacha e arma os braços, pula esticado, o corpo balança e os pés batem na parede; puxa, passa o cotovelo, apoia e joga a perna
  const K = HANG_K, s = lead ? 1 : -1, o = lead ? 0 : 1, crouch = air ? 0 : bump(k, 0, K.jump * .62), fly = air ? 1 : seg(k, K.crouch * .8, K.jump * .85), hold = seg(k, K.jump - .04, K.jump + .04), pull = seg(k, K.hang, K.pull), over = seg(k, K.pull - .05, .88), up = seg(k, .84, 1), on = 1 - seg(k, .88, .97), swing = hold * (1 - pull) * Math.sin((k - K.jump) * 26) * Math.exp(-(k - K.jump) * 7);
  const top = E.y, zt = E.z + .07;
  trunk(A, 0, above(-.34 * crouch + .05 * fly * (1 - pull) - .36 * over * (1 - up), top, over * on), (-.1 * fly + .02 * pull) * on - .05 * crouch, .22 * crouch - .06 * fly * (1 - pull) + .16 * swing + (.34 * pull + .3 * over) * (1 - up), { cx: .35 * crouch + .12 * pull * (1 - up) + .45 * over * (1 - up), cy: s * .14 * bump(k, K.hang, K.pull), cz: s * .07 * bump(k, K.hang, .9), hx: (-.55 * fly * (1 - pull) - .3 * pull) * (1 - up) - .15 * crouch, hip: .1 * over * (1 - up) - .25 * swing });
  // pés: no salto ficam para trás; pendurado, as pontas procuram apoio; puxando, sobem a parede um de cada vez
  const wall = E.z - .1, step = u => { const q = clamp(u, 0, 1); return q; };
  for (const i of [lead, o]) {
    const x = i ? 1 : -1, first = i === lead, w = seg(k, K.jump + (first ? 0 : .04), K.hang + .02), climb = step((k - K.hang - (first ? 0 : .13)) / .16), air0 = bump(k, K.crouch, K.jump + .06);
    const yw = .24 + (first ? .1 : 0) + .3 * smooth(climb) + Math.abs(swing) * .2, gone = first ? seg(k, K.pull - .05, .87) : seg(k, .84, .98);
    const y = mix(mix(SOLE + (first ? .14 : .05) * air0, Math.min(yw, top - .3), w), top + SOLE, gone) + (first ? .12 : .1) * (first ? bump(k, K.pull - .05, .9) : bump(k, .84, 1)), z = mix(mix(-(first ? .1 : .24) * air0, wall, w), first ? Math.max(.04, E.z + .25) * on + .03 : 0, gone);
    footTo(A, i, x * mix(.1, first ? .22 : .1, gone * on), y, z, mix(mix(.75 * air0, -.5, w), .1 * on, gone), x * .25 * gone * on);
  }
  chest(A);
  for (const i of [0, 1]) {
    const x = i ? 1 : -1, arm = air ? 1 : seg(k, K.crouch * .7, K.jump * .8), off = i === lead ? seg(k, .86, .96) : seg(k, .9, 1), back = crouch * .5;
    hand(A, i, x * mix(.2, .27, off), mix(mix(mix(.75, .62, back), top + .02, arm), .78, off), mix(mix(.12 - .5 * back, zt, arm), .08, off), x * mix(.35, 1, pull), mix(-.2, .5, over * on), mix(-.6, -1, pull));
  }
}

/* ---------- no ar ---------- */
// vy: velocidade vertical; sp: horizontal, f e r: direção dela no espaço do corpo; drop: quanto já caiu; t: tempo no ar
function airPose(A, c, j, dt) {
  const { vy, fwd, side, sp, drop, t, jump } = j, run = jump ? smooth((sp - 2) / 3.5) : 0, up = clamp(vy / 5.5, -1, 1), off = 1 - smooth(t / .13), apex = 1 - Math.min(1, Math.abs(up) * 1.15), down = smooth(-up * 1.5), lead = c.jLead ?? 1, s = lead ? 1 : -1, o = lead ? 0 : 1, long = smooth((drop - 1.7) / 1.5), n = performance.now();
  const dirz = Math.abs(fwd) > .2 || sp < 1 ? Math.sign(fwd) || 1 : 1, lean = (.2 * run * up + .1 * run) * dirz;
  // corrida: passada aberta no alto (joelho da frente sobe, perna de trás estica) e as duas vêm para a frente para pousar
  trunk(A, 0, -.05 * off + .02 * apex, 0, lean - .12 * down * run + .22 * long * Math.sin(n / 160) * .4, { rz: -side * .03, cx: .12 * run + .14 * off + .22 * down - .25 * long, cy: s * .22 * run * (1 - down), hx: -.1 * run + .3 * down * (1 - long), hip: .1 * run, hipY: -s * .12 * run * (1 - down) });
  const kick = Math.sin(n / 95) * .22 * long, zl = mix(mix(.1, .52, run), mix(.12, .34, run), down), zb = mix(mix(-.08, -.5, run), mix(-.02, .12, run), down);
  footTo(A, lead, s * .11, mix(mix(.2, .36, run) * (1 - off), .1, down) + .06 + .1 * long, (zl * (1 - off * .5) + kick) * dirz, mix(-.1 - .3 * run, -.1, down), 0); footTo(A, o, -s * .12, mix(mix(.12, .24, run) * (1 - .5 * off), .03, down) + .06 + .16 * long, (zb - kick) * dirz, mix(.9, .1, down) * mix(.5, 1, run), 0);
  if (j.gun && long < .05) return; chest(A);
  // braços: impulso para cima, abertos no alto; em queda longa, remando no vazio
  for (const i of j.gun ? [0] : [0, 1]) {   // com a arma na mão, só o outro braço se solta
    const x = i ? 1 : -1, opp = i === lead ? -1 : 1, wh = n / 90 + i * 2.2, a = [x * mix(.3, .36, run), mix(1.0, 1.28, off) + .12 * run * opp * (1 - down), mix(.22, .42 * opp, run) * (1 - down) + .18 * down], b = [x * (.42 + .1 * Math.cos(wh)), 1.45 + .2 * Math.sin(wh), .12 + .2 * Math.cos(wh)], L = j.gun ? 1 : long, spread = down * (1 - L), arm = A.arms[i], q = arm.sh.quaternion.clone(), e = arm.el.rotation.x;
    hand(A, i, mix(a[0] + x * .12 * spread, b[0], L), mix(a[1] + .08 * spread, b[1], L), mix(a[2], b[2], L), x, -.5, -.6); if (j.gun) { arm.sh.quaternion.slerp(q, 1 - long); arm.el.rotation.x = mix(e, arm.el.rotation.x, long); }
  }
}
// pouso: joelhos absorvem, mão no chão se foi de alto. Soma por cima da pose normal
function landing(A, c, dt) {
  const L = c.landP; if (!L) return; L.t += dt; const k = L.t / L.T; if (k >= 1) { c.landP = null; return; }
  const e = (k < .22 ? smooth(k / .22) : 1 - smooth((k - .22) / .78)) * L.a; if (!A.feet) return;
  A.body.position.y -= .46 * e; A.body.position.z -= .05 * e; A.body.rotation.x += .16 * e; A.chest.rotation.x += .55 * e; A.head.rotation.x -= .32 * e;
  for (let i = 0; i < 2; i++) { const f = A.feet[i]; footTo(A, i, f.x * (1 + .4 * e), f.y, f.z + (i ? -.12 : .1) * e, f.a * (1 - e) + (i ? .5 * e : 0), f.yaw); }
  if (L.a > .62 && !(c.gun && c.gun.visible)) { chest(A); const w = smooth((e - .35) / .4); if (w > 0) { const a = A.arms[1], q = a.sh.quaternion.clone(), x = a.el.rotation.x; hand(A, 1, .24, .06 + (1 - w) * .3, .34, 1, -.2, -.7); a.sh.quaternion.slerp(q, 1 - w); a.el.rotation.x = mix(x, a.el.rotation.x, w); } }
}

/* ---------- cabo ---------- */
const metal = mat('#c9962e'), dark = mat('#2c2f33');
function handle(A, on, y, z) {   // roldana com barra, presa nas mãos
  let g = A.zipBar; if (!g) { if (!on) return; g = A.zipBar = new THREE.Group(); const b = new THREE.Mesh(new THREE.CylinderGeometry(.018, .018, .36, 8).rotateZ(PI / 2), dark), w = new THREE.Mesh(new THREE.CylinderGeometry(.055, .055, .05, 14).rotateZ(PI / 2), metal), s = new THREE.Mesh(new THREE.BoxGeometry(.03, .16, .06), metal); b.position.y = -.1; w.position.y = .055; s.position.set(.04, -.02, 0); g.add(b, w, s); A.root.add(g); }
  g.visible = on; g.position.set(0, y, z);
}
// pendurado, os ombros sobem e os braços esticam um pouco: com esta cabeça grande, é o que deixa o cabo passar por cima do chapéu
const LONG = 1.17;
export function stretch(A, on) { for (const a of A.arms) { a.sh.position.y = DIM.sh[1] + (on ? .11 : 0); a.sh.scale.setScalar(on ? LONG : 1); } }
function grip(A, i, x, y, z, px, py, pz) { V.set(x, y, z).applyMatrix4(mC); W.set(px, py, pz).applyQuaternion(qI); const p = A.arms[i].sh.position; reach(A.arms[i], p.x + (V.x - p.x) / LONG, p.y + (V.y - p.y) / LONG, p.z + (V.z - p.z) / LONG, W.x, W.y, W.z); }
function zipPose(A, c, dt) {
  stretch(A, 1);
  const sp = Math.hypot(c.vx || 0, c.vz || 0), glide = c.zgK = damp(c.zgK || 0, sp > 2 ? 1 : 0, 6, dt), n = performance.now(); if (sp < 2) c.zph = (c.zph || 0) + sp * dt / .62 * TAU; const ph = c.zph || 0, go = (1 - glide) * smooth(sp / .4), y = ZIP.hang + (c.zipDy || 0);
  // o corpo fica para trás com a aceleração e volta quando a velocidade firma
  c.zv = damp(c.zv || 0, sp, 2.5, dt); const lag = clamp((sp - c.zv) * .16, -.3, .4) + .12 * glide + .03 * Math.sin(n / 420), sway = Math.sin(n / 560) * .03 + Math.sin(ph) * .09 * go;
  // giro em volta das mãos: o quadril vai para a frente ou para trás, elas não saem do cabo
  trunk(A, -Math.sin(sway) * y * .9, (1 - Math.cos(lag)) * y, -Math.sin(-lag) * y * -1 * .95, 0, { cx: .05, cy: Math.sin(ph) * .22 * go, hx: .22 - .12 * glide, hip: 0 }); A.body.rotation.set(-lag, 0, -sway); A.body.position.set(-Math.sin(sway) * y * .9, y * (1 - Math.cos(lag)) * .9, Math.sin(lag) * y * .95);
  // pernas: no embalo, joelhos juntos e para a frente; na mão, pedalam de leve
  const B = A.body.position, cs = Math.cos(lag), sn = Math.sin(lag), foot = (i, x, yy, z, a) => footTo(A, i, x + B.x, B.y + yy * cs + z * sn, B.z + z * cs - yy * sn, a, 0);
  for (const i of [0, 1]) { const x = i ? 1 : -1, w = Math.sin(ph + (i ? 0 : PI)) * go; foot(i, x * .085, mix(.13 + .06 * w, .3 + (i ? .05 : 0), glide), mix(.02 + .16 * w, .34 - (i ? .1 : 0), glide), mix(.75, .35, glide)); }
  chest(A);
  for (const i of [0, 1]) { const x = i ? 1 : -1, u = ((ph / TAU + i * .5) % 1 + 1) % 1, sw = u > .62 ? (u - .62) / .38 : 0, z = go * (u < .62 ? mix(.2, -.2, u / .62) : mix(-.2, .2, smooth(sw))); grip(A, i, x * mix(.05, .12, glide), y + .01 - .1 * glide - .16 * Math.sin(sw * PI) * go, z + mix(i ? .09 : -.07, .0, glide) * (1 - go), x, -.3, -.5); }
  handle(A, glide > .4, y, 0);
}

/* ---------- nado ---------- */
// dep: quanto os pés estão abaixo da superfície
function swimPose(A, c, dt, gy) {
  const sp = Math.hypot(c.vx || 0, c.vz || 0), lie = c.swK = damp(c.swK || 0, smooth((sp - .5) / 1.1), 4.5, dt), fast = c.swF = damp(c.swF || 0, smooth((sp - 2.3) / .7), 4, dt), n = performance.now(), L = WATER.level - gy;
  c.sph = (c.sph || 0) + dt * mix(3.2, mix(4.4, 6.6, fast), lie); const ph = c.sph, cyc = ((ph / TAU) % 1 + 1) % 1;
  const roll = Math.sin(ph) * .42 * fast * lie, pitch = mix(.12, mix(1.22, 1.42, fast), lie), bob = Math.sin(n / 480) * .025 * (1 - lie) + Math.sin(ph + .6) * .03 * lie;
  // deitado, o corpo gira em volta do peito para a cabeça continuar à tona e os pés subirem
  const hc = 1.12, yb = L - mix(.02, .13, lie) + bob; trunk(A, 0, yb - hc * Math.cos(pitch), -hc * Math.sin(pitch) + .1 * lie, pitch, { ry: 0, cx: mix(.02, -.16, lie), cy: roll, cz: Math.sin(ph) * .05 * lie, hx: mix(-.06, mix(-.72, -.4, fast), lie), hy: -roll * .9 + (fast > .5 ? .5 * fast * smooth((Math.sin(ph) - .55) * 4) : 0), hipY: -roll * .5 });
  // pernas: parado, pedala; peito, recolhe e chuta; crawl, batida curta
  const M = A.body.matrix; A.body.updateMatrix(); const foot = (i, x, y, z, a) => { V.set(x, y, z).applyMatrix4(M); footTo(A, i, V.x, V.y, V.z, pitch + a, 0); };
  const tuck = cyc < .45 ? smooth(cyc / .45) : 1 - smooth((cyc - .45) / .2), open = bump(cyc, .42, .75);
  for (const i of [0, 1]) {
    const x = i ? 1 : -1, t = ph * .8 + i * PI, tread = [x * .16, .16 + .07 * Math.cos(t), .12 + .17 * Math.sin(t), .4], frog = [x * (.1 + .12 * tuck + .22 * open), .1 + .36 * tuck, -.04 - .1 * tuck, .9 - 1.2 * open], flut = [x * .09, .08, -.06 + .13 * Math.sin(ph * 3 + i * PI), 1.1], F = tread.map((v, q) => mix(v, mix(frog[q], flut[q], fast), lie)); foot(i, F[0], F[1], F[2], F[3]);
  }
  chest(A); const at = (i, p, pole) => { V.set(p[0], p[1], p[2]).applyMatrix4(M); const a = V.x, b = V.y, d = V.z; W.set(...pole).transformDirection(M); hand(A, i, a, b, d, W.x, W.y, W.z); };
  // braços (no eixo do corpo: y é para a frente de quem está deitado, z é para o fundo)
  const out = cyc < .3 ? 1 - smooth(cyc / .3) : smooth((cyc - .62) / .3), sweep = bump(cyc, 0, .5);
  for (const i of [0, 1]) {
    const x = i ? 1 : -1, u = ((cyc + i * .5) % 1 + 1) % 1, pullK = u / .56, rec = (u - .56) / .44, scull = Math.sin(n / 260 + i * .4);
    const tread = [x * (.46 + .07 * scull), 1.04, .24 + .05 * Math.cos(n / 260)], frog = [x * (.1 + .4 * sweep), mix(1.1, 1.72, out) - .05 * sweep, .12 + .14 * sweep], crawl = u < .56 ? [x * .17, mix(1.74, .76, smooth(pullK)), .34 * Math.sin(pullK * PI) + .03] : [x * (.22 + .2 * Math.sin(rec * PI)), mix(.76, 1.74, smooth(rec)), -.28 * Math.sin(rec * PI)];
    at(i, tread.map((v, q) => mix(v, mix(frog[q], crawl[q], fast), lie)), [x, mix(-.4, u > .56 ? -.1 : -.3, fast), u > .56 && fast > .5 ? -.9 : -.3]);
  }
}

// não sabe nadar: corpo em pé, a cabeça some e volta, os braços batem na água e as pernas pedalam sem ritmo
function strugglePose(A, c, dt, gy) {
  const n = performance.now() / 1000 + c.id * 1.7, L = WATER.level - gy, dip = .5 + .5 * Math.sin(n * 2.3 + .6 * Math.sin(n * 1.1)), sway = Math.sin(n * 3.1) * .1;
  trunk(A, sway * .3, L - .04 - .3 * dip * dip, 0, .1 + .12 * Math.sin(n * 2.7), { rz: sway, cx: -.12, cy: Math.sin(n * 4.1) * .18, hx: -.5 + .25 * dip, hy: Math.sin(n * 1.9) * .4 });
  const y = A.body.position.y; for (const i of [0, 1]) { const x = i ? 1 : -1, t = n * 7.5 + i * PI; footTo(A, i, x * .14, y + .14 + .13 * Math.cos(t), .1 + .24 * Math.sin(t), .5); }
  chest(A); for (const i of [0, 1]) { const x = i ? 1 : -1, t = n * 8.5 + i * 2.4, u = Math.sin(t); hand(A, i, x * (.42 + .1 * Math.cos(t * .7)), y + 1.42 + .34 * u, .22 + .16 * Math.cos(t), x, .1, -.4); }
}
// afundou: em pé no fundo (ou descendo), braços soltos flutuando e passos lentos
function sinkPose(A, c, dt, gy) {
  const n = performance.now() / 1000 + c.id, sp = Math.hypot(c.vx || 0, c.vz || 0), go = smooth(sp / .5), fall = c.snK = damp(c.snK ?? 1, smooth((gy - (c.floorY ?? gy)) / .35), 5, dt); c.snP = (c.snP || 0) + dt * (1 + 3.2 * go); const ph = c.snP;
  trunk(A, 0, .02 * Math.sin(n * 1.3), 0, mix(.1 + .16 * go, -.12, fall), { rz: .04 * Math.sin(n * .9), cx: .1, cy: Math.sin(ph) * .12 * go, hx: mix(-.1, -.4, fall) });
  for (const i of [0, 1]) { const x = i ? 1 : -1, u = ph + i * PI, lift = Math.max(0, Math.cos(u)) * .2 * go; footTo(A, i, x * mix(.12, .17, fall), SOLE + lift + fall * (.1 + .06 * Math.sin(n * 2 + i * 2)), Math.sin(u) * .24 * go * (1 - fall) - .08 * fall, .3 * lift + .4 * fall); }
  chest(A); for (const i of [0, 1]) { const x = i ? 1 : -1, w = Math.sin(n * 1.4 + i * 1.9); hand(A, i, x * mix(.48, .56, fall), mix(1.12, 1.62, fall) + .07 * w, .22 + .06 * Math.cos(n * 1.1 + i), x, -.2, -.5); }
}

/* ---------- escada vertical ---------- */
// mãos e pés param em degraus de verdade (um sim, um não) e trocam em diagonal; a fase é a altura do corpo, então parado fica parado
const STEP2 = LADDER.rung * 2;
export function nearLadder(c) { let best = null, bd = 1.5; for (const o of S.obsList) if (o.t === 'ladder') { const d = Math.hypot(o.x - c.x, o.z - c.z); if (d < bd && c.y < o.h + .3 && c.y > (o.y0 || 0) - 2) { bd = d; best = o; } } return best; }
// top: altura do alto em relação aos pés; in: 0..1, vindo de cima (as mãos pegam primeiro)
function ladderPose(A, c, dt, gy, into = 1) {
  const o = c.ladO = nearLadder(c) || c.ladO, base = o ? o.y0 || 0 : 0, F = o && ladderFrame(o), z = F ? clamp(Math.hypot(F.x - o.x, F.z - o.z), .3, .45) - .05 : .33, h = gy - base, top = (o ? o.h : 99) - gy, ph = h / STEP2, vy = dt > 0 ? (gy - (c.ladY ?? gy)) / dt : 0; c.ladY = gy; const v = c.ladV = damp(c.ladV || 0, clamp(vy, -5, 3), 10, dt), slide = smooth((-v - 2.6) / 1.2);
  const sw = Math.sin(ph * TAU); trunk(A, sw * .035, .02, -.06, .1, { ry: 0, rz: -sw * .03, cx: .02, cy: -sw * .1, hx: v < -.3 ? .25 : -.22, hy: v < -.3 ? .3 : 0 });
  // i: membro, y0: altura de apoio em relação aos pés, off: meio ciclo de diferença
  const rung = (off, y0) => { const q = ph + off, n = Math.floor(q), u = q - n, m = smooth((u - .55) / .45); return [(n - off + m) * STEP2 + y0 - h, Math.sin(clamp((u - .55) / .45, 0, 1) * PI)]; };
  for (const i of [0, 1]) { const x = i ? 1 : -1, [y, l] = rung(i ? .5 : 0, LADDER.rung); footTo(A, i, x * mix(.1, .25, slide), mix(y + SOLE, .16, slide), mix(z - .1 - l * .09, z - .04, slide), mix(.12 + .35 * l, .5, slide), x * mix(.05, .5, slide)); }
  chest(A);
  for (const i of [0, 1]) { const x = i ? 1 : -1, [y, l] = rung(i ? 0 : .5, LADDER.rung * 5); hand(A, i, x * mix(.14, .27, slide), mix(Math.min(y, top + .75), 1.5, slide) - (1 - into) * .5, mix(z - l * .1, z, slide), x * .8, -.7, -.5); }
  if (slide < .3) { const n = Math.floor(ph * 2); if (c.ladN !== undefined && n !== c.ladN && c.g.visible) rungSfx(Math.min(1, .5 + Math.abs(v) * .2), dv(c.x, c.z), pv(c.x)); c.ladN = n; } else c.ladN = undefined;
}

/* ---------- viga ---------- */
// por cima da andada normal: pés em linha, braços abertos e o tronco corrigindo o tempo todo. air: atirando, só as pernas
function beamPose(A, c, w, dt, armed) {
  const F = A.feet; if (!F) return; const n = performance.now(), sp = Math.hypot(c.vx || 0, c.vz || 0), slow = 1 - smooth(sp / 1.6), k = c.bmW = damp(c.bmW || 0, Math.sin(n / 730) * Math.sin(n / 410 + 1) + .35 * Math.sin(n / 190), 8, dt), tip = k * .13 * (.55 + .45 * slow) * w, ax = c.vx || 0, az = c.vz || 0;
  if (sp > .4) { const s = Math.sin(c.ang), co = Math.cos(c.ang); c.bmx = (ax * co - az * s) / sp; c.bmz = (ax * s + az * co) / sp; } const dx = c.bmx ?? 0, dz = c.bmz ?? 1;   // direção da viga no espaço do corpo
  A.body.rotation.z += tip; A.body.position.x -= tip * .35; A.body.position.y -= (.05 + .05 * Math.abs(k)) * w; A.chest.rotation.x += .07 * w; A.chest.rotation.z -= tip * 1.7; A.head.rotation.x += .2 * w; A.head.rotation.z += tip * .7;
  for (let i = 0; i < 2; i++) {   // tira o afastamento lateral: cada pé pousa na frente do outro, e o que está no ar contorna o de apoio
    const f = F[i], along = f.x * dx + f.z * dz, side = f.x * dz - f.z * dx, lift = Math.max(0, f.y - SOLE), st = (i ? .13 : -.13) * slow, a = along + st, b = side * .12 + (i ? 1 : -1) * Math.min(.13, lift * 1.3);
    const yaw = Math.atan2(dx * Math.sign(dz || 1), Math.abs(dz)); footTo(A, i, mix(f.x, a * dx + b * dz, w), f.y + lift * .25 * w, mix(f.z, a * dz - b * dx, w), f.a, mix(f.yaw, yaw + (i ? .1 : -.1), w));
  }
  if (armed) return; chest(A);
  for (const i of [0, 1]) { const x = i ? 1 : -1, a = A.arms[i], q = a.sh.quaternion.clone(), e = a.el.rotation.x; hand(A, i, x * .68, 1.22 - x * k * .24 + .04 * Math.sin(n / 300 + i), .08 + .07 * Math.sin(n / 520 + i * 2), x, -.35, -.5); a.sh.quaternion.slerp(q, 1 - w); a.el.rotation.x = mix(e, a.el.rotation.x, w); }
}
// beira de um lugar alto: quem para ali se inclina para trás e abre um braço. L: lado do vazio no espaço do corpo
function edgePose(A, w, L, armed) {
  const n = performance.now(); A.body.rotation.x -= L.z * .09 * w; A.body.rotation.z += L.x * .09 * w; A.chest.rotation.x += .12 * w * Math.max(0, L.z); A.head.rotation.x += .3 * w * Math.max(0, L.z);
  for (let i = 0; i < 2; i++) { const f = A.feet[i]; footTo(A, i, f.x, f.y, f.z, f.a, f.yaw); } if (armed) return; chest(A);
  for (const i of [0, 1]) { const x = i ? 1 : -1, a = A.arms[i], q = a.sh.quaternion.clone(), e = a.el.rotation.x; hand(A, i, x * .5, 1.02 + .05 * Math.sin(n / 260 + i * 2), .08, x, -.4, -.6); a.sh.quaternion.slerp(q, 1 - w * .85); a.el.rotation.x = mix(e, a.el.rotation.x, w * .85); }
}

/* ---------- qual pose vale ---------- */
// morreu ou caiu ferido no meio da travessia: larga o que segurava
export function endTrav(c) { if (c.trav === 'zip') { stretch(c.A, 0); if (c.A.zipBar) c.A.zipBar.visible = false; } c.trav = ''; c.landP = null; c.balK = c.edgeK = 0; }
// c.vt: subida em andamento { k, ex, ez, y0, y1, kind, air }. Devolve o modo e mistura a passagem de um para o outro
export function travMode(c, gy) {
  const f = c.flags, m = c.vt && f & 64 ? 'vault' : f & 2097152 ? 'zip' : f & 8388608 ? 'ladder' : f & 1048576 ? 'swim' : f & 33554432 && !(f & 512) ? 'sink' : f & (512 | 16384 | 262144 | 128) ? '' : f & 2 || gy - (c.floorY ?? gy) > .42 ? 'air' : '';
  if (m !== (c.trav || '')) {
    const was = c.trav; c.blend = capturePose(c); c.blend.k = m === 'vault' ? 12 : m === 'air' ? 11 : m === 'swim' || m === 'sink' ? 4 : was === 'vault' ? 6 : 7; c.rigDirty = true; c.blend.bare = was === 'vault' || was === 'zip' || was === 'swim' || was === 'sink' || was === 'ladder'; if (m === 'ladder') { c.ladN = c.ladY = undefined; c.ladV = 0; }
    if (m === 'air') { c.airT = 0; c.airTop = gy; c.jLead = Math.sin(c.A.ph) > 0 ? 1 : 0; c.vyS = f & 2 ? 5 : 0; } if (m === 'vault') c.vLead = Math.sin(c.A.ph) > 0 ? 1 : 0; if (m === 'zip') c.zv = 0; if (was === 'zip') { stretch(c.A, 0); if (c.A.zipBar) c.A.zipBar.visible = false; }
    if (was === 'air' && !m) { const h = c.airTop - gy; c.landP = { t: 0, a: clamp(.22 + h * .27, .25, 1), T: clamp(.22 + h * .16, .28, .85) }; }
    c.trav = m;
  }
  return m;
}
// pose inteira (subir, cabo, nado). No ar com a arma na mão quem manda nos braços é a pose normal: ver overlay
export function travPose(c, m, dt, gy) {
  const A = c.A;
  if (m === 'zip') return zipPose(A, c, dt); if (m === 'ladder') return ladderPose(A, c, dt, gy); if (m === 'swim') return (c.flags & 16777216 ? strugglePose : swimPose)(A, c, dt, gy); if (m === 'sink') return sinkPose(A, c, dt, gy);
  const v = c.vt, s = Math.sin(c.ang), co = Math.cos(c.ang), E = { y: v.y1 - gy, z: clamp((v.ex - c.x) * s + (v.ez - c.z) * co, -.6, .95), ground: Math.min(0, v.y0 - gy) };
  if (v.kind === 3) return ladderPose(A, c, dt, gy, smooth(v.k / .5));
  if (v.kind === 0) legUp(A, v.k, E, c.vLead ?? 1); else if (v.kind === 1) handsUp(A, v.k, E, c.vLead ?? 1); else hangUp(A, v.k, E, c.vLead ?? 1, v.air);
}
// por cima da pose normal (andar, mirar): salto e queda, pouso, viga e beira. drop: lado do vazio ou null
export function travOverlay(c, m, dt, gy, armed) {
  const A = c.A, dy = dt > 0 ? (gy - (c.pgy ?? gy)) / dt : 0; c.pgy = gy;
  if (m === 'air') {
    c.vyS = damp(c.vyS || 0, clamp(dy, -20, 7), 22, dt); c.airT = (c.airT || 0) + dt; c.airTop = Math.max(c.airTop ?? gy, gy); const s = Math.sin(c.ang), co = Math.cos(c.ang);
    airPose(A, c, { vy: c.vyS, fwd: c.vx * s + c.vz * co, side: c.vx * co - c.vz * s, sp: Math.hypot(c.vx, c.vz), drop: c.airTop - gy, t: c.airT, jump: c.flags & 2, gun: armed }, dt); return;
  }
  const bal = c.flags & 4194304 ? 1 : 0, w = c.balK = damp(c.balK || 0, bal, bal ? 7 : 10, dt); if (w > .01) beamPose(A, c, w, dt, armed);
  const e = !bal && c.edge && Math.hypot(c.vx, c.vz) < 1.2 && !(c.flags & 32) ? 1 : 0; if (e) c.edgeL = c.edge; c.edgeK = damp(c.edgeK || 0, e, 5, dt); if (c.edgeK > .01 && c.edgeL && A.feet) { const s = Math.sin(c.ang), co = Math.cos(c.ang), L = c.edgeL; edgePose(A, c.edgeK, { x: L.x * co - L.z * s, z: L.x * s + L.z * co }, armed); }
  landing(A, c, dt);
}

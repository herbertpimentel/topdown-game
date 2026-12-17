// Dirigir no cliente: predição do carro do jogador, interpolação dos outros, comandos e o visual do carro andando
// (rodas, inclinação, poeira e motor). A física é a mesma do servidor (shared/vehicle.js).
import { S } from '../core/state.js';
import { angDiff, clamp, placeCar, stepCar, carSpeed, specOf, rammed, ramKeep, shove } from '/shared/core.js';
import { R } from '../core/util.js';
import { SM, C } from '../render/particles.js';
import { keys } from '../input/input.js';
import { engineSound, dv, pv } from '../audio/audio.js';
import { carStartSfx } from '../audio/sfx.js';
import { isDark } from '../render/environment.js';
import { skid, updateSkids } from '../fx/skids.js';
import { rigProp } from './movables.js';
import { poseCar, setLamps, lampOk } from './vehicles.js';

const heavy = o => specOf(o).mass >= 2000;   // furgão e caminhões: motor a diesel
S.drive = null;   // carro que você dirige (prop de S.obsMap), ou null
let yawOff = 0, inp = { th: 0, st: 0, hb: false };

/* ---------- comandos ---------- */
// Teclado: W acelera, S freia e dá ré, A e D viram, Espaço é o freio de mão.
// Analógico (controle e toque): aponte para onde quer ir; para trás, com o carro devagar, ele dá ré.
export function driveInput(mv) {
  const k = (a, b) => keys[a] || keys[b] ? 1 : 0, f = k('KeyW', 'ArrowUp') - k('KeyS', 'ArrowDown'), r = k('KeyD', 'ArrowRight') - k('KeyA', 'ArrowLeft'), hb = !!keys.Space;
  if (f || r || hb) return inp = { th: f, st: r, hb };
  const m = Math.min(1, Math.hypot(mv.x, mv.z)); if (m < .2 || S.ui) return inp = { th: 0, st: 0, hb: false };
  const want = Math.atan2(mv.x, mv.z), d = angDiff(want, S.drive.yaw), back = Math.abs(d) > 2.2 && carSpeed(S.drive) < 3;
  return inp = back ? { th: -m, st: clamp(angDiff(want + Math.PI, S.drive.yaw) * 2, -1, 1), hb: false } : { th: m * (Math.abs(d) > 1.2 ? .55 : 1), st: clamp(-d * 2, -1, 1), hb: false };
}
// O que o carro derruba ou arremessa só muda quando o servidor confirma; até lá a predição passa por cima, e o objeto solto já
// sai voando na tela (kick, em movables.js). Refazendo a entrada em que bateu, a perda de velocidade é a mesma da primeira vez
let round = 0, cur = 0;
const ram = car => (q, v, x, z) => {
  const now = performance.now(); if (q.ghost > now) { if (q.ghostS !== cur || q.ghostR === round) return 1; q.ghostR = round; return q.ghostK; }
  const s = shove(car, q, v, x, z, S.obsList), keep = s ? s.keep : rammed(q, v, car) ? ramKeep(car) : 0; if (!keep) return 0;
  Object.assign(q, { ghost: now + (s ? 350 : 600), ghostS: cur, ghostR: round, ghostK: keep }); if (s) { rigProp(q); q.kick = { ...s, t: 0 }; } return keep;
};
export const predictCar = (o, i, dt) => { cur = i.s; stepCar(o, i, dt, S.obsList, ram(o)); };

// estado do servidor para o meu carro: [id, x, z, yaw, vx, vz, vida, giro, esterço, aceleração]. Refaz as entradas pendentes. true = estou dirigindo
export function syncDrive(d, pred) {
  const o = d && S.obsMap.get(d[0]); if (!o) { S.drive = null; return false; }
  const yaw = S.drive === o ? o.yaw + yawOff : d[3]; if (S.drive !== o) { S.drive = o; S.crouch = false; document.getElementById('bCr').classList.remove('on'); }
  placeCar(o, d[1], d[2], d[3]); o.vx = d[4]; o.vz = d[5]; o.w2 = d[7]; o.sa = d[8]; o.al = d[9]; o.drv = S.myChar;
  round++; for (const p of S.pending) predictCar(o, p, p.dt);
  yawOff = angDiff(yaw, o.yaw); if (Math.abs(yawOff) > .8) yawOff = 0;
  pred.x = o.x; pred.z = o.z; pred.y = 0; pred.vx = o.vx; pred.vz = o.vz; pred.jump = pred.slide = 0; pred.vault = pred.zip = pred.lad = null; pred.swim = pred.wade = false; pred.sprint = false; return true;
}
/* ---------- carros dos outros (e os que rodam sozinhos) ---------- */
export function interpCars(a, b, k) {
  const last = S.snaps[S.snaps.length - 1];
  for (const [id, L] of last.vm) {
    const o = S.obsMap.get(id); if (!o) continue; o.drv = L[4]; if (o === S.drive) continue;
    const B = b.vm.get(id) || L, A = a.vm.get(id) || B, x = A[1] + (B[1] - A[1]) * k, z = A[2] + (B[2] - A[2]) * k, yaw = A[3] + angDiff(B[3], A[3]) * k;
    o.fw = A[5] + (B[5] - A[5]) * k; o.sa = A[6] + (B[6] - A[6]) * k; o.slip = B[7]; o.brk = B[8]; o.skid = B[9]; o.vx = o.fw * Math.sin(yaw); o.vz = o.fw * Math.cos(yaw); if (x !== o.x || z !== o.z || yaw !== o.yaw) placeCar(o, x, z, yaw);
  }
}

// faróis inteiros do carro, no mundo: [{ x, z, left }]
export const beams = o => (o && o.car ? o.car.lamps : []).filter(k => k.lamp.front && lampOk(k)).map(k => { const P = k.lamp.p, R = o.car.root.position, s = Math.sin(o.yaw), c = Math.cos(o.yaw), z = P.z + .15; return { x: R.x + P.x * c + z * s, z: R.z - P.x * s + z * c, left: P.x > 0 }; });

/* ---------- visual ---------- */
// off: correção suave da predição (x, z) do meu carro
export function updateCars(dt, off, view) {
  yawOff *= Math.exp(-dt * 10); let near = null, nd = 40; const last = S.snaps[S.snaps.length - 1]; if (!last) return;
  for (const id of last.vm.keys()) {
    const o = S.obsMap.get(id); if (!o || !o.car || o.yaw === undefined) continue;
    const mine = o === S.drive, f = mine ? carSpeed(o) : o.fw || 0, x = o.x + (mine ? off.x : 0), z = o.z + (mine ? off.z : 0), yaw = o.yaw + (mine ? yawOff : 0), m = o.anim || (o.anim = { f, yaw, steer: 0, roll: 0, pitch: 0, spin: 0, smoke: 0 });
    const w = dt > 0 ? angDiff(yaw, m.yaw) / dt : 0, acc = dt > 0 ? (f - m.f) / dt : 0, e = Math.min(1, dt * 8); m.yaw = yaw; m.f = f;
    m.steer = -(o.sa || 0); m.roll += (clamp((mine ? o.w2 : w) * f * .0045, -.09, .09) - m.roll) * e; m.pitch += (clamp(-(mine ? o.al : acc) * .004, -.06, .06) - m.pitch) * e; m.spin += f * dt;
    poseCar(o, x, z, yaw, m);
    const d = Math.hypot(x - view.x, z - view.z); if (o.drv && d < nd) { nd = d; near = o; }
    if (o.drv && !m.on && d < 40) carStartSfx(heavy(o), dv(x, z), pv(x)); m.on = !!o.drv;   // alguém entrou: dá a partida
    // faróis: acendem com alguém dentro, à noite; a luz de freio vale a qualquer hora
    setLamps(o, !!o.drv && isDark(), !!o.drv && !!o.brk);
    for (const [i, q] of o.car.wheels.entries()) { const P = q.m.position, s = Math.sin(yaw), c = Math.cos(yaw), K = m.tires || (m.tires = []); skid(K[i] || (K[i] = {}), x + P.x * c + P.z * s, z - P.x * s + P.z * c, o.skid === 2 || (o.skid === 1 && P.z < 0), P.z < 0 ? 1 : .75); }
    // pneu cantando: a traseira escorregando (slip da física)
    if (d < 35 && (o.slip > 2.5 || o.skid) && (m.smoke += dt) > .03) { m.smoke = 0; const s = Math.sin(yaw), c = Math.cos(yaw); for (const q of [-.8, .8]) SM.emit(x - s * o.hd * .65 + c * q, .15, z - c * o.hd * .65 - s * q, R(-.4, .4), R(.2, .6), R(-.4, .4), R(.5, .9), .25, R(.9, 1.4), C.dust0, C.dust1, .32, 1.5, -.1); }
  }
  updateSkids(dt);
  for (const q of S.fireMap.values()) { const o = q.o && S.obsMap.get(q.o); if (o && o.yaw !== undefined) { q.x = o.x; q.z = o.z; } }   // o fogo anda com o carro
  engineSound(near ? Math.abs(near.anim.f) : 0, near ? 1 - nd / 40 : 0, near === S.drive && inp.th ? 1 : 0, !!near && heavy(near));
}

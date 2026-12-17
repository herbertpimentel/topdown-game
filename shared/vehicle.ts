// Direção dos carros: como em movement.js, a MESMA função roda no servidor (autoridade) e no cliente (predição).
// O carro é um prop comum até alguém dirigir. Aí ele ganha yaw (giro livre), hw e hd (meias medidas no próprio eixo) e
// vx, vz (velocidade no mundo); w2 (giro, rad/s), sa (esterço, rad), al (aceleração
// sentida, que transfere carga) e slip (traseira escorregando, m/s); w e d passam a ser a caixa alinhada que o contém (ver toLocal em math.js).
import { PI, clamp, boxDist, inBox } from './math.js';
import { PROPS, propType } from './props.js';
import { sameAssembly } from './attachments.js';
import { STEP, BODY, blocksAt, los } from './physics.js';
import { canPush, massOf, blocker } from './carry.js';

// Modelo de dois eixos ("bicicleta"), com forças por unidade de massa (m/s²): cada eixo tem a sua carga e a sua aderência.
export const DRIVE = {
  max: 15, rev: 6,                                     // velocidades (m/s); max é onde a potência empata com o ar e o atrito
  pull: 11, power: 72, back: 7, brake: 15,             // arrancada, potência (força = potência / velocidade), ré e freio
  air: .0185, roll: .6, engine: 2.2,                   // resistência do ar (x v²), dos pneus e freio motor
  axle: 1.25, inertia: 1.45,                           // distância do centro a cada eixo (m) e inércia de giro / massa (m²)
  grip: 20, front: 1, rear: 1.25, slide: .62,          // aderência total, a de cada eixo (traseira maior = estável) e a da roda travada
  stiff: 8, shape: 1.4,                                // curva do pneu: força máxima com ~15° de deriva, depois cai
  load: .02,                                           // carga que passa de um eixo para o outro a cada m/s² de aceleração
  lock: .6, steer: 3.2, center: 5.5,                   // esterço máximo (rad), velocidade do volante e da volta ao centro (rad/s)
  bounce: .2, scrape: .25,                             // na batida: quanto devolve e quanto o atrito raspa
  cover: .55, shield: .55, soft: .35,                  // dentro do carro: chance de a lataria segurar a bala, quanto passa da que entra e quanto passa do resto (explosão, mordida, fogo, batida)
  runOver: 3.5, crash: 6,                              // velocidade mínima para atropelar e para a batida amassar
  mass: 1000, seat: 0, hp: 320, n: 'carro'             // peso (kg), banco do motorista à frente do centro (m), vida e nome na tela
};
// o que cada modelo tem de diferente (o resto é de DRIVE). O nome é o do modelo em assets-src/veiculos e o do prefab.
// Velocidade máxima v: air = (power / v - roll) / v²
const spec = o => ({ ...DRIVE, ...o });
export const VEHICLES = {
  fusca: spec({ n: 'fusca', mass: 800, hp: 280, power: 46, pull: 8.5, air: .0197, max: 12.5, rear: 1.18, seat: .1 }),
  kombi: spec({ n: 'kombi', mass: 1250, hp: 340, power: 45, pull: 7.5, air: .025, max: 11.5, brake: 12, grip: 17, axle: 1.35, inertia: 1.9, load: .026, steer: 2.8, seat: 1.3 }),
  picape: spec({ n: 'picape', mass: 1200, hp: 360, power: 76, air: .0199, rear: 1.17, axle: 1.42, inertia: 2, seat: .45 }),
  furgao: spec({ n: 'furgão', mass: 2000, hp: 440, power: 62, pull: 8.5, air: .0219, max: 13.5, brake: 12.5, grip: 17, axle: 1.6, inertia: 2.5, load: .024, steer: 2.7, seat: 1.25 }),
  caminhao_bau: spec({ n: 'caminhão', mass: 6000, hp: 900, power: 52, pull: 5.8, rev: 4.5, back: 5, air: .0259, max: 12, brake: 10.5, grip: 14, axle: 2.15, inertia: 4.7, load: .022, steer: 2.1, seat: 2.45 }),
  caminhao_carroceria: spec({ n: 'caminhão', mass: 4500, hp: 820, power: 58, pull: 6.6, rev: 4.5, back: 5, air: .0258, max: 12.5, brake: 11, grip: 14.5, axle: 2.15, inertia: 4.4, load: .022, steer: 2.2, seat: 1.95 })
};
export const specOf = o => VEHICLES[o.model] || DRIVE;

// põe o carro num lugar e num ângulo, e refaz as caixas. Na primeira vez converte o giro de 90° em yaw
export function placeCar(o, x, z, yaw) {
  if (o.hw === undefined) { const odd = (o.rot || 0) & 1; o.hw = (odd ? o.d : o.w) / 2; o.hd = (odd ? o.w : o.d) / 2; o.vx = o.vx || 0; o.vz = o.vz || 0; o.w2 = o.sa = o.al = o.slip = o.brk = o.skid = 0; }
  o.x = x; o.z = z; o.yaw = yaw; const s = Math.abs(Math.sin(yaw)), c = Math.abs(Math.cos(yaw));
  o.w = 2 * (o.hw * c + o.hd * s); o.d = 2 * (o.hw * s + o.hd * c); return o;
}
export const carYaw = o => o.yaw ?? -(o.rot || 0) * PI / 2;
export const carSpeed = o => (o.vx || 0) * Math.sin(o.yaw) + (o.vz || 0) * Math.cos(o.yaw);   // para a frente (+) ou de ré (-)
const softer = o => Math.max(.5, Math.sqrt(DRIVE.mass / specOf(o).mass));   // o pesado derruba mais devagar e sente menos
// prop que o carro o derruba a essa velocidade, e quanto da velocidade sobra
export const rammed = (q, v, o) => q.m !== 'solid' && !q.lock && v >= (propType(q).ram || Infinity) * softer(o);
export const ramKeep = o => 1 - .15 * softer(o);
export const crashK = o => softer(o);
// Pancada num objeto solto (caixote, tambor, banco, caçamba...): ele sai voando na direção em que o ponto de contato ia, com a
// velocidade que o peso deixa. { vx, vy, vz, keep: quanto sobra da velocidade do carro } ou null: é fixo ou está preso contra algo
export function shove(o, q, v, x, z, obs) {
  if (!(v > .02) || !canPush(q) || (q.y0 || 0) > 1) return null;
  const m = massOf(q), M = specOf(o).mass, rx = x - o.x, rz = z - o.z, cx = o.vx + o.w2 * rz, cz = o.vz - o.w2 * rx, L = Math.hypot(cx, cz) || 1, ux = cx / L, uz = cz / L;
  if (jammed(o, q, ux, uz, obs)) return null;
  const sp = Math.max(v, L * .9) * 1.25 * M / (M + m), side = clamp(((q.x - o.x) * uz - (q.z - o.z) * ux) / Math.max(.5, o.hw), -1, 1) * .4, k = sp / Math.hypot(1, side);
  return { vx: (ux + uz * side) * k, vy: v > 2 ? Math.min(6.5, v * .36 * clamp(130 / m, .2, 1.3)) : 0, vz: (uz - ux * side) * k, keep: clamp(1 - 1.25 * m / (M + m) * Math.min(1, v / L), .3, .98) };
}
// não tem para onde ir na direção (ux, uz)
export function jammed(o, q, ux, uz, obs) { const near = obs.filter(k => k !== o && Math.abs(k.x - q.x) < (k.w + q.w) / 2 + .5 && Math.abs(k.z - q.z) < (k.d + q.d) / 2 + .5), y = (q.y0 || 0) + .03; return !!blocker(q, q.x + ux * .15, q.z + uz * .15, y, near) && !blocker(q, q.x, q.z, y, near); }

// inp: { th: acelera (1) ou freia e dá ré (-1), st: volante (1 = direita), hb: freio de mão }
// hit(prop, velocidade contra ele, x e z do contato): devolve 0 se o carro para ali, ou quanto da velocidade sobra se o prop saiu da frente
// push(outro carro, dvx, dvz, dw): o empurrão que ele leva (o servidor aplica)
export function stepCar(o, inp, dt, obs, hit = () => 0, push = () => { }) {
  if (!(dt > 0)) return;
  const v = Math.hypot(o.vx, o.vz), n = Math.max(1, Math.ceil(v * dt / .3), Math.ceil(dt * 90 - 1e-6)), R = Math.hypot(o.hw, o.hd) + v * dt + 1;
  const near = obs.filter(q => q !== o && !sameAssembly(o, q) && blocksCar(q) && Math.abs(q.x - o.x) < q.w / 2 + R && Math.abs(q.z - o.z) < q.d / 2 + R);
  for (let i = 0; i < n; i++) sub(o, inp, dt / n, near, hit, push);
}
// porta aberta não segura, mas escada sim: o carro não sobe degraus nem entra na água
const blocksCar = q => !q.open && !q.dead && !q.held && (q.y0 || 0) < BODY && (q.h > STEP || !!propType(q).walkable) && !propType(q).ghost;
const tire = a => Math.sin(DRIVE.shape * Math.atan(DRIVE.stiff * a));   // cresce, satura e cai um pouco quando o pneu escorrega
// força de um eixo no próprio eixo da roda. along, side: velocidade da roda; drive: força pedida no sentido dela; max: aderência
function axle(along, side, drive, max) {
  const x = clamp(drive, -.85 * max, .85 * max);   // acelerar ou frear gasta parte da aderência; sobra menos para a curva
  return [x, -Math.sqrt(max * max - x * x) * tire(Math.atan2(side, Math.max(Math.abs(along), 2.5)))];
}
function sub(o, inp, dt, near, hit, push) {
  const D = specOf(o), th = clamp(inp.th || 0, -1, 1), st = clamp(inp.st || 0, -1, 1), s = Math.sin(o.yaw), c = Math.cos(o.yaw);
  const f = o.vx * s + o.vz * c, l = o.vx * c - o.vz * s, af = Math.abs(f);   // velocidade para a frente e de lado (+ = esquerda do motorista)
  // volante: leva um tempo para virar e, em velocidade, só vai até onde o pneu aproveita. Derrapando, sobra curso para contra-esterçar
  const lim = Math.min(D.lock, Math.atan(2 * D.axle * D.grip / Math.max(1, f * f)) + .07 + (st * l < 0 ? Math.abs(Math.atan2(l, Math.max(af, 3))) : 0)), want = st * lim, rate = (want * o.sa <= 0 || Math.abs(want) < Math.abs(o.sa) ? D.center : D.steer) * dt;
  o.sa += clamp(want - o.sa, -rate, rate);
  // carga: freando vai para a frente, acelerando vai para trás
  const shift = clamp(o.al * D.load, -.22, .22), maxF = D.grip * D.front * (.5 - shift), maxR = D.grip * D.rear * (.5 + shift);
  // motor (tração traseira) e freio (60% na frente)
  let pull = 0, stop = 0;
  if (Math.abs(th) < .05 || inp.hb) stop = D.engine * Math.min(1, af);
  else if (th * f < -.3) stop = D.brake * Math.abs(th);
  else pull = th > 0 ? th * Math.min(D.pull, D.power / Math.max(af, 1)) : th * D.back * Math.max(0, 1 - af / D.rev);
  const dir = clamp(f / .5, -1, 1), d = -o.sa, sd = Math.sin(d), cd = Math.cos(d), lf = l + D.axle * o.w2, lr = l - D.axle * o.w2;
  const [fx, fy] = axle(f * cd + lf * sd, lf * cd - f * sd, -dir * stop * .6, maxF);
  let rx, ry;
  if (inp.hb) { const k = -D.slide * maxR / Math.max(1, Math.hypot(f, lr)); rx = k * f; ry = k * lr; }   // travada, a roda só arrasta contra o movimento: a traseira solta
  else [rx, ry] = axle(f, lr, pull - dir * stop * .4, maxR);
  const ff = fx * cd - fy * sd, fl = fx * sd + fy * cd, along = ff + rx - dir * D.roll - D.air * f * af, side = fl + ry;
  o.vx += (s * along + c * side) * dt; o.vz += (c * along - s * side) * dt; o.w2 += D.axle * (fl - ry) / D.inertia * dt;
  o.al += (along - o.al) * Math.min(1, dt * 9); o.slip = inp.hb && af > 1 ? Math.hypot(f, lr) : Math.abs(lr);
  // freando (luz de freio) e pneu marcando o chão: 1 = só a traseira, 2 = as quatro rodas (freada forte)
  o.brk = inp.hb || th * f < -.3 ? 1 : 0; o.skid = !inp.hb && stop > D.brake * .9 && af > 4 ? 2 : (inp.hb && af > 1) || Math.abs(lr) > 2.2 ? 1 : 0;
  if (Math.abs(th) < .05 && Math.hypot(o.vx, o.vz) < .12 && Math.abs(o.w2) < .2) o.vx = o.vz = o.w2 = o.al = 0;
  placeCar(o, o.x + o.vx * dt, o.z + o.vz * dt, o.yaw + o.w2 * dt);
  for (let k = 0; k < 2; k++) for (const q of near) if (!q.dead && !q.open && !q.held) bump(o, q, hit, push);
}
// menor empurrão que separa duas caixas giradas: { nx, nz (de q para o), pen } ou null
function overlap(o, q) {
  const dx = o.x - q.x, dz = o.z - q.z; if (Math.abs(dx) > (o.w + q.w) / 2 || Math.abs(dz) > (o.d + q.d) / 2) return null;
  const A = axes(o), B = axes(q); let best = null;
  for (const [ax, az] of [A[0], A[1], B[0], B[1]]) {
    let r = 0; for (const X of [A, B]) for (const [ux, uz, h] of X) r += Math.abs(ux * ax + uz * az) * h;
    const d = dx * ax + dz * az, pen = r - Math.abs(d); if (pen <= 1e-4) return null;
    if (!best || pen < best.pen - 1e-6) { const k = d < 0 ? -1 : 1; best = { nx: ax * k, nz: az * k, pen }; }
  }
  return best;
}
const axes = o => { if (o.yaw === undefined) return [[1, 0, o.w / 2], [0, 1, o.d / 2]]; const s = Math.sin(o.yaw), c = Math.cos(o.yaw); return [[c, -s, o.hw], [s, c, o.hd]]; };
// onde as duas caixas se tocam, a partir do centro do carro: média dos cantos de uma que estão dentro da outra
function contact(o, q, nx, nz) {
  let x = 0, z = 0, n = 0;
  for (const [P, Q] of [[o, q], [q, o]]) { const [a, b] = axes(P); for (const i of [-1, 1]) for (const j of [-1, 1]) { const px = P.x + a[0] * a[2] * i + b[0] * b[2] * j, pz = P.z + a[1] * a[2] * i + b[1] * b[2] * j; if (inBox(Q, px, pz, .03)) { x += px; z += pz; n++; } } }
  return n ? [x / n - o.x, z / n - o.z] : [-nx * o.hw, -nz * o.hw];
}
// batida: impulso no ponto de contato. Fora do centro, parte da pancada vira giro
function bump(o, q, hit, push) {
  const m = overlap(o, q); if (!m) return; const D = specOf(o), { nx, nz, pen } = m, [rx, rz] = contact(o, q, nx, nz);
  const rn = rz * nx - rx * nz, rt = rz * -nz - rx * nx, free = propType(q).drivable && !q.sid && !q.fixed && !q.lock, sx = o.x + rx - q.x, sz = o.z + rz - q.z;   // rn, rt: braço de alavanca na normal e na tangente (-nz, nx); s: o mesmo, para o outro carro
  const qn = sz * nx - sx * nz, qv = free && q.vx !== undefined ? q.vx * nx + q.vz * nz + (q.w2 || 0) * qn : 0, v = qv - (o.vx * nx + o.vz * nz + o.w2 * rn), keep = hit(q, v, o.x + rx, o.z + rz);
  if (keep > 0) { if (keep < 1) o.w2 += rn * v * (1 - keep) / D.inertia; o.vx *= keep; o.vz *= keep; return; }
  if (v > 0) {
    const Q = free ? specOf(q) : null, mr = Q ? D.mass / Q.mass : 0, j = v * (1 + (v > 2 ? D.bounce : 0)) / (1 + rn * rn / D.inertia + (Q ? mr * (1 + qn * qn / Q.inertia) : 0)), vt = -o.vx * nz + o.vz * nx + o.w2 * rt, t = clamp(-vt / (1 + rt * rt / D.inertia), -D.scrape * j, D.scrape * j);
    o.vx += nx * j - nz * t; o.vz += nz * j + nx * t; o.w2 = clamp(o.w2 + (rn * j + rt * t) / D.inertia, -7, 7);
    if (Q) push(q, -nx * j * mr, -nz * j * mr, -qn * j * mr / Q.inertia);
  }
  placeCar(o, o.x + nx * pen, o.z + nz * pen, o.yaw);
}

// lugar livre para descer: porta do motorista, a outra, as de trás, a traseira e a frente
export function exitSpot(o, obs, r = .42) {
  const s = Math.sin(o.yaw), c = Math.cos(o.yaw), X = o.hw + r + .12, Z = o.hd + r + .12, door = specOf(o).seat || .2, back = -o.hd * .6, rest = obs.filter(q => q !== o);
  for (const [lx, lz] of [[X, door], [-X, door], [X, back], [-X, back], [0, -Z], [0, Z]]) {
    const x = o.x + lx * c + lz * s, z = o.z - lx * s + lz * c;
    if (rest.every(q => !blocksAt(q, 0) || boxDist(q, x, z) >= r) && los(o.x + s * (door - .2), o.z + c * (door - .2), x, z, rest)) return { x, z };
  }
  return null;
}

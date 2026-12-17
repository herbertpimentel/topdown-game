// Carregar e empurrar objetos: as regras puras, iguais no servidor (autoridade) e no cliente (predição e avisos na tela).
// O peso sai do volume vezes a densidade do tipo (density, em props.js): leve dá para levar nas mãos, pesado só empurrando.
// Estado no prop: held = id de quem carrega, -1 solto no ar (arremessado ou caindo), 0 parado; turn = quartos de volta desde que foi criado.
import { PI, angDiff, boxDist, inBox, raySpan, clamp } from './math.js';
import { placeCar } from './vehicle.js';
import { propType } from './props.js';
import { can, val } from './abilities.js';
import { passable, los, blocksAt, WATER } from './physics.js';
import { sameAssembly } from './attachments.js';

export const CARRY = { mass: 80, size: 1.45, reach: .95, lift: .55, up: 1.2, slow: .4 };   // peso e tamanho máximos, alcance, altura nas mãos, até que altura apoia em cima, quanto o peso máximo atrasa
export const PUSH = { mass: 450, delay: .25, speed: 2.1, light: 80, min: .8 };            // peso máximo, tempo de esforço antes de sair do lugar, velocidade com peso leve e a mínima

const height = o => o.h - (o.y0 || 0);
export const massOf = o => (o.tilt ? o.baseW * o.baseD * o.tilt[3] * (propType(o).density || 0) : (o.freeRot != null ? 4*o.hw*o.hd : o.w*o.d) * height(o) * (propType(o).density || 0));
// solto no cenário: não é peça do roteiro, não está trancado, não queima no chão (lixeira com fogo) nem está em uso
const loose = o => propType(o).density > 0 && !o.parentId && !o.sid && !o.fixed && !o.lock && !o.burnBin && !o.dead && !o.held && (o.yaw === undefined || o.freeRot != null) && o.m !== 'solid';
// limit: peso máximo de quem faz força (vem da classe do personagem)
export const canPush = (o, limit = PUSH.mass) => loose(o) && massOf(o) <= limit;
export const canCarry = (o, limit = CARRY.mass) => loose(o) && !!propType(o).carry && massOf(o) <= limit && (o.freeRot != null ? Math.max(o.hw,o.hd)*2 : Math.max(o.w,o.d)) <= CARRY.size;
export const carrySlow = o => 1 - CARRY.slow * Math.min(1, massOf(o) / CARRY.mass);
// peso de 0 a 1 para quem carrega e para quem empurra (animação)
export const carryW = o => Math.min(1, massOf(o) / CARRY.mass), pushW = o => Math.min(1, massOf(o) / 400);
// tempo para tirar do chão. Do tambor para cima o jogador fica parado e sem virar até terminar (lift em stepPlayer)
export const liftTime = o => .24 + .34 * carryW(o), liftLock = o => carryW(o) >= .5 ? liftTime(o) : 0;
export const pushSpeed = o => Math.max(PUSH.min, PUSH.speed * Math.sqrt(PUSH.light / Math.max(PUSH.light, massOf(o))));
export function throwVel(o) { return { v: clamp(13.5 - massOf(o) * .07, 7, 12), up: 4.5 }; }
// muda a base do prop sem mudar a altura dele
export function setBase(o, y) { const h = height(o); o.y0 = y; o.h = y + h; }

// as projeções da caixa b (alinhada) e do prop q (que pode estar girado) se cruzam?
export function boxHit(b, q, e = .01) {
  const dx = b.x - q.x, dz = b.z - q.z; if (Math.abs(dx) >= (b.w + q.w) / 2 - e || Math.abs(dz) >= (b.d + q.d) / 2 - e) return false;
  if (q.yaw === undefined) return true;
  const s = Math.sin(q.yaw), c = Math.cos(q.yaw), S = Math.abs(s), C = Math.abs(c);
  return Math.abs(dx * c - dz * s) < q.hw + (b.w * C + b.d * S) / 2 - e && Math.abs(dx * s + dz * c) < q.hd + (b.w * S + b.d * C) / 2 - e;
}
const solid = q => !passable(q) || (q.t === 'stairs' && !q.dead);   // objeto não sobe escada
// o que impede o prop o de ficar em (x, z) com a base em y (null = cabe)
export function blocker(o, x, z, y, obs) {
  const b = { x, z, w: o.w, d: o.d }, top = y + height(o);
  return obs.find(q => q !== o && !sameAssembly(o, q) && solid(q) && q.h > y + .02 && (q.y0 || 0) < top - .02 && boxHit(b, q)) || null;
}
// topo mais alto embaixo do prop (0 = chão). center: só conta o que está embaixo do centro dele
export function support(o, x, z, y, obs, center = false) {
  let g = 0; const b = { x, z, w: o.w, d: o.d };
  if (y < .2) for (const q of obs) if (q.t === 'water' && inBox(q, x, z)) g = Math.max(q.y0, WATER.level - height(o) * .4);   // boia, com parte do corpo afundada
  for (const q of obs) if (q !== o && !sameAssembly(o, q) && solid(q) && q.t !== 'stairs' && q.h <= y + .05 && q.h > g && (center ? inBox(q, x, z) : boxHit(b, q))) g = q.h;
  return g;
}
export const resting = (o, obs) => obs.filter(q => q !== o && !sameAssembly(o, q) && !q.dead && !q.held && Math.abs((q.y0 || 0) - o.h) < .06 && boxHit(o, q));   // o que está em cima
const bodyIn = (o, x, z, y, bodies, me, m) => bodies.some(b => b !== me && !b.dead && !b.car && (b.y || 0) < y + height(o) - .05 && (b.y || 0) + 1.6 > y && boxDist({ x, z, w: o.w, d: o.d }, b.x, b.z) < m);

/* ---------- carregar ---------- */
// objeto leve ao alcance, do lado para onde c olha (o mais perto), ou null
export function findCarry(c, ang, obs) {
  if (!can(c, 'carregar')) return null; const limit = val(c, 'carregar', 'peso', CARRY.mass), y = c.y || 0; let best = null, bd = Infinity;
  for (const o of obs) {
    if (Math.abs(o.x - c.x) > 3 || Math.abs(o.z - c.z) > 3 || !canCarry(o, limit)) continue;
    const d = boxDist(o, c.x, c.z), b = o.y0 || 0; if (d > CARRY.reach || d >= bd || b < y - .2 || b > y + 1.25 || inBox(o, c.x, c.z)) continue;
    if (Math.abs(angDiff(Math.atan2(o.x - c.x, o.z - c.z), ang)) > 1.1 || resting(o, obs).length) continue;
    if (!los(c.x, c.z, o.x, o.z, obs.filter(q => q !== o), y, y)) continue;
    best = o; bd = d;
  }
  return best;
}
// onde o objeto fica nas mãos
export function holdSpot(c, ang, o) { const r = (c.r || .42) + Math.max(o.w, o.d) / 2 + .03; return { x: c.x + Math.sin(ang) * r, z: c.z + Math.cos(ang) * r, y: (c.y || 0) + CARRY.lift }; }
// lugar livre à frente para pôr o objeto: no chão ou em cima de algo até a altura do peito. { x, z, y } ou null
export function dropSpot(c, ang, o, obs, bodies = []) {
  const y = c.y || 0, r = c.r || .42, half = Math.max(o.w, o.d) / 2;
  for (const da of [0, .35, -.35, .7, -.7, 1.1, -1.1]) for (let k = 0; k < 5; k++) {
    const dist = r + half + .04 + k * .14, dx = Math.sin(ang + da), dz = Math.cos(ang + da), x = c.x + dx * dist, z = c.z + dz * dist, b = { x, z, w: o.w, d: o.d }; if (boxDist(b, c.x, c.z) < r + .01) continue;
    const base = support(o, x, z, y + CARRY.up, obs), at = Math.max(base, y); if (base > y + .05 && support(o, x, z, y + CARRY.up, obs, true) < base - .05) continue;   // só pendurado na beirada não vale
    if (blocker(o, x, z, at, obs) || bodyIn(o, x, z, at, bodies, c, r * .9)) continue;
    if (obs.some(q => !passable(q) && q.h > at + .3 && (q.y0 || 0) < at + 1 && raySpan(c.x, c.z, dx, dz, q)[0] < dist)) continue;   // parede no meio
    return { x, z, y: at };
  }
  return null;
}

/* ---------- empurrar ---------- */
// objeto contra o qual p anda: { o, nx, nz (eixo do empurrão), k (quanto do passo vai nessa direção) } ou null
function facing(p, mx, mz, obs) {
  if (!can(p, 'empurrar')) return null; const limit = val(p, 'empurrar', 'peso', PUSH.mass), y = p.y || 0, r = (p.r || .42) + .06;
  for (const o of obs) {
    if (Math.abs(p.x - o.x) > o.w / 2 + r || Math.abs(p.z - o.z) > o.d / 2 + r || Math.abs((o.y0 || 0) - y) > .12 || !blocksAt(o, y) || !canPush(o, limit)) continue;
    const dx = Math.abs(p.x - o.x) - o.w / 2, dz = Math.abs(p.z - o.z) - o.d / 2; if (Math.max(dx, dz) < 0 || Math.min(dx, dz) > 0) continue;   // de frente para uma face, não na quina
    const nx = dx > dz ? Math.sign(o.x - p.x) : 0, nz = dx > dz ? 0 : Math.sign(o.z - p.z), k = mx * nx + mz * nz; if (k > .7) return { o, nx, nz, k };
  }
  return null;
}
// um passo de empurrão, chamado por stepPlayer. Estado em p: push (id), pushT (há quanto tempo faz força), pushed (prop que andou neste passo)
export function stepPush(p, mx, mz, dt, obs, bodies) {
  p.pushed = null; const f = facing(p, mx, mz, obs); if (!f) return stopPush(p); const { o, nx, nz, k } = f;
  if (p.push !== o.id) { p.push = o.id; p.pushT = 0; }
  p.pushT = Math.min(1, p.pushT + dt); if (p.pushT < PUSH.delay || resting(o, obs).length) return;
  const d = pushSpeed(o) * k * dt, x = o.x + nx * d, z = o.z + nz * d, y = o.y0 || 0, q = blocker(o, x, z, y, obs);
  if (q && (!boxHit(o, q) || (q.x - o.x) * nx + (q.z - o.z) * nz > 0)) return;   // já encostava em algo de lado (fase apertada): pode sair, não entrar mais
  if (bodyIn(o, x, z, y, bodies, p, .3)) return;
  o.x = x; o.z = z; p.pushed = o; p.pnx = nx; p.pnz = nz;
}
export function stopPush(p) { p.push = 0; p.pushT = 0; p.pushed = null; }
export const isPushing = p => !!p.push && p.pushT >= PUSH.delay;
// quartos de volta entre dois ângulos (o objeto volta alinhado à grade ao ser solto)
export const quarters = (a, b) => Math.round(angDiff(a, b) / (PI / 2)) & 3;
export function turnProp(o, n) { if (!n) return; o.turn = ((o.turn || 0) + n) & 3; if (o.freeRot != null && o.yaw !== undefined) placeCar(o,o.x,o.z,o.yaw+n*PI/2); else if (n & 1) [o.w, o.d] = [o.d, o.w]; }

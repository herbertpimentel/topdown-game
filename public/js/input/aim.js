// Mira em 3D: o que está embaixo do cursor e em que altura.
//   corpo    -> a altura no corpo (perna, barriga, peito, cabeça) vai para o servidor
//   cenário  -> a bala vai para o ponto exato que você vê (pneu, vitrine, quina da parede)
//   chão     -> mira normal, na altura do peito
// Mira alta e mira baixa (X e Z, direcional do controle, botão Altura no celular) valem em qualquer lugar e
// têm prioridade sobre o cursor: servem para atirar na perna ou na cabeça sem precisão de mouse.
import { S } from '../core/state.js';
import { passable, seeThrough, hitZone, lyingParts, AIM, CROUCH_K, LEG_BITS, limbAt, sideX } from '/shared/core.js';

S.aimLevel = 0; S.aimC = null; S.aimZone = null;
const LEVEL = { '-1': 'legs', 1: 'head' };
export const setAimLevel = v => { S.aimLevel = S.aimLevel === v ? 0 : v; };
export const cycleAim = () => { S.aimLevel = S.aimLevel === 0 ? 1 : S.aimLevel === 1 ? -1 : 0; };

// raio 3D x caixa do prop
function rayProp(o, d, b) {
  let t0 = 0, t1 = 1e9;
  for (const [p, v, lo, hi] of [[o.x, d.x, b.x - b.w / 2, b.x + b.w / 2], [o.y, d.y, b.y0 || 0, b.h], [o.z, d.z, b.z - b.d / 2, b.z + b.d / 2]]) {
    if (Math.abs(v) < 1e-9) { if (p < lo || p > hi) return Infinity; continue; }
    const a = (lo - p) / v, c = (hi - p) / v; t0 = Math.max(t0, Math.min(a, c)); t1 = Math.min(t1, Math.max(a, c)); if (t0 > t1) return Infinity;
  }
  return t0;
}
// r: raio da câmera pelo cursor. Devolve { x, z } (para onde virar) ou null se o cursor está no chão livre.
export function aimTrace(r, y = 0) {
  const o = r.origin, d = r.direction; let best = null, bt = Infinity; S.aimC = S.aimZone = null; S.aimH = S.aimP = undefined;
  for (const r of S.rooms) if (!r.in && r.k.op > .5) bt = Math.min(bt, rayProp(o, d, r.lid));   // telhado fechado: não dá para mirar no que ele cobre
  for (const c of S.charMap.values()) {
    if (c.dead || c.id === S.myChar || c.kind === 3 || c.kind === 0 || c.seen === false || c.tucked) continue;
    const y0 = c.y || 0;
    if (c.flags & 512) {   // caído: partes deitadas no chão
      const t = (y0 + .25 - o.y) / d.y; if (!(t > 0) || t >= bt) continue; const x = o.x + d.x * t, z = o.z + d.z * t; let q = null, qd = .14;
      for (const [px, pz, pr, zone] of lyingParts(c.x, c.z, c.ang, c.kind === 2 || (c.kind === 1 && c.col === 2 && ((c.gone || 0) & LEG_BITS) > 0))) { const e = Math.hypot(x - px, z - pz) - pr; if (e < qd) { qd = e; q = { c, zone, h: AIM[zone], x: px, z: pz }; } }
      if (q) { best = q; bt = t; } continue;
    }
    const k = c.flags & 32 ? CROUCH_K : 1, top = 1.86 * k;
    // ponto do raio mais perto do eixo do personagem (no plano xz): a altura ali é onde o cursor está no corpo
    const fx = o.x - c.x, fz = o.z - c.z, t = -(fx * d.x + fz * d.z) / (d.x * d.x + d.z * d.z || 1e-6); if (t <= 0 || t >= bt) continue;
    const ry = o.y + d.y * t - y0; if (Math.hypot(fx + d.x * t, fz + d.z * t) > .42 || ry < -.1 || ry > top + .1) continue;
    const h = Math.max(.05, Math.min(top - .05, ry)) / k; bt = t; best = { c, zone: hitZone(h), h, x: o.x + d.x * t, z: o.z + d.z * t };
  }
  const lv = LEVEL[S.aimLevel];
  if (best) { S.aimC = best.c; S.aimZone = lv || best.zone; S.aimArm = !lv && !(best.c.flags & 512) && [1, 2].includes(limbAt(best.zone, sideX(best.c, best.x, best.z))); S.aimH = lv ? AIM[lv] : best.h; return lv ? best.c : best; }
  if (lv) return null;
  let ph = null;
  for (const b of S.obsList) { if (passable(b) && !seeThrough(b) || (b.op ?? 1) < .9) continue; const t = rayProp(o, d, b); if (t < bt) { bt = t; ph = b; } }
  if (!ph || o.y + d.y * bt > y + 2.4) return null;   // telhado e andar de cima: não dá para atirar lá
  return { h: o.y + d.y * bt - y, x: o.x + d.x * bt, z: o.z + d.z * bt, o: ph };
}
// altura que vai na entrada de movimento: { h } no corpo e { ph, pd } no cenário (altura relativa aos pés e distância)
export function aimInput(point, dist) {
  const lv = LEVEL[S.aimLevel], r = v => Math.round(v * 100) / 100;
  if (lv) return { h: AIM[lv], ph: lv === 'legs' ? AIM.legs : 1.7, pd: r(Math.max(4, Math.min(12, dist))) };
  if (S.aimH !== undefined) return { h: r(S.aimH) };
  return point && point.o ? { ph: r(point.h), pd: r(Math.max(.6, dist)) } : {};
}
const TXT = { legs: 'perna', belly: 'barriga', chest: 'peito', head: 'cabeça' };
// texto ao lado da mira: [texto, classe]
export function aimLabel() {
  const c = S.aimC, z = S.aimZone;
  if (c) {
    if (S.aimArm) return ['braço', 'belly'];
    if (c.kind === 1 && c.col === 0 && z === 'chest' && !c.vestOff) return ['colete', 'vest'];
    if (z === 'head' && c.A.helmet) return ['capacete', 'vest'];
    return [TXT[z], z];
  }
  return S.aimLevel ? [S.aimLevel > 0 ? 'mira alta' : 'mira baixa', LEVEL[S.aimLevel]] : null;
}

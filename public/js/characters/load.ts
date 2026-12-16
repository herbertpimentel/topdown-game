// O que o personagem está carregando, pousando ou empurrando, para a pose (avatar.js): peso, onde vão as mãos e quanto se abaixar.
// O peso é o mesmo da física (shared/carry.js): tambor, banco e caixote cheio não se carregam do mesmo jeito.
import { S } from '../core/state.js';
import { angDiff, boxDist, carryW, pushW, canPush, clamp } from '/shared/core.js';

const OUT = { push: false, w: 0, x: 0, y: 0, z: 0, hx: 0, bend: 0 };
// altura em que o objeto vai nas mãos: leve no peito, pesado apoiado no quadril
export const holdY = o => .66 - .2 * carryW(o);
export function loadOf(c, dt) {
  if (c.putT > 0) c.putT -= dt;
  const gy = c.y || 0;
  let o = c.flags & 131072 ? (c.ldO && c.ldO.held === c.id ? c.ldO : c.ldO = S.obsList.find(q => q.held === c.id)) : null;
  if (!o && c.putT > 0 && c.putO.held === 0 && boxDist(c.putO, c.x, c.z) < .9) o = c.putO;   // ainda pousando no chão
  if (o && o.vis) {
    const dx = o.vis.x - c.x, dz = o.vis.z - c.z, s = Math.sin(c.ang), co = Math.cos(c.ang), half = Math.max(o.w, o.d) / 2, w = carryW(o), b = o.vis.y - gy;
    OUT.push = false; OUT.w = w; OUT.x = clamp(dx * co - dz * s, -.25, .25); OUT.z = Math.max(.28, dx * s + dz * co - half + .07); OUT.hx = Math.min(.3, half - .04);
    OUT.y = b + (o.h - o.y0) * (.36 - .22 * w); OUT.bend = clamp((holdY(o) - b) / .6, 0, 1); return OUT;   // pesado: mãos por baixo
  }
  if (!(c.flags & 32768)) return null;
  o = null; let bd = .75;
  for (const q of S.obsList) { if (Math.abs(q.x - c.x) > 3 || Math.abs(q.z - c.z) > 3 || Math.abs(q.y0 - gy) > .15 || !canPush(q)) continue; const d = boxDist(q, c.x, c.z); if (d < bd && Math.abs(angDiff(Math.atan2(q.x - c.x, q.z - c.z), c.ang)) < 1.4) { bd = d; o = q; } }
  if (!o) return null;
  const w = pushW(o); OUT.push = true; OUT.w = w; OUT.x = 0; OUT.z = bd + .02; OUT.hx = .2; OUT.y = Math.min(o.h - o.y0 - .1, 1.14 - .22 * w); OUT.bend = 0; return OUT;
}

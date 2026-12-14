// Táticas de cobertura: achar abrigo entre o inimigo e o alvo, checar se ainda protege, e achar ponto de flanco.
import { rayBox, boxDist } from '../../shared/math.js';
import { GR } from '../../shared/config.js';
import { isLow } from '../../shared/physics.js';
import { propType } from '../../shared/props.js';

// abrigo vale se o prop está ENTRE o ponto de abrigo e o alvo: raio do alvo até o abrigo bate no prop antes de chegar
export function coverValid(o, sx, sz, tx, tz) {
  const dx = sx - tx, dz = sz - tz, d = Math.hypot(dx, dz); if (d < 3) return false;
  return rayBox(tx, tz, dx / d, dz / d, o) < d;
}
// melhor abrigo: perto, do lado oposto ao alvo, livre, sem outro inimigo e sem granada
export function findCover(W, e, tx, tz) {
  let best = null, bs = 1e9;
  for (const o of W.obs) {
    if (propType(o).cover === false || o.burn || (o.y0 || 0) > (e.y || 0) + .1 || o.h < (e.y || 0) + .8) continue;
    if (Math.hypot(o.x - e.x, o.z - e.z) > 12) continue;
    let ax = o.x - tx, az = o.z - tz; const al = Math.hypot(ax, az) || 1; ax /= al; az /= al; if (al < 4 || al > 20) continue;
    // ponto atrás do prop, do lado oposto ao alvo: anda do centro do prop na direção (prop − alvo) até sair da caixa.
    // ext = distância do centro até a borda nessa direção (o menor tempo para cruzar meia largura em x ou em z) + folga
    const ext = Math.min(Math.abs(ax) > 1e-3 ? o.w / 2 / Math.abs(ax) : 1e9, Math.abs(az) > 1e-3 ? o.d / 2 / Math.abs(az) : 1e9) + .6;
    const sx = o.x + ax * ext, sz = o.z + az * ext;
    if (Math.abs(sx) > 17.4 || W.obs.some(q => boxDist(q, sx, sz) < .45)) continue;
    if (W.chars.some(c => c !== e && c.team === 'e' && !c.dead && c.ai.cov && (c.ai.st === 'move' || c.ai.st === 'hold') && Math.hypot(c.ai.cov.x - sx, c.ai.cov.z - sz) < 1.3)) continue;
    if (!coverValid(o, sx, sz, tx, tz)) continue;
    if (W.grenades.some(g => Math.hypot(g.x - sx, g.z - sz) < GR + .5)) continue;
    // nota do abrigo (menor = melhor): perto de mim, a ~9 m do alvo, e prefere cobertura baixa (dá para espiar por cima)
    const sc = Math.hypot(sx - e.x, sz - e.z) + Math.abs(al - 9) * .35 + (isLow(o) ? 0 : 1);
    if (sc < bs) { bs = sc; best = { x: sx, z: sz, o }; }
  }
  return best;
}
// ponto ao lado do alvo (7 ou 5 m) para pegar de flanco
export function flankPoint(W, e, tx, tz) {
  let dx = tx - e.x, dz = tz - e.z; const d = Math.hypot(dx, dz) || 1; dx /= d; dz /= d;
  const sides = Math.random() < .5 ? [1, -1] : [-1, 1];
  for (const s of sides) for (const dist of [7, 5]) {
    // (−dz, dx) é a direção perpendicular a (dx, dz): girar um vetor 90° no plano é trocar as coordenadas e inverter uma
    const fx = tx - dz * s * dist - dx * 2, fz = tz + dx * s * dist - dz * 2;
    if (Math.abs(fx) > 16.5 || W.obs.some(q => boxDist(q, fx, fz) < .6)) continue;
    return { x: fx, z: fz };
  }
  return null;
}

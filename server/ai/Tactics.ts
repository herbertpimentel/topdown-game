// Táticas de cobertura: achar abrigo entre o inimigo e o alvo, checar se ainda protege, e achar ponto de flanco.
import { rayBox, boxDist } from '../../shared/math.js';
import { G, GR, W as GW } from '../../shared/config.js';
import { isLow, passable } from '../../shared/physics.js';
import { grenadeVel } from '../../shared/weapons.js';
import { propType } from '../../shared/props.js';

const halfWidth = W => W.level.bounds ? W.level.bounds.x1 : GW / 2;
export function coverValid(o, sx, sz, tx, tz) {
  const dx = sx - tx, dz = sz - tz, d = Math.hypot(dx, dz); if (d < 3) return false;
  return rayBox(tx, tz, dx / d, dz / d, o) < d;
}
// melhor abrigo: perto, do lado oposto ao alvo, livre e sem granada. taken(x, z): alguém já reservou esse canto?
export function findCover(W, e, tx, tz, taken = () => false) {
  let best = null, bs = 1e9; const lim = halfWidth(W) - .6;
  for (const o of W.obs) {
    if (propType(o).cover === false || o.burn || (o.y0 || 0) > (e.y || 0) + .1 || o.h < (e.y || 0) + .8) continue;
    if (Math.hypot(o.x - e.x, o.z - e.z) > 12 && boxDist(o, e.x, e.z) > 8) continue;
    let ax = o.x - tx, az = o.z - tz; const al = Math.hypot(ax, az) || 1; ax /= al; az /= al; if (al < 4 || al > 20) continue;
    const ext = Math.min(Math.abs(ax) > 1e-3 ? o.w / 2 / Math.abs(ax) : 1e9, Math.abs(az) > 1e-3 ? o.d / 2 / Math.abs(az) : 1e9) + .6;
    const sx = o.x + ax * ext, sz = o.z + az * ext;
    const sc = Math.hypot(sx - e.x, sz - e.z) + Math.abs(al - 9) * .35 + (isLow(o) ? 0 : 1); if (sc >= bs) continue;
    if (Math.abs(sx) > lim || W.obs.some(q => boxDist(q, sx, sz) < .45) || taken(sx, sz) || !coverValid(o, sx, sz, tx, tz)) continue;
    if (W.grenades.some(g => !g.rock && Math.hypot(g.x - sx, g.z - sz) < GR + .5)) continue;
    bs = sc; best = { x: sx, z: sz, o };
  }
  return best;
}
// ponto ao lado do alvo para pegar de flanco. side: lado preferido (1 ou -1); free(x, z): dá para ficar ali?
export function flankPoint(W, e, tx, tz, side = 1, free = () => true) {
  let dx = tx - e.x, dz = tz - e.z; const d = Math.hypot(dx, dz) || 1, lim = halfWidth(W) - 1; dx /= d; dz /= d;
  for (const s of [side, -side]) for (const dist of [7, 5]) {
    const x = tx - dz * s * dist - dx * 2, z = tz + dx * s * dist - dz * 2;
    if (Math.abs(x) > lim || W.obs.some(q => boxDist(q, x, z) < .6) || !free(x, z)) continue;
    return { x, z, side: s };
  }
  return null;
}
// a granada passa? Simula o arco (o mesmo de ExplosionSystem) até cair: se bater em algo no caminho, volta para quem jogou
export function throwClear(W, e, tx, tz) {
  const d = Math.hypot(tx - e.x, tz - e.z) || 1, sx = e.x + (tx - e.x) / d * .4, sz = e.z + (tz - e.z) / d * .4, v = grenadeVel(sx, sz, tx, tz);
  for (let t = .03; t < v.T; t += .03) {
    const x = sx + v.vx * t, z = sz + v.vz * t, y = v.sy + v.vy * t - G * t * t / 2;
    if (Math.hypot(x - tx, z - tz) > 1.5 && W.obs.some(o => !passable(o) && y < o.h + .1 && y > (o.y0 || 0) && Math.abs(x - o.x) < o.w / 2 + .2 && Math.abs(z - o.z) < o.d / 2 + .2)) return false;
  }
  return true;
}

// Peças que se mexem (porta, gaveta, capô, porta-malas, tampa): um animador só para todas.
// O visual de cada prop registra as suas com movePart(o, i, ...), na ordem das partes em shared/interactables.js;
// o evento 'dr' do servidor chama openPart, e aqui a peça vai até a posição aberta ou fechada.
import { S } from '../core/state.js';
import { defOf, isOpen, partBox } from '/shared/core.js';
import { C } from '../render/particles.js';
import { puff } from '../fx/effects.js';
import { sound, dv } from '../audio/audio.js';

let moving = new Set();
export const resetOpenables = () => { moving = new Set(); };
// sons de abrir [volume, corte do filtro em Hz, velocidade] (ver sound em audio.js)
const SND = { porta: [.25, 1200, .6], carro: [.45, 900, .5], gaveta: [.22, 2600, .9], madeira: [.28, 1500, .6], lata: [.4, 3200, .55], vidro: [.2, 4500, 1.2], caixa: [.4, 7000, 1.7] }, KICK = [.9, 600, .5];

// pose: função que recebe 0 (fechada) a 1 (aberta). prep: chamada antes da primeira abertura (ex.: recortar a peça do carro)
export function movePart(o, i, pose, prep = null) {
  const v = { a: isOpen(o, i) ? 1 : 0, kick: false, pose, prep, o, i }; (o.moves || (o.moves = []))[i] = v;
  if (v.a) settle(v);
}
function settle(v) { if (v.prep) { v.prep(); v.prep = null; } v.pose(v.a); }
// girar em volta da dobradiça (a origem do grupo) ou deslizar
export const hinge = (g, axis, ang) => a => { g.rotation[axis] = ang * a; };
export const slide = (g, dist) => { const z = g.position.z; return a => { g.position.z = z + dist * a; }; };

export function openPart(id, i, open, kicked, dir = 0) {   // dir: para que lado a porta gira (longe de quem empurrou)
  const o = S.obsMap.get(id); if (!o) return; if (dir) o.dir = dir; const p = defOf(o).parts[i], q = partBox(o, p), d = dv(q.x, q.z), y = o.y0 || 0;
  o.on = open ? o.on | 1 << i : o.on & ~(1 << i); if (p.pass) o.open = open;
  const v = o.moves && o.moves[i]; if (v) { v.kick = kicked; if (v.prep) settle(v); moving.add(v); }
  if (kicked) { puff(q.x, y + 1.2, q.z, 8, C.dust0, C.dust1, .4, 1.6, .9, .5, 2); sound(KICK, d); if (d < 8) S.shake = Math.min(1, S.shake + .25); return; }
  sound(SND[p.snd] || SND.porta, d);
  if (open && p.does && p.does.loot) puff(q.x, y + .6, q.z, 3, C.dust0, C.dust1, .2, .8, .6, .35, .7);
}
export function updateOpenables(dt) {
  for (const v of moving) {
    const tgt = isOpen(v.o, v.i) ? 1 : 0; v.a += (tgt - v.a) * Math.min(1, dt * (v.kick ? 18 : 8)); if (Math.abs(tgt - v.a) < .004) v.a = tgt;
    v.pose(v.a); if (v.a === tgt || S.obsMap.get(v.o.id) !== v.o) moving.delete(v);
  }
}

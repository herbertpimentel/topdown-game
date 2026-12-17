// Mecânicas plugadas: habilidades que não precisam mexer nos sistemas do jogo. A ficha (nome, parâmetros, quem pode ter) é um defineAbility em
// shared/abilityCatalog.js; o comportamento é um defineMechanic com o mesmo id, num módulo de server/mechanics/ listado no index de lá.
//
//   defineMechanic('cura_em_area', {
//     spawn(g, c, kit)          o personagem com a habilidade nasceu (ou a ganhou): prepare c.mech.cura_em_area
//     tick(g, c, kit, dt)       a cada tick, enquanto estiver vivo
//     use(g, c, kit, a, p)      o jogador apertou a tecla dela (key, na ficha). a: { x, z } o ponto sob a mira
//     cooldown                  segundos entre usos (ou o nome do parâmetro que os diz)
//   })
// kit são os parâmetros já resolvidos (classe + personagem). g é a partida (server/Game.ts): g.damage, g.explosions, g.world, g.awareness...
// Movimento é diferente: o cliente prevê, então o código vai em shared/movement.js, com can(p, id) e val(p, id, parâmetro, padrão).
import { can, ability } from '../shared/abilities.js';
import { handsFull } from '../shared/traverse.js';
import '../shared/abilityCatalog.js';

export const MECHANICS: any[] = [], byId = {};
export function defineMechanic(id, o) {
  if (!ability(id)) throw new Error(`mecânica sem ficha em shared/abilityCatalog.js: ${id}`); if (byId[id]) throw new Error('mecânica repetida: ' + id);
  MECHANICS.push(byId[id] = { ...o, id }); return byId[id];
}
// só quem tem a habilidade escrita no kit: corpo sem kit (teste, boneco) não ganha mecânica nova
const has = (c, id) => !!c.kit && can(c, id);
export function tickMechanics(g, dt) {
  for (const c of [...g.world.chars]) {
    if (c.dead || !c.kit) continue;
    for (const M of MECHANICS) { if (!has(c, M.id)) continue; if (!c.mech) c.mech = {}; if (!(M.id in c.mech)) { c.mech[M.id] = {}; M.spawn?.(g, c, c.kit[M.id]); } M.tick?.(g, c, c.kit[M.id], dt); }
  }
}
export function useMechanic(g, p, a) {
  const c = p.char, M = Object.hasOwn(byId, a.id) ? byId[a.id] : null; if (!M?.use || !has(c, M.id) || c.down || handsFull(c)) return false;
  const kit = c.kit[M.id], wait = typeof M.cooldown === 'string' ? kit[M.cooldown] : M.cooldown || 0, at = c.mechAt || (c.mechAt = {}); if (g.world.t < (at[M.id] ?? -1)) return false;
  const x = Number.isFinite(+a.x) ? +a.x : c.x, z = Number.isFinite(+a.z) ? +a.z : c.z; if (M.use(g, c, kit, { x, z }, p) === false) return false;   // false: não deu, não gasta a espera
  at[M.id] = g.world.t + wait; return true;
}

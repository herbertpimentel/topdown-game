// Combate e IA: inimigos acordam com barulho, atiram, se abrigam; itens são coletados; civil vira aliado.
import { makeGame, check, done } from './helpers.mjs';
const { g, p, events, step } = makeGame('galpao'); const c = p.char; c.god = 1;
const W = g.world;
step({ f: true }, 30); check('tiro gera eventos', events.f > 0 && events.s > 0);
const before = p.inventory.slots.length; const it = [...W.pickups.values()].find(k => k.kind === 'rifle');
c.x = it.x; c.z = it.z; step({}, 2); check('passar por cima não pega', p.inventory.slots.length === before && W.pickups.has(it.id)); g.interaction.interact(p); step({}, 20); check('pega arma do chão com E', p.inventory.slots.length === before + 1, p.inventory.slots.map(s => s.id).join(','));
const civ = W.chars.find(n => n.team === 'n'); c.x = civ.x + 1; c.z = civ.z; c.y = civ.y || 0; g.interaction.interact(p);
check('civil vira aliado', civ.kind === 'ally' && civ.brain === g.brains.ally);
const e = W.chars.find(q => q.team === 'e' && !q.inf); c.x = e.x; c.z = e.z + 6; c.y = e.y || 0; step({ f: true, a: Math.PI }, 60);
check('inimigo é alertado', !e.ai.idle);
step({}, 200); check('inimigos atiram de volta', (events.f || 0) > 3 && W.chars.some(q => q.team === 'e' && q.ai.st));
done();

// Galpão: escada até o mezanino, escalar caixotes, porta com E, chute arromba porta.
import { makeGame, check, done } from './helpers.mjs';
const { g, p, events, step, c: c0 } = makeGame('galpao');
const c = p.char;
for (const e of g.world.chars) if (e.team === 'e') e.hp = 1e9;
c.x = 11.8; c.z = 69.5; step({ mz: -1 }, 75); check('sobe a escada', c.y > 2.5, `y=${c.y.toFixed(2)}`);
step({ mx: 1 }, 20); check('anda no mezanino', c.y > 2.5);
c.x = -2.5; c.z = 62.3; c.y = 0; step({}, 5); step({ mz: -1, r: true }, 1); step({}, 20); check('escala caixote baixo', c.y > .9, `y=${c.y.toFixed(2)}`);
step({ mz: -1 }, 3); step({ mz: -1, r: true }, 1); step({}, 20); check('escala pilha dupla', c.y > 1.9, `y=${c.y.toFixed(2)}`);
c.x = -7.5; c.z = 53.1; c.y = 0; step({ mx: -1 }, 20); check('porta fechada bloqueia', c.x > -8.3, `x=${c.x.toFixed(2)}`);
g.interaction.interact(p); step({ mx: -1 }, 20); check('E abre a porta', c.x < -9, `x=${c.x.toFixed(2)}`);
const d = g.world.obs.find(o => o.t === 'door' && o.z === 40); c.x = d.x; c.z = 41; c.y = 0; c.ang = Math.PI; p.melCd = 0; g.combat.melee(p, true);
check('chute arromba porta', d.open);
done();

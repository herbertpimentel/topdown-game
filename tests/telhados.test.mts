// Ambientes com telhado: toda loja, ônibus e delegacia tem a sua área, e a volta das lojas e da delegacia é fechada
// (parede, vitrine, porta ou prédio vizinho), para o interior só ser visto de dentro. E também: E não atravessa parede.
import { makeGame, check, done } from './helpers.mjs';
import { World } from '../server/World.js';
import { initPacket } from '../server/net/Protocol.js';

const EXPECT = { posto: 1, comercio: 2, avenida: 2, delegacia: 1 };
// pontos da volta do ambiente que não encostam em nada com a altura de uma pessoa
const gaps = (W, r) => {
  const out = [], solid = W.obs.filter(o => o.h > 2 && (o.y0 || 0) < 1), hit = (x, z) => solid.some(o => Math.abs(x - o.x) <= o.w / 2 + .12 && Math.abs(z - o.z) <= o.d / 2 + .12);
  for (let a = -r.w / 2; a <= r.w / 2; a += .1) for (const s of [-1, 1]) if (!hit(r.x + a, r.z + s * r.d / 2)) out.push([r.x + a, r.z + s * r.d / 2]);
  for (let a = -r.d / 2; a <= r.d / 2; a += .1) for (const s of [-1, 1]) if (!hit(r.x + s * r.w / 2, r.z + a)) out.push([r.x + s * r.w / 2, r.z + a]);
  return out;
};
let wrong = 0, open = 0, n = 0;
for (const seed of [1, 2, 3, 7, 42, 99, 1234]) {
  const W = new World('cidade', seed); while (!W.complete) W.extend();
  if (W.level.rooms.length !== W.level.plan.reduce((s, p) => s + (EXPECT[p.k] || 0), 0)) wrong++;
  for (const r of W.level.rooms) { if (r.k === 'bus') continue; n++; const g = gaps(W, r); if (g.length) { open++; console.log('  aberto', seed, r, g.length, g[0]); } }
}
check('cada loja, ônibus e delegacia tem um ambiente', !wrong);
check('lojas e delegacias fechadas em toda a volta', n > 0 && !open, `(${n} ambientes)`);
for (const l of ['cidade_fixa', 'galpao']) { const W = new World(l, 5); check(`${l}: ambientes presentes e fechados`, W.level.rooms.length > 0 && W.level.rooms.every(r => r.k === 'bus' || !gaps(W, r).length), `(${W.level.rooms.length})`); }

const { g, p } = makeGame('cidade'), c = p.char, W = g.world;
check('ambientes vão no pacote inicial', initPacket(g, p).rooms.length === W.level.rooms.length && W.level.rooms.length > 0);
// civil do outro lado da parede dos fundos da loja: E não alcança; sem a parede, alcança
W.chars = [c]; W.spawnChar('n', 'civ', c.x, c.z - 1.5, 80); W.obs = [{ id: 1e6, x: c.x, z: c.z - .7, w: 4, d: .3, h: 3.2, t: 'wall' }];
check('E não atravessa parede', g.interaction.interact(p) !== 'recruit');
W.obs = []; check('E alcança sem a parede', g.interaction.interact(p) === 'recruit');
done();

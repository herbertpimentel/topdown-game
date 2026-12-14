// Armas: cada uma com perfil próprio (semiautomática, queda de dano com a distância, dispersão crescente)
// e o diretor de hordas.
import { makeGame, check, done } from './helpers.mjs';
import { WD, falloff } from '../shared/weapons.js';

const { g, p, events, step } = makeGame('galpao'); const c = p.char, W = g.world; c.god = 1; g.director.t = 1e9;
for (const e of W.chars) if (e.team === 'e') e.dead = true;
const inv = p.inventory, shots = () => events.f || 0;

// pistola é semiautomática: segurar o gatilho dá um tiro só; soltar e apertar de novo dá outro
let f0 = shots(); step({ f: true }, 30); const held = shots() - f0;
step({ f: false }, 2); step({ f: true }, 2); const again = shots() - f0;
check('pistola: um tiro por clique', held === 1 && again === 2, `segurando=${held} depois=${again}`);

// submetralhadora: automática e a dispersão cresce segurando o gatilho
inv.slots.push({ id: 'smg', mag: 32, res: 96 }); inv.cur = inv.slots.length - 1; c.bloom = 0;
f0 = shots(); step({ f: true }, 30); const auto = shots() - f0;
check('submetralhadora: automática', auto >= 15, `${auto} tiros em 1 s`);
check('dispersão cresce segurando', c.bloom > .1, c.bloom.toFixed(3));
step({ f: false }, 30); check('dispersão volta ao soltar', c.bloom < .05, c.bloom.toFixed(3));

// queda de dano: escopeta forte de perto e fraca de longe; fuzil mantém o dano; precisão não cai
check('escopeta perde dano com a distância', falloff(WD.shotgun, 3) === 1 && falloff(WD.shotgun, 14) <= .2);
check('fuzil mantém mais dano longe que a submetralhadora', falloff(WD.rifle, 25) > falloff(WD.smg, 25));
check('precisão não perde dano', falloff(WD.sniper, 60) === 1);
const dps = k => WD[k].dmg * (WD[k].pel || 1) / WD[k].rate;
check('cadências e danos diferentes', new Set(['pistol', 'smg', 'rifle', 'shotgun', 'sniper', 'lmg'].map(k => Math.round(dps(k)))).size === 6);

// diretor: com o tempo, manda uma horda fora da vista do jogador
const n0 = W.chars.filter(e => e.team === 'e' && !e.dead).length; g.director.t = 0; step({}, 1);
const n1 = W.chars.filter(e => e.team === 'e' && !e.dead).length;
check('diretor manda horda', n1 > n0, `${n1 - n0} infectados`);
done();

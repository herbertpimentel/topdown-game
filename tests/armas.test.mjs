// Armas: cada uma com perfil próprio (semiautomática, queda de dano com a distância, dispersão crescente)
// e o diretor (sem hordas, a menos que sejam ligadas).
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

// diretor: não manda hordas; só quando ligadas de propósito
const n0 = W.chars.filter(e => e.team === 'e' && !e.dead).length; g.director.t = 0; step({}, 1);
check('sem hordas por padrão', W.chars.filter(e => e.team === 'e' && !e.dead).length <= n0);
g.director.hordesOn = true; g.director.t = 0; step({}, 1);
const n1 = W.chars.filter(e => e.team === 'e' && !e.dead).length;
check('com HORDES=1, o diretor manda horda', n1 > n0, `${n1 - n0} infectados`);
// inimigos: armas variadas, disparam a própria arma e a largam ao morrer (caído ferido ainda a usa)
import { ARMORY, rollWeapon, npcWeapon, ORDER } from '../shared/weapons.js';
import { DOWN } from '../shared/wounds.js';
const C = makeGame('cidade'); while (!C.g.world.complete) C.g.extendWorld(true);
const guns = C.g.world.chars.filter(e => e.team === 'e' && !e.inf), kinds = new Set(guns.map(e => e.weapon));
check('inimigos com armas variadas', guns.length > 10 && guns.every(e => WD[e.weapon] && e.mag > 0) && kinds.size >= 3, `${guns.length} atiradores: ${[...kinds].join(', ')}`);
check('arma pesada só do terceiro setor em diante', Array.from({ length: 300 }, () => rollWeapon('militia', 0)).every(k => k !== 'sniper' && k !== 'lmg'));
for (const id of new Set(Object.values(ARMORY).flat().map(a => a[1]))) {
  const G = makeGame('galpao'), w = G.g.world, me = G.p.char; G.g.director.t = 1e9; w.chars.splice(0, w.chars.length, me); w.obs.length = 0; w.pickups.clear(); Object.assign(me, { x: 0, z: 0, hp: 1e6, max: 1e6 });
  const e = w.spawnChar('e', 'enemy', 0, -5, 30); e.brain = G.g.brains.gunman; e.ai.idle = false; G.g.arm(e, id); e.ang = 0;
  const fired = new Set(), em = w.emit.bind(w); w.emit = (...a) => { if (a[0] === 'f' && a[1] === e.id) fired.add(a[2]); em(...a); };
  G.step({}, 150); const ok = fired.size === 1 && fired.has(ORDER.indexOf(id)), hurt = 1e6 - me.hp;
  DOWN.gunman.chance = 1; G.g.damage.hurt(e, 35, 0, -1, me, e.x, e.z, .05, 2.5, { zone: 'belly', h: .9, wd: null, dist: 5 });
  const keeps = e.down && e.weapon === id && !w.pickups.size; e.mag = Math.min(e.mag, 3) || 2; const left = e.mag; G.g.damage.kill(e, 0, -1, me, 2);
  const k = [...w.pickups.values()].find(q => q.kind === id);
  check(`${id}: atira com ela, caído continua com ela, morto a larga`, ok && keeps && k && k.ammo.mag === left, `dano em 5 s=${hurt | 0}`);
  if (id === 'shotgun') { for (const q of w.pickups.values()) if (q !== k) w.pickups.delete(q.id);   // só a arma, sem o item sorteado
    me.x = k.x; me.z = k.z; G.g.interaction.interact(G.p); G.step({}, 20); const s = G.p.inventory.slots.find(q => q.id === id); check('jogador pega a arma largada com a munição dela', s && s.mag === left && s.res === WD[id].mag, s && `${s.mag}/${s.res}`); }
}
done();

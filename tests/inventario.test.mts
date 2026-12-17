// Inventário: só se usa o que está equipado; curativo com tempo; vida que volta sozinha configurável; largar e limites.
import { makeGame, buildObs0, check, done } from './helpers.mjs';
import { BAG, HEAL, GUNS_MAX } from '../shared/bag.js';
import { HANDS, gearSlots } from '../shared/inventory.js';
import { buildLevel } from '../shared/prefabs.js';
import { findLadder } from '../shared/traverse.js';

const arena = () => { const T = makeGame('galpao'), W = T.W = T.g.world; W.obs.length = 0; W.chars = [T.c]; W.fires.length = 0; W.pickups.clear(); W.level.exit = { x: 999, z: 999 }; T.g.director.t = 1e9; Object.assign(T.c, { x: 0, z: 0, y: 0 }); T.act = a => T.g.action(T.p, a); T.eq = id => T.act({ k: 'sw', id }); T.hand = () => T.p.inventory.hand; T.step({}, 2); return T; };
const kinds = T => [...T.W.pickups.values()].map(k => k.kind).sort().join();

/* ---------- equipar ---------- */
{
  const T = arena(); check('começa com a pistola na mão', T.hand() === 'pistol'); T.act({ k: 'gr', x: 5, z: 0 }); T.act({ k: 'rk', x: 5, z: 0, t: 0 }); check('sem equipar, não arremessa', !T.W.grenades.length && T.p.gren === 3 && T.p.rocks === 3);
  T.eq('grenade'); T.act({ k: 'rk', x: 5, z: 0, t: 0 }); check('granada na mão não joga pedra', !T.W.grenades.length); T.step({ f: true }, 5); check('clique com a granada não atira', T.p.inventory.current.mag === 12 && !T.events.f); T.act({ k: 'gr', x: 5, z: 0 }); check('equipada, vai', T.W.grenades.length === 1 && T.p.gren === 2 && T.hand() === 'grenade');
  T.p.gren = 1; T.p.grenCd = 0; T.act({ k: 'gr', x: 5, z: 0 }); check('acabou: volta ao que estava na mão', T.hand() === 'pistol');
  T.eq('med'); T.act({ k: 'sw' }); check('toque rápido volta ao anterior', T.hand() === 'pistol'); T.act({ k: 'sw' }); check('e de novo ao kit', T.hand() === 'med');
  T.eq('rifle'); T.eq('constructor'); T.eq(5); T.eq('knife'); check('o que não tem não equipa', T.hand() === 'med'); T.eq('smg'); check('arma de fogo na mão', T.p.inventory.current.id === 'smg'); T.step({}); T.step({ f: true }, 3); check('e atira', T.p.inventory.current.mag < 32);
}
{
  const T = arena(); T.c.mel = 'bat'; const e = T.W.spawnChar('e', 'enemy', 0, 1.2, 1000); T.c.ang = 0; const ml = []; const em = T.W.emit.bind(T.W); T.W.emit = (...a) => { if (a[0] === 'ml') ml.push(a[5]); em(...a); };
  T.act({ k: 'ml' }); check('F com a pistola na mão: soco, não o taco', ml[0] === 0); T.eq('bat'); T.p.melCd = 0; T.step({ a: 0 }); T.step({ a: 0, f: true }, 3); check('taco equipado: o clique bate com ele', ml[1] === 2, ml.join()); check('e machuca', e.hp < 950, `${e.hp}`);
}
{ const T = arena(); T.eq('med'); T.step({ f: false }); T.c.hp = 50; T.step({ f: true }, Math.ceil(HEAL.T * 30) + 30); check('segurando o clique depois de se curar, a arma não dispara', T.p.inventory.hand === 'pistol' && T.p.inventory.current.mag === 12); T.step({}); T.step({ f: true }, 2); check('soltou e clicou: atira', T.p.inventory.current.mag === 11); }
{ const T = arena(); T.eq('grenade'); T.g.damage.goDown(T.c, 0, 1, null); check('caído, a arma volta à mão', T.hand() === 'pistol'); T.eq('med'); check('e não dá para pegar o kit', T.hand() === 'pistol'); }

/* ---------- curativo ---------- */
{
  const T = arena(); T.p.regenT = 99; T.eq('med'); T.step({ f: true }, 3); check('sem ferimento não gasta', !(T.p.heal > 0) && T.p.meds === 1); T.step({}); T.c.hp = 40; T.c.leg = .6; T.step({ f: true }); T.step({}, 20); check('leva tempo', T.p.heal > 0 && T.c.hp === 40); T.step({ mz: 1 }, 30); check('andando, devagar', T.c.vz > .8 && T.c.vz < 2.2 && T.p.heal > 0, T.c.vz.toFixed(2));
  T.step({ mz: 1, sp: true }, 3); check('perna ferida não corre, então não interrompe', T.p.heal > 0); T.step({ r: true }); T.step({}, 2); check('saltar interrompe e não gasta', !(T.p.heal > 0) && T.p.meds === 1 && T.c.hp === 40); T.step({}, 40); T.step({ f: true }); T.step({}, Math.ceil(HEAL.T * 30) + 2); check('no fim, vida e perna', T.c.hp === 40 + HEAL.hp && T.c.leg === 0 && T.p.meds === 0 && T.events.hl === 1, `${T.c.hp}`); check('e a arma volta à mão', T.hand() === 'pistol');
  T.g.loot.spawn('med', .3, .3, 0); T.c.hp = 100; T.g.interaction.interact(T.p); T.step({}, 20); check('kit do chão vai para a mochila, mesmo com a vida cheia', T.p.meds === 1 && T.W.pickups.size === 0); T.p.meds = BAG.med.max; T.g.loot.spawn('med', .3, .3, 0); check('cheio, fica no chão', !T.g.loot.reachable(T.p));
}
/* ---------- vida que volta sozinha ---------- */
for (const auto of [true, false]) { const T = arena(); T.g.autoHeal = auto; T.c.hp = 50; T.c.leg = .5; T.p.regenT = 0; T.step({}, 60); check(auto ? 'ligada: a vida volta' : 'desligada: não volta, nem a perna', auto ? T.c.hp > 54 && T.c.leg < .5 : T.c.hp === 50 && T.c.leg === .5, `${T.c.hp.toFixed(1)}`); }
{
  const L = x => buildLevel({ place: [], start: { x: 0, z: 0 }, exit: { x: 0, z: 9 }, ...x }, 1), T = arena(), lv = x => { T.g.previewFactory = () => ({ ...L(x), bounds: { x0: -9, x1: 9, z0: -9, z1: 9 } }); T.g.reset(); return T.g.autoHeal; };
  check('a fase decide', lv({ autoHeal: false }) === false && lv({ autoHeal: true }) === true && lv({}) === HEAL.auto); process.env.AUTO_HEAL = '0'; check('AUTO_HEAL muda o padrão, mas não a fase', lv({}) === false && lv({ autoHeal: true }) === true); delete process.env.AUTO_HEAL;
}
/* ---------- largar e limites ---------- */
{
  const T = arena(); T.act({ k: 'dp', id: 'pistol' }); T.act({ k: 'dp', id: 'fist' }); check('pistola não se larga', T.W.pickups.size === 0 && T.p.inventory.has('pistol') === 0); T.eq('smg'); T.act({ k: 'dp', id: 'smg' }); check('larga a arma da mão e saca outra', T.hand() === 'pistol' && kinds(T) === 'smg' && T.p.inventory.slots.length === 1); T.act({ k: 'sw' }); check('trocar não volta à que largou', T.hand() === 'pistol');
  T.step({}, 25); T.c.ang = Math.PI; T.g.interaction.interact(T.p); T.step({}, 20); check('pega de volta com a munição', T.p.inventory.slots[1]?.mag === 32 && T.p.inventory.slots[1]?.res === 96 && T.hand() === 'smg');
  T.act({ k: 'dp', id: 'grenade' }); check('larga uma granada por vez', T.p.gren === 2 && kinds(T) === 'grenade'); T.act({ k: 'dp', id: 'grenade' }); const k = [...T.W.pickups.values()]; check('sem multiplicar', T.p.gren === 1 && k.reduce((s, q) => s + q.n, 0) === 2);
  const U = arena(); for (const id of ['rifle', 'shotgun']) U.g.loot.collect(U.p, { id: 0, kind: id, x: 0, z: 0 }); check('quatro armas cabem', U.p.inventory.slots.length === GUNS_MAX && U.hand() === 'shotgun'); U.g.loot.collect(U.p, { id: 0, kind: 'sniper', x: 0, z: .5 }); check('a quinta troca pela da mão', U.p.inventory.slots.length === GUNS_MAX && U.hand() === 'sniper' && kinds(U) === 'shotgun'); U.eq('pistol'); U.g.loot.collect(U.p, { id: 0, kind: 'lmg', x: 0, z: .5 }); check('com a pistola na mão, ela fica', U.p.inventory.has('pistol') === 0 && U.p.inventory.slots.length === GUNS_MAX && U.hand() === 'lmg');
}
/* ---------- rede ---------- */
{
  const T = arena(); let s = null; const emit = T.p.sock.emit; T.p.sock.emit = (t, d) => { if (t === 's') s = d; emit(t, d); }; T.eq('rock'); T.step({}); const row = () => s.c.find(a => a[0] === T.c.id);
  check('a mão vai pela rede', HANDS[s.me[39]] === 'rock' && HANDS[row()[8]] === 'rock' && s.me[38] === 1 && s.me[40] === -1); T.eq('med'); T.c.hp = 30; T.step({}); T.step({ f: true }); T.step({}, 10); check('e o curativo também', row()[5] & 65536 && s.me[40] > 0);
  const G = gearSlots(['pistol'], 'bat', () => 0); check('lugares fixos no menu, com o de mãos vazias sempre', G.length === 11 && G[4].id === 'bat' && G[10].id === 'fist');
  T.c.mel = 'bat'; T.eq('smg'); T.step({}); T.eq('fist'); T.step({}); const m = T.p.inventory.slots.map(w => w.mag).join(); T.step({ f: true }, 3); check('mãos vazias, mesmo com arma branca: nada na mão e não atira', T.hand() === 'fist' && T.p.inventory.slots.map(w => w.mag).join() === m); T.act({ k: 'sw' }); check('e volta ao que guardou', T.hand() === 'smg');
}
done();

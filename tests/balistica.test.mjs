// Balística: a altura da mira decide onde a bala pega (disparos de verdade, não só a regra de dano).
// Perna, cabeça e capacete, tiro baixo no chão, ponto do cenário, abrigo baixo, escopeta que arremessa, corpo que para.
import { makeGame, check, done } from './helpers.mjs';
import { AIM, VEST } from '../shared/wounds.js';
import { WD } from '../shared/weapons.js';
import { shotClear, los } from '../shared/physics.js';

const { g, p, step } = makeGame('galpao'); const c = p.char, W = g.world; c.god = 1; g.director.t = 1e9;
W.chars.splice(0, W.chars.length, c); W.obs.length = 0; W.fires.length = 0;   // campo aberto
let log = []; const emit = W.emit.bind(W); W.emit = (...e) => { log.push(e); emit(...e); };
Object.assign(c, { x: 0, z: 0, y: 0, ang: Math.PI });   // olha para -z
const enemy = (dist, o = {}) => { const e = W.spawnChar('e', 'enemy', 0, -dist, 1e4); Object.assign(e, { skin: 1, ang: 0, gone: 31 }, o); return e; };   // gone: membro não é arrancado (isso tem teste próprio)
const clear = () => { W.chars.splice(0, W.chars.length, c); W.obs.length = 0; log = []; };
const ID = ['legs', 'belly', 'chest', 'head'];
const fire = (n, wd = WD.rifle, id = 'rifle') => { log = []; for (let i = 0; i < n; i++) { c.bloom = 0; g.combat.fire(c, wd, id); } return log; };
const zones = L => L.filter(e => e[0] === 'h').map(e => ID[e[8]]), part = (L, z) => { const a = zones(L); return a.filter(q => q === z).length / Math.max(1, a.length); };

for (const z of ['legs', 'chest', 'head']) {
  clear(); enemy(6); c.aimH = AIM[z]; const L = fire(60);
  check(`mira em ${z}: a bala pega em ${z}`, part(L, z) > .85 && zones(L).length > 45, `${(part(L, z) * 100).toFixed(0)}% de ${zones(L).length}`);
  clear(); enemy(6, { crouch: true }); const K = fire(60);
  check(`  e também com o alvo agachado`, part(K, z) > .8, `${(part(K, z) * 100).toFixed(0)}%`);
}
clear(); const far = enemy(30), volley = h => { c.aimH = AIM[h]; let n = 0; for (let i = 0; i < 400; i++) { far.z = -30; far.x = 0; far.hp = 1e4; far.leg = 0; n += zones(fire(1)).length; } return n; }, headFar = volley('head'), chestFar = volley('chest');   // o alvo recua a cada acerto: volta ao lugar, inteiro
check('de longe, mirar na cabeça erra mais que no peito', headFar < chestFar * .95, `${headFar} x ${chestFar} acertos em 400`);

// capacete: o primeiro tiro arranca, o segundo mata
clear(); const cop = enemy(6, { hp: 60, max: 60, helmet: 1, vest: VEST.hp, skin: 0 }); c.aimH = AIM.head;
for (let i = 0; i < 20 && cop.helmet; i++) fire(1);
check('tiro na cabeça arranca o capacete sem matar', cop.helmet === 0 && !cop.dead && log.some(e => e[0] === 'hm'), `hp=${cop.hp}`);
for (let i = 0; i < 20 && !cop.dead; i++) fire(1);
check('sem capacete, o próximo tiro na cabeça mata', cop.dead && zones(log)[0] === 'head');

// sem ninguém no caminho: mira baixa bate no chão; ponto do cenário é atingido na altura do cursor
clear(); c.aimP = { h: .45, d: 5 }; let s = fire(1).find(e => e[0] === 's');
check('mira baixa acerta o chão', s[6] === 'floor' && s[10] === 0 && Math.abs(s[4]) < 14, `a ${Math.abs(s[4]).toFixed(1)} m`);
const wall = (z, h, m = 'brick') => { const o = { id: 900 + W.obs.length, x: 0, z, w: 6, d: .4, h, y0: 0, t: 'wall', m, hp: 1e6 }; W.obs.push(o); return o; };
for (const h of [.3, 1.2, 2]) {
  clear(); wall(-8, 3); c.aimP = { h, d: 7.8 }; const ys = fire(20).filter(e => e[0] === 's' && e[6] === 'brick').map(e => e[10]), m = ys.reduce((a, b) => a + b, 0) / ys.length;
  check(`parede mirada a ${h} m é atingida a ${h} m`, ys.length === 20 && Math.abs(m - h) < .12, `média ${m.toFixed(2)}`);
}
c.aimP = null;
// abrigo baixo: protege a perna de quem está de pé atrás dele, não o peito
clear(); enemy(6); W.obs.push({ id: 990, x: 0, z: -5, w: 4, d: .6, h: 1, y0: 0, t: 'crate', m: 'wood', hp: 1e6 });
c.aimH = AIM.legs; const legHits = zones(fire(40)).length; c.aimH = AIM.chest; const chestHits = zones(fire(40)).length;
check('caixote protege as pernas e deixa o peito exposto', legHits === 0 && chestHits > 35, `pernas=${legHits} peito=${chestHits}`);

// caído: dá para mirar na cabeça de quem está no chão
clear(); const dn = enemy(5, { down: true, ang: Math.PI / 2 }); c.aimH = AIM.head; c.ang = Math.atan2(dn.x - .62, dn.z); const hd = part(fire(40), 'head'); c.ang = Math.PI;
check('dá para acertar a cabeça de quem está caído', hd > .6, `${(hd * 100).toFixed(0)}%`);

// escopeta colada: até quem sobrevive (colete) voa, cai e depois levanta; de longe fica de pé
clear(); c.aimH = AIM.chest; const v = enemy(1.2, { vest: 1e5 }); fire(1, WD.shotgun, 'shotgun'); const z0 = v.z;
check('escopeta colada derruba quem está de colete', v.down && !v.dead);
step({}, 20); const flew = z0 - v.z; check('e arremessa', flew > 1.5, `${flew.toFixed(1)} m`);
step({}, 130); check('sem ferimento grave, levanta de novo', !v.down && !v.dead);
clear(); const w = enemy(9, { vest: 1e5 }); fire(1, WD.shotgun, 'shotgun'); check('de longe não derruba', !w.down);

// corpo arremessado para (e não atravessa o mapa)
clear(); const b = enemy(1.2, { hp: 10, max: 10 }); fire(1, WD.shotgun, 'shotgun'); step({}, 60); const z1 = b.z; step({}, 60);
check('corpo arremessado para', b.dead && Math.abs(b.z - z1) < .05 && Math.abs(b.z) > 2.5 && Math.abs(b.z) < 12, `parou a ${Math.abs(b.z).toFixed(1)} m`);
// tiro de cima de um piso elevado (telhado, mezanino) não atravessa o piso: bate no tampo
clear(); c.aimH = AIM.chest; const slab = { id: 9e5, x: 0, z: -3, w: 8, d: 8, h: 4, y0: 3.7, t: 'plat' }; W.obs.push(slab);
Object.assign(c, { x: 0, z: -1, y: 4 }); const under = enemy(5);   // c em cima do piso, o inimigo embaixo dele
const top = fire(20); check('de cima do piso, a bala não pega quem está embaixo', !zones(top).length && top.some(e => e[0] === 's' && e[9] === 4 && e[10] > 3.6), `${zones(top).length} acertos`);
check('a IA também sabe que não tem linha de tiro', !shotClear(under, c, W.obs) && !shotClear(c, under, W.obs) && !los(under.x, under.z, c.x, c.z, W.obs, 0, 4));
Object.assign(c, { x: 0, z: 0, y: 0 }); W.obs.length = 0; under.z = -6; check('sem o piso, acerta normalmente', zones(fire(20)).length > 15);
done();

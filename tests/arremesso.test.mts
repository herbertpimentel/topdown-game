// Arremessar pedra, garrafa e lata: fazem barulho, nunca explodem e não são tratadas como granada.
import { makeGame, check, done } from './helpers.mjs';
import { THROWS } from '../shared/stealth.js';
import { canTake } from '../shared/melee.js';

const { g, p, step } = makeGame('galpao'), c = p.char, W = g.world, A = g.ai; let log = [];
const em = W.emit.bind(W); W.emit = (...e) => { log.push(e); em(...e); };
const clear = () => { W.chars.splice(0, W.chars.length, c); W.obs.length = 0; W.grenades.length = 0; W.pickups.clear(); A.reset(1); log = []; Object.assign(c, { x: 0, z: 0, y: 0, hp: 100, dead: false, down: false, busy: 0 }); p.grenCd = 0; for (const t of THROWS) p[t.bag] = 2; };
let heard = []; const no = g.awareness.noise.bind(g.awareness); g.awareness.noise = (...a) => { heard.push(a); return no(...a); };
const n = k => log.filter(e => e[0] === k).length, toss = t => { clear(); heard = []; g.action(p, { k: 'sw', id: THROWS[t].id }); g.action(p, { k: 'rk', x: 6, z: 0, t }); step({}, 90); return heard.filter(a => a[4] === 'impacto').length; };
THROWS.forEach((T, i) => {
  const s = toss(i), left = [...W.pickups.values()].filter(k => k.kind === T.id).length;
  check(`${T.n}: gasta uma e só uma`, p[T.bag] === 1 && THROWS.every(o => o === T || p[o.bag] === 2));
  check(`${T.n}: não explode`, !n('x') && !W.grenades.length && c.hp === 100);
  check(`${T.n}: faz barulho`, n('rk') === T.rings && s === T.rings, `${n('rk')} batida(s)`);
  check(T.smash ? `${T.n}: quebra` : `${T.n}: fica no chão`, left === (T.smash ? 0 : 1));
  check(`${T.n}: só pega se couber`, canTake(T.id, { [T.bag]: T.max - 1 }) && !canTake(T.id, { [T.bag]: T.max }));
});
// inimigo ao lado de onde cai: não grita "granada" nem foge dela
const flees = act => { clear(); const e = A.spawn('militia', { x: 6, z: 1.5, ang: 0, hp: 100, w: 'rifle' }), m = A.mindOf(e); c.god = 1; g.action(p, { k: 'sw', id: act.k === 'gr' ? 'grenade' : 'rock' }); g.action(p, act); let f = false; for (let i = 0; i < 50; i++) { step(); f ||= m.exec.id === 'FugirDaGranada'; } return f; };
check('inimigo não foge da pedra', !flees({ k: 'rk', x: 6, z: 0, t: 0 })); p.gren = 1; check('mas foge da granada', flees({ k: 'gr', x: 6, z: 0 }));
p.gren = 1; clear(); c.god = 1; g.action(p, { k: 'sw', id: 'grenade' }); g.action(p, { k: 'gr', x: 8, z: 0 }); step({}, 90); check('a granada continua explodindo', n('x') === 1);
clear(); g.action(p, { k: 'sw', id: 'rock' }); g.action(p, { k: 'rk', x: 3, z: 0, t: 9 }); g.action(p, { k: 'rk', x: 3, z: 0, t: -1 }); check('tipo inválido é ignorado', !W.grenades.length);
done();

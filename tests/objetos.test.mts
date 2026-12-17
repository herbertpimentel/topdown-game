// Carregar, arremessar, empurrar e escalar: regras, consequências e a predição do cliente.
import { World } from '../server/World.js';
import { makeGame, buildObs0, check, done } from './helpers.mjs';
import { stepPlayer } from '../shared/movement.js';
import { findVault, climbReach, VAULT_T } from '../shared/traverse.js';
import { canCarry, canPush, findCarry, pushSpeed, blocker } from '../shared/carry.js';
const PI = Math.PI;

// arena vazia: jogador em (0, 0) olhando para +z
// T.e(1): aperta E e espera terminar de levantar
function arena(...props) {
  const T = makeGame('galpao'), W = T.W = T.g.world; W.obs.length = 0; W.chars = [T.c]; W.fires.length = 0; W.pickups.clear(); Object.assign(T.c, { x: 0, z: 0, y: 0, ang: 0 });
  T.add = (t, x, z, w, d, h, ex = {}) => { const o = buildObs0({ id: W.ids.prop++, t, x, z, w, d, h: (ex.y0 || 0) + h, vs: 1, y0: 0, ...ex }); W.obs.push(o); return o; };
  T.o = props.map(a => T.add(...a)); T.s = (inp = {}, n = 1) => T.step({ a: 0, ...inp }, n); T.e = wait => { T.g.action(T.p, { k: 'it' }); if (wait) for (let i = 0; i < 40 && T.c.lift > 0; i++) T.s(); }; T.p.gren = 0; T.s(); return T;
}
const BARREL = ['barrel', 0, 1, .68, .68, 1], BOX = ['crate', 0, 1.2, 1.3, 1.3, 1], BIG = ['crate', 0, 1.7, 2.5, 2.2, 1.6], wall = (x, z, w, d, h = 3.2) => ['wall', x, z, w, d, h];

/* ---------- pegar e soltar ---------- */
{
  const T = arena(BOX), [o] = T.o; check('caixote pequeno dá para carregar, o grande só empurrar', canCarry(o) && !canCarry(arena(BIG).o[0]) && canPush(arena(BIG).o[0]));
  check('peça do roteiro não sai do lugar', !canPush({ ...o, sid: 'x' }) && !canPush({ ...o, fixed: 1 }));
  T.e(1); check('E pega', T.c.carry === o && o.held === T.c.id); T.s({ mz: 1, sp: true, r: true }, 30);
  check('anda mais devagar, sem correr nem saltar', T.c.z > 1.8 && T.c.z < 3.5 && !T.c.sprint && !(T.c.jump > 0), T.c.z.toFixed(2)); check('o objeto vai junto', Math.abs(o.z - T.c.z - 1.1) < .05 && o.y0 > .5);
  T.g.action(T.p, { k: 'gr', x: 0, z: 5 }); T.g.action(T.p, { k: 'ml' }); check('mãos ocupadas: sem granada nem soco', !T.W.grenades.length && T.p.melCd <= 0);
  T.e(); T.s({}, 3); check('E solta no chão', !T.c.carry && o.held === 0 && o.y0 === 0 && !T.W.loose.size && !blocker(o, o.x, o.z, 0, T.W.obs)); check('solto, volta a bloquear', T.s({ mz: 1, c: true }, 40) || Math.abs(o.z - .65 - T.c.z - .42) < .02);
}
{
  const T = arena(BOX, ['crate', 0, 4, 1.3, 1.3, 1]), [a, b] = T.o; T.e(); T.s({ mz: 1 }, 40); T.e(); T.s({}, 3); check('empilha em cima de outro caixote', a.y0 === 1 && a.held === 0, `y0=${a.y0}`);
  T.s({ mz: 1 }, 30); check('com peso em cima não empurra', b.z === 4); T.g.damage.destroyProp(b); T.s({}, 30); check('sem apoio, cai', a.y0 === 0 && a.held === 0);
}
{
  const T = arena(BARREL, wall(0, .9, 4, .1)); T.W.obs[0].z = 1.3; check('não pega através da parede', !findCarry(T.c, 0, T.W.obs)); T.W.obs.pop(); T.W.obs[0].z = 1; T.e(); for (const w of [wall(0, .65, 8, .2), wall(0, -.65, 8, .2), wall(.65, 0, .2, 8), wall(-.65, 0, .2, 8)]) T.add(...w);
  T.e(); check('sem espaço não solta', T.c.carry && T.o[0].held > 0); T.s({ f: true }, 2); check('nem arremessa através da parede', !!T.c.carry);
}
{
  const T = arena(['seat', 0, 1, .7, .7, .9]), [o] = T.o; T.e(); T.s({ a: PI / 2 }, 2); T.e(); T.s({ a: PI / 2 }, 2); check('girou um quarto de volta ao ser solto', o.turn === 1 && o.x > .7);
  T.s({ a: PI / 2 }); T.e(); T.g.damage.goDown(T.c, 0, 1, null); T.s({}, 3); check('caiu: larga o objeto', !T.c.carry && o.held === 0);
  const U = arena(BARREL); U.e(); U.g.leave(U.p); check('desconectar larga o objeto', !(U.o[0].held > 0));
}
/* ---------- arremessar ---------- */
{
  const T = arena(BOX), [o] = T.o, e = T.W.spawnChar('e', 'enemy', 0, 4, 200); T.e(1); T.s({}); T.s({ f: true }); T.s({ f: true }, 4); const mag = T.p.inventory.current.mag;
  check('clique arremessa', !T.c.carry && o.z > 1.5); T.s({ f: true }, 30); check('acerta e derruba o inimigo', e.hp < 200 && e.down, `${e.hp}`); check('o objeto para no chão', o.held === 0 && o.y0 === 0 && !T.W.loose.size);
  check('segurar o botão não dispara a arma', T.p.inventory.current.mag === mag && mag === 12); T.s({}); T.s({ f: true }, 2); check('soltou e clicou: atira', T.p.inventory.current.mag === 11);
}
{
  const T = arena(BARREL), [o] = T.o; T.e(1); T.s({}); T.s({ f: true }); T.s({}, 60); check('tambor arremessado estoura longe', o.dead && T.events.x === 1 && T.c.hp > 60, `vida ${T.c.hp | 0}`);
  const U = arena(BARREL); U.e(1); U.s({}, 2); U.e(); U.s({}, 30); check('tambor posto com cuidado não estoura', !U.o[0].dead);
  const V = arena(BARREL); V.e(); V.s({}); V.g.damage.destroyProp(V.o[0]); V.s({}, 5); check('estourou nas mãos: mãos livres', !V.c.carry && V.c.hp < 100);
}
/* ---------- empurrar ---------- */
{
  const T = arena(BIG), [o] = T.o; T.s({ mz: 1 }, 8); check('precisa fazer força antes de sair do lugar', o.z === 1.7); const z = o.z; T.s({ mz: 1 }, 38); check('anda contra o caixote: empurra', o.z > z + .8 && o.z < z + 1.5 && o.x === 0, (o.z - z).toFixed(2));
  check('o jogador não entra nele', Math.abs(o.z - 1.1 - T.c.z - .42) < .03); const q = o.z; T.s({ mz: 1, c: true }, 30); check('agachado não empurra (cobertura)', o.z === q);
  check('mais leve vai mais rápido', pushSpeed(arena(BOX).o[0]) > pushSpeed(o) * 1.8);
}
{
  const T = arena(BOX, wall(0, 3, 6, .3)), [o] = T.o; T.s({ mz: 1 }, 90); check('parede segura o caixote', o.z + .65 <= 2.86 && o.z + .65 > 2.7, (o.z + .65).toFixed(2));
  const U = arena(BOX); U.W.spawnChar('e', 'enemy', 0, 2.6, 100).brain = null; U.s({ mz: 1 }, 60); check('gente no caminho segura o caixote', U.o[0].z < 1.8);
  const V = arena(['car', 0, 2.5, 2, 4, 1.4], ['barrier', 5, 5, 3, .6, 1]); V.s({ mz: 1 }, 60); check('carro e barreira não saem do lugar', V.o[0].z === 2.5 && !canPush(V.o[1]));
}
{
  const T = arena(['plat', 0, 0, 5, 5, .3, { y0: 2.7 }], ['barrel', 0, 1.6, .68, .68, 1, { y0: 3 }]), o = T.o[1]; T.c.y = 3; T.s({ mz: 1 }, 70); check('empurrado da beirada, cai e o tambor estoura', o.dead && T.events.x === 1);
  const U = arena(['plat', 0, 0, 5, 5, .3, { y0: 2.7 }], ['crate', 0, 1.4, 1.3, 1.3, 1, { y0: 3 }]), q = U.o[1]; U.c.y = 3; U.s({ mz: 1 }, 25); for (let i = 0; i < 80 && U.c.z < 1.6 && !(U.W.loose.size); i++) U.s({ mz: 1 }); U.s({}, 60); check('caixote cai inteiro no chão', !q.dead && q.y0 === 0 && q.z > 3 && q.held === 0, `z=${q.z.toFixed(2)} y0=${q.y0}`);
}
/* ---------- escalar ---------- */
{
  const T = arena(['container', 0, 1.8, 6, 2.4, 2.6]); T.s({ mz: 1, r: true }); check('contêiner: começa a escalar', T.c.vault && T.c.vault.T > VAULT_T && T.c.sta < .75); T.s({}, 10); check('no meio do caminho ainda está rente à parede', T.c.y > .8 && T.c.z < .3, `y=${T.c.y.toFixed(2)}`); T.s({}, 30); check('chega em cima', Math.abs(T.c.y - 2.6) < .01 && T.c.z > .6);
  const r = a => { const U = arena(...a), V = v => findVault(Object.assign(U.c, v), 0, 1, U.W.obs, climbReach(U.c)); return V; };
  const C = ['container', 0, 1.8, 6, 2.4, 2.6], V = r([C]); check('sem fôlego ou com a perna ferida não escala alto', !V({ sta: .1 }) && !V({ sta: 1, leg: 1 }) && !!V({ leg: 0 })); check('com as mãos ocupadas não escala', climbReach({ carry: {} }) === 0);
  check('parede e cerca não se escalam', !r([wall(0, .8, 4, .3, 2.5)])({}) && !r([['fence', 0, .8, 4, .4, 2.3]])({})); check('alto demais', !r([['container', 0, 1.8, 6, 2.4, 3.4]])({}));
  const P = ['plat', 0, 2.4, 4, 4, .3, { y0: 2.7 }]; check('sacada pela beirada', !!r([P])({})); check('com guarda-corpo não', !r([P, ['rail', 0, .5, 4, .16, 1, { y0: 3 }]])({})); check('debaixo dela não', !r([P])({ z: 2 }));
  const b = arena(['crate', 0, 1.4, 1.3, 1.3, 1]); b.s({ mz: 1, r: true }); check('caixote baixo continua sendo um pulo rápido', b.c.vault?.T === VAULT_T);
  const f = arena(['crate', 0, 1, 2.2, 2, 2], ['fence', 0, 2.4, 6, .4, 2.3]); Object.assign(f.c, { y: 2, z: 1 }); f.s({ mz: 1 }, 40); check('de cima do caixote não se passa andando por cima da cerca', f.c.z < 2.2);
  const n = arena(['crate', 0, 4, 2.5, 2.2, 1.6], ['container', 0, 7.5, 6, 2.4, 3.6]); n.s({ mz: 1 }, 130); n.s({ mz: 1, r: true }); n.s({}, 20); n.s({ mz: 1 }, 25); n.s({ mz: 1, r: true }); n.s({}, 45); check('empurra o caixote, sobe nele e alcança o que era alto demais', Math.abs(n.c.y - 3.6) < .01, `y=${n.c.y.toFixed(2)}`);
}
/* ---------- rede ---------- */
{
  const T = arena(BIG); let me = null, mv = []; const emit = T.p.sock.emit; T.p.sock.emit = (t, d) => { if (t === 's') { me = d.me; mv.push(...d.mv); } emit(t, d); }; T.s({ mz: 1 }, 20);
  const last = mv.at(-1), o = { ...T.o[0], x: last[1], z: last[2] }, p = { x: me[1], z: me[2], vx: me[15], vz: me[16], sta: me[17], y: me[20], push: me[29][0], pushT: me[29][1], r: .42 };
  T.s({ mz: 1 }, 10); for (let i = 0; i < 10; i++) stepPlayer(p, { mx: 0, mz: 1, a: 0 }, 1 / 30, [o]); check('predição do cliente bate com o servidor', Math.abs(o.z - T.o[0].z) < .01 && Math.abs(p.z - T.c.z) < .02, Math.abs(o.z - T.o[0].z).toFixed(4));
  mv = []; T.s({}, 5); check('parado não ocupa a rede', !mv.length);
}
/* ---------- levantar algo pesado trava o jogador ---------- */
{
  const run = P => { const T = arena(P); T.e(); T.s({ mz: 1, a: 1 }, 5); return T; }, T = run(BARREL);
  check('levantando o tambor: não anda nem vira', T.c.carry && T.c.lift > 0 && T.c.z === 0 && T.c.ang === 0, `z=${T.c.z} ang=${T.c.ang}`);
  T.e(); check('nem larga no meio', !!T.c.carry); T.s({ mz: 1 }, 25); check('terminou de levantar: anda', T.c.lift <= 0 && T.c.z > .3, T.c.z.toFixed(2));
  const S = run(['seat', 0, 1, .7, .7, .9]); check('banco é leve: já sai andando', S.c.carry && S.c.z > .1);
}
/* ---------- o começo das fases de teste tem de tudo ---------- */
for (const l of ['cidade', 'galpao', 'cidade_fixa']) {
  const W = new World(l, 7); if (!W.complete) W.extend(); const near = f => W.obs.some(o => Math.hypot(o.x - W.start.x, o.z - W.start.z) < 12 && f(o));
  check(`${l}: carregar, empurrar e escalar perto do início`, near(canCarry) && near(o => canPush(o) && !canCarry(o)) && near(o => o.t === 'container'));
}
done();

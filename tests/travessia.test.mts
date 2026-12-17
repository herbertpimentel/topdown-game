// Salto, queda, subir por três jeitos, viga, cabo e nado: regras no servidor e predição do cliente.
import { makeGame, buildObs0, check, done } from './helpers.mjs';
import { stepPlayer, jumpAction } from '../shared/movement.js';
import { vaultKind, findCable, cableEnds, beamAt } from '../shared/traverse.js';
import { waterAt, groundAt, wetAt } from '../shared/physics.js';
import { buildLevel, PREFABS } from '../shared/prefabs.js';
import { stepCar, placeCar } from '../shared/vehicle.js';
import { applyMe } from '../shared/selfState.js';
import { World } from '../server/World.js';
const PI = Math.PI;

function arena(...props) {
  const T = makeGame('galpao'), W = T.W = T.g.world; W.obs.length = 0; W.chars = [T.c]; W.fires.length = 0; W.pickups.clear(); T.g.director.t = 1e9;
  T.at = (x, z, y = 0) => Object.assign(T.c, { x, z, y, gy: y, vy: 0, vx: 0, vz: 0, ang: 0 });
  T.at(0, 0); T.add = (t, x, z, w, d, h, ex = {}) => { const o = buildObs0({ id: W.ids.prop++, t, x, z, w, d, h, vs: 1, y0: 0, ...ex }); W.obs.push(o); return o; };
  T.o = props.map(a => T.add(...a)); T.s = (inp = {}, n = 1) => T.step({ a: 0, ...inp }, n); T.until = (f, inp = {}, max = 200) => { let i = 0; for (; i < max && !f(T.c); i++) T.s(inp); return i < max; }; T.s(); return T;
}
const POOL = ['water', 0, 5, 8, 8, 0, { y0: -2.4 }], plat = (z, d, h, w = 6) => ['plat', 0, z, w, d, h, { y0: h - .3 }];

/* ---------- salto ---------- */
{
  const T = arena(); T.s({ r: true }); let top = 0; T.until(c => { top = Math.max(top, c.y); return !(c.jump > 0); }); check('parado, salta no lugar', top > .6 && top < 1 && Math.abs(T.c.z) < .05, top.toFixed(2));
  const len = inp => { const U = arena(); U.s({ mz: 1, ...inp }, 20); const z = U.c.z; U.s({ mz: 1, r: true, ...inp }); U.until(c => !(c.jump > 0), { mz: 1, ...inp }); return U.c.z - z; }, run = len({ sp: true }), walk = len({});
  check('correndo, salta longe; andando, menos', run > 3.6 && run < 5 && walk < run - 1, `${run.toFixed(2)} / ${walk.toFixed(2)}`);
  const U = arena(); U.s({ mz: 1, sp: true, r: true }, 1); U.s({ mz: 1, sp: true }, 5); const v = U.c.vz; U.s({ mz: -1 }, 3); check('no ar não dá para inverter de repente', U.c.vz > v * .3);
  const H = arena(); H.s({ r: true }); H.g.damage.hurt(H.c, 10, 0, 1, null, 0, 0); check('no ar também se machuca (não há mais esquiva)', H.c.hp < 100);
}
{
  const T = arena(plat(-4, 8, 3), plat(5.5, 5, 3)); T.at(0, -6, 3); T.until(c => c.z > -.4, { mz: 1, sp: true }); T.s({ mz: 1, sp: true, r: true }); T.until(c => !(c.jump > 0) && !c.vault, { mz: 1, sp: true }); check('cruza um vão de 3 m', Math.abs(T.c.y - 3) < .01 && T.c.z > 3, `y=${T.c.y} z=${T.c.z.toFixed(1)}`);
  const U = arena(plat(-4, 8, 3), plat(6, 5, 4.2)); U.at(0, -6, 3); U.until(c => c.z > -.4, { mz: 1, sp: true }); U.s({ mz: 1, sp: true, r: true }); const g = U.until(c => c.vault, { mz: 1, sp: true }, 30); check('agarra a beirada mais alta no meio do salto', g && vaultKind(U.c.vault) === 2 && !!U.c.vault.air); U.s({}, 40); check('e se puxa para cima', Math.abs(U.c.y - 4.2) < .01, `y=${U.c.y}`);
}
/* ---------- queda ---------- */
{
  const drop = h => { const T = arena(plat(0, 4, h)); T.at(0, 0, h); T.until(c => c.y < .01 || c.dead, { mz: 1 }); T.s({}, 2); return T; };
  const a = drop(2), b = drop(4), c = drop(7.5); check('2 m: sem dano', a.c.hp === 100 && !a.c.leg); check('4 m: machuca e manca, sem correr', !b.c.dead && b.c.hp < 90 && b.c.leg > .5, `${b.c.hp} ${b.c.leg.toFixed(2)}`); b.s({}, 30); b.s({ mz: 1, sp: true }, 10); check('mancando não corre', !b.c.sprint);
  check('7,5 m: morre', c.c.dead && c.events.k === 1); check('6 m machuca mais que 4', drop(6).c.hp < b.c.hp);
  let miss = 0; for (const dt of [1 / 30, 1 / 60, 1 / 144]) for (let i = 0; i < 60; i++) { const p = { x: 0, z: 0, y: 4 + i * .01, gy: 4 + i * .01, r: .42, vx: 0, vz: 0, vy: 0, sta: 1 }; let f = 0; for (let t = 0; t < 1.5 / dt; t++) { stepPlayer(p, { mx: 0, mz: 0, a: 0 }, dt, []); f = Math.max(f, p.fell); } if (f < 3.9) miss++; } check('toda queda conta, em qualquer taxa de quadros', miss === 0, `${miss}`);
  const W = arena(POOL, plat(-2, 4, 9)); W.at(0, -.5, 9); W.until(c => c.swim, { mz: 1 }); W.s({}, 30); check('na água funda não machuca', !W.c.dead && W.c.hp === 100 && W.events.sp === 1);
  const E = arena(), e = E.W.spawnChar('e', 'enemy', 3, 0, 60); e.brain = { speed: 0, update: () => [0, 0, 0] }; e.y = e.gy = 8; E.s({}, 60); check('inimigo que despenca também morre', e.dead);
}
/* ---------- explosão na água ---------- */
{
  const T = arena(POOL), at = (x, z, y) => wetAt(x, z, y, T.W.obs);
  check('explosão: seco, superfície e submersa', at(0, -2, 0) === 0 && at(0, 5, 0) === 1 && at(0, 5, -2.4) === 2 && at(0, 5, 3) === 0);
  T.add('plat', 0, 5, 3, 3, .3); check('em cima da plataforma não é na água; embaixo dela, é', at(0, 5, .3) === 0 && at(0, 5, -2.4) === 2);
  const U = arena(POOL), log = [], em = U.W.emit.bind(U.W); U.W.emit = (...e) => { log.push(e); em(...e); }; U.at(0, -3); U.g.explosions.throwGrenade(U.c, 0, 5); U.s({}, 70);
  const x = log.find(e => e[0] === 'x'); check('granada na piscina explode submersa', !!x && wetAt(x[1], x[2], x[5], U.W.obs) === 2, String(x));
  const heard = [], no = U.g.awareness.noise.bind(U.g.awareness); U.g.awareness.noise = (...a) => { heard.push(a); return no(...a); };
  for (const kind of [0, 1, 2]) { log.length = heard.length = 0; U.W.pickups.clear(); U.at(0, -3); U.g.explosions.throwRock(U.c, 0, 5, kind); U.s({}, 90); const k = [...U.W.pickups.values()][0]; check('pedra, garrafa e lata na água: um barulho, não quebram e ficam no fundo', heard.filter(a => a[4] === 'impacto').length === 1 && !log.some(e => e[0] === 'rk') && !!k && k.y < -2, `${kind} ${k && k.y}`); }
  let out = 0; for (let i = 0; i < 12; i++) { log.length = 0; U.at(0, -3); U.g.explosions.throwGrenade(U.c, Math.sin(i) * 3.5, 2 + i * .55); U.s({}, 70); const e = log.find(q => q[0] === 'x'); if (!e || wetAt(e[1], e[2], e[5], U.W.obs) !== 2) out++; } check('e não atravessa a parede da piscina', out === 0, `${out} fora`);
}
/* ---------- subir ---------- */
{
  const kind = h => { const T = arena(['container', 0, 1.6, 3, 2, h]); T.s({ mz: 1, r: true }); const k = T.c.vault && vaultKind(T.c.vault), f = T.c.vault?.f; T.until(c => !c.vault); return [k, Math.abs(T.c.y - h) < .01, f]; };
  const a = kind(1), b = kind(1.6), c = kind(2.6); check('baixo: perna; médio: mãos; alto: pendurado', a[0] === 0 && b[0] === 1 && c[0] === 2, [a[0], b[0], c[0]].join()); check('os três chegam em cima', a[1] && b[1] && c[1]); check('de frente para a parede', Math.abs(c[2]) < .01);
  const T = arena(['container', 0, 1.6, 3, 2, 2.6]); T.s({ mz: 1, r: true }); let hang = 0; T.until(c => { if (c.vault && Math.abs(c.y - .88) < .03) hang++; return !c.vault; }); check('fica um instante pendurado', hang >= 3, `${hang}`);
}
/* ---------- viga ---------- */
{
  const T = arena(['beam', 0, 4, .35, 8, 3, { y0: 2.8 }]); T.at(0, .5, 3); T.s({ mz: 1, sp: true }, 10); check('na viga: equilibra e não corre', T.c.bal && !T.c.sprint && T.c.vz < 2.4 && T.c.vz > 1.5, T.c.vz.toFixed(2));
  T.s({ mz: .9, mx: .35 }, 50); check('andando meio torto, não cai', T.c.y === 3 && Math.abs(T.c.x) < .15, T.c.x.toFixed(2)); T.s({ mx: 1 }, 40); check('insistindo para o lado, cai', T.c.y < 1);
  check('contêiner não é viga', !beamAt({ x: 0, z: 1, y: 2.6 }, [buildObs0({ id: 1, t: 'container', x: 0, z: 1, w: 6, d: 2.4, h: 2.6, y0: 0 })]));
}
/* ---------- cabo ---------- */
{
  const zip = ['cable', 0, 8, .2, 16, 4.9, { y0: 2.5, dir: -1 }], T = arena(zip, plat(-.5, 3, 3)), E = cableEnds(T.o[1 - 1]); check('a ponta alta fica do lado certo', E.az === 0 && E.ay === 4.9 && E.bz === 16);
  T.at(.2, .7, 3); T.s({}); check('avisa que dá para agarrar', jumpAction(T.c, 0, 1, T.W.obs)?.t === 'Agarrar o cabo'); T.s({ r: true }); check('agarra', !!T.c.zip); T.s({}, 25); check('desce sozinho e ganha velocidade', T.c.zip && T.c.zip.v > 2 && Math.abs(T.c.x) < .02, T.c.zip?.v.toFixed(1));
  const mag = T.p.inventory.current.mag; T.s({ f: true }, 3); check('com as mãos no cabo não atira', T.p.inventory.current.mag === mag); T.until(c => !c.zip); T.s({}, 30); check('solta no fim, no chão e inteiro', T.c.z > 14 && T.c.y === 0 && T.c.hp === 100, `z=${T.c.z.toFixed(1)}`);
  const U = arena(zip, plat(-.5, 3, 3)); U.at(0, .7, 3); U.s({ r: true }); U.s({}, 25); U.s({ r: true }); check('Espaço solta no meio, com o embalo', !U.c.zip && U.c.vz > 2);
  const R = arena(['cable', 0, 5, .2, 10, 2.4, { y0: 2.4, dir: -1 }]); R.at(0, 1); R.s({ r: true }); R.s({}, 20); check('cabo reto: parado, fica parado', R.c.zip && Math.abs(R.c.zip.v) < .05); R.s({ mz: 1 }, 60); check('e anda uma mão depois da outra', R.c.z > 3 && R.c.zip.v < 1.6, R.c.z.toFixed(2));
  check('carregando algo não agarra', !findCable({ x: 0, z: 1, y: 0, carry: {} }, R.W.obs));
  for (const o of [{ rot: 1 }, { rot: 3 }, { angle: 30 }, { rot: 1, angle: 20 }]) { const L = buildLevel({ place: [['zipline', 0, 0, o]], start: {}, exit: {} }), e = cableEnds(L.obs[0]), a = ((o.rot || 0) * 90 + (o.angle || 0)) * PI / 180; check('cabo girado ' + JSON.stringify(o), Math.abs(e.ax + Math.cos(a) * 8) < .01 && Math.abs(e.az + Math.sin(a) * 8) < .01, `${e.ax.toFixed(2)} ${e.az.toFixed(2)}`); }
}
/* ---------- nadar ---------- */
{
  const T = arena(POOL); T.until(c => c.swim, { mz: 1 }); T.s({}, 40); check('cai na água e boia', T.c.swim && Math.abs(T.c.y + 1.35) < .05, T.c.y.toFixed(2)); T.s({ mz: 1 }, 30); const v = T.c.vz; T.s({ mz: 1, sp: true }, 25); check('nada; correndo, nada depressa', v > 1.5 && v < 2.1 && T.c.vz > 2.8 && T.c.sta < 1, `${v.toFixed(2)} ${T.c.vz.toFixed(2)}`);
  T.s({ mz: 1 }, 120); check('a borda segura', T.c.swim && T.c.z < 8.6, T.c.z.toFixed(2)); T.s({ mz: 1, r: true }); check('Espaço na borda sai da água', !!T.c.vault && vaultKind(T.c.vault) === 1); T.until(c => !c.vault); T.s({}, 5); check('em pé no seco', T.c.y === 0 && !T.c.swim && T.c.z > 9);
  const S = arena(['water', 0, 5, 8, 8, 0, { y0: -.9 }]); S.until(c => c.z > 3, { mz: 1 }); S.s({ mz: 1 }, 10); check('raso: anda no fundo, devagar', S.c.wade && !S.c.swim && Math.abs(S.c.y + .9) < .01 && S.c.vz < 3); S.until(c => c.z > 8.4, { mz: 1 }); S.s({ mz: 1, r: true }); S.until(c => !c.vault); check('e sai pela borda', S.c.y === 0 && S.c.z > 9);
  const J = arena(['water', 0, 5, 8, 8, 0, { y0: -2 }], ['water', 0, 11, 8, 4, 0, { y0: -.9 }]); J.at(0, 5, -1.35); J.s({ mz: 1 }, 260); check('do fundo para o raso passa nadando', J.c.z > 10 && J.c.wade, `${J.c.z.toFixed(1)} ${J.c.y.toFixed(2)}`);
  const C = arena(POOL, ['crate', 0, -.2 + 1.2, 1.3, 1.3, 1]); C.at(0, -.3); for (let i = 0; i < 120 && !C.W.loose.size; i++) C.s({ mz: 1 }); C.s({}, 40); check('caixote empurrado para a água boia', C.o[1].y0 < -.3 && C.o[1].y0 > -.8 && C.o[1].held === 0, `${C.o[1].y0}`);
  const car = placeCar({ id: 9, t: 'car', x: 0, z: -4, w: 2, d: 4, h: 1.4, hp: 300, rot: 0 }, 0, -4, 0); for (let i = 0; i < 120; i++) stepCar(car, { th: 1, st: 0 }, 1 / 30, T.W.obs); check('carro para na borda', car.z + 2 < 1.2, car.z.toFixed(1)); const n = T.g.ai.nav; if (n) { n.sig = null; check('a IA desvia da água', !n.free(0, 5)); }
  check('piscina não vira chão nem obstáculo', waterAt(0, 5, T.W.obs) && groundAt(0, 5, 0, T.W.obs) === -2.4 && groundAt(9, 5, 0, T.W.obs) === 0);
}
/* ---------- predição ---------- */
for (const cable of [1, 0]) {   // uma volta pelo cabo e outra a nado
  // como na rede: a cada tick o cliente refaz o corpo com o pacote 's' e prevê a entrada seguinte; tem que dar no mesmo lugar do servidor
  const T = arena(POOL, plat(-1.5, 4, 3), ...(cable ? [['cable', 0, 9, .2, 20, 4.9, { y0: 2.4, dir: -1 }]] : []), ['container', 0, 22, 6, 2.4, 2.6]); T.at(0, -3, 3); let me = null, worst = 0, at = ''; const emit = T.p.sock.emit, seen = new Set(), D = 1 / 30; T.p.sock.emit = (t, d) => { if (t === 's') me = d.me; emit(t, d); }; T.s();
  for (let i = 0; i < 620; i++) {
    const c = T.c, r = c.swim ? c.z > 8.4 : c.zip ? i % 200 === 150 : c.y > 2.9 && c.z > -.5 || i % 37 === 5 || c.z > 20, inp = { mx: i % 50 < 10 ? .2 : 0, mz: 1, a: 0, sp: i % 90 > 30, r }, p = applyMe({ r: .42 }, me); for (const k of ['vault', 'zip', 'swim']) if (c[k]) seen.add(k); if (c.jump > 0) seen.add('jump');
    stepPlayer(p, inp, D, T.W.obs); T.s(inp); const e = Math.hypot(p.x - T.c.x, p.y - T.c.y, p.z - T.c.z); if (e > worst) { worst = e; at = `passo ${i}`; }
  }
  check('predição do cliente bate com o servidor', worst < .03, `${worst.toFixed(4)} ${at}`); check('passando por salto, subida e ' + (cable ? 'cabo' : 'nado'), ['jump', 'vault', cable ? 'zip' : 'swim'].every(k => seen.has(k)), [...seen].join());
}
/* ---------- a pista ---------- */
{ const W = new World('travessia', 1), has = t => W.obs.some(o => o.t === t); check('a pista de travessia carrega com tudo', has('water') && has('cable') && has('beam') && W.obs.length > 25); check('categoria nova no editor', PREFABS.zipline.cat === 'Travessia'); }
done();

// Veículos: entrar com E, acelerar, virar, bater, derrubar, atropelar, ser visto, descer e explodir.
import { makeGame, buildObs0, check, done } from './helpers.mjs';
import { findPart, partLabel } from '../shared/interactables.js';
import { boxDist, raySpan } from '../shared/math.js';
import { collide, los, shotClear } from '../shared/physics.js';
import { placeCar, stepCar, carSpeed, specOf, VEHICLES } from '../shared/vehicle.js';
import { PREFABS } from '../shared/prefabs.js';
import { WD } from '../shared/weapons.js';
const PI = Math.PI;

// caixa girada na geometria compartilhada
const box = placeCar({ x: 0, z: 0, w: 2, d: 4, h: 1.4, y0: 0, t: 'car', rot: 0 }, 0, 0, PI / 4);
check('distância até a caixa girada', Math.abs(boxDist(box, 2, 2) - (Math.hypot(2, 2) - 2)) < 1e-6 && Math.abs(boxDist(box, 2, -2) - (Math.hypot(2, 2) - 1)) < 1e-6);
check('raio contra a caixa girada', Math.abs(raySpan(5, -5, -Math.SQRT1_2, Math.SQRT1_2, box)[0] - (Math.hypot(5, 5) - 1)) < 1e-6);
const q = { x: .9, z: -.9, y: 0 }; collide(q, .42, [box]); check('empurra para fora pelo lado certo', Math.abs(boxDist(box, q.x, q.z) - .42) < 1e-6 && q.x > .9 && q.z < -.9);

// física pura: carro solto num plano
const mk = (v = 0) => { const o = placeCar({ t: 'car', w: 2, d: 4, h: 1.4, y0: 0, rot: 0 }, 0, 0, 0); o.vz = v; return o; };
const run = (o, inp, t, dt = 1 / 60, obs = []) => { for (let i = Math.round(t / dt); i > 0; i--) stepCar(o, inp, dt, obs); return o; };
const circle = v => { const o = mk(v); for (let i = 0; i < 240; i++) stepCar(o, { th: Math.max(-.3, Math.min(1, v - carSpeed(o))), st: 1 }, 1 / 60, []); return Math.hypot(o.vx, o.vz) / Math.abs(o.w2); };
{
  const a = circle(4), b = circle(14); check('devagar vira fechado, rápido abre a curva', a < 4.5 && b > a * 1.35, `${a.toFixed(1)} m -> ${b.toFixed(1)} m`);
  const o = run(mk(), { th: 1 }, 8); check('a velocidade máxima sai da potência contra o ar', carSpeed(o) > 14 && carSpeed(o) < 15.5, carSpeed(o).toFixed(1));
  const t = run(mk(12), { th: .5, st: 1 }, .05).w2, u = run(mk(12), { th: .5, st: 1 }, .4).w2; check('o giro tem inércia: demora a pegar', Math.abs(t) < Math.abs(u) * .35);
  const w = run(mk(14), { th: 1, st: 1 }, 2.5); check('acelerar com o volante todo virado não roda o carro', Math.abs(w.vx * Math.cos(w.yaw) - w.vz * Math.sin(w.yaw)) < 3 && carSpeed(w) > 8);
  const n = run(mk(12), { st: 1 }, .5), h = run(mk(12), { st: 1, hb: true }, .5); check('freio de mão solta a traseira', h.slip > n.slip * 3 && Math.abs(h.yaw) > Math.abs(n.yaw) * 1.4, `${n.yaw.toFixed(2)} -> ${h.yaw.toFixed(2)}`);
  run(h, { th: 1 }, 1); check('soltou, o carro volta a andar reto', h.slip < .3 && Math.abs(h.w2) < .05 && carSpeed(h) > 3);
  const stop = run(mk(15), { th: -1 }, 1.02); check('freia de 54 km/h em cerca de 1 s', Math.abs(carSpeed(stop)) < 1.5 && Math.abs(stop.x) < .01, carSpeed(stop).toFixed(2));
  check('freada forte marca as quatro rodas e acende a luz', (b => b.skid === 2 && b.brk === 1)(run(mk(12), { th: -1 }, .1))); check('freio de mão marca só a traseira', run(mk(12), { hb: true }, .1).skid === 1);
  check('andando normal não marca', (b => !b.skid && !b.brk)(run(mk(8), { th: .5, st: .3 }, 1)) && !run(mk(2), { th: -1 }, .05).skid);
  const post = x => [{ x, z: 4, w: .5, d: .5, h: 4, y0: 0, t: 'pillar', m: 'solid' }], c = run(mk(10), {}, .5, 1 / 60, post(0)), l = run(mk(10), {}, .5, 1 / 60, post(.8)), r = run(mk(10), {}, .5, 1 / 60, post(-.8));
  check('batida de canto roda o carro, de frente não', Math.abs(c.yaw) < .01 && l.yaw > .2 && Math.abs(l.yaw + r.yaw) < 1e-6, l.yaw.toFixed(2));
  const thin = run(mk(40), {}, .5, .1, [{ x: 0, z: 8, w: 20, d: .3, h: 4, y0: 0, t: 'bldg', m: 'solid' }]); check('rápido demais não atravessa parede fina', thin.z < 8);
  const P = [1 / 120, 1 / 30, .1].map(dt => run(run(mk(), { th: 1 }, 2, dt), { th: 1, st: 1 }, 1, dt)); check('taxa de quadros não muda o caminho', P.every(p => Math.hypot(p.x - P[0].x, p.z - P[0].z) < .1));
}

// pista vazia: só o carro e o que cada teste colocar
function track(yaw = PI) {
  const T = makeGame('galpao'), W = T.g.world; W.chars.filter(c => c !== T.c).forEach(c => W.removeChar(c)); W.pickups.clear(); W.fires.length = 0;
  const car = W.obs.find(o => o.t === 'car'); W.obs = [car]; W.exit.x = 999; placeCar(car, 0, 0, yaw); delete car.yaw; delete car.hw; delete car.hd; car.w = 2; car.d = 4; car.rot = 2; car.flip = false;
  T.g.ai.update = () => { };
  T.c.x = -1.6; T.c.z = -.2; T.car = car; T.W = W;
  T.put = (t, x, z, w, d, h, o = {}) => { const b = buildObs0({ id: W.ids.prop++, t, x, z, w, d, h, vs: 1, y0: 0, ...o }); W.obs.push(b); return b; };
  T.in = () => T.g.action(T.p, { k: 'it' }); return T;
}
{
  const T = track(), k = findPart(T.c, T.W.obs); check('E na porta da frente oferece dirigir', k?.p.seat && partLabel(k) === 'Dirigir carro', k && partLabel(k));
  T.in(); check('entra no carro', T.c.car === T.car && T.car.drv === T.c.id);
  T.step({ th: 1 }, 45); check('acelera para a frente', T.car.z < -8 && Math.abs(T.car.x) < .1, `z=${T.car.z.toFixed(1)}`); check('o motorista vai junto', T.c.x === T.car.x && T.c.z === T.car.z);
  const y = T.car.yaw; T.step({ th: 1, st: 1 }, 12); check('volante à direita vira à direita', T.car.yaw < y - .3 && T.car.x > .2, `x=${T.car.x.toFixed(1)}`);
  check('carro ocupado não abre nem deixa entrar', !findPart({ x: T.car.x + 1.2, z: T.car.z, y: 0 }, T.W.obs));
  check('motorista é visto dentro do carro', los(T.car.x + 10, T.car.z, T.car.x, T.car.z, T.W.obs));
  const shots = T.events.f || 0; T.step({ f: true }, 10); check('não atira dirigindo', (T.events.f || 0) === shots);
  T.step({ th: -1 }, 30); T.step({ hb: true }, 60); const still = T.car.x; T.step({}, 10); check('freia e para', Math.abs(T.car.x - still) < .05);
  T.step({ th: -1 }, 30); check('dá ré', T.car.vx * Math.sin(T.car.yaw) + T.car.vz * Math.cos(T.car.yaw) < -2);
  T.in(); check('desce ao lado do carro', !T.c.car && !T.car.drv && boxDist(T.car, T.c.x, T.c.z) >= .41);
  T.step({}, 90); check('sem motorista o carro para', Math.hypot(T.car.vx, T.car.vz) < .01); check('a porta bateu', !T.car.on);
}
{
  const T = track(); T.put('bldg', 0, -14, 20, 2, 6, { m: 'solid' }); T.in(); const hp = T.car.hp; T.step({ th: 1 }, 90);
  check('parede segura o carro', T.car.z > -13 + 1.9, `z=${T.car.z.toFixed(2)}`); check('bater amassa', T.car.hp < hp && T.events.cr > 0, `${hp} -> ${T.car.hp.toFixed(0)}`);
  T.car.hp = 320; T.step({ th: -1 }, 36); T.step({ th: 1, st: 1 }, 60); check('raspa na parede sem atravessar', T.car.z > -13 + .9 && T.car.x > 1, `x=${T.car.x.toFixed(1)} z=${T.car.z.toFixed(1)}`);
}
{
  const T = track(), b = T.put('roadblock', 0, -12, 2, .5, 1); T.in(); T.step({ th: 1 }, 60); check('arremessa o cavalete e segue', (b.dead || b.z < -14) && T.car.z < -13, `z=${T.car.z.toFixed(1)}`);
}
{
  const T = track(), e = T.W.spawnChar('e', 'enemy', .3, -12, 55), slow = T.W.spawnChar('e', 'enemy', 0, 9, 55); T.in(); T.step({ th: 1 }, 60);
  check('atropela', e.dead && T.p.kills === 1); check('quem está fora do caminho não se machuca', slow.hp === 55);
  const n = T.W.spawnChar('e', 'enemy', T.car.x, T.car.z - 2.2, 55); T.car.vx = T.car.vz = 0; T.step({}, 5); check('carro parado só empurra', n.hp === 55 && boxDist(T.car, n.x, n.z) > .4);
}
{
  const T = track(); for (const [x, z, w, d] of [[2.2, 0, 1, 12], [-2.2, 0, 1, 12], [0, 3.2, 3, 1], [0, -3.2, 3, 1]]) T.put('bldg', x, z, w, d, 5, { m: 'solid' });
  T.c.x = -1.4; T.g.vehicles.enter(T.p, T.car, { id: 'porta_fe' }); T.in(); check('sem espaço não desce', T.c.car === T.car);
}
{
  const T = track(); T.in(); T.step({ th: 1, st: 1 }, 20); T.g.damage.hurt(T.c, 500, 1, 0, null, T.c.x, T.c.z); T.step({}, 2); check('motorista morto solta o carro', T.c.dead && !T.car.drv && !T.c.car);
}
{
  const T = track(PI); T.in(); T.step({ th: 1, st: 1 }, 25); const yaw = T.car.yaw; T.g.damage.destroyProp(T.car); check('carro destruído solta o motorista', !T.c.car);
  T.step({}, 5); const w = T.W.obs.find(o => o.t === 'wreck'); check('carcaça fica no mesmo ângulo', w && w.yaw === yaw && Math.abs(w.hd - 1.9) < 1e-6);
}
{
  const T = track(), D = T.g.damage, hit = { zone: 'chest', h: 1.2, wd: null, dist: 5 }, loss = f => { T.c.hp = 100; f(); return 100 - T.c.hp; }, A = [() => D.hurt(T.c, 40, 1, 0, null, T.c.x, T.c.z, 0, 2, hit), () => D.hurt(T.c, 40, 1, 0, null, 0, 0), () => D.burn(T.c, 7)];
  const out = A.map(loss); T.in(); const ins = A.map(loss); check('dentro do carro o dano é menor (bala, explosão, fogo)', ins.every((v, i) => v > 0 && v < out[i] * .65), `${out.join('/')} -> ${ins.map(v => +v.toFixed(1)).join('/')}`);
  // bala que a lataria segura para na borda do carro, não no motorista
  const e = T.W.spawnChar('e', 'enemy', 8, 0, 55), ends = []; e.ang = -PI / 2; T.c.god = 1; const emit = T.W.emit; T.W.emit = (...a) => { if (a[0] === 's' && a[6] === 'metal') ends.push(a); emit.apply(T.W, a); };
  for (let i = 0; i < 40; i++) T.g.combat.fire(e, { ...WD.rifle, sp: 0 }, 'rifle'); T.W.emit = emit; check('bala segura para na lataria', ends.length > 5 && ends.every(a => Math.abs(a[3] - 1) < .05), `${ends.length} de 40`);
}
{
  const T = track(); T.in(); T.step({ th: 1 }, 10); T.g.leave(T.p); check('desconectar solta o carro', !T.car.drv);
}
{
  // o cliente parte do estado recebido (arredondado) e refaz as mesmas entradas: tem de chegar no mesmo lugar
  const T = track(); let me = null; const emit = T.p.sock.emit; T.p.sock.emit = (t, d) => { if (t === 's') me = d.me; emit(t, d); }; T.in(); T.step({ th: 1 }, 30); T.step({ th: 1, st: 1 }, 8);
  const d = me[27], o = placeCar({ t: 'car', w: 2, d: 4, h: 1.4, y0: 0, rot: 0 }, d[1], d[2], d[3]); Object.assign(o, { vx: d[4], vz: d[5], w2: d[7], sa: d[8], al: d[9] });
  T.step({ th: 1, st: -1, hb: true }, 10); for (let i = 0; i < 10; i++) stepCar(o, { th: 1, st: -1, hb: true }, 1 / 30, []);
  check('predição do cliente bate com o servidor', Math.hypot(o.x - T.car.x, o.z - T.car.z) < .02 && Math.abs(o.yaw - T.car.yaw) < .02, Math.hypot(o.x - T.car.x, o.z - T.car.z).toFixed(4));
}
/* ---------- o mundo reage ao carro ---------- */
const ride = (T, name) => { const { w, d, h, hp } = PREFABS[name]; Object.assign(T.car, { w, d, h, hp, model: name, use: name }); T.c.x = -w / 2 - .5; T.c.z = -specOf(T.car).seat; };
{
  const T = track(), a = T.put('barrel', 0, -8, .68, .68, 1), b = T.put('crate', 0, -24, 2.5, 2.2, 1.6); T.in(); const z = T.car.z; let top = 0, v = 0;
  for (let i = 0; i < 70; i++) { T.step({ th: 1 }); top = Math.max(top, a.y0 || 0); } check('tambor sai voando', top > .3 && (a.dead || a.z < -10), `subiu ${top.toFixed(2)} m, z=${a.z.toFixed(1)}`); check('e o carro não para', T.car.z < z - 14);
}
{
  const hitBox = name => { const T = track(); ride(T, name); const at = T.car.d / 2 + 2, b = T.put('crate', 0, -at, 2.5, 2.2, 1.6, { hp: 1e4 }); T.g.vehicles.enter(T.p, T.car, { id: 'porta_fe' }); T.car.vz = -10; T.step({ th: 0 }, 1); let min = 10; for (let i = 0; i < 60; i++) { const v0 = -T.car.vz; T.step({ th: 0 }); if (v0 - -T.car.vz > .6) min = -T.car.vz / v0; } return { keep: Math.min(1, min), z: b.z + at, in: boxDist(T.car, b.x, b.z) }; };
  const f = hitBox('fusca'), c = hitBox('caminhao_bau'); check('caixote pesado segura o fusca; o caminhão nem sente', f.keep < .75 && c.keep > .85, `${f.keep.toFixed(2)} / ${c.keep.toFixed(2)}`); check('o caixote anda e não fica dentro do veículo', f.z < -2 && c.z < -4 && f.in > 1 && c.in > 1, `${f.z.toFixed(1)} / ${c.z.toFixed(1)}`);
}
{
  const T = track(), w = T.put('bldg', 0, -14, 12, 1, 4), b = T.put('crate', 0, -12.2, 2.5, 2.2, 1.6, { hp: 1e4 }); T.in(); T.step({ th: 1 }, 40); check('caixote preso na parede segura o carro', T.car.z > -11.1 + 1.8 && b.z > -12.5, `carro ${T.car.z.toFixed(1)}, caixote ${b.z.toFixed(1)}`);
}
{
  const T = track(), p = T.put('lamp', 0, -14, .3, .3, 4.2), e = T.W.spawnChar('e', 'enemy', 0, -40, 55), ev = []; const emit = T.W.emit; T.W.emit = (...a) => { if (a[0] === 'd') ev.push(a); emit.apply(T.W, a); }; T.in(); T.step({ th: 1 }, 70);
  check('poste tomba na direção da batida', p.dead && ev.length === 1 && ev[0][3] < -.9 && ev[0][4] > 5, JSON.stringify(ev[0])); check('e o carro segue', T.car.z < -15);
  const q = T.put('lamp', 30, 30, .3, .3, 4.2); T.g.damage.destroyProp(q, 1, 0); const [, , dx, dz] = ev[1]; e.x = 30 + dx * 3; e.z = 30 + dz * 3; const hp = e.hp; T.step({}, 40); check('poste caindo machuca quem está embaixo', e.hp < hp);
}
{
  const T = track(), o = T.put('car', 0, -12, 2, 4, 1.4, { rot: 0, flip: false }); T.in(); T.step({ th: 1 }, 60); check('carro parado é empurrado e para sozinho', o.z < -12.5 && o.yaw !== undefined, `z=${o.z.toFixed(1)}`); T.step({ hb: true }, 150); check('os dois param separados', Math.hypot(o.vx, o.vz) < .01 && boxDist(o, T.car.x, T.car.z) > 1.8);
}
/* ---------- veículos da rua ---------- */
for (const name of Object.keys(VEHICLES)) {
  const T = track(); ride(T, name); const k = findPart(T.c, T.W.obs), S = specOf(T.car); T.in(); const on = T.c.car === T.car, seat = -T.c.z;
  T.step({ th: 1 }, 400); const v = carSpeed(T.car); T.step({ th: -1 }, 30); T.step({ hb: true }, 90); T.in(); check(`${name}: entra pela porta, chega à velocidade dele e desce`, on && partLabel(k) === 'Dirigir ' + S.n && Math.abs(seat - S.seat) < .01 && Math.abs(v - S.max) < .7 && !T.c.car && boxDist(T.car, T.c.x, T.c.z) >= .41, `${(v * 3.6).toFixed(0)} km/h`);
}
{
  const turn = name => { const o = placeCar({ t: 'car', model: name, w: PREFABS[name].w, d: PREFABS[name].d, h: 1, y0: 0, rot: 0 }, 0, 0, 0); o.vz = 4; for (let i = 0; i < 300; i++) stepCar(o, { th: Math.max(-.3, Math.min(1, 4 - carSpeed(o))), st: 1 }, 1 / 60, []); return Math.hypot(o.vx, o.vz) / Math.abs(o.w2); };
  check('caminhão abre mais a curva que o fusca', turn('caminhao_bau') > turn('fusca') * 1.4, `${turn('fusca').toFixed(1)} m / ${turn('caminhao_bau').toFixed(1)} m`);
  for (const name of Object.keys(VEHICLES)) { const o = placeCar({ t: 'car', model: name, w: PREFABS[name].w, d: PREFABS[name].d, h: 1, y0: 0, rot: 0 }, 0, 0, 0); o.vz = 11; run(o, { th: 1, st: 1 }, 2.5); if (Math.abs(o.vx * Math.cos(o.yaw) - o.vz * Math.sin(o.yaw)) > 3.5 || carSpeed(o) < 4) check(`${name} não roda sozinho`, false, `${carSpeed(o).toFixed(1)}`); }
}
{
  const T = track(); ride(T, 'caminhao_bau'); T.in(); const e = T.W.spawnChar('e', 'enemy', 8, T.c.z, 55); e.ang = -PI / 2; check('dá para mirar em quem dirige um veículo alto', shotClear(e, T.c, T.W.obs)); const hp = T.c.hp; for (let i = 0; i < 12; i++) T.g.combat.fire(e, { ...WD.rifle, sp: 0 }, 'rifle'); check('e acertar', T.c.hp < hp);
  const tree = T.put('tree', 0, -22, .7, .7, 4.5); T.c.god = 1; T.c.down = false; T.step({ th: 1 }, 110); check('caminhão derruba árvore', tree.dead, `z=${T.car.z.toFixed(1)}`);
  T.g.damage.destroyProp(T.car); T.step({}, 5); const w = T.W.obs.find(o => o.t === 'wreck'); check('carcaça de caminhão é alta', w && w.h > 2.5 && w.model === 'caminhao_bau');
}
done();

// Fase de teste "Cidade à noite": mapa original feito à mão.
// Posto com loja de conveniência -> becos com escada de incêndio -> avenida bloqueada (só passa por dentro do ônibus) -> praça e delegacia.
import { HP, PI, rng } from './core.js';

export const CITY_ZONES = ['Posto e loja de conveniência', 'Becos', 'Avenida bloqueada', 'Praça da delegacia'];

export function genCity(seed) {
  const R0 = rng(seed), R = (a, b) => a + R0() * (b - a);
  const obs = [], caches = [], pickups = [], enemies = [], neutrals = [], flats = [], lamps = [], fires = [];
  let oid = 1, pid = 1;
  const add = (x, z, w, d, h, t, ex) => { const o = { id: oid++, x, z, w, d, h, t, hp: HP[t] ?? Infinity, vs: (R0() * 1e9) | 0, y0: 0, ...ex }; obs.push(o); return o; };
  // caixa por limites (x0..x1, z0..z1)
  const box = (x0, x1, z0, z1, h, t, ex) => add((x0 + x1) / 2, (z0 + z1) / 2, Math.abs(x1 - x0), Math.abs(z1 - z0), h, t, ex);
  const bldg = (x0, x1, z0, z1, h = 6) => box(x0, x1, z0, z1, h, 'bldg');
  const wallX = (x0, x1, z, h = 3.2, t = 'wall') => box(x0, x1, z - .15, z + .15, h, t);
  const wallZ = (x, z0, z1, h = 3.2, t = 'wall') => box(x - .15, x + .15, z0, z1, h, t);
  const door = (x, z, len, alongX, hinge) => alongX ? add(x, z, len, .2, 2.6, 'door', { open: false, hinge }) : add(x, z, .2, len, 2.6, 'door', { open: false, hinge });
  const pk = (kind, x, z) => pickups.push({ id: pid++, kind, x, z });
  const inf = (x, z, n = 1, r = 1.5) => { for (let i = 0; i < n; i++) enemies.push({ x: x + R(-r, r), z: z + R(-r, r), hp: 70, ang: R(0, PI * 2), inf: 1 }); };
  const gun = (x, z, ang, y = 0) => enemies.push({ x, z, y, hp: 60, ang });
  const lamp = (x, z) => { add(x, z, .3, .3, 4.2, 'lamp'); lamps.push({ x, z }); };
  const wreck = (x, z, w, d, burn = true) => { add(x, z, w, d, .9, 'wreck'); if (burn) fires.push({ x, z, s: 1.1 }); };
  const car = (x, z, w, d) => add(x, z, w, d, 1.4, 'car');
  const cache = (x, z) => { const o = add(x, z, 1, .7, .7, 'cache'); caches.push({ id: o.id, x, z }); };
  const fence = (x0, x1, z0, z1) => box(x0, x1, z0, z1, 2.3, 'fence');

  // bordas do mapa
  const W = 36, D = 160;
  box(-W / 2 - 1, -W / 2, -D / 2, D / 2, 6, 'bldg'); box(W / 2, W / 2 + 1, -D / 2, D / 2, 6, 'bldg');
  box(-W / 2, W / 2, D / 2, D / 2 + 1, 6, 'bldg'); box(-W / 2, W / 2, -D / 2 - 1, -D / 2, 6, 'bldg');

  /* ---- setor 1: posto e loja de conveniência (z 80..42) ---- */
  flats.push({ x: 0, z: 68, w: 36, d: 24, c: '#4a4846' });                       // pátio do posto
  for (const x of [-6, -2, 2, 6]) add(x, 66, 1.1, .8, 1.5, 'pump');             // bombas (explodem!)
  add(-9, 66, .7, .7, 4, 'pillar'); add(9, 66, .7, .7, 4, 'pillar');
  car(12, 72, 2, 4); car(-13, 74, 4, 2);
  lamp(-15, 62); lamp(15, 62);
  // loja: x -18..-2, z 44..58; porta de vidro na frente e porta dos fundos
  wallX(-18, -10.2, 58); wallX(-7.8, -2, 58); door(-9, 58, 2.4, true, -1);
  wallZ(-2, 44, 58); wallX(-18, -13.2, 44); wallX(-10.8, -2, 44); door(-12, 44, 2.4, true, 1);
  for (const z of [54.5, 51, 47.5]) add(-11, z, 6, .8, 1.9, 'shelf');
  for (const z of [55, 51.5, 48]) add(-17.2, z, 1, 2.2, 2, 'cooler');
  box(-5.4, -2.2, 55.2, 56, 1, 'barrier');                                       // balcão
  neutrals.push({ x: -4, z: 56.8 });
  pk('shotgun', -4.6, 47); pk('ammo', -14, 49.5); pk('med', -14, 53);
  cache(-3, 45.2);
  inf(-12, 49.5, 2, 1); inf(-5, 52, 1, .5);
  inf(-3, 64, 2, 2); inf(7, 61, 1, 1);
  // prédio vizinho (bloqueia) e cerca no vão: a passagem é por dentro da loja
  bldg(2, 18, 41, 56); fence(-2, 2, 43.8, 44.2);

  /* ---- setor 2: becos (z 42..2) ---- */
  flats.push({ x: -4.5, z: 22, w: 5, d: 40, c: '#3a3836' });
  bldg(-18, -7, 22, 42); bldg(-2, 18, 28, 41);
  // escada de incêndio e sacada sobre o beco
  add(-2.8, 33.5, 1.2, 5, 3, 'stairs', { ax: 'z', dir: -1 });                   // sobe de z=36 para z=31
  box(-4.2, -2, 25.5, 31, 3, 'plat', { y0: 2.7 });
  box(-4.3, -4.1, 25.5, 31, 4, 'rail', { y0: 3 }); box(-4.2, -2, 25.4, 25.6, 4, 'rail', { y0: 3 });
  gun(-3, 27, PI * .1, 3);
  add(-6, 38, 1.8, 1, 1.3, 'dump'); add(-3, 21, 1, 1.8, 1.3, 'dump'); cache(-6.3, 30);
  inf(-5, 34, 2, 1); inf(-4.5, 24, 1, 1);
  lamp(-6.6, 26);
  // pátio interno com fogo num tambor
  flats.push({ x: 8, z: 22, w: 20, d: 12, c: '#3c3a38' });
  fires.push({ x: 6, z: 23, s: .5, free: 1 }); add(6, 23, .7, .7, .9, 'dump', { burnBin: 1 });
  inf(5, 22, 3, 2); inf(13, 25, 1, 1);
  pk('rifle', 12, 18); pk('ammo', 2, 26); pk('scrap', 15, 20); pk('scrap', -1, 18);
  fence(10, 10.4, 16, 22); add(15.5, 18, 4, 2, 1.4, 'car');
  bldg(-18, 6, 4, 16); bldg(12, 18, 2, 16);
  // passagem sul entre os prédios
  wreck(8.4, 9, 2, 4, false); inf(9, 6, 2, 1);
  lamp(11.6, 12);

  /* ---- setor 3: avenida bloqueada (z 2..-40) ---- */
  flats.push({ x: -16, z: -19, w: 4, d: 42, c: '#5b5753' }); flats.push({ x: 16, z: -19, w: 4, d: 42, c: '#5b5753' });
  for (let z = 0; z > -40; z -= 4) flats.push({ x: 0, z: z - 1, w: .25, d: 2, c: '#d9c25a' });
  car(-8, -4, 4, 2); car(4, -9, 2, 4); car(-11, -12, 4, 2); car(12, -6, 4, 2);
  wreck(-3, -13, 4, 2.2); add(1, -3, .68, .68, 1, 'barrel'); add(1.7, -3.4, .68, .68, 1, 'barrel');
  inf(-6, -8, 3, 2.5); inf(8, -14, 2, 2); inf(-12, -4, 1, 1); inf(13, -12, 2, 1.5);
  pk('smg', -14, -2); pk('grenade', 10, -2); pk('ammo', -2, -9); pk('lmg', 15, -15);
  lamp(-14.5, -6); lamp(14.5, -6); lamp(-14.5, -30); lamp(14.5, -30);
  // bloqueio em z=-20: cercas com carros em chamas na frente; só se passa por dentro do ônibus
  fence(-18, -9.2, -20.2, -19.8); fence(3.2, 18, -20.2, -19.8);
  wreck(-14, -18.6, 4, 2); wreck(7, -18.6, 4, 2); wreck(12.5, -21.4, 4, 2); wreck(-14.5, -21.4, 4, 2);
  // ônibus atravessado: x -9..3, z -18.5..-21.5; porta norte perto de x=0, porta sul perto de x=-7
  const bz0 = -21.5, bz1 = -18.5;
  box(-9, -1.2, bz1 - .15, bz1 + .15, 2.8, 'bus'); box(.6, 3, bz1 - .15, bz1 + .15, 2.8, 'bus');
  box(-9, -7.6, bz0 - .15, bz0 + .15, 2.8, 'bus'); box(-5.8, 3, bz0 - .15, bz0 + .15, 2.8, 'bus');
  box(-9.15, -8.85, bz0, bz1, 2.8, 'bus'); box(2.85, 3.15, bz0, bz1, 2.8, 'bus');
  for (let x = -8.2; x < 2.5; x += 1.1) { if (x < -1.4 || x > .8) add(x, bz1 - .6, .7, .7, .9, 'seat'); if (x < -7.8 || x > -5.6) add(x, bz0 + .6, .7, .7, .9, 'seat'); }
  inf(-3, -20, 1, .3);
  inf(-5, -27, 3, 2); inf(6, -30, 2, 2); inf(-12, -34, 2, 1.5);
  pk('med', 0, -25); pk('sniper', -15, -36);

  /* ---- setor 4: praça e delegacia (z -40..-80) ---- */
  flats.push({ x: 0, z: -52, w: 24, d: 22, c: '#6a655e' });
  bldg(-18, -12, -40, -80); bldg(12, 18, -40, -80);
  add(0, -50, 4, 4, 1, 'barrier');                                              // fonte/canteiro central (cobertura baixa)
  car(-7, -45, 2, 4); car(8, -47, 4, 2);
  box(-6, -3, -57.3, -56.7, 1, 'barrier'); box(3, 6, -57.3, -56.7, 1, 'barrier');
  lamp(-10.5, -44); lamp(10.5, -44); lamp(-10.5, -58); lamp(10.5, -58);
  inf(-5, -48, 2, 2); inf(6, -52, 2, 2);
  gun(-4.5, -58.2, 0, 0); gun(4.5, -58.2, 0, 0);
  // degrau de entrada e a delegacia: x -12..12, z -62..-80
  box(-4, 4, -59.5, -62, .4, 'porch');
  wallX(-12, -1.3, -62, 3.6); wallX(1.3, 12, -62, 3.6); door(-.65, -62, 1.3, true, -1); door(.65, -62, 1.3, true, 1);
  box(-6, 1.6, -67.4, -66.6, 1.1, 'barrier');                                     // balcão do plantão
  wallX(-12, -4, -70, 3.2); wallX(4, 12, -70, 3.2); wallZ(-4, -70, -74, 3.2); wallZ(4, -70, -74, 3.2);
  inf(-8, -66, 2, 1.5); inf(8, -66, 1, 1);
  pk('ammo', -9, -64); pk('med', 9, -64);
  const exit = { x: 0, z: -73 };

  // inimigos com arma também vêm do gerador do galpão: aqui o resto são infectados
  return { seed, level: 'cidade', obs, doors: [], exit, caches, pickups, enemies, neutrals, carpets: [], flats, lamps, fires, zones: CITY_ZONES, start: { x: 0, z: 75 }, floor: 'asphalt', env: [22, 'rain'], nextObs: oid, nextPk: pid };
}

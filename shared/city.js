// Fase de teste "Cidade à noite": mapa original, descrito só com prefabs (o formato que o editor de fases vai gerar).
// Posto com loja de conveniência -> becos com escada de incêndio -> avenida bloqueada (só passa por dentro do ônibus) -> praça e delegacia.
import { buildLevel, bx } from './prefabs.js';

export const CITY_ZONES = ['Posto e loja de conveniência', 'Becos', 'Avenida bloqueada', 'Praça da delegacia'];

const PI = Math.PI;
const inf = (x, z, n = 1, r = 1.5) => ['infected', x, z, { n, r }];
const item = (k, x, z) => ['item', x, z, { k }];
const ground = (x, z, w, d, c) => ['floor', x, z, { w, d, c }];
const H = { rot: 1 }; // carro/destroço deitado (comprido no eixo x)

export const CITY = {
  id: 'cidade', name: 'Cidade à noite', zones: CITY_ZONES, start: { x: 0, z: 75 }, exit: { x: 0, z: -73 }, floor: 'asphalt', env: [22, 'rain'],
  place: [
    // bordas do mapa
    ['building', ...bx(-19, -18, -80, 80)], ['building', ...bx(18, 19, -80, 80)], ['building', ...bx(-18, 18, 80, 81)], ['building', ...bx(-18, 18, -81, -80)],

    /* ---- setor 1: posto e loja de conveniência (z 80..42) ---- */
    ground(0, 68, 36, 24, '#4a4846'),
    ['pump', -6, 66], ['pump', -2, 66], ['pump', 2, 66], ['pump', 6, 66], ['pillar', -9, 66], ['pillar', 9, 66],
    ['car', 12, 72], ['car', -13, 74, H],
    ['lamp', -15, 62], ['lamp', 15, 62],
    ['store', -10, 51],
    item('shotgun', -4.6, 47), item('ammo', -14, 49.5), item('med', -14, 53), ['cache', -3, 45.2],
    inf(-12, 49.5, 2, 1), inf(-5, 52, 1, .5), inf(-3, 64, 2, 2), inf(7, 61, 1, 1),
    // prédio vizinho e alambrado no vão: a passagem é por dentro da loja
    ['building', ...bx(2, 18, 41, 56)], ['fence', ...bx(-2, 2, 43.8, 44.2)],

    /* ---- setor 2: becos (z 42..2) ---- */
    ground(-4.5, 22, 5, 40, '#3a3836'),
    ['building', ...bx(-18, -7, 22, 42)], ['building', ...bx(-2, 18, 28, 41)],
    ['fire_escape', -3.1, 28.25], ['gunman', -3, 27, { ang: PI * .1, y: 3 }],
    ['dumpster', -6, 38], ['dumpster', -3, 21, { rot: 1 }], ['cache', -6.3, 30],
    inf(-5, 34, 2, 1), inf(-4.5, 24, 1, 1), ['lamp', -6.6, 26],
    // pátio interno com fogo num tambor
    ground(8, 22, 20, 12, '#3c3a38'), ['burn_bin', 6, 23],
    inf(5, 22, 3, 2), inf(13, 25, 1, 1),
    item('rifle', 12, 18), item('ammo', 2, 26), item('scrap', 15, 20), item('scrap', -1, 18),
    ['fence', ...bx(10, 10.4, 16, 22)], ['car', 15.5, 18, H],
    ['building', ...bx(-18, 6, 4, 16)], ['building', ...bx(12, 18, 2, 16)],
    ['wreck_cold', 8.4, 9], inf(9, 6, 2, 1), ['lamp', 11.6, 12],

    /* ---- setor 3: avenida bloqueada (z 2..-40) ---- */
    ground(-16, -19, 4, 42, '#5b5753'), ground(16, -19, 4, 42, '#5b5753'),
    ...Array.from({ length: 10 }, (_, i) => ground(0, -1 - i * 4, .25, 2, '#d9c25a')),
    ['car', -8, -4, H], ['car', 4, -9], ['car', -11, -12, H], ['car', 12, -6, H],
    ['wreck', -3, -13, { rot: 1, d: 4, w: 2.2 }], ['barrel', 1, -3], ['barrel', 1.7, -3.4],
    inf(-6, -8, 3, 2.5), inf(8, -14, 2, 2), inf(-12, -4, 1, 1), inf(13, -12, 2, 1.5),
    item('smg', -14, -2), item('grenade', 10, -2), item('ammo', -2, -9), item('lmg', 15, -15),
    ['lamp', -14.5, -6], ['lamp', 14.5, -6], ['lamp', -14.5, -30], ['lamp', 14.5, -30],
    // bloqueio em z=-20: alambrados com carros em chamas; só se passa por dentro do ônibus (ou explodindo a lataria)
    ['fence', ...bx(-18, -9.2, -20.2, -19.8)], ['fence', ...bx(3.2, 18, -20.2, -19.8)],
    ['wreck', -14, -18.6, H], ['wreck', 7, -18.6, H], ['wreck', 12.5, -21.4, H], ['wreck', -14.5, -21.4, H],
    ['bus', -3, -20],
    inf(-3, -20, 1, .3), inf(-5, -27, 3, 2), inf(6, -30, 2, 2), inf(-12, -34, 2, 1.5),
    item('med', 0, -25), item('sniper', -15, -36),

    /* ---- setor 4: praça e delegacia (z -40..-80) ---- */
    ground(0, -52, 24, 22, '#6a655e'),
    ['building', ...bx(-18, -12, -80, -40)], ['building', ...bx(12, 18, -80, -40)],
    ['planter', 0, -50],
    ['car', -7, -45], ['car', 8, -47, H],
    ['barrier', ...bx(-6, -3, -57.3, -56.7)], ['barrier', ...bx(3, 6, -57.3, -56.7)],
    ['pillar', -8, -55, { w: .8, d: .8 }], ['pillar', 8, -55, { w: .8, d: .8 }],
    ['lamp', -10.5, -44], ['lamp', 10.5, -44], ['lamp', -10.5, -58], ['lamp', 10.5, -58],
    inf(-5, -48, 2, 2), inf(6, -52, 2, 2),
    ['gunman', -4.5, -58.2, { ang: 0 }], ['gunman', 4.5, -58.2, { ang: 0 }],
    ['police_station', 0, -62],
    inf(-8, -66, 2, 1.5), inf(8, -66, 1, 1),
    item('ammo', -9, -64), item('med', 9, -64)
  ]
};

export const genCity = seed => buildLevel(CITY, seed);

// Fase de teste "Cidade à noite": mapa original, descrito só com prefabs (o formato que o editor de fases vai gerar).
// Posto com loja de conveniência -> becos com escada de incêndio -> avenida bloqueada (só passa por dentro do ônibus) -> praça e delegacia.
import { buildLevel, bx } from '../prefabs.js';

export const CITY_ZONES = ['Posto e loja de conveniência', 'Becos', 'Avenida bloqueada', 'Praça da delegacia'];

const PI = Math.PI;
const inf = (x, z, n = 1, r = 1.5) => ['infected', x, z, { n, r }];
const item = (k, x, z) => ['item', x, z, { k }];
const ground = (x, z, w, d, c) => ['floor', x, z, { w, d, c }];
const H = { rot: 1 };
const deco = (k, x, z, o = {}) => [k, x, z, o]; // carro/destroço deitado (comprido no eixo x)

export const CITY = {
  id: 'cidade', name: 'Cidade à noite', zones: CITY_ZONES, start: { x: 0, z: 75 }, exit: { x: 0, z: -73 }, floor: 'asphalt', env: [22, 'rain'],
  place: [
    // bordas do mapa
    ['building', ...bx(-19, -18, -80, 80)], ['building', ...bx(18, 19, -80, 80)], ['building', ...bx(-18, 18, 80, 81)], ['building', ...bx(-18, 18, -81, -80)],

    /* ---- setor 1: posto e loja de conveniência (z 80..42) ---- */
    deco('pavement', 0, 68, { w: 36, d: 24 }), deco('parasol', 6.5, 60.6), deco('parasol', 10.8, 61), deco('road_sign', 16.5, 60.5),
    ['pump', -6, 66], ['pump', -2, 66], ['pump', 2, 66], ['pump', 6, 66], ['pillar', -9, 66], ['pillar', 9, 66],
    ['car', 12, 72], ['car', -13, 74, H],
    ['lamp', -15, 62], ['lamp', 15, 62],
    ['store', -10, 51],
    // fachada da loja: calçada, toldo listrado, letreiro e neon na vitrine (nomes originais)
    deco('sidewalk', -10, 59.2, { w: 16, d: 2.2 }), deco('awning', -10, 58.15, { w: 15.4, d: 1.1, y: 2.75, c: '#c8352a' }),
    deco('sign', -10, 58.3, { w: 6.5, y: 3.75, t: 'MERCADINHO 24H', c: '#8a2a22' }), deco('neon', -5.2, 58.25, { w: 2.4, y: 1.7, t: 'ABERTO', c: '#ff4a8a' }), deco('neon', -14.6, 58.25, { w: 2.2, y: 1.7, t: 'GELO', c: '#4ac8ff' }),
    deco('sidewalk', 10, 57, { w: 16, d: 2 }), deco('trash_can', 3, 57.2), deco('hydrant', 7.5, 57.3), deco('bench', 13, 57.4, { ang: Math.PI }),
    ['tree', -16, 77.5], ['tree', 16, 78], ['tree', -1, 78.2], deco('bush', -14, 78.4), deco('bush', 13.5, 78.4), deco('bush', 3, 78.6),
    deco('cone', -4, 70), deco('cone', -3.2, 70.6), deco('paper', 6, 72), deco('manhole', 9, 64),
    item('shotgun', -4.6, 47), item('ammo', -14, 49.5), item('med', -14, 53), ['cache', -3, 45.2],
    inf(-12, 49.5, 2, 1), inf(-5, 52, 1, .5), inf(-3, 64, 2, 2), inf(7, 61, 1, 1),
    // prédio vizinho e alambrado no vão: a passagem é por dentro da loja
    ['building', ...bx(2, 18, 41, 56)], ['fence', ...bx(-2, 2, 43.8, 44.2)],

    /* ---- setor 2: becos (z 42..2) ---- */
    deco('pole', -2.6, 36, { ang: Math.PI / 2 }), deco('pole', -2.6, 18, { ang: Math.PI / 2 }),
    ['building', ...bx(-18, -7, 22, 42)], ['building', ...bx(-2, 18, 28, 41)],
    ['fire_escape', -3.1, 28.25], ['gunman', -3, 27, { ang: PI * .1, y: 3 }],
    ['dumpster', -6, 38], deco('neon', -6.85, 33, { w: 3, y: 3.4, t: 'BAR DO ZÉ', c: '#ff5ab0', ang: Math.PI / 2 }), deco('paper', -4, 30, { s: 4 }), deco('trash_can', -6.4, 22.5), deco('manhole', -4.5, 14), ['dumpster', -3, 21, { rot: 1 }], ['cache', -6.3, 30],
    inf(-5, 34, 2, 1), inf(-4.5, 24, 1, 1), ['lamp', -6.6, 26],
    // pátio interno com fogo num tambor
    deco('pavement', 8, 22, { w: 20, d: 12 }), ['burn_bin', 6, 23], ['tree', 16.5, 27], ['tree', 4, 17], deco('bench', 9, 27.2, { ang: Math.PI }), deco('bush', 2.5, 27.5), deco('paper', 10, 20),
    inf(5, 22, 3, 2), inf(13, 25, 1, 1),
    item('rifle', 12, 18), item('ammo', 2, 26), item('scrap', 15, 20), item('scrap', -1, 18),
    ['fence', ...bx(10, 10.4, 16, 22)], ['car', 15.5, 18, H],
    ['building', ...bx(-18, 6, 4, 16)], ['building', ...bx(12, 18, 2, 16)],
    ['wreck_cold', 8.4, 9], inf(9, 6, 2, 1), ['lamp', 11.6, 12],

    /* ---- setor 3: avenida bloqueada (z 2..-40) ---- */
    deco('sidewalk', -16, -19, { w: 4, d: 42 }), deco('sidewalk', 16, -19, { w: 4, d: 42 }),
    ['tree', -16.6, -9.5], ['tree', 16.6, -11], ['tree', -16.6, -34], ['tree', 16.6, -36], deco('hydrant', -14.6, -15), deco('trash_can', 14.7, -24), deco('bench', -16.8, -26, { ang: -Math.PI / 2 }),
    deco('manhole', -5, -6), deco('manhole', 6, -33), deco('paper', 2, -16, { s: 5 }), deco('paper', -8, -30),
    deco('cone', -1, -11.5), deco('cone', -5.2, -14.6), deco('cone', 1.2, -14.2), deco('work_light', -9, -17.4), deco('work_light', 4, -17.4),
    ['roadblock', -10.6, -17], ['roadblock', 5.2, -17.2],
    deco('traffic_light', -13.6, 1, { ang: Math.PI }), deco('traffic_light', 13.6, -39.4), deco('road_sign', -15, -2.5), deco('road_sign', 15.2, -37.6), deco('pole', 17, -22, { ang: Math.PI / 2 }),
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
    deco('pavement', 0, -52, { w: 24, d: 22 }),
    ['building', ...bx(-18, -12, -80, -40)], ['building', ...bx(12, 18, -80, -40)],
    ['planter', 0, -50], deco('bush', -1, -49, { y: 1 }), deco('bush', 1.1, -51, { y: 1 }), deco('bush', .8, -48.8, { y: 1, s: .8 }), ['tree', 0, -50.6, { h: 5 }],
    ['tree', -10.5, -50.5], ['tree', 10.5, -51.5], deco('bench', -9.8, -47, { ang: Math.PI / 2 }), deco('trash_can', 9.6, -46), deco('manhole', 3, -44), deco('paper', -3, -53),
    ['car', -7, -45], ['car', 8, -47, H],
    ['barrier', ...bx(-6, -3, -57.3, -56.7)], ['barrier', ...bx(3, 6, -57.3, -56.7)],
    ['lamp', -10.5, -44], ['lamp', 10.5, -44], ['lamp', -10.5, -58], ['lamp', 10.5, -58],
    inf(-5, -48, 2, 2), inf(6, -52, 2, 2),
    ['gunman', -4.5, -58.2, { ang: 0 }], ['gunman', 4.5, -58.2, { ang: 0 }],
    ['police_station', 0, -62],
    deco('sign', 0, -61.75, { w: 6, y: 4.3, t: 'DELEGACIA', c: '#1d3a6a' }), deco('neon', -6.5, -61.85, { w: 2.6, y: 2.4, t: 'PLANTÃO', c: '#4aa8ff' }), deco('neon', 6.5, -61.85, { w: 2.6, y: 2.4, t: '24H', c: '#ff4a4a' }),
    deco('cone', -3, -58.6), deco('cone', 3.4, -58.9),
    inf(-8, -66, 2, 1.5), inf(8, -66, 1, 1),
    item('ammo', -9, -64), item('med', 9, -64)
  ]
};

export const genCity = seed => buildLevel(CITY, seed);

// Fase de teste "Cidade à noite": mapa original, descrito só com prefabs (o formato que o editor de fases vai gerar).
// Sete setores em ~370 m, cada um com mais de um caminho (rua, becos dos fundos, interiores de lojas):
// posto -> rua do comércio (bloqueada, passa pelos becos) -> becos e pátio -> avenida bloqueada (ônibus ou loja)
// -> pátio de contêineres -> praça -> delegacia.
// Convenção: +z é o lado da câmera (início), -z é o fundo (objetivo). Fachadas da frente olham para +z.
import { buildLevel, bx } from '../prefabs.js';

export const CITY_ZONES = [
  { n: 'Posto e loja de conveniência', z0: 220, z1: 160 }, { n: 'Rua do comércio', z0: 160, z1: 108 },
  { n: 'Becos e pátio', z0: 108, z1: 60 }, { n: 'Avenida bloqueada', z0: 60, z1: 10 },
  { n: 'Pátio de contêineres', z0: 10, z1: -40 }, { n: 'Praça', z0: -40, z1: -95 }, { n: 'Delegacia', z0: -95, z1: -170 }];

const PI = Math.PI, H = { rot: 1 };
const inf = (x, z, n = 1, r = 1.5) => ['infected', x, z, { n, r }];
const gun = (x, z, ang = 0, o = {}) => ['gunman', x, z, { ang, ...o }];
const item = (k, x, z) => ['item', x, z, { k }];
const deco = (k, x, z, o = {}) => [k, x, z, o];
const B = (x0, x1, z0, z1) => ['building', ...bx(x0, x1, z0, z1)];
const fence = (x0, x1, z0, z1) => ['fence', ...bx(x0, x1, z0, z1)];
const walk = (x0, x1, z0, z1) => deco('sidewalk', (x0 + x1) / 2, (z0 + z1) / 2, { w: Math.abs(x1 - x0), d: Math.abs(z1 - z0) });
const pave = (x0, x1, z0, z1) => deco('pavement', (x0 + x1) / 2, (z0 + z1) / 2, { w: Math.abs(x1 - x0), d: Math.abs(z1 - z0) });
// placa e neon numa fachada: f = lado para onde a fachada olha ('+z', '+x', '-x')
const ANG = { '+z': 0, '+x': PI / 2, '-x': -PI / 2 };
const sign = (t, x, z, f, c = '#8a2a22', w = 6, y = 3.75) => deco('sign', x, z, { w, y, t, c, ang: ANG[f] });
const neon = (t, x, z, f, c = '#ff4a8a', w = 2.4, y = 2) => deco('neon', x, z, { w, y, t, c, ang: ANG[f] });
const awning = (x, z, f, w, c) => deco('awning', x, z, { w, d: 1.1, y: 2.75, c, ang: ANG[f] });
// mobiliário de calçada: poste a cada 'step' metros, árvore, lixeira e hidrante entre eles
function streetFurniture(x, z0, z1, step = 18, o = {}) {
  const out = [], s = Math.sign(z1 - z0);
  for (let z = z0, i = 0; s > 0 ? z <= z1 : z >= z1; z += step * s, i++) {
    out.push(['lamp', x, z]);
    if (!o.noTrees) out.push(['tree', x + Math.sign(x) * .2, z + step * s / 2]);
    out.push(deco(i % 2 ? 'trash_can' : 'hydrant', x - Math.sign(x) * .1, z + step * s * .3));
  }
  return out;
}

export const CITY = {
  id: 'cidade', name: 'Cidade à noite', zones: CITY_ZONES.map(z => z.n), zoneZ: CITY_ZONES, bounds: { x0: -30, x1: 30, z0: -160, z1: 214 },
  start: { x: 6, z: 199 }, exit: { x: 0, z: -131 }, floor: 'asphalt', env: [20.6, 'wet'],
  place: [
    /* ======== setor 1: posto e loja de conveniência (z 214..160) ======== */
    // borda do lado da câmera: alambrado, árvores e carros (prédio aqui taparia a visão)
    fence(-30, 30, 206.8, 207.2), ['tree', -26, 209], ['tree', -12, 209.5], ['tree', 9, 209], ['tree', 24, 209.5], ['caminhao_carroceria', -19, 210, H], ['car', 16, 210.5, H], deco('bush', 1, 208.5), deco('bush', -5, 209),
    B(-30, -22, 165, 207), B(20, 30, 170, 207),
    pave(-3, 20, 180, 203), deco('parasol', 15.5, 182.5), deco('parasol', 18, 186), deco('road_sign', 19, 179.5),
    ['pump', 2, 189], ['pump', 6, 189], ['pump', 10, 189], ['pump', 14, 189], ['pillar', -.5, 189], ['pillar', 16.5, 189],
    ['fusca', 15, 198], ['car', -12, 197, H], ['wreck_cold', -8, 186, H], ['kombi', 3, 182, H],
    ['lamp', -20.5, 190], ['lamp', 18.5, 175], ['lamp', -1, 200],
    deco('tall_grass', -17.5, 202, { w: 7, d: 4 }), deco('tall_grass', 17, 202.8, { w: 5, d: 2.4 }), item('rock', 5, 201.5), item('rock', 7.5, 201.2), item('bottle', 6.2, 200.6), item('can', 4.2, 202.2), item('knife', 3.4, 200.4), item('bat', 8.6, 200), item('pipe', 1.6, 199.6),
    ['seat', 4, 196], ['crate_small', 2, 195.8], ['barrel', .2, 195.4], ['crate', 10.5, 198.4], ['container', 9.5, 193.1],   // para carregar, empurrar e escalar
    ['store', -11, 172],
    walk(-19, -3, 179, 181.4), awning(-11, 179.15, '+z', 15.4, '#c8352a'),
    sign('MERCADINHO 24H', -11, 179.3, '+z'), neon('ABERTO', -6.2, 179.25, '+z', '#ff4a8a', 2.4, 1.7), neon('GELO', -15.6, 179.25, '+z', '#4ac8ff', 2.2, 1.7),
    ['tree', -20, 203.5], ['tree', 18, 203.8], ['tree', 4, 204], deco('bush', -15, 204), deco('bush', 12, 204.2), deco('bush', -4, 204.2),
    deco('cone', -2, 194), deco('cone', -1.2, 194.6), deco('paper', 8, 196), deco('manhole', 11, 183), deco('trash_can', -2, 181.8),
    item('shotgun', -5.6, 168), item('ammo', -15, 170.5), item('med', -15, 174), ['cache', -4, 166.2],
    inf(-13, 170.5, 2, 1), inf(-6, 173, 1, .5), inf(-1, 188, 2, 2), inf(9, 185, 2, 1.5), inf(-20.5, 172, 1, .3),
    // limite norte: alambrado no meio (passa pela loja), beco estreito à esquerda (x -22..-19) e corredor à direita (x 18..20)
    fence(-3, 3, 164.8, 165.2), B(3, 18, 157, 170), ['dumpster', -20.6, 176, { rot: 1 }], deco('paper', -20.5, 168),
    ['dumpster', 22, 163, { rot: 1 }], deco('manhole', 22, 160),

    /* ======== setor 2: rua do comércio (z 160..108), bloqueada no fim: passa pelos becos dos fundos ======== */
    B(-30, -28, 108, 165), B(26, 30, 108, 170),
    pave(-28, 3, 157, 165), deco('bench', -14, 162.8, { ang: PI }), deco('bench', -6, 162.8, { ang: PI }), ['tree', -24, 161], deco('bush', -10, 164), inf(-12, 160, 2, 2),
    walk(-11, -8, 108, 157), walk(8, 11, 108, 136),
    ...streetFurniture(-9.4, 152, 114, 19), ...streetFurniture(9.4, 133, 114, 19, { noTrees: true }),
    // armaria (loja virada para a rua, porta dos fundos no beco)
    ['store', -18, 149, { rot: 3 }], sign('ARMARIA CALIBRE', -10.7, 149, '+x', '#1f3550'), awning(-10.85, 149, '+x', 15.4, '#2a6ac8'),
    neon('ARMAS', -10.75, 144.5, '+x', '#ff5050', 2.2, 1.7), neon('MUNIÇÃO', -10.75, 153.6, '+x', '#4ac8ff', 2.6, 1.7),
    item('rifle', -18, 152), item('ammo', -18, 146), item('grenade', -22, 144), gun(-20, 149, PI / 2), inf(-15, 141.8, 2, .8),
    B(-25, -11, 110, 134), neon('HOTEL', -10.9, 128, '+x', '#ffd04a', 2.4, 4.5), neon('BAR', -10.9, 118, '+x', '#ff5ab0', 1.8, 2.2),
    B(11, 20, 138, 157), neon('LANCHES', 10.9, 150, '-x', '#ffb04a', 2.6, 2.2), neon('PENHORES', 10.9, 142, '-x', '#7cff8a', 2.8, 3.8),
    // farmácia (loja virada para a rua, porta dos fundos no corredor leste)
    ['store', 17, 123, { rot: 1 }], sign('FARMÁCIA', 9.8, 123, '-x', '#1c6a3a'), awning(9.9, 123, '-x', 15.4, '#2fa04a'), neon('24H', 9.85, 127.8, '-x', '#4aff8a', 2, 1.7),
    item('med', 17, 126), item('med', 13, 119), ['cache', 21.5, 130], inf(16, 121, 2, 1),
    // carros na rua, destroços e pessoal
    ['car', -6, 150], ['furgao', 6, 140, { rot: 2 }], ['wreck_cold', -1, 131, H], ['picape', -6, 122], ['car', 6, 117, { rot: 2 }],
    deco('manhole', 1, 146), deco('paper', -2, 136, { s: 5 }), deco('cone', 2, 126), deco('cone', 3, 125.2),
    inf(0, 146, 3, 2.5), inf(-3, 133, 2, 2), inf(3, 120, 3, 2), inf(-26.5, 140, 1, .5), inf(24.5, 145, 1, .5),
    // becos dos fundos: oeste (x -28..-25) e leste (x 20..26 / 24..26 ao lado da farmácia)
    ['dumpster', -26.5, 128, { rot: 1 }], deco('trash_can', -27, 136.5), deco('paper', -26.5, 120), ['lamp', -25.5, 124],
    ['dumpster', 23, 150], deco('trash_can', 25.4, 140), ['barrel', 25, 112], ['barrel', 24.4, 111.4], ['lamp', 21, 146],
    // bloqueio da rua: alambrado com carros em chamas de calçada a calçada
    fence(-11, 11, 109.8, 110.2), fence(10.8, 11.2, 108, 115), ['wreck', -6, 111.5, H], ['wreck', 4, 111.8, H], ['roadblock', -1, 112.4], deco('work_light', 8.5, 112), deco('cone', -9, 112),
    sign('RUA INTERDITADA', 0, 110.05, '+z', '#a8321e', 5, 2.9),

    /* ======== setor 3: becos e pátio (z 108..60) ======== */
    B(-30, -28, 60, 108), B(26, 30, 60, 108),
    B(-25, -4, 86, 106), B(4, 24, 92, 106), B(-25, -6, 64, 80), B(6, 26, 60, 70),
    // ruela atrás do bloqueio (z 106..110) liga os dois becos
    deco('paper', -15, 107.5), deco('trash_can', 14, 107.2), ['lamp', -18, 107.4], inf(-18, 107.5, 2, 1), inf(15, 107.8, 1, .5),
    // beco oeste com escada de incêndio e atirador na sacada
    ['fire_escape', -26.6, 96.25], gun(-26.6, 95, PI * .1, { y: 3 }), neon('BAR DO ZÉ', -25.1, 100, '-x', '#ff5ab0', 3, 3.4),
    ['dumpster', -26.5, 88, { rot: 1 }], deco('manhole', -26.5, 76), ['cache', -27.3, 70], ['lamp', -25.4, 82], inf(-26.5, 84, 2, .8), inf(-26.5, 66, 1, .6),
    // ruela central (x -4..4) e corredor leste (x 24..26) chegam ao pátio
    ['dumpster', -2.6, 100, { rot: 1 }], deco('paper', 1, 95, { s: 4 }), inf(0, 98, 2, 1), ['lamp', 2.8, 103],
    deco('trash_can', 25, 100), inf(25, 96, 1, .4),
    // pátio interno
    pave(-4, 26, 70, 92), ['burn_bin', 8, 82], ['tree', 22, 89], ['tree', 0, 74], deco('bench', 12, 89.4, { ang: PI }), deco('bush', 4, 89.5), deco('paper', 15, 78),
    ['crate', 14, 84], ['crate_small', 15.8, 85.6], ['crate_tall', -1, 84], ['car', 20, 77, H], fence(10, 10.4, 72, 79), ['wreck_cold', 2, 77],
    item('smg', 18, 74), item('ammo', 4, 88), ['cache', 11.5, 90.6],
    inf(7, 81, 3, 2), inf(16, 80, 2, 2), inf(-1, 79, 2, 1), gun(19, 85, -PI * .25),
    // travessa entre os blocos A e C (z 80..86) liga o beco oeste ao pátio
    deco('paper', -14, 83), ['dumpster', -19, 84.6], ['lamp', -10, 85.6], inf(-12, 83, 2, 1.5),
    neon('HOSTEL', -5.9, 72, '+x', '#4ac8ff', 2.4, 3.6), sign('OFICINA', 16, 70.05, '+z', '#5a4a2a', 5, 3.4),
    inf(0, 64, 2, 2), inf(-15, 62, 2, 1.5),

    /* ======== setor 4: avenida bloqueada (z 60..10): passa por dentro do ônibus ou pela loja ======== */
    B(-30, -28, 10, 60), B(26, 30, 10, 60),
    walk(-28, -24, 10, 60), walk(23, 26, 46, 60), walk(23, 26, 10, 30),
    ...streetFurniture(-25.5, 56, 14, 21), ...streetFurniture(24.5, 56, 50, 21, { noTrees: true }), ['lamp', 24.5, 18],
    deco('manhole', -5, 52), deco('manhole', 6, 25), deco('paper', 2, 42, { s: 5 }), deco('paper', -8, 28),
    deco('cone', -1, 46.5), deco('cone', -5.2, 43.4), deco('cone', 1.2, 43.8), deco('work_light', -9, 40.6), deco('work_light', 4, 40.6),
    ['roadblock', -10.6, 41], ['roadblock', 5.2, 40.8], deco('traffic_light', -23, 59, { ang: PI }), deco('traffic_light', 22.5, 12), deco('road_sign', -23.5, 55.5), deco('pole', -26, 36, { ang: PI / 2 }),
    ['fusca', -8, 54, H], ['car', 4, 49], ['car', -11, 46, H], ['kombi', 12, 52, H], ['caminhao_bau', -19, 50], ['car', 18, 56, { rot: 2 }],
    ['wreck', -3, 45, { rot: 1, d: 4, w: 2.2 }], ['barrel', 1, 55], ['barrel', 1.7, 54.6],
    inf(-6, 50, 3, 2.5), inf(8, 44, 2, 2), inf(-14, 54, 2, 1), inf(13, 46, 2, 1.5), inf(-20, 42, 2, 1.5),
    item('grenade', 10, 56), item('ammo', -2, 49), item('lmg', -22, 44),
    // bloqueio em z=38: alambrados e carros em chamas; o ônibus tem portas e a loja de ferragens tem frente e fundos
    fence(-28, -9.2, 37.8, 38.2), fence(3.2, 10, 37.8, 38.2),
    ['wreck', -14, 39.4, H], ['wreck', 6.6, 39.4, H], ['wreck', -20, 36.6, H], ['wreck', -24.5, 39.4, H],
    ['bus', -3, 38],
    ['store', 18, 38], sign('FERRAGENS', 18, 45.3, '+z', '#6a4a1a'), awning(18, 45.15, '+z', 15.4, '#e0a020'), neon('ABERTO', 22.8, 45.25, '+z', '#ff4a8a', 2.2, 1.7),
    item('grenade', 21, 36), inf(16, 38, 2, 1.5),
    inf(-3, 38, 1, .3), inf(-5, 31, 3, 2), inf(6, 28, 2, 2), inf(-15, 24, 3, 1.5), inf(14, 20, 2, 2),
    item('med', 0, 33), item('sniper', -24, 22),

    /* ======== setor 5: pátio de contêineres (z 10..-40) ======== */
    B(-30, -28, -40, 10), B(26, 30, -40, 10),
    fence(-28, -3, 9.8, 10.2), fence(3, 17, 9.8, 10.2), fence(21, 26, 9.8, 10.2), deco('work_light', -4, 11), deco('road_sign', 3.6, 11),
    ['container', -20, 2], ['container', -20, -1, { y: 0 }], ['container', -11, -6, H], ['container', -21, -15], ['container', -5, -19], ['container', 6, -5],
    ['container', 14, 2, H], ['container', 19, -12], ['container', 9, -25, H], ['container', -16, -29], ['container', 20, -30], ['container', -1, -31, H],
    ['crate', -14, 4], ['crate_small', -12.2, 4.4], ['crate', 3, -12], ['crate_tall', 12, -15], ['crate', -8, -26], ['crate_small', 15, -22],
    ['barrel', -2, 0], ['barrel', -1.3, .5], ['barrel', 22, -2], ['barrel', 22.7, -2.6], ['barrel', -23, -24],
    deco('work_light', -14, -12), deco('work_light', 14, -20), ['lamp', -26, -6], ['lamp', 24.5, -24], ['lamp', 2, 6],
    gun(-11, -15, 0), gun(10, -12, 0), gun(-2, -25, 0), gun(16, -34, 0), gun(-20, -34, 0),
    inf(0, 3, 2, 2), inf(-22, -8, 2, 1.5), inf(20, -6, 2, 1.5), inf(4, -20, 2, 2),
    item('ammo', -22, 6), item('grenade', 8, -16), item('med', -24, -20), ['cache', 17.5, -27.5], ['cache', -12, -36],
    fence(-28, -21, -40.2, -39.8), fence(-17, -5, -40.2, -39.8), fence(5, 26, -40.2, -39.8), ['roadblock', 0, -38.6],

    /* ======== setor 6: praça (z -40..-95) ======== */
    B(-30, -18, -95, -44), B(18, 30, -95, -44), walk(-18, -15, -95, -44), walk(15, 18, -95, -44),
    neon('HOTEL CENTRAL', -17.9, -62, '+x', '#ffd04a', 3.4, 5.5), neon('CAFÉ', -17.9, -80, '+x', '#ff9a4a', 2, 2.2), neon('CINEMA', 17.9, -58, '-x', '#ff4a4a', 3, 5), neon('BILHAR', 17.9, -84, '-x', '#7c8aff', 2.6, 2.2),
    pave(-14, 14, -91, -46),
    ['planter', 0, -68], deco('bush', -1, -67, { y: 1 }), deco('bush', 1.1, -69, { y: 1 }), deco('bush', .8, -66.8, { y: 1, s: .8 }), ['tree', 0, -68.6, { h: 5 }],
    ['planter', -8, -58], ['planter', 8, -78], ['planter', 8, -58], ['planter', -8, -78],
    ['tree', -11, -52], ['tree', 11, -52], ['tree', -11, -84], ['tree', 11, -84], ['tree', -16.5, -70], ['tree', 16.5, -70],
    deco('bench', -11.8, -62, { ang: PI / 2 }), deco('bench', 11.8, -74, { ang: -PI / 2 }), deco('bench', -4, -88.6), deco('bench', 4, -48.4, { ang: PI }),
    deco('trash_can', 10, -64), deco('trash_can', -10, -76), deco('manhole', 3, -50), deco('paper', -3, -72), deco('paper', 6, -86),
    ['furgao', -6, -48, H], ['car', 12, -90, H], ['wreck', 5, -62, H], ['picape', -12, -88],
    ['lamp', -14, -50], ['lamp', 14, -50], ['lamp', -14, -86], ['lamp', 14, -86],
    inf(-5, -52, 3, 2), inf(6, -55, 3, 2), inf(-9, -68, 3, 2), inf(10, -70, 3, 2), inf(0, -80, 4, 3), inf(-6, -90, 2, 2), inf(7, -91, 2, 2),
    item('ammo', -16, -54), item('med', 16, -66), item('shotgun', -4, -84), ['cache', 15.6, -92],

    /* ======== setor 7: delegacia (z -95..-160) ======== */
    B(-30, -16, -117, -95), B(16, 30, -117, -95), B(-30, -12, -160, -117), B(12, 30, -160, -117), B(-12, 12, -160, -132),
    walk(-16, -13, -117, -95), walk(13, 16, -117, -95),
    ['barrier', ...bx(-6, -3, -115.3, -114.7)], ['barrier', ...bx(3, 6, -115.3, -114.7)], ['barrier', ...bx(-14, -10, -108.3, -107.7)], ['barrier', ...bx(10, 14, -104.3, -103.7)],
    ['police_car', -9, -100, H], ['police_car', 8, -110], deco('cone', -3, -116.6), deco('cone', 3.4, -116.9), deco('traffic_light', -14, -96, { ang: PI }),
    ['lamp', -14, -104], ['lamp', 14, -104], ['lamp', -14, -116], ['lamp', 14, -116],
    gun(-4.5, -116.2), gun(4.5, -116.2), gun(-12, -109.5), gun(12, -105.5),
    inf(-5, -100, 3, 2), inf(6, -103, 3, 2),
    ['police_station', 0, -120],
    sign('DELEGACIA', 0, -119.75, '+z', '#1d3a6a', 6, 4.3), neon('PLANTÃO', -6.5, -119.85, '+z', '#4aa8ff', 2.6, 2.4), neon('24H', 6.5, -119.85, '+z', '#ff4a4a', 2.6, 2.4),
    inf(-8, -124, 2, 1.5), inf(8, -124, 1, 1), gun(0, -129, 0),
    item('ammo', -9, -122), item('med', 9, -122)
  ]
};

export const genCity = seed => ({ ...buildLevel(CITY, seed), zoneZ: CITY.zoneZ, bounds: CITY.bounds });

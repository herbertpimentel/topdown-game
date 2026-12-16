// Fase do piloto: uma rua, a clínica ao fundo (recepção, farmácia trancada e sala de força) e a oficina à direita.
// +z é o lado da câmera. Paredes com hp infinito: num lugar com porta trancada, atirar na parede não pode ser a solução.
import { buildLevel, bx } from '../../../../shared/prefabs.js';

const SOLID = { hp: Infinity }, wall = (x0, x1, z0, z1) => ['wall', ...bx(x0, x1, z0, z1, SOLID)], B = (x0, x1, z0, z1) => ['building', ...bx(x0, x1, z0, z1)];
const side = (x0, x1, z0, z1) => ['sidewalk', ...bx(x0, x1, z0, z1)], T = .15;
const inf = (x, z, n = 1, r = 1) => ['infected', x, z, { n, r }];

const LEVEL = {
  id: 'piloto', look: 'cidade', floor: 'asphalt', env: [20.2, 'wet'], zones: ['Rua da clínica'], zoneZ: [{ n: 'Rua da clínica', z0: 60, z1: -60 }], bounds: { x0: -24, x1: 24, z0: -26, z1: 32 },
  start: { x: 0, z: 24 }, exit: { x: 0, z: -1e6 },
  place: [
    /* ---- bordas ---- */
    ['fence', 0, 30, { w: 48 }], B(-24, -18, 4, 30), B(-24, -9.2, -26, 0), B(9.2, 24, -26, 0), B(-9.2, 9.2, -26, -18.2), B(20.2, 24, 0, 13), B(18, 24, 13, 30),
    ['fence', -21, 2, { w: 6 }],
    /* ---- clínica: recepção (z -8..0), farmácia e sala de força (z -18..-8) ---- */
    ['room', 0, -4, { w: 18, d: 8 }], ['room', -4.5, -13, { w: 9, d: 10 }], ['room', 4.5, -13, { w: 9, d: 10 }],
    wall(-9, -7, -T, T), ['window', -4.1, 0, { w: 5.8 }], ['door', 0, 0, { w: 2.4, hinge: -1 }], ['window', 4.1, 0, { w: 5.8 }], wall(7, 9, -T, T),
    wall(-9 - T, -9 + T, -18, 0), wall(9 - T, 9 + T, -18, 0), wall(-9, 9, -18 - T, -18 + T), wall(-T, T, -18, -8),
    wall(-9, -5.2, -8 - T, -8 + T), ['door', -4.5, -8, { w: 1.4, sid: 'porta_farmacia', lock: { flag: 'farmacia', msg: 'Travada por dentro. O teclado ao lado pede um código.' } }], wall(-3.8, 3.8, -8 - T, -8 + T), ['door', 4.5, -8, { w: 1.4 }], wall(5.2, 9, -8 - T, -8 + T),
    ['floor', 0, -9, { w: 18, d: 18, c: '#8fa3a6' }],
    // recepção
    ['counter', -5.6, -3.2, { w: 3.6 }], ['desk', 7.8, -5.6, { rot: 1 }], ['seat', 7.8, -1.4], ['seat', 6.8, -1.4], ['seat', 5.8, -1.4],
    ['npc', -2.6, -3.4, { id: 'lucia', ang: 0 }], ['npc', 5.8, -4, { id: 'davi', ang: Math.PI / 2 }], ['stretcher', 4.4, -4], ['iv_stand', 6.4, -5.6],
    ['keypad', -2.9, -7.78, { sid: 'teclado' }], ['photo_frame', -7.2, -7.8, { sid: 'retrato' }], ['clipboard', 1.9, -7.78, { sid: 'recado', label: 'recado' }],
    // farmácia
    ['medicine', -4.5, -17.3, { sid: 'armario_farmacia' }], ['medicine', -7, -17.3], ['shelf', -7.9, -12, { rot: 1, w: 5 }], ['shelf', -1.2, -12, { rot: 1, w: 5 }],
    // sala de força
    ['power_panel', 2, -17.6, { sid: 'quadro', lock: { item: 'fusivel', take: true, msg: 'Falta um fusível.' } }], ['generator', 7.6, -16.8], ['clipboard', 8.78, -12, { rot: 1, sid: 'prancheta_luz' }], ['crate_small', 8, -9.4],
    ['lever', 3.6, -17.72, { sid: 'disj_vermelho', label: 'disjuntor vermelho', tint: '#d23a24' }], ['lever', 4.8, -17.72, { sid: 'disj_amarelo', label: 'disjuntor amarelo', tint: '#e8b23a' }], ['lever', 6, -17.72, { sid: 'disj_azul', label: 'disjuntor azul', tint: '#2f6fb8' }],
    /* ---- oficina: x 10..20, z 4..13 ---- */
    ['room', 15, 8.5, { w: 10, d: 9 }],
    wall(10 - T, 10 + T, 4, 13), wall(20 - T, 20 + T, 4, 13), wall(10, 20, 4 - T, 4 + T), wall(10, 13.8, 13 - T, 13 + T), ['door', 15, 13, { w: 2.4, sid: 'porta_oficina', lock: { item: 'chave_oficina', msg: 'Trancada. O Tião deve ter a chave.' } }], wall(16.2, 20, 13 - T, 13 + T),
    ['floor', 15, 8.5, { w: 10, d: 9, c: '#6f6a64' }],
    ['workbench', 12, 4.8], ['key_item', 12.2, 6.2, { id: 'fusivel' }], ['desk', 18.8, 8, { rot: 1, sid: 'mesa_oficina', loot: false }], ['lockers', 16, 4.7], ['barrel', 10.8, 11.8], ['crate_small', 19, 11.8],
    /* ---- rua ---- */
    side(-9, 9, .3, 2.6), side(10, 20, 13.3, 15.4), ['sign', 0, .4, { w: 7, y: 3.75, text: 'CLÍNICA BOA VISTA', c: '#2f6a6f' }], ['sign', 15, 13.4, { w: 6, y: 3.75, text: 'OFICINA DO TIÃO', c: '#7a4a24' }],
    ['npc', -11.2, 13, { id: 'tiao', ang: Math.PI / 2 }], ['burn_bin', -13.4, 14.8], ['crate_small', -12.8, 11], ['dumpster', -16.6, 8, { rot: 1 }],
    ['car', -4, 10, { rot: 1 }], ['wreck_cold', 5, 18], ['car', -14, 22, { rot: 1 }], ['barrier', 3, 7], ['barrier', -2, 17.5], ['lamp', -8, 4], ['lamp', 8.4, 4.4], ['lamp', -8, 20], ['lamp', 12, 20],
    ['tree', -16.5, 18], ['trash_can', -7, 3], ['hydrant', 7, 3], ['manhole', 1, 12], ['paper', 4, 10], ['paper', -6, 16], ['cone', 10.5, 17], ['bench', 4.6, 1.7],
    ['civilian', -15.6, 11.6],
    inf(14, 16.6), inf(17, 17.4), inf(11.6, 18.4), inf(6, 10.6, 1, .5),
    /* ---- lugares do roteiro ---- */
    ['spot', 0, -3.5, { id: 'recepcao', w: 16, d: 6 }], ['spot', 15, 8.5, { id: 'oficina', w: 10, d: 9 }], ['spot', 13, 17, { id: 'frente_oficina', w: 12, d: 7 }],
    ['spot', 4.8, -17, { id: 'disjuntores', w: 4, d: 2 }], ['spot', 0, 22, { id: 'rua', w: 24, d: 8 }], ['spot', 0, 15, { id: 'arredores', w: 48, d: 32 }]
  ]
};
export default seed => buildLevel(LEVEL, seed);

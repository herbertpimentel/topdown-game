// Veículos inspirados nas ruas do Brasil, sem marcas: fusca, kombi, picape compacta, furgão de entrega, caminhão-baú e
// caminhão de carroceria de madeira. Frente em +z; +x é o lado do motorista ("e"). Nomes que o jogo usa: vidro_*, roda_*,
// farol_e/d, lanterna_e/d e as partes que abrem (mesmos ids de shared/interactables.js).
import { P, B, X, N, BOX, SPH, HSPH, CYL } from './shapes.mjs';
const PI = Math.PI, SIDES = [['e', 1], ['d', -1]];
const wheelX = (m, x, y, z, r, w) => P(CYL, m, x, y, z, r, w, r, 0, 0, PI / 2);
const disc = (m, x, y, z, r, w) => P(CYL, m, x, y, z, r, w, r, PI / 2, 0, 0);   // de frente para +z
const S = (m, q, x0, x1, y0, y1, z0, z1) => X(m, q > 0 ? x0 : -x1, q > 0 ? x1 : -x0, y0, y1, z0, z1);   // caixa espelhada em x
const SS = (m, x0, x1, y0, y1, z0, z1) => [1, -1].map(q => S(m, q, x0, x1, y0, y1, z0, z1));

const wheels = (x, r, zf, zr, { dual = false, hub = 'metal_claro', w = .22 } = {}) => SIDES.flatMap(([l, q]) => [['f', zf], ['t', zr]].map(([p, z]) =>
  N(`roda_${p}${l}`, [q * (dual && p === 't' ? x - w * .55 : x), r, z], [wheelX('borracha', 0, 0, 0, r, dual && p === 't' ? w * 2.1 : w), wheelX(hub, q * (dual && p === 't' ? w * .58 : .04), 0, 0, r * .55, w * .95), wheelX('metal_escuro', q * (dual && p === 't' ? w * .62 : .06), 0, 0, r * .2, w)])));
const lamps = (front, rear) => SIDES.flatMap(([l, q]) => [N(`farol_${l}`, [q * front[0], front[1], front[2]], front[3](q)), N(`lanterna_${l}`, [q * rear[0], rear[1], rear[2]], rear[3](q))]);
const box = (m, w, h) => () => [X(m, -w, w, -h, h, -.018, .018)], round = (m, r) => () => [disc(m, 0, 0, 0, r, .04)];
// porta lateral com dobradiça na frente (z1) até z0; janela de wy0 a wy1
const sideDoor = (id, q, x, z1, z0, y0, belt, top, low, up = low, glass = [.07, .12]) => {
  const L = z1 - z0; return N(id, [q * x, 0, z1], [S(low, q, -.05, .05, y0, belt, -L, 0), S('metal_claro', q, .05, .08, belt - .14, belt - .1, -L + .06, -L + .24), S(up, q, -.05, .01, belt, top, -L, -L + .06), S(up, q, -.05, .01, top - .05, top, -L, -glass[1])],
    [N('vidro' + id.slice(5), [0, 0, 0], [S('vidro', q, -.035, -.011, belt + .02, top - .06, -L + glass[0], -glass[1])])]);
};
const cabSeats = (y, z, w = .34) => [-.42, .42].flatMap(x => [X('estofado', x - w, x + w, y, y + .2, z - .25, z + .25), X('estofado', x - w, x + w, y + .2, y + .75, z - .34, z - .22)]);
const steer = (y, z, x = .42) => [P(CYL, 'preto', x, y, z, .19, .03, .19, .9), B('metal_escuro', x, y - .2, z + .1, .04, .22, .04, .5)];
const DOORS = { porta_fe: { move: 'rotate', axis: 'y', value: -62 }, porta_fd: { move: 'rotate', axis: 'y', value: 62 } };
const rearDoors = (a = 112) => ({ porta_traseira_e: { move: 'rotate', axis: 'y', value: -a }, porta_traseira_d: { move: 'rotate', axis: 'y', value: a } });
const lid = v => ({ move: 'rotate', axis: 'x', value: v });

export default function vehicles(add) {
  const car = (name, size, shapes, kids, parts, colors, sockets) => add('veiculos/' + name, size, N(name, [0, 0, 0], shapes.flat(9), kids.flat(9)), { parts: { ...DOORS, ...parts }, ...(colors && { colors: { cor1: colors } }), sockets });

  /* ---------- fusca: motor atrás, porta-malas na frente ---------- */
  car('fusca', [2, 1.4, 4], [
    X('preto', -.72, .72, .24, .36, -1.75, 1.75), SS('cor1', .7, .84, .28, .46, -.85, .78), SS('preto', .84, .98, .26, .33, -.85, .85),   // assoalho, soleira e estribo
    ...[-1, 1].flatMap(q => [1.25, -1.25].flatMap(z => [P(HSPH, 'cor1', q * .8, .36, z, .2, .42, .56), P(HSPH, 'preto', q * .74, .34, z, .2, .37, .46)])),   // para-lamas
    P(HSPH, 'cor1', 0, .34, 1.12, .66, .44, .84), P(HSPH, 'cor1', 0, .34, -1.05, .7, .56, .92), X('cor1', -.66, .66, .32, .84, .7, .84), X('cor1', -.66, .66, .32, .9, -1.1, -.88),
    SS('cor1', .68, .8, .46, .88, -1.1, -.24), SS('cor1', .64, .76, .86, 1.34, -.42, -.28),   // lateral traseira e coluna
    X('cor1', -.67, .67, 1.28, 1.335, -.74, .34), P(HSPH, 'cor1', 0, 1.31, -.2, .7, .13, .6), ...[-1, 1].flatMap(q => [P(BOX, 'cor1', q * .68, 1.1, .5, .06, .56, .07, -.5), P(BOX, 'cor1', q * .64, 1.1, -.94, .07, .6, .08, .55)]),
    X('cor1', -.66, .66, .86, .93, -1.22, -1.05), X('metal_claro', -.86, .86, .34, .42, 1.92, 1.99), X('metal_claro', -.86, .86, .34, .42, -1.99, -1.92), ...[-.45, .45].flatMap(x => [B('metal_claro', x, .28, 1.95, .05, .22, .05), B('metal_claro', x, .28, -1.95, .05, .22, .05)]),
    ...[-.14, .14].map(x => disc('metal_claro', x, .3, -1.92, .03, .16)), cabSeats(.38, .05, .28), X('estofado', -.58, .58, .38, .58, -.78, -.42), X('estofado', -.58, .58, .58, 1, -.88, -.76), steer(.92, .42)
  ], [
    N('porta_malas', [0, .8, .82], [P(HSPH, 'cor1', 0, -.14, .36, .5, .2, .7), X('metal_claro', -.02, .02, .05, .075, .05, .7)]),
    N('capo', [0, .86, -1.16], [P(BOX, 'cor1', 0, -.12, -.34, .84, .05, .72, -.42), ...[-.24, -.12, 0, .12, .24].map(x => P(BOX, 'preto', x, -.04, -.2, .05, .03, .26, -.42))]),
    N('vidro_frente', [0, 0, 0], [P(BOX, 'vidro', 0, 1.1, .5, 1.26, .52, .025, -.5)]), N('vidro_tras', [0, 0, 0], [P(BOX, 'vidro', 0, 1.14, -.95, 1, .42, .025, .55)]), ...SIDES.map(([l, q]) => N('vidro_l' + l, [0, 0, 0], [S('vidro', q, .66, .685, .93, 1.28, -.82, -.44)])),
    ...SIDES.map(([l, q]) => sideDoor('porta_f' + l, q, .76, .7, -.27, .36, .9, 1.34, 'cor1', 'cor1', [.06, .3])),
    lamps([.78, .64, 1.74, () => [disc('farol', 0, 0, 0, .13, .05)]], [.8, .58, -1.8, round('lanterna', .085)]), wheels(.78, .33, 1.25, -1.25, { w: .19 })
  ], { porta_malas: lid(-52), capo: lid(58) }, ['#7fb3d0', '#d8cbb3', '#b8352a', '#3f7f54', '#e8b23a', '#e8e6e0'], { motor: { pos: [0, .9, -1.4] }, escapamento: { pos: [.14, .3, -2] } });

  /* ---------- kombi de duas cores ---------- */
  {
    const lo = 'cor1', up = 'branco', W = .93;
    car('kombi', [1.9, 1.95, 4.3], [
      X('preto', -.8, .8, .28, .4, -2, 2), X('metal_escuro', -.8, .8, .4, .46, -2, .8),
      ...[1, -1].flatMap(q => [   // laterais: com recorte nas rodas; do lado direito, o vão da porta de correr
        S(lo, q, W - .07, W, .8, 1.06, -2.08, -.48), S(lo, q, W - .07, W, .34, .82, -.98, -.48), S(lo, q, W - .07, W, .34, .82, -2.08, -1.78), ...(q > 0 ? [S(lo, q, W - .07, W, .34, 1.06, -.48, .76)] : []), S(lo, q, W - .07, W, .34, 1.06, .7, .8),
        S(lo, q, W - .07, W, .34, .68, .8, .92), S(lo, q, W - .07, W, .34, .68, 1.8, 2.05), S(up, q, W - .1, W - .02, 1.06, 1.14, -2.08, q > 0 ? .8 : -.48),
        ...[-2.06, -1.28, -.52, .74].map(z => S(up, q, W - .1, W - .03, 1.06, 1.62, z - .04, z + .05)), P(BOX, up, q * (W - .07), 1.36, 1.93, .06, .62, .08, -.16)]),
      X(up, -W + .02, W - .02, 1.6, 1.78, -2.1, 2), X(up, -W + .1, W - .1, 1.77, 1.86, -2.02, 1.9), X(up, -W + .22, W - .22, 1.85, 1.92, -1.9, 1.75),
      X(lo, -W, W, .36, 1.06, 2, 2.1), X(up, -W + .01, W - .01, 1.02, 1.1, 1.98, 2.08), ...[-1, 1].map(q => B(up, q * .25, .44, 2.1, .09, .78, .03, 0, 0, q * -.7)), X(up, -.035, .035, 1.08, 1.62, 1.9, 1.99),   // frente com o "V"
      X(up, -.96, .96, .3, .44, 2.08, 2.15), X(up, -.96, .96, .3, .44, -2.15, -2.08), X(lo, -W, W, .44, .98, -2.12, -2.04), X('preto', -.3, .3, .62, .8, -2.13, -2.1), ...SS('preto', W - .02, W + .005, 1.18, 1.22, -1.95, -1.4),
      cabSeats(.6, 1.3, .32), X('estofado', -.75, .75, .46, .74, -.35, .1), X('estofado', -.75, .75, .74, 1.2, -.45, -.33), X('estofado', -.75, .75, .46, .74, -1.35, -.9), X('estofado', -.75, .75, .74, 1.2, -1.45, -1.33), P(CYL, 'preto', .42, 1.16, 1.62, .22, .03, .22, .35)
    ], [
      N('porta_malas', [0, 1.6, -2.08], [X(up, -.72, .72, -.12, -.02, -.05, 0), X(up, -.72, -.62, -.6, -.1, -.05, 0), X(up, .62, .72, -.6, -.1, -.05, 0), X(lo, -.72, .72, -.64, -.5, -.06, 0)], [N('vidro_tras', [0, 0, 0], [X('vidro', -.62, .62, -.5, -.12, -.04, -.015)])]),
      N('porta_lateral', [-W, 0, .72], [X(lo, -.03, .05, .36, 1.06, -1.2, 0), X(up, -.01, .05, 1.06, 1.14, -1.2, 0), X(up, -.01, .05, 1.56, 1.62, -1.2, 0), X('metal_claro', -.06, -.03, .9, .94, -.3, -.08)], [N('vidro_lateral', [0, 0, 0], [X('vidro', .01, .035, 1.15, 1.55, -1.14, -.06)])]),
      N('vidro_frente', [0, 0, 0], [P(BOX, 'vidro', 0, 1.36, 1.945, 1.68, .54, .025, -.16)]), N('vidro_le1', [0, 0, 0], [X('vidro', W - .075, W - .05, 1.15, 1.6, -.46, .69)]),
      ...SIDES.flatMap(([l, q]) => [N(`vidro_l${l}2`, [0, 0, 0], [S('vidro', q, W - .075, W - .05, 1.15, 1.6, -1.22, -.58)]), N(`vidro_l${l}3`, [0, 0, 0], [S('vidro', q, W - .075, W - .05, 1.15, 1.6, -2, -1.34)]), sideDoor('porta_f' + l, q, W - .03, 1.84, .82, .68, 1.06, 1.62, lo, up)]),
      lamps([.66, .78, 2.11, round('farol', .14)], [.82, .74, -2.13, box('lanterna', .06, .11)]), wheels(.79, .34, 1.35, -1.38, { hub: 'branco' })
    ], { porta_malas: lid(78), porta_lateral: { move: 'slide', axis: 'z', value: -1.15 } }, ['#3f8f8a', '#b8352a', '#2f6fb8', '#e08a3a', '#7a9a4a'], { motor: { pos: [0, .9, -1.9] }, escapamento: { pos: [.4, .3, -2.12] } });
  }

  /* ---------- picape compacta, com caçamba aberta ---------- */
  car('picape', [2, 1.5, 4.6], [
    X('preto', -.84, .84, .26, .38, -2.2, 2.2), X('cor1', -.97, .97, .34, .84, 2.14, 2.28), X('preto', -.5, .5, .54, .74, 2.27, 2.3), X('metal_escuro', -1, 1, .28, .42, 2.2, 2.3), X('metal_escuro', -1, 1, .28, .42, -2.3, -2.2),
    ...[1, -1].flatMap(q => [S('cor1', q, .85, 1, .62, .9, .9, 2.16), S('cor1', q, .85, 1, .32, .66, .9, 1.02), S('cor1', q, .85, 1, .32, .66, 1.82, 2.16), S('cor1', q, .85, 1, .32, .9, -.5, -.32), P(BOX, 'cor1', q * .85, 1.16, .74, .07, .62, .07, -.45), S('cor1', q, .8, .88, .9, 1.44, -.46, -.36),
      S('cor1', q, .88, 1, .66, .98, -2.22, -.5), S('cor1', q, .88, 1, .32, .7, -1.02, -.5), S('cor1', q, .88, 1, .32, .7, -2.22, -1.84), S('preto', q, .86, 1.01, .98, 1.01, -2.22, -.5), S('metal_escuro', q, .74, .88, .56, .76, -1.86, -1)]),
    X('cor1', -.86, .86, 1.42, 1.49, -.44, .6), X('cor1', -.88, .88, .5, .92, -.52, -.42), X('metal_escuro', -.9, .9, .52, .58, -2.22, -.5), X('preto', -.85, .85, .36, .86, .84, .9), X('metal_escuro', -.5, .5, .38, .7, 1.1, 1.9), X('tinta', -.3, .3, .7, .76, 1.2, 1.8),
    cabSeats(.38, .12), steer(1, .56), ...[-.55, 0].map((x, i) => B('couro', x, .58, -1.85 + i * .12, .46, .18, .62, 0, i * .25)), B('couro', -.28, .75, -1.8, .46, .17, .6, 0, .5), X('madeira', .3, .78, .58, 1, -1.2, -.7), X('madeira_escura', .28, .8, .74, .8, -1.22, -.68), P(CYL, 'borracha', .5, .68, -1.72, .3, .18, .3)
  ], [
    N('capo', [0, .9, .92], [X('cor1', -.86, .86, 0, .05, 0, 1.24), X('cor1_80', -.3, .3, .05, .07, .15, 1)]), N('tampa', [0, .5, -2.24], [X('cor1', -.87, .87, 0, .48, -.05, .03), X('cor1_80', -.5, .5, .16, .34, -.065, -.05)]),
    N('vidro_frente', [0, 0, 0], [P(BOX, 'vidro', 0, 1.16, .74, 1.62, .6, .03, -.45)]), N('vidro_tras', [0, 0, 0], [X('vidro', -.78, .78, .95, 1.4, -.44, -.41)]), ...SIDES.map(([l, q]) => sideDoor('porta_f' + l, q, .93, .88, -.32, .34, .9, 1.43, 'cor1', 'cor1', [.07, .36])),
    lamps([.72, .64, 2.285, box('farol', .17, .085)], [.94, .74, -2.235, box('lanterna', .05, .13)]), wheels(.87, .35, 1.42, -1.42)
  ], { capo: lid(-52), tampa: lid(-92) }, ['#b8352a', '#e6e2d8', '#3a3f47', '#2f6fb8', '#8a8f96', '#c8772a'], { motor: { pos: [0, 1, 1.5] }, escapamento: { pos: [.5, .3, -2.3] } });

  /* ---------- furgão de entrega ---------- */
  {
    const b = 'branco', W = 1.03;
    car('furgao', [2.1, 2.3, 5], [
      X('preto', -.9, .9, .3, .42, -2.4, 2.35), X('metal_escuro', -.95, .95, .42, .48, -2.4, .7), SS('preto', .62, .96, .42, 1.02, -2.06, -1.04),
      ...[1, -1].flatMap(q => [S(b, q, W - .07, W, .95, 2.1, -2.44, -.5), S(b, q, W - .07, W, .36, .98, -1.08, -.5), S(b, q, W - .07, W, .36, .98, -2.44, -2.02), ...(q > 0 ? [S(b, q, W - .07, W, .36, 2.1, -.5, .7)] : []), S(b, q, W - .07, W, .36, 2.1, .62, .72),
        S(b, q, W - .12, W, .7, 1.02, 1.62, 2.4), S(b, q, W - .12, W, .36, .72, 1.62, 1.72), S(b, q, W - .12, W, .36, .72, 2.3, 2.42), P(BOX, b, q * (W - .07), 1.54, 1.42, .07, 1.06, .09, -.5), S('cor1', q, W, W + .012, 1.05, 1.3, -2.4, q > 0 ? .6 : -.52), S('cor1_80', q, W, W + .012, .96, 1.02, -2.4, q > 0 ? .6 : -.52),
        S('preto', q, W, W + .02, .42, .5, -1.05, .6), S('preto', q, W, W + .16, 1.28, 1.52, 1.34, 1.4)]),
      X(b, -W + .02, W - .02, 2.08, 2.2, -2.45, 1.16), X(b, -W + .14, W - .14, 2.19, 2.28, -2.36, 1), ...[-1.8, -1, -.2].map(z => X('concreto', -W + .16, W - .16, 2.28, 2.3, z - .05, z + .05)),
      X(b, -W + .02, W - .02, .42, .96, 2.36, 2.46), X('preto', -.62, .62, .66, .86, 2.45, 2.48), X('metal_escuro', -W, W, .3, .5, 2.4, 2.5), X('metal_escuro', -W, W, .3, .44, -2.5, -2.42), X('preto', -.9, .9, .4, 1, 1.66, 1.72), X('metal_escuro', -.5, .5, .42, .8, 1.8, 2.25),
      X(b, -.94, .94, .48, 2.08, .62, .68), cabSeats(.5, 1.05), steer(1.16, 1.5), X('madeira_clara', -.9, -.2, .48, 1.08, -2.2, -1.5), X('madeira_clara', .1, .85, .48, .95, -2.25, -1.6), X('couro', .15, .7, .95, 1.35, -2.15, -1.7), X('papel', -.62, -.48, .5, 1.085, -2.205, -1.49)
    ], [
      N('capo', [0, 1.04, 1.68], [P(BOX, b, 0, -.03, .37, 1.84, .05, .78, .1)]), N('vidro_frente', [0, 0, 0], [P(BOX, 'vidro', 0, 1.54, 1.42, 1.82, 1.02, .03, -.5)]), ...SIDES.map(([l, q]) => sideDoor('porta_f' + l, q, W - .05, 1.6, .72, .38, 1.1, 2.06, b, b, [.07, .42])),
      N('porta_lateral', [-W, 0, .62], [X(b, -.03, .05, .38, 2.06, -1.14, 0), X('cor1', -.042, -.03, 1.05, 1.3, -1.14, 0), X('cor1_80', -.042, -.03, .96, 1.02, -1.14, 0), X('preto', -.06, -.03, 1.14, 1.2, -.28, -.08)]),
      ...SIDES.map(([l, q]) => N('porta_traseira_' + l, [q * (W - .03), 0, -2.46], [S(b, -q, 0, .99, .42, 2.08, -.03, .03), S('metal_escuro', -q, .9, .96, .9, 1.25, -.055, -.03)], [N('vidro_t' + l, [0, 0, 0], [S('vidro', -q, .18, .84, 1.42, 1.92, -.045, -.03)])])),
      lamps([.8, .78, 2.47, box('farol', .17, .12)], [.98, 1.16, -2.475, box('lanterna', .045, .2)]), wheels(.91, .36, 1.95, -1.55, { w: .24, hub: 'metal' })
    ], { capo: lid(-50), porta_lateral: { move: 'slide', axis: 'z', value: -1.12 }, ...rearDoors() }, ['#e8b23a', '#b8352a', '#2f6fb8', '#3f7f54'], { motor: { pos: [0, 1.1, 2.1] }, escapamento: { pos: [.6, .3, -2.45] } });
  }

  /* ---------- caminhões ---------- */
  const chassis = (zf, zr) => [SS('preto', .34, .48, .56, .74, -3.4, 3.2), ...[-2.9, -.6, .6].map(z => X('preto', -.4, .4, .6, .7, z - .06, z + .06)), X('metal_escuro', -.95, .95, .42, .52, zr - .06, zr + .06), X('metal_escuro', -.95, .95, .42, .52, zf - .06, zf + .06),
    P(CYL, 'metal_claro', .78, .62, .55, .24, 1, .24, PI / 2), X('metal_escuro', -1, -.56, .42, .82, .15, .9), X('metal_claro', -1.15, 1.15, .42, .54, -3.5, -3.42), ...SS('borracha', .62, 1.14, .22, .86, zr - .72, zr - .69)];   // longarinas, eixos, tanque, baterias, para-choque e para-barro
  {
    const c = 'cor1', W = 1.15;   // cara-chata com baú de alumínio
    car('caminhao_bau', [2.4, 3, 7], [chassis(2.55, -1.95),
      X(c, -W, W, .62, 1.3, 3.28, 3.42), X('preto', -.7, .7, .82, 1.1, 3.41, 3.44), X('branco', -W, W, 1.2, 1.28, 3.42, 3.435), X('metal_claro', -W - .03, W + .03, .4, .64, 3.36, 3.5), X(c, -W, W, .9, 1.02, 1.8, 3.3), X(c, -W, W, .9, 2.4, 1.72, 1.8), X(c, -W + .03, W - .03, 2.34, 2.46, 1.74, 3.2), X(c, -W + .14, W - .14, 2.45, 2.54, 1.8, 3.02), X('preto', -W + .04, W - .04, 2.22, 2.36, 3.2, 3.36),
      ...[1, -1].flatMap(q => [P(BOX, c, q * (W - .05), 1.83, 3.29, .08, 1.1, .1, -.08), S(c, q, W - .07, W, .62, 1.02, 3.12, 3.32), S('preto', q, W, W + .16, 1.5, 1.95, 3.16, 3.24), S('laranja', q, W - .3, W - .16, 2.54, 2.6, 2.9, 3)]), cabSeats(1.04, 2.3), steer(1.6, 3),
      X('metal_escuro', -1.17, 1.17, .86, .98, -3.42, 1.58), X('branco', -1.17, 1.17, .98, 2.94, 1.5, 1.58), SS('branco', 1.12, 1.18, .98, 2.94, -3.42, 1.52), X('branco', -1.18, 1.18, 2.92, 3, -3.44, 1.58), SS('cor1', 1.18, 1.19, 1.5, 1.85, -3.3, 1.46), SS('cor1_80', 1.18, 1.19, 1.38, 1.44, -3.3, 1.46),
      ...SS('metal_claro', 1.16, 1.2, .98, 2.96, 1.46, 1.6), ...SS('metal_claro', 1.16, 1.2, .98, 1.06, -3.42, 1.58), ...Array.from({ length: 5 }, (_, i) => SS('metal_claro', 1.18, 1.195, 1.06, 2.92, -2.55 + i * .85, -2.51 + i * .85)), ...Array.from({ length: 6 }, (_, i) => X('concreto', -1.1, 1.1, 3, 3.015, -3 + i * .85, -2.95 + i * .85)),
      X('madeira_clara', -1, -.15, .98, 1.75, -2.5, -1.5), X('madeira_clara', .1, 1, .98, 1.5, -2.8, -1.9), X('couro', .15, .9, 1.5, 1.95, -2.7, -2)
    ], [
      N('vidro_frente', [0, 0, 0], [P(BOX, 'vidro', 0, 1.8, 3.3, 2.08, .94, .03, -.08)]), ...SIDES.map(([l, q]) => sideDoor('porta_f' + l, q, W - .04, 3.1, 1.86, 1, 1.42, 2.34, c, c, [.07, .08])),
      ...SIDES.map(([l, q]) => N('porta_traseira_' + l, [q * 1.14, 0, -3.43], [S('branco', -q, 0, 1.13, 1.02, 2.9, -.03, .03), S('metal_claro', -q, 1, 1.04, 1.06, 2.86, -.06, -.03), S('metal_claro', -q, .6, .64, 1.06, 2.86, -.06, -.03), S('vermelho', -q, .1, .5, 1.1, 1.18, -.04, -.03)])),
      lamps([.9, .92, 3.43, box('farol', .16, .12)], [.95, .62, -3.46, box('lanterna', .16, .07)]), wheels(1, .48, 2.55, -1.95, { dual: true, w: .27, hub: 'metal' })
    ], rearDoors(150), ['#b8352a', '#2f6fb8', '#e8b23a', '#3f7f54', '#e6e2d8'], { motor: { pos: [0, 1.4, 3.1] }, escapamento: { pos: [-.5, .5, -3] } });
  }
  {
    const c = 'cor1', W = 1.05, plank = (m, y) => [...SS(m, 1.1, 1.17, y, y + .17, -3.36, 1.4), X(m, -1.17, 1.17, y, y + .17, 1.36, 1.43)];   // bicudo com carroceria de madeira pintada
    car('caminhao_carroceria', [2.4, 2.4, 7], [chassis(2.75, -1.95),
      X(c, -.62, .62, .74, 1.36, 2.42, 3.3), X('metal_claro', -.5, .5, .74, 1.34, 3.29, 3.35), ...[-.36, -.18, 0, .18, .36].map(x => X('preto', x - .04, x + .04, .8, 1.28, 3.34, 3.365)), X('metal_claro', -1.15, 1.15, .44, .62, 3.38, 3.5),
      ...[-1, 1].flatMap(q => [P(HSPH, c, q * .9, .62, 2.75, .28, .56, .74), P(HSPH, 'preto', q * .86, .58, 2.75, .28, .52, .62), S(c, q, W - .07, W, .7, 1.02, 1.44, 2.45), P(BOX, c, q * (W - .06), 1.82, 2.34, .08, .92, .09, -.16), S('preto', q, W, W + .2, 1.5, 1.85, 2.3, 2.37), S('metal_escuro', q, .7, 1.12, .5, .56, 1.5, 2.1)]),
      X(c, -W, W, .9, 1.02, 1.44, 2.45), X(c, -W, W, .9, 2.3, 1.42, 1.5), X(c, -W + .02, W - .02, 1.02, 1.38, 2.38, 2.46), X(c, -W + .03, W - .03, 2.24, 2.34, 1.44, 2.36), X(c, -W + .16, W - .16, 2.33, 2.4, 1.52, 2.2), X('branco', -W, W, 2.18, 2.26, 2.3, 2.44), cabSeats(1.04, 1.86, .32), steer(1.56, 2.2),
      X('madeira_escura', -1.1, 1.1, .78, .88, -3.36, 1.42), X('madeira', -1.17, 1.17, .88, .97, -3.4, 1.43), plank('madeira_clara', 1), plank('azul', 1.2), plank('madeira_clara', 1.4), plank('vermelho', 1.6), ...SS('amarelo', 1.17, 1.18, 1.25, 1.32, -3.3, 1.35), ...SS('amarelo', 1.17, 1.18, 1.655, 1.7, -3.3, 1.35),
      ...[-3.3, -2.4, -1.5, -.6, .3, 1.3].flatMap(z => SS('madeira_escura', 1.06, 1.2, .9, 1.82, z - .05, z + .05)), ...[-2.85, -1.95, -1.05, -.15, .8].flatMap(z => [1, -1].map(q => P(BOX, 'branco', q * 1.178, 1.485, z, .012, .11, .11, PI / 4))),   // filetes e losangos pintados
      ...[[-.65, -2.7], [.2, -2.75], [-.7, -1.95], [.1, -1.9], [.75, -2.2]].map(([x, z], i) => B('couro', x, .97, z, .8, .3, .62, 0, i * .4)), ...[[-.4, -2.45], [.35, -2.3]].map(([x, z], i) => B('creme', x, 1.27, z, .8, .28, .62, 0, .5 - i)), X('madeira', -.95, .05, .97, 1.75, -.9, .1), X('madeira_escura', -.97, .07, 1.28, 1.38, -.92, .12), X('madeira_clara', .25, 1, .97, 1.55, -.6, .2), P(CYL, 'azul', .6, 1.4, .85, .28, .86, .28), P(CYL, 'vermelho', -.55, 1.4, .85, .28, .86, .28)
    ], [
      N('capo', [0, 1.36, 2.44], [X(c, -.62, .62, 0, .06, 0, .86), X(c, -.4, .4, .06, .12, 0, .8), X('metal_claro', -.02, .02, .12, .15, .05, .78)]), N('vidro_frente', [0, 0, 0], [P(BOX, 'vidro', 0, 1.82, 2.35, 1.9, .84, .03, -.16)]), N('vidro_tras', [0, 0, 0], [X('vidro', -.5, .5, 1.6, 2.05, 1.395, 1.418)]),
      ...SIDES.map(([l, q]) => sideDoor('porta_f' + l, q, W - .04, 2.36, 1.5, .98, 1.4, 2.24, c, c, [.07, .12])), N('tampa', [0, .98, -3.4], [X('madeira_clara', -1.15, 1.15, .02, .19, -.04, .03), X('azul', -1.15, 1.15, .22, .39, -.04, .03), X('madeira_clara', -1.15, 1.15, .42, .59, -.04, .03), X('vermelho', -1.15, 1.15, .62, .79, -.04, .03), ...[-1, 0, 1].map(x => X('madeira_escura', x - .05, x + .05, 0, .82, -.07, -.04))]),
      lamps([.86, .98, 3.3, q => [disc('farol', 0, 0, 0, .15, .06)]], [.95, .64, -3.46, box('lanterna', .16, .07)]), wheels(.98, .48, 2.75, -1.95, { dual: true, w: .27, hub: 'branco' })
    ], { capo: lid(-58), tampa: lid(-100) }, ['#2f6fb8', '#b8352a', '#e08a3a', '#3f7f54', '#7fb3d0'], { motor: { pos: [0, 1.4, 2.9] }, escapamento: { pos: [-.5, .5, -3] } });
  }
}

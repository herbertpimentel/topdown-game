// Peças do personagem. A origem de cada peça é a articulação do osso a que ela se prende (medidas em DIM, avatar.js).
import { P, BOX, SPH, HSPH, CYL, CONE, TORUS, cap, N } from './shapes.mjs';
const PI = Math.PI, A = {}, add = (n, root, json = {}) => { A['personagem/' + n] = { root, json }; };
const both = f => [-1, 1].flatMap(f);

/* ---------- cabeça (origem: base do pescoço) ---------- */
const skull = [P(SPH, 'pele', 0, .26, 0, .215, .27, .215), P(SPH, 'pele', -.205, .25, 0, .045, .065, .035), P(SPH, 'pele', .205, .25, 0, .045, .065, .035), P(SPH, 'pele_90', 0, .2, .205, .04, .035, .04)];
add('cabeca/base', skull);
add('cabeca/zumbi', [...skull, P(SPH, 'podre', .1, .42, .12, .05, .04, .03), P(SPH, 'ferida', -.12, .15, .16, .03, .02, .02)]);
const eyes = (ew, eh, pr, { sleepy, wide, zombie } = {}) => both(sx => [
  P(SPH, 'olho', sx * .088, .3, .165, ew, eh, ew * .8), P(SPH, zombie ? 'pupila_zumbi' : 'pupila', sx * .082, .295, .165 + ew * .72, pr, pr * (sleepy ? .8 : 1.1), pr * .5), P(SPH, 'olho', sx * .082 + .012, .31, .165 + ew * .78, pr * .32, pr * .32, pr * .2),
  ...(sleepy ? [P(SPH, 'pele_92', sx * .088, .33, .17, ew * 1.04, eh * .62, ew * .84)] : []),
  P(BOX, zombie ? 'sobrancelha_zumbi' : 'cabelo', sx * .09, .38 + (wide ? .015 : 0), .19, .09, .018, .02, 0, 0, sx * (zombie ? .25 : -.12))]);
add('olhos/round', eyes(.078, .084, .036)); add('olhos/sleepy', eyes(.078, .055, .036, { sleepy: 1 })); add('olhos/wide', eyes(.088, .095, .036, { wide: 1 })); add('olhos/zumbi', eyes(.088, .095, .022, { wide: 1, zombie: 1 }));
add('boca/smile', [P(BOX, 'labio', 0, .12, .202, .075, .014, .012), P(BOX, 'labio', -.042, .127, .199, .022, .012, .012, 0, 0, -.6), P(BOX, 'labio', .042, .127, .199, .022, .012, .012, 0, 0, .6)]);
add('boca/flat', [P(BOX, 'labio', 0, .12, .202, .06, .014, .012)]);
add('boca/open', [P(SPH, 'boca', 0, .115, .19, .055, .035, .02)]);
const teeth = P(BOX, 'dente', 0, .13, .205, .07, .016, .01);
add('boca/teeth', [P(SPH, 'boca', 0, .115, .19, .055, .028, .02), teeth]); add('boca/zumbi', [P(SPH, 'boca', 0, .115, .19, .055, .035, .02), teeth]);
add('cicatriz/cheek', [P(BOX, 'pele_70', .13, .19, .16, .012, .07, .01, 0, .6, .3)]); add('cicatriz/brow', [P(BOX, 'pele_70', -.1, .36, .19, .012, .08, .01, 0, 0, .2)]);

/* ---------- cabelo: franja, coque e pontas são nós próprios, para o chapéu poder esconder ou baixar ---------- */
const H = 'cabelo', dome = [P(HSPH, H, 0, .3, -.01, .232, .27, .232)], fringe = N('franja', [0, .46, .155], [-2, -1, 0, 1, 2].map(i => P(SPH, H, i * .07, -Math.abs(i) * .012, 0, .06, .05, .05, .3, 0, i * .2)));
const hair = (n, s, k = []) => add('cabelo/' + n, N(n, [0, 0, 0], s, k));
hair('buzz', [P(HSPH, H, 0, .3, -.005, .222, .25, .222)]); hair('mop', dome, [fringe]);
hair('long', [...dome, P(BOX, H, 0, .17, -.12, .4, .36, .1), P(SPH, H, 0, .04, -.12, .2, .06, .06)], [fringe]);
hair('bun', dome, [fringe, N('coque', [0, .56, -.1], [P(SPH, H, 0, 0, 0, .09, .085, .09)])]);
hair('spiky', dome, [fringe, N('pontas', [0, .5, 0], Array.from({ length: 7 }, (_, i) => { const a = -1.2 + i * .4; return P(CONE, H, Math.sin(a) * .14, 0, Math.cos(a) * .06 - .04, .055, .16, .055, -.3, 0, -a * .6); }))]);
hair('mohawk', Array.from({ length: 5 }, (_, i) => P(BOX, H, 0, .5 - Math.abs(i - 1.5) * .02, .14 - i * .085, .05, .12, .08)));

/* ---------- chapéus ---------- */
const low = { adjust: { franja: [0, -.06, .02] } }, shut = { hides: ['franja', 'coque', 'pontas'] };
add('chapeu/bucket', [P(CYL, 'cor1', 0, .47, -.005, .225, .14, .225), P(CYL, 'cor1_85', 0, .41, -.005, .36, .02, .36), P(CYL, 'cor1_75', 0, .425, -.005, .228, .035, .228), P(SPH, 'cor1', 0, .54, -.005, .225, .03, .225)], low);
add('chapeu/cap', [P(HSPH, 'cor1', 0, .38, -.01, .228, .2, .228), P(BOX, 'cor1_85', 0, .4, .25, .26, .025, .2)], low);
add('chapeu/beanie', [P(HSPH, 'cor1', 0, .33, -.01, .235, .28, .235), P(CYL, 'cor1_85', 0, .36, -.01, .238, .07, .238), P(SPH, 'cor1_110', 0, .62, -.01, .06)], shut);
add('chapeu/bandana', [P(HSPH, 'cor1', 0, .32, -.01, .226, .24, .226), P(SPH, 'cor1', 0, .3, -.24, .05, .05, .04), P(BOX, 'cor1', .03, .22, -.26, .05, .14, .02, 0, 0, .3)], low);
add('chapeu/helmet', [P(HSPH, 'cor1', 0, .01, 0, .25, .27, .25), P(CYL, 'cor1_85', 0, .02, 0, .265, .04, .265), P(BOX, 'preto', 0, .09, .24, .2, .03, .04)], { ...shut, loose: true, seat: [0, .33, -.01] });

/* ---------- tronco (origem: base do peito) ---------- */
const T = 'cor1', body = [P(cap(.165, .16), T, 0, .2, 0, 1, 1, .78), P(CYL, 'pele', 0, .39, 0, .05, .14, .05)];
add('tronco/tee', body);
add('tronco/tank', [...body, P(SPH, 'pele', 0, .37, .015, .13, .06, .1), P(BOX, T, -.1, .36, 0, .05, .1, .2), P(BOX, T, .1, .36, 0, .05, .1, .2)]);
add('tronco/vest', [...body, P(cap(.178, .12), 'cor1_80', 0, .21, 0, 1, 1, .82), ...both(sx => [P(BOX, 'cor1_65', sx * .09, .16, .14, .08, .07, .03)]), P(BOX, 'preto', 0, .04, 0, .36, .04, .3)]);
add('tronco/hoodie', [...body, P(SPH, 'cor1_85', 0, .38, -.1, .14, .09, .1), P(BOX, 'cor1_85', 0, .1, .135, .18, .08, .02)]);
add('extra/rasgado', [P(SPH, 'pele_90', .07, .14, .125, .05, .04, .02), P(SPH, 'ferida', -.06, .25, .13, .03, .04, .015)]);
add('extra/blindagem', [P(BOX, 'colete', 0, .27, 0, .35, .25, .3), P(BOX, 'colete_claro', 0, .27, .152, .3, .2, .02), P(BOX, 'latao', 0, .33, .163, .22, .025, .01), ...both(sx => [P(BOX, 'colete', sx * .12, .4, 0, .07, .04, .26)])]);
add('extra/backpack', [P(BOX, 'couro', 0, .22, -.18, .26, .3, .14), P(BOX, 'terra', 0, .3, -.26, .2, .08, .03)]);
add('extra/scarf', [P(TORUS, 'lenco', 0, .36, 0, .1, .1, .1, PI / 2)]);

/* ---------- braços (origem: ombro e cotovelo; pendem em -y) ---------- */
const up = P(cap(.058, .18), 'pele', 0, -.14, 0), fo = [P(cap(.052, .16), 'pele', 0, -.12, 0), P(SPH, 'pele', 0, -.27, .01, .062, .068, .058)], sl = P(cap(.068, .08), T, 0, -.07, 0);
add('braco/base', [up]); add('braco/tee', [up, sl]); add('braco/hoodie', [up, sl, P(cap(.066, .16), T, 0, -.13, 0)]);
add('antebraco/base', fo); add('antebraco/hoodie', [...fo, P(cap(.06, .12), T, 0, -.08, 0)]);

/* ---------- pernas (origem: quadril e joelho) ---------- */
add('quadril/base', [P(SPH, T, 0, .02, 0, .165, .12, .125), P(BOX, 'cinto', 0, .08, 0, .3, .035, .22)]);
const th = P(cap(.082, .26), T, 0, -.19, 0);
add('coxa/base', [th]); add('coxa/cargo', [th, P(BOX, 'cor1_85', .075, -.2, 0, .04, .12, .11)], { mirror: true }); add('coxa/shorts', [th, P(CYL, 'cor1_90', 0, -.32, 0, .088, .05, .088)]);
const sh = m => P(cap(.068, .24), m, 0, -.17, 0);
add('canela/base', [sh(T)]); add('canela/cargo', [sh(T), P(CYL, 'cor1_85', 0, -.29, 0, .078, .05, .078)]); add('canela/shorts', [sh('pele')]);
add('calcado/base', [P(SPH, T, 0, -.37, .045, .085, .07, .14), P(BOX, 'cor1_60', 0, -.425, .045, .15, .025, .27)]);
export default A;

// Gestos do corpo inteiro por cima da pose normal: socos, faca, taco, chute, abate pelas costas, pegar do chão e abrir porta com uma mão.
// Cada gesto é uma lista de quadros-chave [t 0..1, { canais }]. Posições no espaço do personagem (pés em y 0, olha para +z, braço direito em +x):
//   p y r    inclina, gira e tomba o peito (rad, soma à pose)      hp hy   cabeça
//   b        desloca o corpo [x, y, z]; os pés continuam no lugar   bl      inclina o corpo inteiro a partir dos pés
//   R L      mão direita e esquerda     F  pé direito [x, y, z, inclinação]     D  para onde aponta a ponta da arma branca
// hit: momento do acerto. gun: 'stow' guarda a arma de fogo e solta as duas mãos; 'port' traz para o peito e só a direita segura; sem isso, a arma fica como está
import * as THREE from 'three';
import { DIM, reach, footTo } from './avatar.js';
import { HOLD } from './weaponPose.js';
import { has, spawn } from '../assets/library.js';
import { MELEE, KICK, PICK, MIDS, HEAL } from '/shared/core.js';

const lerp = (a, b, k) => a + (b - a) * k, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), smooth = k => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); };
const GL = [-.15, 1.2, .3], GR = [.17, 1.17, .24];   // guarda: punhos na frente do queixo
const N = [0, 0, 0];

/* ---------- gestos ---------- */
const FIST = [
  { T: .36, hit: .38, K: [[0, { y: 0, p: 0, r: 0, b: N, L: GL, R: GR }], [.18, { y: -.18, p: -.04, r: .04, b: [.02, -.025, -.035], L: [-.22, 1.18, .17], R: GR }], [.38, { y: .38, p: .14, r: -.04, b: [-.025, -.035, .1], L: [-.08, 1.25, .78], R: [.18, 1.23, .22] }], [.47, { y: .35, p: .12, r: -.03, b: [-.02, -.03, .08], L: [-.09, 1.24, .74], R: GR }], [.72, { y: -.06, p: .02, r: 0, b: [0, -.01, 0], L: GL, R: GR }], [1, { y: 0, p: 0, r: 0, b: N, L: GL, R: GR }]] },
  { T: .38, hit: .4, K: [[0, { y: 0, p: 0, r: 0, b: N, L: GL, R: GR }], [.2, { y: .3, p: -.05, r: -.05, b: [-.025, -.035, -.04], L: GL, R: [.27, 1.16, .1] }], [.4, { y: -.52, p: .16, r: .05, b: [.025, -.04, .13], L: [-.17, 1.24, .22], R: [.09, 1.25, .82] }], [.48, { y: -.48, p: .14, r: .04, b: [.02, -.04, .11], L: GL, R: [.1, 1.24, .78] }], [.73, { y: .06, p: .02, r: 0, b: [0, -.01, 0], L: GL, R: GR }], [1, { y: 0, p: 0, r: 0, b: N, L: GL, R: GR }]] },
  { T: .58, hit: .43, K: [[0, { y: 0, p: 0, r: 0, b: N, L: GL, R: GR }], [.22, { y: -.55, p: -.04, r: .1, b: [.03, -.07, -.04], L: [-.38, 1.08, .1], R: GR }], [.34, { y: -.12, p: .1, r: .03, b: [0, -.06, .05], L: [-.4, 1.19, .38], R: GR }], [.43, { y: .65, p: .14, r: -.08, b: [-.03, -.04, .12], L: [.12, 1.25, .62], R: GR }], [.53, { y: .68, p: .12, r: -.07, b: [-.03, -.04, .1], L: [.18, 1.25, .53], R: GR }], [.75, { y: .08, p: .03, r: 0, b: [0, -.01, 0], L: GL, R: GR }], [1, { y: 0, p: 0, r: 0, b: N, L: GL, R: GR }]] }
];
const KN = [-.17, 1.12, .28], K0 = { y: 0, p: .08, b: N, L: KN, R: [.24, 1.05, .24], D: [-.25, .35, .9] };
const KNIFE = [
  { T: .36, K: [[0, K0], [.18, { y: .5, p: .04, b: [0, -.03, -.02], L: KN, R: [.5, 1.3, .14], D: [.75, .45, .5] }], [.32, { y: 0, p: .14, b: [0, -.04, .1], L: KN, R: [.16, 1.18, .74], D: [.35, 0, .95] }], [.46, { y: -.5, p: .16, b: [0, -.05, .1], L: KN, R: [-.34, 1.02, .5], D: [-.9, -.15, .4] }], [1, K0]] },
  { T: .36, K: [[0, { ...K0, R: [-.2, 1.04, .36], D: [-.8, 0, .6] }], [.18, { y: -.55, p: .08, b: [0, -.04, 0], L: [-.3, .98, .16], R: [-.36, 1.12, .3], D: [-.95, .1, .2] }], [.32, { y: -.1, p: .14, b: [0, -.04, .1], L: [-.3, .98, .12], R: [.04, 1.18, .74], D: [-.3, 0, .95] }], [.46, { y: .42, p: .1, b: [0, -.04, .1], L: [-.28, 1, .14], R: [.48, 1.28, .46], D: [.9, .15, .4] }], [1, K0]] },
  { T: .54, K: [[0, K0], [.24, { y: .62, p: .1, b: [0, -.1, -.06], L: [-.1, 1.14, .46], R: [.34, .98, -.14], D: [-.1, .12, 1] }], [.42, { y: -.62, p: .24, b: [0, -.1, .26], L: [-.24, 1.05, .1], R: [.03, 1.14, 1.02], D: [0, .05, 1] }], [.6, { y: -.6, p: .22, b: [0, -.1, .25], L: [-.24, 1.05, .1], R: [.03, 1.14, .98], D: [0, .05, 1] }], [1, K0]] }
];
const B0 = { y: .15, p: .06, r: 0, b: N, R: [.2, 1.02, .28], D: [.35, .8, .45] };
const swing = T => [
  { T, two: 1, K: [[0, B0], [.22, { y: .78, p: .02, r: -.06, b: [.03, -.05, -.06], R: [.38, 1.26, -.02], D: [.5, .55, -.7] }], [.33, { y: .15, p: .12, r: 0, b: [0, -.06, .06], R: [.26, 1.12, .44], D: [.95, .05, .3] }], [.4, { y: -.3, p: .14, r: 0, b: [0, -.06, .12], R: [.06, 1.1, .56], D: [.1, 0, 1] }], [.52, { y: -.8, p: .12, r: .06, b: [-.03, -.05, .1], R: [-.28, 1.16, .36], D: [-.95, .15, .15] }], [.64, { y: -.88, p: .1, r: .06, b: [-.03, -.04, .08], R: [-.34, 1.22, .24], D: [-.8, .3, -.4] }], [1, B0]] },
  { T, two: 1, K: [[0, { ...B0, y: -.5, R: [-.26, 1.14, .28], D: [-.85, .3, .2] }], [.22, { y: -.88, p: .04, r: .06, b: [-.03, -.06, -.04], R: [-.34, 1.24, .16], D: [-.6, .45, -.6] }], [.33, { y: -.3, p: .12, r: 0, b: [0, -.06, .06], R: [-.2, 1.12, .46], D: [-.95, .05, .3] }], [.4, { y: .1, p: .14, r: 0, b: [0, -.06, .12], R: [.04, 1.1, .56], D: [-.1, 0, 1] }], [.52, { y: .62, p: .1, r: -.06, b: [.03, -.05, .1], R: [.34, 1.14, .34], D: [.95, .15, .2] }], [1, B0]] }
];
const over = T => ({ T, two: 1, K: [[0, B0], [.28, { y: .1, p: -.22, r: 0, b: [0, .02, -.06], hp: .15, R: [.07, 1.66, .02], D: [0, .45, -.9] }], [.4, { y: 0, p: .2, r: 0, b: [0, -.06, .12], hp: 0, R: [.04, 1.42, .48], D: [0, .5, .85] }], [.47, { y: -.06, p: .5, r: 0, b: [0, -.16, .2], hp: -.2, R: [.02, .86, .62], D: [0, -.3, .95] }], [.64, { y: -.06, p: .5, r: 0, b: [0, -.16, .18], hp: -.2, R: [.02, .84, .6], D: [0, -.34, .94] }], [1, { ...B0, hp: 0 }]] });
// chute de frente: joelho sobe armado, a sola empurra, o corpo cai para trás e recolhe. A arma de fogo fica nas mãos
const F0 = [.12, .08, 0, 0], KF = { T: .56, hit: .42, K: [[0, { p: 0, bl: 0, y: 0, r: 0, b: N, F: F0 }], [.16, { p: .04, bl: -.03, y: .08, r: -.05, b: [-.06, -.04, -.04], F: [.12, .2, .02, .3] }], [.3, { p: .08, bl: -.1, y: .12, r: -.08, b: [-.08, -.03, -.03], F: [.11, .55, .26, .65] }], [.42, { p: -.15, bl: -.16, y: -.14, r: -.06, b: [-.08, -.01, .08], F: [.1, .72, .85, -.25] }], [.49, { p: -.14, bl: -.15, y: -.12, r: -.06, b: [-.08, -.01, .08], F: [.1, .7, .82, -.22] }], [.65, { p: .04, bl: -.06, y: .04, r: -.06, b: [-.07, -.03, 0], F: [.11, .48, .27, .55] }], [.84, { p: .02, bl: 0, y: 0, r: 0, b: [-.02, -.02, 0], F: [.12, .12, .08, .08] }], [1, { p: 0, bl: 0, y: 0, r: 0, b: N, F: F0 }]] };
// abate. A vítima está meio metro à frente, de costas
const TAKE = {
  fist: { hit: .84, K: [[0, { y: .2, p: .1, r: 0, b: [0, 0, .02], L: [-.3, 1.2, .4], R: [.34, 1.24, .4] }], [.14, { y: -.1, p: .16, r: -.1, b: [.1, 0, .12], L: [-.26, 1.3, .56], R: [.2, 1.36, .72] }], [.26, { y: -.35, p: -.05, r: -.2, b: [.17, -.05, .04], L: [-.12, 1.4, .46], R: [-.16, 1.3, .62] }], [.5, { y: -.4, p: -.2, r: -.24, b: [.2, -.1, -.04], L: [-.04, 1.42, .42], R: [-.2, 1.28, .5] }], [.72, { y: -.3, p: -.16, r: -.24, b: [.15, -.1, -.03], L: [-.04, 1.42, .42], R: [-.2, 1.28, .5] }], [.84, { y: .65, p: 0, r: -.14, b: [.14, -.06, 0], L: [-.3, 1.4, .34], R: [.26, 1.36, .46] }], [1, { y: .5, p: .05, r: 0, b: [.04, -.02, 0], L: [-.3, 1.2, .34], R: [.3, 1.2, .4] }]] },
  knife: { hit: .5, K: [[0, { y: .3, p: .1, r: 0, b: [0, 0, .02], L: [-.24, 1.3, .4], R: [.36, 1.1, .1], D: [0, .1, 1] }], [.2, { y: .5, p: .12, r: -.1, b: [.1, 0, .12], L: [-.05, 1.5, .78], R: [.42, 1.06, -.04], D: [-.1, .1, 1] }], [.38, { y: .6, p: -.02, r: -.2, b: [.17, -.04, .06], L: [-.04, 1.48, .62], R: [.4, 1.06, -.06], D: [-.15, .1, 1] }], [.5, { y: -.15, p: .06, r: -.22, b: [.18, -.06, .1], L: [-.04, 1.46, .6], R: [.1, 1.06, .56], D: [-.1, .1, 1] }], [.78, { y: -.1, p: 0, r: -.22, b: [.18, -.1, .06], L: [-.04, 1.42, .58], R: [.1, 1.02, .52], D: [-.1, .16, 1] }], [1, { y: .4, p: .06, r: 0, b: [.05, -.04, 0], L: [-.26, 1.2, .5], R: [.4, 1, .16], D: [.1, 0, 1] }]] },
  bat: { ...over(1), hit: .92, K: [[0, B0], [.45, { y: .15, p: -.24, r: 0, b: [0, .02, -.08], hp: .15, R: [.08, 1.68, 0], D: [0, .35, -.95] }], [.72, { y: .18, p: -.28, r: 0, b: [0, .03, -.1], hp: .15, R: [.08, 1.68, -.02], D: [0, .25, -1] }], [.84, { y: 0, p: .1, r: 0, b: [0, 0, .06], hp: 0, R: [.04, 1.6, .44], D: [0, .55, .8] }], [.92, { y: 0, p: .3, r: 0, b: [0, -.06, .12], hp: -.1, R: [.02, 1.36, .5], D: [0, .1, 1] }], [1, { y: 0, p: .5, r: 0, b: [0, -.14, .14], hp: -.2, R: [.02, 1, .52], D: [0, -.4, .9] }]] }
};
TAKE.pipe = TAKE.bat;
// vítima: arqueada para trás, mãos no braço que aperta, pernas procurando o chão
const HELD = { shake: 1, gun: 'stow', K: [[0, { p: 0, r: 0, bl: 0, hp: 0, b: N, L: [-.2, 1, .2], R: [.2, 1, .2] }], [.22, { p: -.12, r: .1, bl: -.03, hp: -.12, b: [0, -.03, -.06], L: [-.1, 1.36, .2], R: [.1, 1.36, .2] }], [.6, { p: -.18, r: .2, bl: -.06, hp: -.2, b: [0, -.1, -.06], L: [-.08, 1.32, .14], R: [.08, 1.32, .14] }], [1, { p: -.16, r: .2, bl: -.07, hp: -.2, b: [0, -.15, -.06], L: [-.12, 1.24, .12], R: [.12, 1.24, .12] }]] };
const each = (list, mel) => list.map((g, i) => ({ gun: 'stow', mel, hit: i === 2 ? .45 : .38, ...g }));
const BAT = t => [...swing(t), over(t * 1.35)], MOVES = { fist: each(FIST), knife: each(KNIFE, 1), bat: each(BAT(.58), 1), pipe: each(BAT(.68), 1) };
for (const k in TAKE) TAKE[k] = { gun: 'stow', mel: k !== 'fist', ...TAKE[k] };
// abaixa e pega com a mão esquerda; a direita segura a arma no peito. dy: altura do item em relação aos pés, d: distância
function pickMove(dy, d) {
  const low = clamp(1 - dy / 1, 0, 1), z = clamp(d, .3, .72), b = [.02, -.4 * low, -.04 + .34 * clamp(z - .34, 0, .4)], at = PICK.at / PICK.T, y = dy + .07, dn = { p: .62 * low + .1, bl: .1 * low, y: .42, hp: -.3 * low, b };
  return { T: PICK.T, gun: 'port', abs: 1, K: [[0, { p: 0, bl: 0, y: 0, hp: 0, b: N, L: [-.24, .85, .2] }], [at * .9, { ...dn, L: [-.04, y, z] }], [at * 1.2, { ...dn, L: [-.04, y, z - .02] }], [.8, { p: .2, bl: .02, y: .1, hp: -.05, b: [0, -.1 * low, 0], L: [-.2, .82, .24] }], [1, { p: 0, bl: 0, y: 0, hp: 0, b: N, L: [-.22, .74, .04] }]] };
}
// uma mão na porta (ou gaveta, tampa). push: empurra com a palma e o ombro acompanha; senão segura e puxa. a: ângulo até ela, no espaço do personagem
function handMove(push, a) {
  a = clamp(a, -1.25, 1.1); const s = Math.sin(a), c = Math.cos(a), at = (r, y, side = 0) => [s * r - c * .06 + c * side, y, c * r + s * .06 - s * side], yw = a * .45;
  return push ? { T: .5, gun: 'port', K: [[0, { y: 0, p: 0, b: N, L: [-.22, .95, .2] }], [.22, { y: yw, p: .02, b: N, L: at(.46, 1.12) }], [.55, { y: yw + .45, p: .14, b: [s * .1, -.02, c * .1], L: at(.82, 1.12) }], [.72, { y: yw + .4, p: .12, b: [s * .08, -.02, c * .08], L: at(.8, 1.1, -.08) }], [1, { y: 0, p: 0, b: N, L: [-.24, .9, .16] }]] }
    : { T: .56, gun: 'port', K: [[0, { y: 0, p: 0, b: N, L: [-.22, .95, .2] }], [.3, { y: yw + .35, p: .14, b: [s * .07, -.02, c * .07], L: at(.72, 1.02) }], [.42, { y: yw + .35, p: .14, b: [s * .07, -.02, c * .07], L: at(.72, 1.02) }], [.75, { y: yw - .25, p: -.03, b: [-s * .05, -.01, -c * .05], L: at(.34, 1.02, -.1) }], [1, { y: 0, p: 0, b: N, L: [-.24, .9, .16] }]] };
}

// curativo: puxa o rolo do cinto, enrola o antebraço esquerdo e aperta. As voltas da mão direita são calculadas (live), para não dar tranco
const BR = [.2, 1.02, .3], WRAP = [.14, .78], BANDAGE = {
  T: HEAL.T, K: [[0, { p: .05, y: 0, hp: .05, b: N, L: [-.24, .95, .2], R: [.24, .95, .18] }], [.07, { p: .1, y: -.2, hp: .2, b: [0, -.02, 0], L: [-.04, 1.02, .32], R: [.3, .76, -.04] }], [.14, { p: .2, y: .1, hp: .38, b: [0, -.05, 0], L: [.06, 1.04, .38], R: [0, 1.16, .4] }],
    [.78, { p: .22, y: .1, hp: .4, b: [0, -.06, 0], L: [.06, 1.04, .38], R: [0, 1.14, .42] }], [.85, { p: .04, y: -.34, r: .06, hp: .2, b: [.02, -.02, -.02], L: [.02, 1.08, .34], R: [.42, 1.28, .34] }], [.92, { p: .12, y: .05, r: 0, hp: .3, b: [0, -.03, 0], L: [.06, 1.04, .38], R: [-.04, 1.12, .36] }], [1, { p: .04, y: 0, hp: 0, b: N, L: [-.2, .9, .2], R: BR }]],
  live(cur, t) {
    if (t < WRAP[0] || t > WRAP[1]) return; const u = (t - WRAP[0]) / (WRAP[1] - WRAP[0]), w = smooth(u / .08) * smooth((1 - u) / .08), a = u * Math.PI * 2 * 5, r = .12;
    cur.R = [lerp(cur.R[0], -.1 + .1 * u + Math.sin(a) * r * .55, w), lerp(cur.R[1], 1.03 + Math.cos(a) * r, w), lerp(cur.R[2], .33 - Math.sin(a) * r, w)]; cur.y = (cur.y || 0) + Math.sin(a) * .05 * w; cur.L = [cur.L[0], cur.L[1] - Math.cos(a) * .012 * w, cur.L[2]];
  }
};

/* ---------- tocar ---------- */
const CH = { p: 1, y: 1, r: 1, hp: 1, hy: 1, bl: 1, b: 3, R: 3, L: 3, D: 3, F: 4 };
function start(c, mv, T = mv.T, on = null) {
  if (c.dead || c.downMode || c.prone) { if (on) on(); return; }
  const o = c.mo, live = o && o.w > .05; if (o && o.on) o.on();   // gesto cortado antes do acerto: o efeito não se perde
  c.mo = { mv, T, t: 0, w: live ? o.w : 0, w0: live ? o.w : 0, from: live ? o.cur : null, cur: {}, on };
}
export const strike = (c, kick, n, mel, on) => start(c, kick ? KF : (MOVES[MIDS[mel]] || MOVES.fist)[n] || MOVES.fist[0], undefined, on);
export function takedown(a, v, mel, T, on) { const k = MIDS[mel] || 'fist'; start(a, TAKE[k], T + .15, on); if (v && (k === 'fist' || k === 'knife')) start(v, HELD, T + .12); }
export const pickUp = (c, dy, d) => start(c, pickMove(dy, d));
// A m?o entrega o objeto ? frente enquanto o tronco acompanha e volta ? postura normal.
const DROP = { T: .5, K: [[0, { p: 0, y: 0, b: N, R: [.24, 1.02, .2] }], [.3, { p: .14, y: -.12, b: [0, -.04, .03], R: [.23, .88, .43] }], [.52, { p: .22, y: -.08, b: [0, -.06, .06], R: [.2, .7, .53] }], [.72, { p: .12, y: 0, b: [0, -.03, .02], R: [.25, .76, .32] }], [1, { p: 0, y: 0, b: N, R: [.24, .85, .1] }]] };
export const dropItem = c => start(c, DROP);
export function useHand(c, push, dx, dz) { const s = Math.sin(c.ang), co = Math.cos(c.ang); start(c, handMove(push, Math.atan2(dx * co - dz * s, dx * s + dz * co))); }
export const stopMove = c => { if (c.mo) { if (c.mo.on) c.mo.on(); c.mo = null; } holster(c); };
export const strikeTime = (kick, n, mel) => (kick ? KICK.cd : (MELEE[MIDS[mel]] || MELEE.fist).cd[n] || .4) * .8;

// valor do canal k no instante t; entre dois quadros, entra e sai suave
function sample(K, k, t) {
  let a = null, b = null; for (const f of K) { if (!(k in f[1])) continue; if (f[0] <= t) a = f; else { b = f; break; } }
  if (!a && !b) return null; if (!a || !b) return (a || b)[1][k]; const u = smooth((t - a[0]) / (b[0] - a[0])), x = a[1][k], z = b[1][k];
  return CH[k] === 1 ? lerp(x, z, u) : x.map((v, i) => lerp(v, z[i], u));
}

/* ---------- arma branca: na mão durante o golpe, presa ao corpo no resto ---------- */
const REST = { knife: [[.2, -.02, -.08], [.12, -1, .12]], bat: [[.17, .44, -.23], [-.52, -.85, .04]], pipe: [[.17, .42, -.23], [-.52, -.85, .04]] };
const Z = new THREE.Vector3(0, 0, 1), V = new THREE.Vector3(), W = new THREE.Vector3(), mC = new THREE.Matrix4(), qC = new THREE.Quaternion(), q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), gE = new THREE.Euler(0, 0, 0, 'YXZ');
// equipada, vai na mão, com a ponta para a frente e para cima; senão, presa ao corpo
function holster(c) {
  const r = c.melM && REST[c.melK]; if (!r) return; if (c.melHeld === c.melK) { const e = c.A.arms[1].el; e.add(c.melM); c.melM.position.set(0, -DIM.fore - .04, .02); c.melM.quaternion.setFromUnitVectors(Z, V.set(-.12, -.45, .9).normalize()); c.melIn = false; return; }
  c.A.chest.add(c.melM); c.melM.position.set(...r[0]); c.melM.quaternion.setFromUnitVectors(Z, V.set(...r[1]).normalize()); c.melIn = false; }
function mount(c) {
  const k = MIDS[c.mel] || 'fist'; if (c.melK === k) return; c.melK = k; c.melM?.removeFromParent(); c.melM = REST[k] && has('armas/' + k) ? spawn('armas/' + k) : null; if (c.melM) holster(c);
}
// mão direita de quem leva algo: à frente da cintura; mirando um arremesso, para trás da cabeça
function restHand(c, dt) {
  const A = c.A, on = c.item || c.melHeld, k = c.rhK = lerp(c.rhK || 0, on ? c.wind ? 1 : c.flags & 256 ? .25 : .8 : 0, 1 - Math.exp(-dt * 14)), wd = c.wdK = lerp(c.wdK || 0, on && c.wind ? 1 : 0, 1 - Math.exp(-dt * 12)); if (k < .02) return;
  A.chest.rotation.y -= .35 * wd; A.body.updateMatrix(); A.chest.updateMatrix(); mC.multiplyMatrices(A.body.matrix, A.chest.matrix).invert(); qC.setFromRotationMatrix(mC); const y = A.body.position.y * .85, mel = c.melHeld ? 1 : 0;
  arm(A, 1, [lerp(.3, .42, wd), lerp(.9 + .04 * mel, 1.5, wd) + y, lerp(.26 + .04 * mel, -.16, wd)], k, [.9, -.9, -.4]); if (wd > .05) arm(A, 0, [-.12, 1.22 + y, .5], wd, [-.9, -.9, -.2]);
}
const handAt = (A, i, out) => { const a = A.arms[i]; a.sh.updateMatrix(); a.el.updateMatrix(); return out.set(0, -DIM.fore - .03, 0).applyMatrix4(a.el.matrix).applyMatrix4(a.sh.matrix); };
// braço até o ponto (no espaço do personagem), misturado com a pose que já estava lá
function arm(A, i, v, w, pole) {
  const a = A.arms[i]; q0.copy(a.sh.quaternion); const e = a.el.rotation.x; V.set(...v).applyMatrix4(mC); W.set(...pole).applyQuaternion(qC); reach(a, V.x, V.y, V.z, W.x, W.y, W.z);
  if (w < 1) { q1.copy(a.sh.quaternion); a.sh.quaternion.copy(q0).slerp(q1, w); a.el.rotation.set(lerp(e, a.el.rotation.x, w), 0, 0); }
}
export function applyAction(c, dt, busy) {
  mount(c); if (c.melM && c.melHeld !== c.melWas) { c.melWas = c.melHeld; if (!c.melIn) holster(c); }
  const heal = !!(c.flags & 65536); if (heal && !c.healing && !busy) start(c, BANDAGE); else if (!heal && c.healing && c.mo?.mv === BANDAGE) c.mo.cut = true; c.healing = heal && !busy;
  const o = c.mo; if (!o) { if (!busy) restHand(c, dt); return; } const A = c.A, { mv, cur } = o;
  if (busy) { stopMove(c); return; }   // carregando, escalando: as mãos são de outra pose
  o.t += dt; const t = o.t / o.T; if (o.on && t >= (mv.hit ?? 0)) { const f = o.on; o.on = null; f(); }
  if (t >= 1 || o.cut && o.w < .05) { c.mo = null; if (c.melIn) holster(c); return; }
  // entra em poucos centésimos, sai no último quarto do gesto; emendado num golpe anterior, parte de onde as mãos estavam
  const w = o.w = o.cut ? o.w * Math.exp(-dt * 30) : smooth((1 - t) / .26) * lerp(o.w0, 1, smooth(o.t / .07)), j = smooth(o.t / .08);
  for (const k in CH) { let v = sample(mv.K, k, t); if (v === null) continue; const f = o.from && o.from[k]; if (f != null && j < 1) v = CH[k] === 1 ? lerp(f, v, j) : v.map((q, i) => lerp(f[i], q, j)); cur[k] = v; }
  mv.live?.(cur, t);
  const n = performance.now(), sh = mv.shake ? Math.sin(n / 21) * .035 * w : 0, base = mv.abs ? 0 : A.body.position.y * .85, at = v => base ? [v[0], v[1] + base, v[2], v[3]] : v;   // agachado, o golpe sai mais baixo
  if (cur.b) { A.body.position.x += cur.b[0] * w + sh * .4; A.body.position.y += cur.b[1] * w; A.body.position.z += cur.b[2] * w; }
  A.body.rotation.x += (cur.bl || 0) * w; const R = A.chest.rotation; R.x += (cur.p || 0) * w; R.y += (cur.y || 0) * w + sh; R.z += (cur.r || 0) * w;
  A.head.rotation.x += (cur.hp || 0) * w; A.head.rotation.y -= (cur.y || 0) * w * .8 + sh;   // o rosto continua no alvo
  if (A.feet) for (let i = 0; i < 2; i++) { const f = A.feet[i]; if (i && cur.F) footTo(A, 1, lerp(f.x, cur.F[0], w), lerp(f.y, cur.F[1], w), lerp(f.z, cur.F[2], w), lerp(f.a, cur.F[3], w), f.yaw * (1 - w)); else footTo(A, i, f.x, f.y + (mv.shake && i ? Math.max(0, Math.sin(n / 60)) * .06 * w : 0), f.z, f.a, f.yaw); }
  A.body.updateMatrix(); A.chest.updateMatrix(); mC.multiplyMatrices(A.body.matrix, A.chest.matrix).invert(); qC.setFromRotationMatrix(mC);
  const H = c.gun && c.gun.visible && (HOLD[c.hold] || HOLD.rifle), G = A.gunHold;
  if (H && mv.gun) { const P = mv.gun === 'stow' ? H.stow : H.run; G.position.lerp(V.set(...P.g), w); G.quaternion.slerp(q1.setFromEuler(gE.set(P.r[0] - (mv.abs ? (cur.p || 0) * 1.1 : 0), P.r[1], P.r[2])), w); }   // abaixado, o cano sobe para não entrar no chão
  if (cur.R) arm(A, 1, at(cur.R), w, [.9, -.9, -.4]);
  else if (H && mv.gun === 'port') { V.set(.01, H.grip[1], H.grip[0]).applyQuaternion(G.quaternion).add(G.position); reach(A.arms[1], V.x, V.y, V.z, .9, -1.1, -.5); }
  if (mv.mel && c.melM) {
    const inH = o.cut ? false : w > .3; if (inH && cur.D) { c.melIn = true; if (c.melM.parent !== A.chest) A.chest.add(c.melM); handAt(A, 1, c.melM.position); c.melM.quaternion.setFromUnitVectors(Z, W.set(...cur.D).normalize().applyQuaternion(qC)); } else if (c.melIn) holster(c);
    if (mv.two && cur.D) { V.set(...cur.D).normalize(); const r = at(cur.R); arm(A, 0, [r[0] - V.x * .1, r[1] - V.y * .1, r[2] - V.z * .1], w, [-.9, -.9, -.2]); }
  }
  if (cur.L) arm(A, 0, at(cur.L), w, [-.9, -.9, -.4]);
}
// tiro no meio do gesto: solta rápido e a arma volta para a frente
export const cutMove = c => { if (c.mo && !c.mo.cut) { if (c.mo.on) { c.mo.on(); c.mo.on = null; } c.mo.cut = true; } };

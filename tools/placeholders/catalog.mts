// Catálogo dos placeholders do cenário: formas + JSON inicial de cada objeto.
//   size [largura x, altura y, profundidade z]: caixa para a qual o modelo foi feito (a de colisão do prefab)
// Convenção: origem no centro da base, frente em +z, módulos compridos em x.
import { P, B, X, N, BOX, SPH, HSPH, CYL, CONE } from './shapes.mjs';
import people from './people.mjs';
import vehicles from './vehicles.mjs';
const PI = Math.PI, A = { ...people }, r2 = v => +v.toFixed(3);
const add = (n, size, root, json = {}) => { A[n] = { root, json: { size, ...json } }; };
const mod = (n, L, h, d, f, json = {}) => { for (const l of [].concat(L)) add(`${n}_${l}m`, [l, h, d], f(l), { module: l, ...json }); };
const cyl = (m, x, y, z, r, h, r2 = r) => P(CYL, m, x, y + h / 2, z, r, h, r2);
const wheelX = (m, x, y, z, r, w) => P(CYL, m, x, y, z, r, w, r, 0, 0, PI / 2);

/* ================= estrutura: grade de 1 m e 2 m ================= */
const WH = 3.2, WT = .3;
for (const [n, c, c2, capc] of [['parede', 'tijolo', 'tijolo_escuro', 'concreto'], ['concreto', 'concreto', 'concreto_escuro', 'cimento']]) {
  const bands = (x0, x1, z0 = -WT / 2, z1 = WT / 2) => [X(c, x0, x1, .18, WH - .12, z0, z1), X(c2, x0, x1, 0, .18, z0 - .02, z1 + .02), X(capc, x0, x1, WH - .12, WH, z0 - .02, z1 + .02)];
  mod('estrutura/' + n, [1, 2], WH, WT, l => [...bands(-l / 2, l / 2), ...[.8, 1.6, 2.4].map(y => X(c2, -l / 2, l / 2, y, y + .05, -WT / 2 - .008, WT / 2 + .008))]);
  // ligações no encontro das paredes. Braços: quina sai para +x e +z; T para ±x e +z; ponta termina uma parede que vem de -x
  const post = k => [X(c2, -k, k, 0, WH + .02, -k, k), X(capc, -k - .02, k + .02, WH - .1, WH + .04, -k - .02, k + .02)], K = { size: [.4, WH, .4] };
  add(`estrutura/${n}_quina`, K.size, post(.19)); add(`estrutura/${n}_t`, K.size, post(.18)); add(`estrutura/${n}_cruz`, K.size, post(.18));
  add(`estrutura/${n}_ponta`, [.2, WH, .4], [X(c2, -.1, .06, 0, WH, -.18, .18), X(capc, -.1, .08, WH - .12, WH + .03, -.2, .2)]);
  add(`estrutura/${n}_quebrada`, [.3, WH, .3], [X(c, -.02, .1, 0, 2.5, -.14, .14), X(c2, .1, .24, 0, 1.5, -.12, .1), X(c, .24, .42, 0, .6, -.13, .12), X(c2, .3, .55, 0, .18, -.2, .05)]);
}
mod('estrutura/muro', 2, 3, 1, l => [X('reboco', -l / 2, l / 2, 0, 2.85, -.5, .5), X('concreto_escuro', -l / 2, l / 2, 2.85, 3, -.53, .53)]);
mod('estrutura/janela', [1, 2], 2.6, .15, l => [X('metal_claro', -l / 2, l / 2, 0, .12, -.1, .1), X('metal_claro', -l / 2, l / 2, 2.48, 2.6, -.1, .1), X('metal_claro', -l / 2, -l / 2 + .05, .12, 2.48, -.07, .07), X('metal_claro', l / 2 - .05, l / 2, .12, 2.48, -.07, .07), X('vidro', -l / 2 + .05, l / 2 - .05, .12, 2.48, -.02, .02)]);
for (const l of [1, 2]) {
  const leaf = [X('madeira', .02, l - .02, .02, 2.58, -.06, .06), ...[[.25, 1.15], [1.4, 2.35]].flatMap(([y0, y1]) => [X('madeira_escura', .16, l - .16, y0, y1, -.075, .075)]), ...[-1, 1].map(s => P(SPH, 'latao', l - .14, 1.2, s * .1, .05))];
  add(`estrutura/porta_${l}m`, [l, 2.6, .2], N(`porta_${l}m`, [0, 0, 0], [], [N('folha', [-l / 2, 0, 0], leaf)]), { parts: { folha: { move: 'rotate', axis: 'y', value: -90 } } });
}
add('estrutura/pilar', [.7, 4, .7], [X('concreto_escuro', -.35, .35, 0, .3, -.35, .35), X('creme', -.29, .29, .3, 3.75, -.29, .29), X('concreto_escuro', -.35, .35, 3.75, 4, -.35, .35)]);
add('estrutura/escada', [1.2, 3, 5], Array.from({ length: 12 }, (_, i) => X(i % 2 ? 'metal' : 'metal_claro', -.6, .6, 0, (i + 1) * .25, -2.5 + i * 5 / 12, -2.5 + (i + 1) * 5 / 12)));   // sobe para +z
add('estrutura/plataforma_2m', [2, .3, 2], [X('madeira_clara', -1, 1, .06, .3, -1, 1), X('metal_escuro', -1, 1, 0, .06, -1, 1), ...[-.5, 0, .5].map(x => X('madeira_escura', x - .01, x + .01, .3, .304, -1, 1))], { module: 2 });
mod('estrutura/guarda_corpo', [1, 2], 1, .2, l => [X('metal_claro', -l / 2, l / 2, .92, 1, -.04, .04), X('metal_claro', -l / 2, l / 2, .45, .5, -.025, .025), ...[-l / 2 + .04, 0, l / 2 - .04].map(x => X('metal', x - .03, x + .03, 0, .92, -.03, .03))]);
add('estrutura/degrau_2m', [2, .4, 2], [X('concreto', -1, 1, 0, .34, -1, 1), X('cimento', -1, 1, .34, .4, -1, 1)], { module: 2 });
add('estrutura/telhado_2m', [2, .08, 2], [X('laje', -1, 1, 0, .06, -1, 1), X('concreto_escuro', -.96, .96, .06, .08, -.96, .96)], { module: 2 });
mod('estrutura/beiral', [1, 2], .92, .42, l => [X('beiral', -l / 2, l / 2, 0, .84, -.21, .21), X('concreto', -l / 2, l / 2, .84, .92, -.24, .24)]);
add('estrutura/beiral_quina', [.5, .92, .5], [X('concreto_escuro', -.23, .23, 0, .96, -.23, .23)]);

/* ================= prédios: fachada em módulos de 2 m x 3 m ================= */
const FC = { colors: { cor1: ['#b86a50', '#c9a27a', '#8f7a9a', '#7f94a8', '#c2b27a', '#8aa58a', '#a85a52', '#a39c94'] }, module: 2 }, F = (n, s) => add('predios/' + n, [2, 3, .3], s, FC);
const wall = [X('cor1', -1, 1, 0, 3, -.15, .1)], sill = (y, w = .6) => X('cimento', -w - .08, w + .08, y, y + .08, .1, .24), win = (y0, y1, w = .6) => [X('branco', -w - .06, w + .06, y0 - .04, y1 + .06, .1, .14), X('metal_escuro', -w, w, y0, y1, .12, .155), X('branco', -.03, .03, y0, y1, .14, .17)], belt = X('cor1_80', -1, 1, 2.86, 3, .1, .18), base = X('cor1_65', -1, 1, 0, .35, .1, .15);
F('terreo_liso', [...wall, belt, base]); F('terreo_janela', [...wall, belt, base, ...win(1, 2.2), sill(.88)]);
F('terreo_porta', [...wall, belt, X('cimento', -.62, .62, 0, 2.35, .1, .16), X('madeira_escura', -.5, .5, 0, 2.2, .14, .18), P(SPH, 'latao', .36, 1.05, .2, .05)]);
F('terreo_vitrine', [...wall, belt, base, X('metal_claro', -.92, .92, .4, 2.5, .1, .15), X('metal_escuro', -.85, .85, .47, 2.43, .13, .17), X('cor1_70', -.98, .98, 2.5, 2.72, .1, .3)]);
F('andar_liso', [...wall, belt]); F('andar_janela', [...wall, belt, ...win(.9, 2.2), sill(.78)]);
F('andar_sacada', [...wall, belt, ...win(.2, 2.2, .5), X('cimento', -.8, .8, 0, .12, .1, .75), X('metal_escuro', -.8, .8, .85, .92, .68, .74), ...[-.77, -.4, 0, .4, .77].map(x => X('metal_escuro', x - .02, x + .02, .12, .85, .69, .73))]);
add('predios/quina', [.4, 3, .4], [X('cor1_80', -.2, .2, 0, 3, -.2, .2)], { colors: FC.colors });
add('predios/cobertura_2m', [2, .1, 2], [X('laje', -1, 1, 0, .1, -1, 1)], { module: 2 });
add('predios/platibanda', [2, .5, .3], [X('cor1_80', -1, 1, 0, .42, -.15, .15), X('cimento', -1, 1, .42, .5, -.2, .2)], { module: 2, colors: FC.colors });
add('predios/ar_condicionado_a', [1.4, .8, 1], [X('metal_claro', -.7, .7, .1, .8, -.5, .5), cyl('metal_escuro', -.3, .8, 0, .28, .04), cyl('metal_escuro', .35, .8, 0, .24, .04), X('metal_escuro', -.6, .6, 0, .1, -.4, .4)], { sockets: { vapor: { pos: [-.3, .9, 0], fx: 'vapor' } } });
add('predios/ar_condicionado_b', [1, .9, 1], [X('metal', -.5, .5, 0, .7, -.5, .5), cyl('metal_claro', 0, .7, 0, .3, .2)]);
add('predios/caixa_dagua', [1.6, 2.4, 1.6], [...[-1, 1].flatMap(x => [-1, 1].map(z => X('madeira_escura', x * .5 - .05, x * .5 + .05, 0, .9, z * .5 - .05, z * .5 + .05))), cyl('madeira', 0, .9, 0, .7, 1.1), P(CONE, 'metal_escuro', 0, 2.2, 0, .8, .4, .8)]);

/* ================= cobertura e objetos ================= */
const crate = (w, h, d) => { const q = .09, x = w / 2, z = d / 2; return [X('madeira', -x + .03, x - .03, .02, h - .02, -z + .03, z - .03), ...[-1, 1].flatMap(a => [-1, 1].map(b => X('madeira_escura', a > 0 ? x - q : -x, a > 0 ? x : -x + q, 0, h, b > 0 ? z - q : -z, b > 0 ? z : -z + q))), ...[0, h - q].flatMap(y => [...[-1, 1].map(b => X('madeira_clara', -x, x, y, y + q, b > 0 ? z - q : -z, b > 0 ? z : -z + q)), ...[-1, 1].map(a => X('madeira_clara', a > 0 ? x - q : -x, a > 0 ? x : -x + q, y, y + q, -z, z))]), B('madeira_clara', 0, h / 2 - .05, z - .015, w - .1, .1, .03, 0, 0, Math.atan2(h - .2, w) * .8)]; };
add('objetos/caixote', [2.5, 1.6, 2.2], crate(2.5, 1.6, 2.2)); add('objetos/caixote_pequeno', [1.3, 1, 1.3], crate(1.3, 1, 1.3)); add('objetos/caixote_alto', [2.2, 2, 2], crate(2.2, 2, 2));
mod('objetos/barreira', [1, 2], 1, .6, l => [X('cimento', -l / 2 + .02, l / 2 - .02, 0, .3, -.3, .3), X('cimento', -l / 2 + .02, l / 2 - .02, .3, .94, -.17, .17), X('vermelho', -l / 2 + .02, l / 2 - .02, .94, 1, -.18, .18)]);
add('objetos/canteiro', [4, 1, 4], [X('concreto', -2, 2, 0, .9, -2, 2), X('cimento', -2, 2, .9, 1, -2, -1.75), X('cimento', -2, 2, .9, 1, 1.75, 2), X('cimento', -2, -1.75, .9, 1, -1.75, 1.75), X('cimento', 1.75, 2, .9, 1, -1.75, 1.75), X('terra', -1.75, 1.75, .9, .96, -1.75, 1.75)]);
mod('objetos/balcao', [1, 2], 1, .8, l => [X('madeira', -l / 2, l / 2, .08, .92, -.34, .34), X('madeira_escura', -l / 2, l / 2, 0, .08, -.3, .3), X('madeira_clara', -l / 2, l / 2, .92, 1, -.4, .4)]);
const GOODS = ['vermelho', 'amarelo', 'verde', 'azul', 'branco', 'laranja'];
mod('objetos/prateleira', [1, 2], 1.9, .8, l => { const s = [X('metal', -l / 2, l / 2, 0, 1.9, -.03, .03), X('metal_escuro', -l / 2, l / 2, 0, .12, -.4, .4)]; for (const [i, y] of [.12, .7, 1.28].entries()) { if (i) s.push(X('metal_claro', -l / 2, l / 2, y - .04, y, -.38, .38)); for (const q of [-1, 1]) for (let x = -l / 2 + .12, j = 0; x < l / 2 - .08; x += .2, j++) s.push(B(GOODS[(j * 5 + i * 2 + (q > 0)) % 6], x, y, q * .22, .15, .26 + (j * 7 % 3) * .05, .24)); } return s; });
add('objetos/barril', [.68, 1, .68], [cyl('vermelho', 0, 0, 0, .31, 1), ...[.02, .32, .64, .94].map(y => cyl('vermelho_escuro', 0, y, 0, .34, .05)), cyl('metal_escuro', .12, 1, 0, .05, .02)], { sockets: { vazamento: { pos: [0, 1, 0] } } });
add('objetos/bomba_gasolina', [1.1, 1.5, .8], [X('concreto', -.55, .55, 0, .12, -.4, .4), X('vermelho', -.42, .42, .12, 1.3, -.28, .28), X('branco', -.46, .46, 1.3, 1.5, -.32, .32), X('preto', -.3, .3, .85, 1.18, .27, .3), X('preto', .42, .5, .6, 1.05, -.06, .06), X('farol', -.24, .24, .92, 1.1, .3, .31)]);
add('objetos/cacamba', [1.8, 1.3, 1], N('cacamba', [0, 0, 0], [X('verde', -.9, .9, .12, 1.12, -.5, -.44), X('verde', -.9, .9, .12, 1.12, .44, .5), X('verde', -.9, -.84, .12, 1.12, -.44, .44), X('verde', .84, .9, .12, 1.12, -.44, .44), X('preto', -.84, .84, .12, .95, -.44, .44), X('metal', -.95, .95, 1.06, 1.14, .46, .53), ...[-.7, .7].flatMap(x => [-.35, .35].map(z => wheelX('borracha', x, .08, z, .08, .08)))],
  [N('tampa', [0, 1.14, -.48], [X('verde', -.92, .92, 0, .07, 0, 1), X('preto', -.8, .8, .07, .1, .1, .9)])]), { parts: { tampa: { move: 'rotate', axis: 'x', value: -100 } } });
add('objetos/lixeira_fogo', [.7, .9, .7], [cyl('tinta', 0, 0, 0, .33, .88), cyl('preto', 0, .88, 0, .28, .02), ...[.2, .6].map(y => cyl('metal_escuro', 0, y, 0, .35, .05))]);
add('objetos/bau', [1, .7, .7], N('bau', [0, 0, 0], [X('madeira', -.5, .5, 0, .45, -.35, -.29), X('madeira', -.5, .5, 0, .45, .29, .35), X('madeira', -.5, -.44, 0, .45, -.29, .29), X('madeira', .44, .5, 0, .45, -.29, .29), X('madeira_dentro', -.44, .44, 0, .2, -.29, .29), ...[-.3, .3].map(x => X('latao', x - .04, x + .04, 0, .45, .34, .37))],
  [N('tampa', [0, .45, -.35], [X('madeira_clara', -.51, .51, 0, .22, 0, .71), ...[-.3, .3].map(x => X('latao', x - .04, x + .04, -.01, .24, -.01, .73)), X('latao', -.07, .07, -.08, .08, .7, .74)])]), { parts: { tampa: { move: 'rotate', axis: 'x', value: -105 } } });
add('objetos/container', [6, 2.6, 2.4], [X('cor1', -2.96, 2.96, .1, 2.5, -1.15, 1.15), ...Array.from({ length: 14 }, (_, i) => -2.6 + i * .4).map(x => X('cor1_85', x - .09, x + .09, .2, 2.4, -1.19, 1.19)), X('metal_escuro', -3, 3, 0, .12, -1.2, 1.2), X('cor1_70', -3, 3, 2.48, 2.6, -1.2, 1.2), ...[-.55, .55].map(z => X('metal_claro', 2.96, 3, .3, 2.3, z - .03, z + .03))], { colors: { cor1: ['#b8452f', '#2f6fb8', '#3f8f54', '#c8892a', '#6a7078'] } });

/* ================= rua e decoração ================= */
add('rua/poste', [.3, 5.6, .3], [cyl('metal_escuro', 0, 0, 0, .16, .4), cyl('metal', 0, .4, 0, .07, 5), B('metal', .75, 5.3, 0, 1.6, .09, .09), X('metal_escuro', 1.2, 1.75, 5.22, 5.36, -.13, .13), X('luz', 1.25, 1.7, 5.17, 5.22, -.1, .1)],
  { sockets: { luz: { pos: [1.45, 5.1, 0], light: { color: '#ffc27a', range: 14 }, glow: { color: '#ffc070', size: 2.2 }, pool: true } } });   // o braço aponta para +x
mod('rua/cerca', [1, 2], 2.3, .2, l => [X('metal_claro', -l / 2, l / 2, 2.2, 2.26, -.03, .03), X('metal_claro', -l / 2, l / 2, .1, .16, -.03, .03), ...[-l / 2 + .04, l / 2 - .04].map(x => X('metal', x - .035, x + .035, 0, 2.3, -.035, .035)), ...Array.from({ length: l * 6 }, (_, i) => X('metal_claro', -l / 2 + (i + .5) / 6 - .008, -l / 2 + (i + .5) / 6 + .008, .16, 2.2, -.008, .008)), ...[.6, 1.1, 1.6].map(y => X('metal_claro', -l / 2, l / 2, y, y + .02, -.01, .01))]);
add('rua/cavalete', [2.2, 1, .45], [...[-.85, .85].flatMap(x => [B('metal_escuro', x, 0, .12, .07, 1, .06, .2), B('metal_escuro', x, 0, -.12, .07, 1, .06, -.2)]), ...[.35, .7].flatMap(y => Array.from({ length: 5 }, (_, i) => X(i % 2 ? 'branco' : 'laranja', -1.1 + i * .44, -1.1 + (i + 1) * .44, y, y + .2, -.04, .04)))]);
const tree = (h, blobs) => [cyl('tronco', 0, 0, 0, .16, h * .5), ...blobs.map(([x, y, z, r, m = 'folha']) => P(SPH, m, x, y, z, r, r * .85, r))];
add('rua/arvore_a', [.7, 4.5, .7], tree(4.5, [[0, 3.3, 0, 1.25], [.6, 2.7, .3, .8, 'folha_escura'], [-.6, 2.8, -.2, .85, 'folha_escura']])); add('rua/arvore_b', [.7, 4.5, .7], [cyl('tronco', 0, 0, 0, .14, 1.2), P(CONE, 'folha_escura', 0, 1.9, 0, 1.2, 1.9, 1.2), P(CONE, 'folha', 0, 3, 0, .95, 1.6, .95), P(CONE, 'folha', 0, 3.9, 0, .6, 1.2, .6)]); add('rua/arvore_c', [.7, 4.5, .7], tree(4.5, [[0, 3.6, 0, .95], [0, 2.6, 0, 1.1, 'folha_escura']]));
add('rua/cone', [.5, .8, .5], [X('laranja', -.25, .25, 0, .06, -.25, .25), P(CONE, 'laranja', 0, .42, 0, .17, .76, .17), cyl('branco', 0, .34, 0, .112, .12)]);
add('rua/luz_obra', [.5, 1.5, .5], [X('metal_escuro', -.25, .25, 0, .08, -.25, .25), cyl('metal', 0, .08, 0, .03, 1.2), P(SPH, 'sinal_amarelo', 0, 1.4, 0, .12)], { sockets: { luz: { pos: [0, 1.45, 0], glow: { color: '#ffa020', size: 1.2, blink: true } } } });
add('rua/arbusto_a', [1.4, .9, 1.4], [P(SPH, 'folha', 0, .42, 0, .55, .45, .5), P(SPH, 'folha_escura', .35, .3, .1, .35), P(SPH, 'folha_escura', -.35, .32, -.1, .36)]); add('rua/arbusto_b', [1.4, .9, 1.4], [P(SPH, 'folha_escura', 0, .36, 0, .65, .38, .45), P(SPH, 'folha', .1, .55, .05, .35, .3, .35)]);
add('rua/floreira', [1.6, .7, .6], [X('concreto', -.8, .8, 0, .4, -.3, .3), ...[-.5, 0, .5].map((x, i) => P(SPH, i % 2 ? 'folha' : 'folha_escura', x, .48, 0, .28, .22, .24)), P(SPH, 'vermelho', -.2, .68, .08, .05), P(SPH, 'amarelo', .25, .66, -.05, .05)]);
add('rua/bueiro', [1.1, .02, 1.1], [cyl('metal_escuro', 0, 0, 0, .55, .012), ...[-.3, -.1, .1, .3].map(x => B('metal', x, .012, 0, .06, .006, .7))]);
add('rua/papel', [.32, .01, .42], [X('papel', -.16, .16, 0, .004, -.21, .21)]);
add('rua/calcada_2m', [2, .16, 2], [X('piso_claro', -.985, .985, .02, .16, -.985, .985), X('concreto_escuro', -1, 1, 0, .14, -1, 1)], { module: 2 });
add('rua/piso_2m', [2, .03, 2], [X('piso', -.985, .985, 0, .03, -.985, .985), X('concreto_escuro', -1, 1, 0, .02, -1, 1)], { module: 2 });
add('rua/asfalto_4m', [4, .02, 4], [X('asfalto', -2, 2, 0, .015, -2, 2), X('faixa', -.08, .08, .015, .02, -.9, .9)], { module: 4 });
add('rua/toldo_2m', [2, 1, 1.1], [B('cor1', 0, .42, 0, 2, .05, 1.2, .5), ...[-.75, -.25, .25, .75].map(x => B('branco', x, .435, 0, .25, .05, 1.2, .5)), X('cor1_80', -1, 1, 0, .2, .5, .54)], { module: 2, colors: { cor1: ['#c8352a'] } });
add('rua/placa', [4, 1, .14], N('placa', [0, 0, 0], [X('metal_escuro', -2.05, 2.05, -.55, .55, -.09, -.02)], [N('texto', [0, 0, 0], [X('texto', -2, 2, -.5, .5, -.02, .02)])]));
add('rua/banco', [1.8, .7, .7], [X('madeira', -.9, .9, .4, .46, -.1, .3), X('madeira', -.9, .9, .52, .7, -.24, -.18), ...[-.7, .7].map(x => X('metal_escuro', x - .04, x + .04, 0, .7, -.26, .28))]);
add('rua/hidrante', [.5, .85, .5], [cyl('vermelho', 0, 0, 0, .2, .08), cyl('vermelho', 0, .08, 0, .14, .55), P(HSPH, 'vermelho_escuro', 0, .63, 0, .17, .18, .17), wheelX('metal_claro', 0, .42, 0, .07, .44), cyl('metal_claro', 0, .8, 0, .04, .05)]);
add('rua/lixeira_a', [.8, 1, .8], [cyl('verde', 0, 0, 0, .33, .85), cyl('metal_escuro', 0, .85, 0, .37, .1)]); add('rua/lixeira_b', [.8, 1, .8], [X('metal', -.32, .32, 0, .85, -.32, .32), X('metal_escuro', -.36, .36, .85, .95, -.36, .36), X('preto', -.2, .2, .62, .76, .31, .33)]);
const light = [X('preto', -.16, .16, 3, 4, .05, .33), P(SPH, 'lanterna', 0, 3.82, .33, .1, .1, .05), P(SPH, 'sinal_amarelo', 0, 3.5, .33, .1, .1, .05), P(SPH, 'sinal_verde', 0, 3.18, .33, .1, .1, .05)];
add('rua/semaforo_a', [.9, 4.2, .8], [cyl('metal_escuro', 0, 0, 0, .08, 4.1), ...light]); add('rua/semaforo_b', [.9, 4.2, .8], [cyl('metal_escuro', 0, 0, 0, .08, 4.1), ...light, X('metal_claro', -.3, .3, 2.4, 2.75, .08, .11)]);
add('rua/poste_eletrico', [2.6, 5.5, 1], [cyl('madeira_escura', 0, 0, 0, .13, 5.5), X('madeira', -1.3, 1.3, 4.7, 4.85, -.08, .08), ...[-1.1, -.5, .5, 1.1].map(x => cyl('branco', x, 4.85, 0, .05, .15))]);
add('rua/placa_transito', [.6, 2.6, .3], [cyl('metal_claro', 0, 0, 0, .035, 2.5), X('amarelo', -.3, .3, 1.95, 2.55, .03, .06), X('preto', -.05, .05, 2.1, 2.4, .06, .065)]);
add('rua/guarda_sol', [2.4, 2.6, 2.4], [cyl('metal_claro', 0, 0, 0, .04, 2.4), P(CONE, 'vermelho', 0, 2.35, 0, 1.2, .5, 1.2), cyl('concreto', 0, 0, 0, .3, .1)]);

/* ================= móveis que abrem ================= */
const T = .05;
// casca aberta na frente + um nó por painel. panels: { nó: { box: [x0, x1, y0, y1] de -1..1 e 0..1, t: folha | vidro | gaveta, side } }; parts: { id da parte: [nós] }
function cabinet(name, [W, H, Z], K, panels, parts) {
  const s = [], front = Z / 2 - T, top = H * (K.top || 1), head = (K.head || 0) * H, h = top - T * 2 - head, XX = f => f * (W / 2 - T), YY = f => T + f * h, x0 = K.desk === undefined ? -W / 2 : K.desk * (W / 2 - T) - T, cx = (x0 + W / 2) / 2, cw = W / 2 - x0;
  const box = (L, x, y, z, w, hh, d, c) => L.push(P(BOX, c, x, y, z, w, hh, d));
  for (const x of [x0 + T / 2, W / 2 - T / 2]) box(s, x, top / 2, -T / 2, T, top, Z - T, K.c);
  box(s, cx, top / 2, -Z / 2 + T / 2, cw, top, T, K.inner); box(s, cx, T / 2, 0, cw, T, Z - T, K.inner); box(s, 0, top - T / 2, 0, W, T, Z, K.c);
  if (head) box(s, 0, top - T - head / 2, front + T / 2, W - T * 2, head, T, K.trim);
  if (K.desk !== undefined) for (const z of [-1, 1]) box(s, -W / 2 + .06, (top - T) / 2, z * (Z / 2 - .08), .08, top - T, .08, K.trim);
  for (let i = 1; i <= (K.shelves || 0); i++) { const y = T + h * i / (K.shelves + 1); box(s, 0, y, -.03, W - T * 2, .03, Z * .86, K.inner); if (K.goods) for (let x = -W / 2 + .16, j = 0; x < W / 2 - .12; x += .17, j++) if ((j * 7 + i * 3) % 8) { const gh = .16 + (j * 5 % 4) * .03; box(s, x, y + .015 + gh / 2, front - .2, .12, gh, .12, GOODS[(j * 5 + i) % 6]); } }
  s.push(...(K.extra || []));
  const kids = [], moves = {};
  for (const [n, q] of Object.entries(panels)) {
    const [a, b, c, d] = q.box, w = XX(b) - XX(a) - .015, ph = YY(d) - YY(c) - .015, mx = (XX(a) + XX(b)) / 2, my = (YY(c) + YY(d)) / 2, g = [];
    if (q.t === 'gaveta') {
      const dp = Z - T * 3; box(g, 0, 0, T / 2, w, ph, T, K.c); box(g, 0, ph * .12, T + .02, Math.min(.28, w * .4), .035, .04, K.trim); box(g, 0, -ph / 2 + .03, -dp / 2, w - .06, .025, dp, K.inner); box(g, 0, -.04, -dp, w - .06, ph * .75, .025, K.c); for (const k of [-1, 1]) box(g, k * (w / 2 - .04), -.04, -dp / 2, .025, ph * .75, dp, K.c);
      kids.push(N(n, [mx, my, front], g)); moves[n] = { move: 'slide', axis: 'z', value: r2(dp * .72) }; continue;
    }
    const k = q.side || -1, ox = -k * (w / 2 + .0075);
    if (q.t === 'vidro') { box(g, ox, 0, T / 2, w, ph, .02, 'vidro'); for (const e of [-1, 1]) { box(g, ox, e * (ph / 2 - .03), T / 2, w, .06, T, K.trim); box(g, ox + e * (w / 2 - .03), 0, T / 2, .06, ph, T, K.trim); } } else box(g, ox, 0, T / 2, w, ph, T, K.c);
    box(g, ox - k * (w / 2 - .08), 0, T + .02, .035, Math.min(.3, ph * .3), .04, K.trim);
    if (K.vents) for (let i = 0; i < 3; i++) box(g, ox, ph / 2 - .16 - i * .07, T + .005, w * .5, .025, .012, K.inner);
    if (K.wheel) g.push(P(CYL, K.trim, ox, 0, T + .04, .16, .05, .16, PI / 2));
    kids.push(N(n, [k < 0 ? XX(a) : XX(b), my, front], g)); moves[n] = { move: 'rotate', axis: 'y', value: r2(k * 112) };
  }
  const J = {}; for (const [id, ns] of Object.entries(parts || Object.fromEntries(Object.keys(panels).map(n => [n, [n]])))) J[id] = ns.length === 1 && ns[0] === id ? moves[id] : ns.map(n => ({ node: n, ...moves[n] }));
  add('moveis/' + name, [W, H, Z], N(name, [0, 0, 0], s, kids), { parts: J });
}
const dr = (y0, y1, x0 = -1, x1 = 1) => ({ t: 'gaveta', box: [x0, x1, y0, y1] }), lf = (x0, x1, side, t = 'folha') => ({ t, side, box: [x0, x1, 0, 1] }), three = { gaveta_1: dr(.68, 1), gaveta_2: dr(.36, .66), gaveta_3: dr(.04, .34) };
cabinet('cooler', [2.2, 2, 1], { c: 'branco', trim: 'azul', inner: 'interior', shelves: 4, goods: 1, head: .12 }, { porta_e: lf(-1, 0, -1, 'vidro'), porta_d: lf(0, 1, 1, 'vidro') });
cabinet('wardrobe', [1.7, 2.1, .65], { c: 'madeira', trim: 'madeira_escura', inner: 'madeira_dentro', shelves: 2 }, { porta_e: lf(-1, 0, -1), porta_d: lf(0, 1, 1) }, { portas: ['porta_e', 'porta_d'] });
cabinet('medicine', [1.6, 2, .6], { c: 'branco', trim: 'vermelho', inner: 'interior', shelves: 2, goods: 1 }, { porta_e: lf(-1, 0, -1, 'vidro'), porta_d: lf(0, 1, 1, 'vidro') }, { portas: ['porta_e', 'porta_d'] });
cabinet('lockers', [1.8, 2, .6], { c: 'aco', trim: 'aco_escuro', inner: 'metal_escuro', shelves: 1, vents: 1 }, Object.fromEntries([-1, -1 / 3, 1 / 3].map((x, i) => ['porta_' + (i + 1), lf(x, x + 2 / 3, -1)])));
cabinet('dresser', [1.3, 1.1, .65], { c: 'madeira_clara', trim: 'madeira_escura', inner: 'madeira_dentro' }, three); cabinet('filing', [.65, 1.45, .7], { c: 'metal', trim: 'metal_escuro', inner: 'preto' }, three);
cabinet('desk', [2, .9, .9], { c: 'madeira', trim: 'madeira_escura', inner: 'madeira_dentro', desk: .2 }, { gaveta_1: dr(.5, .9, .2, .95), gaveta_2: dr(.06, .46, .2, .95) });
cabinet('safe', [.9, 1, .8], { c: 'metal_escuro', trim: 'latao', inner: 'preto', shelves: 1, wheel: 1 }, { porta: lf(-1, 1, -1) });
cabinet('register', [.7, .55, .6], { c: 'metal_escuro', trim: 'metal_claro', inner: 'preto', top: .34, extra: [B('metal', 0, .19, -.06, .5, .16, .36), B('farol', 0, .34, -.12, .3, .14, .05, -.4), B('branco', 0, .3, .06, .36, .05, .2, .25)] }, { gaveta: dr(0, 1) });
add('moveis/seat', [.7, .9, .7], [X('azul', -.3, .3, .35, .48, -.3, .32), X('azul', -.3, .3, .48, .9, -.33, -.22), X('metal_escuro', -.06, .06, 0, .35, -.1, .1)]);

/* ================= veículos: partes com os mesmos ids de shared/interactables.js ================= */
// +x é o lado "e" e -x o lado "d" dos ids das portas (o mesmo lado que o servidor usa)
function car(name, { paint = 'cor1', roof = paint, hatch = 0, extra = [], colors } = {}) {
  const z1 = hatch ? -hatch : -.95, sideX = .93, kids = [], low = .3, belt = .86;
  const s = [X('preto', -.86, .86, .24, .36, -1.92, 1.92), X(paint, -.98, .98, .3, .84, 1.84, 1.98), X('preto', -.5, .5, .52, .7, 1.97, 1.99), X(paint, -.98, .98, .3, hatch ? .6 : .8, -1.98, -1.86), X('metal_escuro', -1, 1, .26, .4, 1.9, 2), X('metal_escuro', -1, 1, .26, .4, -2, -1.9),
    ...[-1, 1].flatMap(q => [X(paint, q > 0 ? .86 : -1, q > 0 ? 1 : -.86, .58, belt, .76, 1.86), X(paint, q > 0 ? .86 : -1, q > 0 ? 1 : -.86, low, .62, .76, .88), X(paint, q > 0 ? .86 : -1, q > 0 ? 1 : -.86, low, .62, 1.62, 1.86), X(paint, q > 0 ? .86 : -1, q > 0 ? 1 : -.86, .58, belt, -1.88, -.9), X(paint, q > 0 ? .86 : -1, q > 0 ? 1 : -.86, low, .62, -1.88, -1.62),
      P(BOX, roof, q * .84, 1.11, .62, .07, .56, .07, -.45), B(roof, q * .86, belt, -.1, .06, .5, .08)]),
    X('preto', -.86, .86, .36, .84, .7, .76), X('preto', -.86, .86, .36, .84, -.98, -.92), X('metal_escuro', -.5, .5, .36, .68, .95, 1.6), X('tinta', -.3, .3, .68, .74, 1.05, 1.5), X('couro', -.6, -.1, .36, .6, -1.7, -1.25), X('preto', .15, .6, .36, .52, -1.75, -1.3),
    ...[-.42, .42].flatMap(x => [X('estofado', x - .3, x + .3, .36, .62, -.1, .42), X('estofado', x - .3, x + .3, .62, 1.12, -.16, -.04)]), X('estofado', -.75, .75, .36, .62, -.8, -.4), X('estofado', -.75, .75, .62, 1.08, -.9, -.78),
    X(roof, -.86, .86, 1.36, 1.42, z1 + .22, .5), ...extra];
  if (hatch) s.push(...[-1, 1].flatMap(q => [X(roof, q > 0 ? .82 : -.9, q > 0 ? .9 : -.82, belt, 1.38, z1, z1 + .12), ...(hatch > 1.5 ? [X(roof, q > 0 ? .84 : -.88, q > 0 ? .88 : -.84, belt, 1.38, -1.06, -.94)] : [])]), X(roof, -.86, .86, 1.36, 1.42, z1, z1 + .24)); else s.push(...[-1, 1].map(q => P(BOX, roof, q * .84, 1.11, -1.0, .07, .56, .07, .42)));
  kids.push(N('capo', [0, belt, .78], [X(paint, -.87, .87, 0, .05, 0, 1.1), X('metal_escuro', -.25, .25, .05, .06, .2, .7)]));
  if (hatch) kids.push(N('porta_malas', [0, 1.36, z1], [X(paint, -.86, .86, -.78, -.46, -(1.98 + z1), -(1.98 + z1) + .07)], [N('vidro_tras', [0, 0, 0], [P(BOX, 'vidro', 0, -.23, -(1.9 + z1) / 2, 1.6, Math.hypot(.44, 1.9 + z1), .03, Math.atan2(1.9 + z1, .44))])]));
  else { kids.push(N('porta_malas', [0, belt, -1], [X(paint, -.87, .87, 0, .05, -.9, 0), X(paint, -.87, .87, -.06, .05, -.96, -.88)])); kids.push(N('vidro_tras', [0, 0, 0], [P(BOX, 'vidro', 0, 1.11, -1, 1.6, .54, .03, .42)])); }
  kids.push(N('vidro_frente', [0, 0, 0], [P(BOX, 'vidro', 0, 1.11, .62, 1.6, .56, .03, -.45)]));
  if (hatch > 1.5) for (const [n, q] of [['vidro_le', 1], ['vidro_ld', -1]]) kids.push(N(n, [q * .87, 0, 0], [X('vidro', -.012, .012, .9, 1.34, z1 + .12, -1.06)]));
  for (const [lado, q] of [['e', 1], ['d', -1]]) {
    kids.push(N(`farol_${lado}`, [q * .72, .57, 1.985], [X('farol', -.16, .16, -.07, .07, -.015, .015)]), N(`lanterna_${lado}`, [q * .78, .57, -1.985], [X('lanterna', -.14, .14, -.07, .07, -.015, .015)]));   // peças soltas: acendem e quebram
    for (const [pos, zf, L] of [['f', .74, .8], ['t', -.08, .82]]) kids.push(N(`porta_${pos}${lado}`, [q * sideX, 0, zf], [X(paint, q > 0 ? -.05 : -.07, q > 0 ? .07 : .05, low + .03, belt, -L, 0), X('metal_claro', q > 0 ? .07 : -.1, q > 0 ? .1 : -.07, .7, .74, -L + .08, -L + .26), X(roof, q > 0 ? -.09 : .04, q > 0 ? -.04 : .09, belt, 1.35, -L, -L + .05)],
      [N(`vidro_${pos}${lado}`, [0, 0, 0], [X('vidro', q * -.065 - .012, q * -.065 + .012, .88, 1.33, -L + .05, pos === 'f' ? -.2 : -.05)])]));
    for (const [pos, z] of [['f', 1.25], ['t', -1.25]]) kids.push(N(`roda_${pos}${lado}`, [q * .86, .34, z], [wheelX('borracha', 0, 0, 0, .34, .24), wheelX('metal_claro', q * .04, 0, 0, .18, .2)]));
  }
  const parts = { capo: { move: 'rotate', axis: 'x', value: -55 }, porta_malas: { move: 'rotate', axis: 'x', value: hatch ? 75 : 65 } };
  for (const [l, q] of [['e', 1], ['d', -1]]) for (const p of ['f', 't']) parts[`porta_${p}${l}`] = { move: 'rotate', axis: 'y', value: -66 * q };
  add('veiculos/' + name, [2, 1.4, 4], N(name, [0, 0, 0], s, kids), { parts, ...(colors && { colors: { cor1: colors } }), sockets: { motor: { pos: [0, .95, 1.3] }, escapamento: { pos: [.5, .3, -2] } } });
}
const PAINT = ['#b8352a', '#2f6fb8', '#e6e2d8', '#3a3f47', '#3f7f54', '#8a8f96'];
car('car_sedan', { colors: PAINT }); car('car_taxi', { paint: 'amarelo', extra: [X('preto', -.28, .28, 1.42, 1.46, -.2, .04), X('farol', -.24, .24, 1.46, 1.6, -.16, 0)] });
car('car_police', { paint: 'branco', roof: 'preto', extra: [X('preto', -.5, .5, 1.42, 1.47, -.16, .08), X('sirene_azul', -.48, -.06, 1.47, 1.58, -.12, .04), X('lanterna', .06, .48, 1.47, 1.58, -.12, .04)] });
car('car_hatchback', { hatch: 1.45, colors: PAINT }); car('car_stationwagon', { hatch: 1.8, colors: PAINT });
vehicles(add);
mod('veiculos/onibus', [1, 2], 2.8, .3, l => [X('amarelo', -l / 2, l / 2, .25, 1.25, -.15, .15), X('preto', -l / 2, l / 2, 0, .25, -.11, .11), X('preto', -l / 2, l / 2, .95, 1.02, -.16, .16), X('amarelo', -l / 2, l / 2, 2.2, 2.8, -.15, .15), X('vidro', -l / 2, l / 2, 1.25, 2.2, -.03, .03), ...[-l / 2, l / 2].map((x, i) => X('amarelo', i ? x - .08 : x, i ? x : x + .08, 1.25, 2.2, -.14, .14))]);

/* ================= armas: origem no punho, cano para +z ================= */
// a coronha começa em z = -.12 (é onde a mão de trás segura); L é o comprimento total
const gun = (n, L, s, o = {}) => { const e = r2(L - .12); add('armas/' + n, [.12, .25, L], s(e), { sockets: { cano: { pos: [0, o.y ?? .05, e] }, ejecao: { pos: [.03, .06, r2(e * .3)] } } }); };
gun('pistol', .42, e => [X('metal_escuro', -.025, .025, .02, .09, -.08, e), X('preto', -.022, .022, -.12, .03, -.1, -.02), X('preto', -.01, .01, -.03, .02, -.02, .08)]);
gun('smg', .55, e => [X('metal_escuro', -.03, .03, 0, .1, -.12, e - .12), X('preto', -.014, .014, .035, .065, e - .12, e), X('preto', -.02, .02, -.13, 0, -.04, .03), X('metal', -.015, .015, -.2, 0, .09, .14)]);
const long = (m, e, { mag = 1, scope = 0, fat = .02 } = {}) => [X(m, -.025, .025, -.06, .05, -.12, .04), X('metal_escuro', -.032, .032, -.01, .1, .04, e * .55), X(m, -.028, .028, 0, .07, e * .55, e * .78), X('preto', -fat, fat, .05 - fat, .05 + fat, e * .7, e), X('preto', -.018, .018, -.12, 0, .08, .13), ...(mag ? [X('metal', -.016, .016, -.16, 0, e * .34, e * .34 + .07)] : []), ...(scope ? [P(CYL, 'preto', 0, .15, e * .35, .03, .2, .03, PI / 2), X('vidro', -.02, .02, .13, .17, e * .35 + .1, e * .35 + .105)] : [])];
gun('rifle', .8, e => long('oliva', e)); gun('shotgun', .75, e => long('madeira', e, { mag: 0, fat: .026 })); gun('sniper', 1.05, e => long('oliva_escuro', e, { scope: 1, fat: .016 })); gun('ally', .75, e => long('madeira', e)); gun('enemy', .75, e => long('metal', e));
gun('lmg', .95, e => [...long('metal', e, { mag: 0, fat: .026 }), X('oliva', -.09, .02, -.16, 0, .16, .32), ...[-1, 1].map(q => B('preto', q * .05, -.12, e * .85, .015, .16, .015, 0, 0, q * .5))]);
gun('rpg', 1, e => [P(CYL, 'oliva', 0, .06, (e - .12) / 2, .05, e + .12, .05, PI / 2), P(CYL, 'oliva_escuro', 0, .06, e - .05, .07, .1, .07, PI / 2), X('preto', -.018, .018, -.11, .02, .06, .11), X('metal', -.015, .015, .1, .17, .2, .26)], { y: .06 });
// armas brancas: origem na mão, ponta para +z
add('armas/knife', [.06, .09, .4], [X('preto', -.016, .016, -.022, .022, -.1, .05), X('metal', -.03, .03, -.018, .018, .05, .065), X('metal_claro', -.006, .006, -.026, .022, .065, .25), X('metal_claro', -.005, .005, -.008, .022, .25, .3)]);
add('armas/bat', [.1, .1, .95], [P(CYL, 'preto', 0, 0, .03, .022, .24, .022, PI / 2), P(CYL, 'madeira', 0, 0, .29, .03, .28, .03, PI / 2), P(CYL, 'madeira', 0, 0, .6, .046, .36, .046, PI / 2), P(CYL, 'preto', 0, 0, -.1, .032, .03, .032, PI / 2)]);
add('armas/pipe', [.12, .12, .85], [P(CYL, 'metal', 0, 0, .28, .024, .76, .024, PI / 2), P(CYL, 'metal_escuro', 0, 0, .64, .042, .1, .042, PI / 2), P(CYL, 'metal_escuro', 0, 0, -.08, .032, .05, .032, PI / 2)]);
add('armas/granada', [.16, .26, .16], [P(SPH, 'oliva_escuro', 0, .11, 0, .08, .1, .08), cyl('metal', 0, .2, 0, .03, .04), X('metal_claro', .01, .04, .12, .24, -.012, .012)]);
add('armas/foguete', [.13, .13, .55], [P(CYL, 'oliva', 0, 0, -.04, .06, .4, .06, PI / 2), P(CONE, 'vermelho', 0, 0, .22, .065, .14, .065, PI / 2), X('metal', -.11, .11, -.008, .008, -.27, -.17), X('metal', -.008, .008, -.11, .11, -.27, -.17)], { sockets: { chama: { pos: [0, 0, -.3] } } });
add('itens/ammo', [.45, .3, .3], [X('oliva', -.22, .22, 0, .24, -.15, .15), X('oliva_escuro', -.23, .23, .24, .3, -.155, .155), X('amarelo', -.12, .12, .08, .16, .15, .155)]);
add('itens/med', [.42, .28, .32], [X('branco', -.21, .21, 0, .26, -.16, .16), X('vermelho', -.14, .14, .26, .275, -.04, .04), X('vermelho', -.04, .04, .26, .275, -.11, .11), X('metal', -.08, .08, .1, .16, .16, .18)]);
export default A;

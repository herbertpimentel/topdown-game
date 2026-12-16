// Setores da cidade procedural. Cada setor é um molde com comprimento fixo, em coordenadas locais:
// z = 0 é a entrada (lado da câmera) e z = -len é a saída. As laterais (x de ±26 a ±30) são prédios que o gerador
// põe sozinho. Regra de encaixe: as faixas z 0..-3 e -len+3..-len ficam livres de ponta a ponta, então qualquer
// setor encaixa depois de qualquer outro. Cada molde recebe um sorteador R e devolve a lista de prefabs, com
// variações (carros, itens, cobertura e inimigos mudam a cada partida); o gerador ainda pode espelhar em x.
import { bx } from '../prefabs.js';

const PI = Math.PI, H = { rot: 1 };
export const inf = (x, z, n = 1, r = 1.5) => ['infected', x, z, { n, r }];
export const gun = (x, z, ang = 0, o = {}) => ['gunman', x, z, { ang, ...o }];
export const point = (x, z, use, o = {}) => ['ai_point', x, z, { uses: [use], ...o }];
export const item = (k, x, z) => ['item', x, z, { k }];
export const deco = (k, x, z, o = {}) => [k, x, z, o];
export const B = (x0, x1, z0, z1) => ['building', ...bx(x0, x1, z0, z1)];
export const fence = (x0, x1, z0, z1) => ['fence', ...bx(x0, x1, z0, z1)];
const walk = (x0, x1, z0, z1) => deco('sidewalk', (x0 + x1) / 2, (z0 + z1) / 2, { w: Math.abs(x1 - x0), d: Math.abs(z1 - z0) });
const pave = (x0, x1, z0, z1) => deco('pavement', (x0 + x1) / 2, (z0 + z1) / 2, { w: Math.abs(x1 - x0), d: Math.abs(z1 - z0) });
const ANG = { '+z': 0, '+x': PI / 2, '-x': -PI / 2 };
const sign = (t, x, z, f, c = '#8a2a22', w = 6, y = 3.75) => deco('sign', x, z, { w, y, t, c, ang: ANG[f] });
const neon = (t, x, z, f, c = '#ff4a8a', w = 2.4, y = 2) => deco('neon', x, z, { w, y, t, c, ang: ANG[f] });
const awning = (x, z, f, w, c) => deco('awning', x, z, { w, d: 1.1, y: 2.75, c, ang: ANG[f] });
function lamps(x, z0, z1, step, trees = true) {
  const out = []; for (let z = z0, i = 0; z >= z1; z -= step, i++) {
    out.push(['lamp', x, z]); if (trees) out.push(['tree', x + Math.sign(x) * .2, z - step / 2]);
    out.push(deco(i % 2 ? 'trash_can' : 'hydrant', x - Math.sign(x) * .1, z - step * .3));
  }
  return out;
}
const STREET = ['fusca', 'fusca', 'kombi', 'picape', 'picape', 'furgao'];   // o que aparece na rua além dos carros comuns
// utilidades de sorteio para variar o conteúdo
const tools = R => ({
  ch: p => R() < p,                                            // chance
  pk: a => a[R() * a.length | 0],                              // um elemento
  j: (v, k) => v + (R() - .5) * 2 * k,                         // tremida
  loot: () => { const r = R(); return r < .38 ? 'ammo' : r < .64 ? 'med' : r < .8 ? 'grenade' : ['smg', 'rifle', 'shotgun', 'lmg', 'sniper'][R() * 5 | 0]; },
  car: (x, z, o = {}) => R() < .2 ? ['wreck_cold', x, z, o] : R() < .1 ? ['wreck', x, z, o] : [R() < .55 ? STREET[R() * STREET.length | 0] : 'car', x, z, o],
  truck: (x, z, o = {}) => [R() < .5 ? 'caminhao_bau' : 'caminhao_carroceria', x, z, o]   // 7 m: só onde há espaço
});
const NEONS = [['HOTEL', '#ffd04a'], ['BAR', '#ff5ab0'], ['LANCHES', '#ffb04a'], ['PENHORES', '#7cff8a'], ['BILHAR', '#7c8aff'], ['CAFÉ', '#ff9a4a'], ['KARAOKÊ', '#ff4af0'], ['PASTEL', '#ffe04a'], ['SALÃO', '#4ac8ff'], ['LAN HOUSE', '#4aff8a']];

export const SECTORS = {
  /* ---------- início: posto e loja de conveniência ---------- */
  posto: {
    n: 'Posto e loja de conveniência', len: 54, kind: 'start', start: { x: 6, z: -14 },
    place(R) {
      const T = tools(R);
      return [
        fence(-26, 26, -7.2, -6.8), ['tree', -22, -4.5], ['tree', -10, -4], ['tree', 9, -4.5], ['tree', 22, -4], deco('bush', 1, -5.5), deco('bush', -5, -5),
        B(-26, -22, -9, -49), B(20, 26, -7, -44),
        pave(-3, 20, -11, -34), deco('parasol', 15.5, -31.5), deco('parasol', 18, -28), deco('road_sign', 19, -34.5),
        ['pump', 2, -25], ['pump', 6, -25], ['pump', 10, -25], ['pump', 14, -25], ['pillar', -.5, -25], ['pillar', 16.5, -25],
        T.car(15, -16), T.car(-12, -17, H), ['wreck_cold', -8, -28, H], T.car(3, -32, H), T.truck(10, -39.5, H),
        ['lamp', -20.5, -24], ['lamp', 18.5, -39], ['lamp', -1, -14],
        // mato alto dos dois lados e pedras, para testar a furtividade
        deco('tall_grass', -18, -11.5, { w: 7, d: 4.5 }), deco('tall_grass', 17, -10.2, { w: 5, d: 2.4 }), item('rock', 5, -11.5), item('rock', 7.5, -11.8), item('bottle', 6.2, -12.4), item('can', 4.2, -10.8), item('knife', 3.4, -12.6), item('bat', 8.6, -13), item('pipe', 1.6, -13.4),
        // logo na saída: o que carregar (banco, caixote, tambor), o que empurrar (caixote grande) e o que escalar (contêiner)
        ['seat', 4, -17], ['crate_small', 2, -17.2], ['barrel', .2, -17.6], ['crate', 10.5, -14.6], ['container', 9.5, -19.9],
        ['store', -11, -42],
        walk(-19, -3, -32.6, -35), awning(-11, -34.85, '+z', 15.4, '#c8352a'),
        sign('MERCADINHO 24H', -11, -34.7, '+z'), neon('ABERTO', -6.2, -34.75, '+z', '#ff4a8a', 2.4, 1.7), neon('GELO', -15.6, -34.75, '+z', '#4ac8ff', 2.2, 1.7),
        deco('cone', -2, -20), deco('cone', -1.2, -19.4), deco('paper', 8, -18), deco('manhole', 11, -31), deco('trash_can', -2, -35.8),
        item('shotgun', -5.6, -46), item(T.loot(), -15, -43.5), item('med', -15, -40), ['cache', -4, -47.8],
        inf(-13, -43.5, 2, 1), inf(-6, -41, 1, .5), inf(-1, -26, 2, 2), inf(9, -29, 2, 1.5), inf(-20.5, -42, 1, .3),
        // limite: alambrado no meio (passa pela loja), corredor à esquerda (x -22..-19) e à direita (x 18..20)
        fence(-3, 3, -48.8, -49.2), B(3, 18, -44, -50), ['dumpster', -20.6, -38, { rot: 1 }], deco('paper', -20.5, -46)
      ];
    }
  },

  /* ---------- rua do comércio: bloqueada no fim; passa pelos becos dos fundos ---------- */
  comercio: {
    n: 'Rua do comércio', len: 56,
    place(R) {
      const T = tools(R), nn = () => T.pk(NEONS);
      const [n1, n2, n3, n4] = [nn(), nn(), nn(), nn()];
      return [
        walk(-11, -8, -3, -47), walk(8, 11, -3, -47),
        ...lamps(-9.4, -6, -44, 19), ...lamps(9.4, -24, -44, 19, false),
        // armaria a oeste (frente para a rua, fundos no beco)
        ['store', -16, -13, { rot: 3 }], sign('ARMARIA CALIBRE', -8.7, -13, '+x', '#1f3550'), awning(-8.85, -13, '+x', 15.4, '#2a6ac8'),
        neon('ARMAS', -8.75, -17.5, '+x', '#ff5050', 2.2, 1.7), neon('MUNIÇÃO', -8.75, -8.4, '+x', '#4ac8ff', 2.6, 1.7),
        item(T.pk(['rifle', 'smg', 'lmg']), -16, -10), item('ammo', -16, -16), item(T.loot(), -20, -18), gun(-18, -13, PI / 2), inf(-13, -20, 2, .8),
        B(-23, -11, -27, -47.8), neon(n1[0], -10.9, -32, '+x', n1[1], 2.4, 4.5), neon(n2[0], -10.9, -42, '+x', n2[1], 2.2, 2.2),
        B(11, 23, -4, -22), neon(n3[0], 10.9, -10, '-x', n3[1], 2.6, 2.2), neon(n4[0], 10.9, -18, '-x', n4[1], 2.8, 3.8),
        // farmácia a leste
        ['store', 16, -35, { rot: 1 }], sign('FARMÁCIA', 8.8, -35, '-x', '#1c6a3a'), awning(8.9, -35, '-x', 15.4, '#2fa04a'), neon('24H', 8.85, -30.2, '-x', '#4aff8a', 2, 1.7),
        B(9, 23, -43, -47.8),
        item('med', 16, -32), item(T.loot(), 12, -39), ['cache', 21.5, -28.5], inf(15, -37, 2, 1),
        T.car(-6, T.j(-10, 2)), T.car(6, T.j(-20, 3), { rot: 2 }), T.truck(-6, -23), ['wreck_cold', T.j(-1, 2), -29, H], T.car(-6, T.j(-36, 2)), T.car(6, -41, { rot: 2 }),
        deco('manhole', 1, -14), deco('paper', -2, -24, { s: 5 }), deco('cone', 2, -34), deco('cone', 3, -34.8),
        inf(0, -14, 3, 2.5), inf(-3, -27, 2, 2), inf(3, -40, 3, 2), inf(-24.5, -20, 1, .5), inf(24.5, -15, 1, .5),
        // becos dos fundos (x -26..-23 e 23..26) e travessas (z -21..-27)
        ['dumpster', -25.45, -32, { rot: 1 }], deco('trash_can', -25, -23.5), deco('paper', -24.5, -40), ['lamp', -23.4, -36],
        ['dumpster', 25.45, -10, { rot: 1 }], deco('trash_can', 25.2, -20), ['barrel', 25.6, -44], ['barrel', 25.6, -45.2], ['lamp', 23.4, -14],
        // bloqueio da rua: alambrado com carros em chamas de calçada a calçada
        fence(-23, 23, -47.8, -48.2), ['wreck', -6, -46.5, H], ['wreck', 4, -46.2, H], ['roadblock', -1, -45.6], deco('work_light', 8.5, -46), deco('cone', -9, -46),
        sign('RUA INTERDITADA', 0, -47.75, '+z', '#a8321e', 5, 2.9), inf(-15, -51, 2, 1.5), inf(14, -52, 2, 1.5)
      ];
    }
  },

  /* ---------- becos e pátio interno ---------- */
  becos: {
    n: 'Becos e pátio', len: 50,
    place(R) {
      const T = tools(R), [n1, n2] = [T.pk(NEONS), T.pk(NEONS)];
      return [
        B(-23, -4, -4, -22), B(4, 23, -4, -16), B(-23, -6, -28, -44), B(6, 23, -38, -46),
        // beco oeste com escada de incêndio e atirador na sacada
        neon(n1[0], -23.1, -8, '-x', n1[1], 3, 3.4), inf(-24.5, -12, 2, .6),
        // escada de incêndio no pátio com atirador na sacada
        ['fire_escape', 21.9, -30], gun(21.9, -31.2, PI * .9, { y: 3 }),
        ['dumpster', -25.45, -32, { rot: 1 }], deco('manhole', -24.5, -40), ['cache', -25.3, -46], ['lamp', -23.4, -26], inf(-24.5, -24, 2, .8), inf(-24.5, -44, 1, .6),
        // ruela central (x -4..4) até o pátio
        ['dumpster', -2.6, -8, { rot: 1 }], deco('paper', 1, -12, { s: 4 }), inf(0, -9, 2, 1), ['lamp', 2.8, -5],
        // pátio interno
        pave(-4, 23, -16, -38), ['burn_bin', T.j(8, 2), -26], ['tree', 20, -19], ['tree', 0, -34], deco('bench', 12, -18.6, { ang: PI }), deco('bush', 4, -18.5), deco('paper', 15, -30),
        ['crate', T.j(14, 2), -24], ['crate_small', 15.8, -22.4], ['crate_tall', -1, -24], T.car(15, -33, H), fence(10, 10.4, -29, -36), ['wreck_cold', 2, -31],
        item(T.loot(), 18, -34), item('ammo', 4, -20), item(T.loot(), 21, -28), ['cache', 11.5, -17.4],
        inf(7, -27, 3, 2), inf(16, -28, 2, 2), inf(-1, -29, 2, 1), gun(17, -21, -PI * .25), T.ch(.5) ? gun(-2, -37, 0) : inf(-2, -37, 2, 1),
        // travessa entre os blocos (z -22..-28)
        deco('paper', -14, -25), ['dumpster', -19, -23.4], ['lamp', -10, -22.4], inf(-12, -25, 2, 1.5),
        neon(n2[0], -5.9, -36, '+x', n2[1], 2.4, 3.6), sign('OFICINA', 14, -37.95, '+z', '#5a4a2a', 5, 3.4),
        deco('trash_can', 24.6, -30), inf(24.5, -36, 1, .4), inf(0, -44, 2, 2), inf(-15, -46, 2, 1.5)
      ];
    }
  },

  /* ---------- avenida bloqueada: passa por dentro do ônibus ou pela loja ---------- */
  avenida: {
    n: 'Avenida bloqueada', len: 50,
    place(R) {
      const T = tools(R);
      return [
        walk(-26, -22, -2, -48), walk(22, 26, -2, -14), walk(22, 26, -30, -48),
        ...lamps(-23.5, -4, -46, 21), ['lamp', 23.5, -4], ['lamp', 23.5, -42],
        deco('manhole', -5, -8), deco('manhole', 6, -35), deco('paper', 2, -18, { s: 5 }), deco('paper', -8, -32),
        deco('cone', -1, -13.5), deco('cone', -5.2, -16.6), deco('cone', 1.2, -16.2), deco('work_light', -9, -19.4), deco('work_light', 4, -19.4),
        ['roadblock', -10.6, -19], ['roadblock', 5.2, -19.2], deco('traffic_light', -21, -2, { ang: PI }), deco('traffic_light', 21, -47), deco('road_sign', -21.5, -4.5),
        T.car(-8, -6, H), T.car(4, -11), T.car(-11, -14, H), T.car(12, -8, H), T.car(-19, -10), T.car(17, -4, { rot: 2 }),
        ['wreck', -3, -15, { rot: 1, d: 4, w: 2.2 }], ['barrel', 1, -5], ['barrel', 1.7, -5.4],
        inf(-6, -10, 3, 2.5), inf(8, -16, 2, 2), inf(-14, -6, 2, 1), inf(13, -14, 2, 1.5), inf(-20, -18, 2, 1.5),
        item('grenade', 10, -4), item('ammo', -2, -11), item(T.loot(), -21, -16),
        // bloqueio em z=-22: alambrados e carros em chamas; o ônibus tem portas e a loja tem frente e fundos
        fence(-26, -9.2, -21.8, -22.2), fence(3.2, 10, -21.8, -22.2),
        ['wreck', -14, -20.6, H], ['wreck', 6.6, -20.6, H], ['wreck', -20, -23.4, H],
        ['bus', -3, -22],
        ['store', 18, -22], sign('FERRAGENS', 18, -14.7, '+z', '#6a4a1a'), awning(18, -14.85, '+z', 15.4, '#e0a020'), neon('ABERTO', 22.8, -14.75, '+z', '#ff4a8a', 2.2, 1.7),
        item(T.loot(), 21, -24), inf(16, -22, 2, 1.5),
        inf(-3, -22, 1, .3), inf(-5, -29, 3, 2), inf(6, -32, 2, 2), inf(-15, -36, 3, 1.5), inf(14, -40, 2, 2),
        item('med', 0, -27), T.ch(.4) ? item('sniper', -22, -38) : item(T.loot(), -22, -38), T.car(-12, -42, H), T.car(9, -45), T.truck(10, -34, H)
      ];
    }
  },

  /* ---------- pátio de contêineres: cobertura e atiradores ---------- */
  conteineres: {
    n: 'Pátio de contêineres', len: 50,
    place(R) {
      const T = tools(R), out = [
        fence(-26, -3, -3.8, -4.2), fence(3, 17, -3.8, -4.2), fence(21, 26, -3.8, -4.2), deco('work_light', -4, -2.8), deco('road_sign', 3.6, -2.8),
        fence(-26, -21, -45.8, -46.2), fence(-17, -5, -45.8, -46.2), fence(5, 26, -45.8, -46.2), ['roadblock', 0, -44.6],
        deco('work_light', -14, -22), deco('work_light', 14, -30), ['lamp', -24, -16], ['lamp', 23.5, -34], ['lamp', 2, -8]
      ];
      // contêineres em grade com tremida e giro sorteados (sempre deixando corredores de 3 m ou mais)
      for (const [x, z] of [[-18, -10], [-8, -16], [5, -12], [16, -10], [-18, -26], [-5, -28], [8, -26], [19, -24], [-14, -38], [2, -39], [16, -38]]) {
        if (T.ch(.15)) { out.push(['crate', x, z], ['crate_small', x + 1.8, z + .4]); continue; }
        out.push(['container', T.j(x, 1), T.j(z, 1), T.ch(.4) ? H : {}]);
      }
      for (let i = 0; i < 6; i++) out.push([T.pk(['crate', 'crate_small', 'barrel', 'crate_tall']), T.j(0, 20), T.j(-24.5, 16.5)]);
      // um esquadrão faz a ronda entre os contêineres; quem chega ao meio do pátio dispara a emboscada: eles se escondem
      // nos pontos, esperam o contato e atacam com um flanqueando. Sem contato, voltam à ronda
      const sq = { sq: 'patio' };
      out.push(point(0, -20, 'patrulha'), point(-12, -33, 'patrulha'), point(11, -32, 'patrulha'), point(12, -15, 'patrulha'), point(0, -43, 'patrulha'),
        ...[[-13, -21], [12, -19], [-1.5, -23], [4, -34], [-9, -33]].map(([x, z]) => ['ai_point', x, z, { uses: ['emboscada'], tag: 'emboscada', anim: { enter: 'sinal', stay: 'agachado' } }]),
        ['encounter', 0, -11, { w: 50, d: 8, id: 'emboscada', squad: 'patio', trigger: { region: true }, stages: [
          { name: 'posicionar', say: 'posicionar', gesture: 'chamar', roles: [{ n: 'resto', point: 'emboscada' }], until: ['prontos', 'contato'], maxT: 10 },
          { name: 'esperar', roles: [{ n: 'resto', point: 'emboscada' }], until: ['contato'], maxT: 25 },
          { name: 'atacar', say: 'atacar', roles: [{ n: 1, agendas: { Flanquear: 40 } }, { n: 1, agendas: { Suprimir: 30, Engajar: 20 } }, { n: 'resto', agendas: { TomarCobertura: 15 } }], maxT: 10 }] }]);
      out.push(gun(-11, -24, 0, sq), gun(10, -20, 0, sq), gun(-2, -34, 0, sq), gun(16, -44, 0, sq), T.ch(.5) ? gun(-20, -44, 0, sq) : inf(-20, -44, 2, 1),
        T.truck(10, -44, H), inf(0, -7, 2, 2), inf(-22, -18, 2, 1.5), inf(21, -16, 2, 1.5), inf(4, -30, 2, 2),
        item('ammo', -22, -6), item(T.loot(), 8, -32), item('med', -24, -30), item(T.loot(), 24, -26), ['cache', 17.5, -33], ['cache', -12, -44.2]);
      return out;
    }
  },

  /* ---------- praça: espaço aberto, hordas ---------- */
  praca: {
    n: 'Praça', len: 56,
    place(R) {
      const T = tools(R), [n1, n2, n3, n4] = [T.pk(NEONS), T.pk(NEONS), T.pk(NEONS), T.pk(NEONS)];
      return [
        B(-26, -18, -4, -52), B(18, 26, -4, -52), walk(-18, -15, -4, -52), walk(15, 18, -4, -52),
        neon(n1[0], -17.9, -22, '+x', n1[1], 3.4, 5.5), neon(n2[0], -17.9, -40, '+x', n2[1], 2, 2.2), neon(n3[0], 17.9, -18, '-x', n3[1], 3, 5), neon(n4[0], 17.9, -44, '-x', n4[1], 2.6, 2.2),
        pave(-14, 14, -6, -51),
        ['planter', 0, -28], deco('bush', -1, -27, { y: 1 }), deco('bush', 1.1, -29, { y: 1 }), ['tree', 0, -28.6, { h: 5 }],
        ['planter', -8, -18], ['planter', 8, -38], ['planter', 8, -18], ['planter', -8, -38],
        ['tree', -11, -12], ['tree', 11, -12], ['tree', -11, -44], ['tree', 11, -44],
        deco('bench', -11.8, -22, { ang: PI / 2 }), deco('bench', 11.8, -34, { ang: -PI / 2 }), deco('bench', -4, -48.6), deco('bench', 4, -8.4, { ang: PI }),
        deco('trash_can', 10, -24), deco('trash_can', -10, -36), deco('manhole', 3, -10), deco('paper', -3, -32), deco('paper', 6, -46),
        T.car(-6, -8, H), T.car(12, -50, H), ['wreck', T.j(5, 3), -22, H], T.car(-12, -48),
        ['lamp', -14, -10], ['lamp', 14, -10], ['lamp', -14, -46], ['lamp', 14, -46],
        inf(-5, -12, 3, 2), inf(6, -15, 3, 2), inf(-9, -28, 3, 2), inf(10, -30, 3, 2), inf(0, -40, 4, 3), inf(-6, -50, 2, 2), inf(7, -51, 2, 2),
        item('ammo', -16, -14), item('med', 16, -26), item(T.loot(), -4, -44), ['cache', 15.6, -51]
      ];
    }
  },

  /* ---------- fim: delegacia (extração) ---------- */
  delegacia: {
    n: 'Delegacia', len: 70, kind: 'end', exit: { x: 0, z: -36 },
    place(R) {
      return [
        B(-26, -16, -4, -22), B(16, 26, -4, -22), B(-26, -12, -22, -70), B(12, 26, -22, -70), B(-12, 12, -37, -70),
        walk(-16, -13, -4, -22), walk(13, 16, -4, -22),
        ['barrier', ...bx(-6, -3, -20.3, -19.7)], ['barrier', ...bx(3, 6, -20.3, -19.7)], ['barrier', ...bx(-14, -10, -13.3, -12.7)], ['barrier', ...bx(10, 14, -9.3, -8.7)],
        ['police_car', -9, -5, H], ['police_car', 8, -15], deco('cone', -3, -21.6), deco('cone', 3.4, -21.9), deco('traffic_light', -14, -1, { ang: PI }),
        ['lamp', -14, -9], ['lamp', 14, -9], ['lamp', -14, -21], ['lamp', 14, -21],
        // um esquadrão defende a entrada: cada barreira é um posto de vigia
        ...[[-4.5, -21.2], [4.5, -21.2], [-12, -14.5], [12, -10.5]].flatMap(([x, z]) => [gun(x, z, 0, { sq: 'defesa' }), point(x, z, 'guarda', { squad: 'defesa' })]),
        inf(-5, -5, 3, 2), inf(6, -8, 3, 2),
        ['police_station', 0, -25],
        sign('DELEGACIA', 0, -24.75, '+z', '#1d3a6a', 6, 4.3), neon('PLANTÃO', -6.5, -24.85, '+z', '#4aa8ff', 2.6, 2.4), neon('24H', 6.5, -24.85, '+z', '#ff4a4a', 2.6, 2.4),
        inf(-8, -29, 2, 1.5), inf(8, -29, 1, 1), gun(0, -34, 0),
        item('ammo', -9, -27), item('med', 9, -27)
      ];
    }
  }
};
export const MIDDLE = Object.keys(SECTORS).filter(k => !SECTORS[k].kind);

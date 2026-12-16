// Definição das armas (dados). O servidor usa dano, cadência e munição; o cliente usa som, coice e tamanho.
// Perfil de cada arma: dmg (por projétil), rate (s entre tiros), semi (um tiro por clique), sp (dispersão),
// bloom/bloomMax (dispersão que cresce segurando o gatilho), range (alcance), r0..r1 e fall (o dano cai de 100%
// em r0 até 'fall' em r1), stun (atordoa o alvo), pel (projéteis), pierce (atravessa alvos),
// cano ([lado, frente] da ponta do cano, do centro do corpo, com a arma apontada: a mão em HOLD, de characters/weaponPose.js,
// mais o ponto "cano" do modelo; tests/modelos.test.mjs confere).
export const falloff = (wd, d) => !wd.r1 ? 1 : d <= wd.r0 ? 1 : d >= wd.r1 ? wd.fall : 1 - (1 - wd.fall) * (d - wd.r0) / (wd.r1 - wd.r0);
import { G } from './config.js';

export const WD = {
  pistol: { n: 'Pistola', dmg: 34, rate: .14, semi: 1, mag: 12, sp: .025, range: 32, r0: 10, r1: 28, fall: .6, stun: .15, pel: 1, rl: .9, snd: [.55, 2600, 1], cano: [.04, .72], kick: .06, shake: .06, res: Infinity, fx: 1, noise: 12 },
  smg: { n: 'Submetralhadora', dmg: 12, rate: .055, mag: 32, sp: .06, bloom: .012, bloomMax: .16, range: 26, r0: 6, r1: 20, fall: .45, pel: 1, rl: 1.3, snd: [.45, 3200, 1.3], cano: [.09, .65], kick: .035, shake: .04, res: 128, fx: .8, noise: 14 },
  rifle: { n: 'Fuzil', dmg: 28, rate: .1, mag: 30, sp: .018, bloom: .006, bloomMax: .08, range: 48, r0: 22, r1: 45, fall: .75, stun: .1, pel: 1, rl: 1.6, snd: [.7, 2200, .95], cano: [.1, .88], kick: .07, shake: .07, res: 90, fx: 1.1, noise: 20 },
  shotgun: { n: 'Escopeta', dmg: 14, rate: .8, semi: 1, mag: 6, sp: .16, range: 16, r0: 4, r1: 14, fall: .2, stun: .5, pel: 9, rl: 2, snd: [1, 1500, .7], cano: [.1, .83], kick: .3, shake: .28, res: 24, fx: 1.7, knock: .12, force: 6, shell: 1, noise: 22 },
  sniper: { n: 'Rifle de precisão', dmg: 180, rate: 1.1, semi: 1, mag: 5, sp: .002, range: 70, stun: .9, pel: 1, rl: 2.2, snd: [1, 1900, .6], cano: [.1, 1.13], kick: .35, shake: .35, res: 20, fx: 1.9, pierce: 3, tr: 2.6, knock: .5, force: 8, noise: 26 },
  lmg: { n: 'Metralhadora', dmg: 25, rate: .08, mag: 80, sp: .035, bloom: .01, bloomMax: .14, range: 44, r0: 15, r1: 40, fall: .7, stun: .15, pel: 1, rl: 3, snd: [.8, 2000, .85], cano: [.16, 1.04], kick: .06, shake: .08, res: 160, fx: 1.2, slow: .72, tr: 1.5, noise: 22 },
  rpg: { n: 'Lança-foguetes', rate: 1, mag: 1, rl: 1.8, snd: [.9, 900, .5], cano: [.23, .95], th: 2.2, kick: .4, shake: .35, res: 6, fx: 2, rocket: 1, noise: 20 },
  // armas dos NPCs (não aparecem no inventário)
  enemy: { dmg: 8, range: 40, sp: .14, pel: 1, snd: [.5, 2200, 1], fx: .8, cano: [.1, .83] },
  ally: { dmg: 18, range: 40, sp: .07, pel: 1, snd: [.45, 2400, 1], fx: .8, noise: 16, cano: [.1, .83] }
};
export const ORDER = ['pistol', 'smg', 'rifle', 'shotgun', 'sniper', 'lmg', 'rpg'];   // ordem no inventário
// ponta do cano no mundo para quem está em (x, z) apontando para a
export const muzzleAt = (x, z, a, wd) => { const s = Math.sin(a), c = Math.cos(a), [l, f] = wd.cano || WD.enemy.cano; return [x + l * c + f * s, z - l * s + f * c]; };
export const WIDS = [...ORDER, 'enemy', 'ally'];                                         // índice enviado pela rede

// Como os inimigos usam cada arma. É a mesma arma do jogador (som, clarão, alcance, queda de dano), com dano e pontaria
// de NPC: burst (tiros por rajada), gap (s entre tiros), rest (pausa entre rajadas), want (distância que procura manter),
// sight (até onde enxerga o alvo), rush (avança em vez de se abrigar).
const NPC = {
  enemy:   { mag: 24, rl: 2.2, burst: [2, 5], gap: .14, rest: [.8, 1.6], want: [6, 10] },
  pistol:  { dmg: 10, sp: .1, rl: 1.6, burst: [1, 3], gap: .3, rest: [.7, 1.3], want: [6, 10] },
  smg:     { dmg: 5, sp: .17, rl: 2, burst: [5, 10], gap: .07, rest: [.8, 1.5], want: [4, 8] },
  rifle:   { dmg: 8, sp: .12, rl: 2.2, burst: [3, 5], gap: .11, rest: [.9, 1.6], want: [7, 12] },
  shotgun: { dmg: 5, pel: 7, sp: .17, knock: .05, rl: 2.6, burst: [1, 1], gap: .9, rest: [1.2, 1.9], want: [2.5, 5], rush: .7 },
  sniper:  { dmg: 42, sp: .035, knock: .2, pierce: 1, rl: 2.8, burst: [1, 1], gap: 1.1, rest: [2.4, 3.4], want: [13, 19], sight: 30 },
  lmg:     { dmg: 7, sp: .16, mag: 60, rl: 3.4, burst: [10, 18], gap: .085, rest: [1.3, 2.2], want: [8, 13] }
};
const npcDefs = Object.fromEntries(Object.entries(NPC).map(([k, o]) => [k, { ...WD[k], bloom: 0, ...o }]));
export const npcWeapon = id => npcDefs[id] || npcDefs.enemy;
// o que cada grupo carrega: [peso, arma]. Arma pesada só aparece a partir do terceiro setor.
export const ARMORY = {
  police:  [[35, 'pistol'], [27, 'shotgun'], [20, 'smg'], [18, 'rifle']],
  militia: [[32, 'rifle'], [26, 'smg'], [16, 'pistol'], [14, 'lmg', 1], [12, 'sniper', 1]],
  rebel:   [[30, 'rifle'], [24, 'smg'], [22, 'shotgun'], [16, 'pistol'], [8, 'sniper', 1]]
};
export function rollWeapon(group, sector = 9, r = Math.random()) {
  const L = ARMORY[group].filter(([, , heavy]) => !heavy || sector >= 2); let t = r * L.reduce((a, [w]) => a + w, 0);
  for (const [w, id] of L) if ((t -= w) < 0) return id; return L[0][1];
}

// velocidade inicial para a granada cair em (tx, tz)
export function grenadeVel(sx, sz, tx, tz) { const sy = 1.4, d = Math.hypot(tx - sx, tz - sz), T = .35 + d * .05; return { sy, vx: (tx - sx) / T, vz: (tz - sz) / T, vy: (.13 - sy + .5 * G * T * T) / T, T }; }

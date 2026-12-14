// Definição das armas (dados). O servidor usa dano, cadência e munição; o cliente usa som, coice e tamanho.
// Perfil de cada arma: dmg (por projétil), rate (s entre tiros), semi (um tiro por clique), sp (dispersão),
// bloom/bloomMax (dispersão que cresce segurando o gatilho), range (alcance), r0..r1 e fall (o dano cai de 100%
// em r0 até 'fall' em r1), stun (atordoa o alvo), pel (projéteis), pierce (atravessa alvos).
export const falloff = (wd, d) => !wd.r1 ? 1 : d <= wd.r0 ? 1 : d >= wd.r1 ? wd.fall : 1 - (1 - wd.fall) * (d - wd.r0) / (wd.r1 - wd.r0);
import { G } from './config.js';

export const WD = {
  pistol: { n: 'Pistola', dmg: 34, rate: .14, semi: 1, mag: 12, sp: .025, range: 32, r0: 10, r1: 28, fall: .6, stun: .15, pel: 1, rl: .9, snd: [.55, 2600, 1], len: .35, kick: .06, shake: .06, res: Infinity, fx: 1, noise: 12 },
  smg: { n: 'Submetralhadora', dmg: 12, rate: .055, mag: 32, sp: .06, bloom: .012, bloomMax: .16, range: 26, r0: 6, r1: 20, fall: .45, pel: 1, rl: 1.3, snd: [.45, 3200, 1.3], len: .5, kick: .035, shake: .04, res: 128, fx: .8, noise: 14 },
  rifle: { n: 'Fuzil', dmg: 28, rate: .1, mag: 30, sp: .018, bloom: .006, bloomMax: .08, range: 48, r0: 22, r1: 45, fall: .75, stun: .1, pel: 1, rl: 1.6, snd: [.7, 2200, .95], len: .85, kick: .07, shake: .07, res: 90, fx: 1.1, noise: 20 },
  shotgun: { n: 'Escopeta', dmg: 14, rate: .8, semi: 1, mag: 6, sp: .16, range: 16, r0: 4, r1: 14, fall: .2, stun: .5, pel: 9, rl: 2, snd: [1, 1500, .7], len: .7, kick: .3, shake: .28, res: 24, fx: 1.7, knock: .12, force: 6, shell: 1, noise: 22 },
  sniper: { n: 'Rifle de precisão', dmg: 180, rate: 1.1, semi: 1, mag: 5, sp: .002, range: 70, stun: .9, pel: 1, rl: 2.2, snd: [1, 1900, .6], len: 1.15, kick: .35, shake: .35, res: 20, fx: 1.9, pierce: 3, tr: 2.6, knock: .5, force: 8, noise: 26 },
  lmg: { n: 'Metralhadora', dmg: 25, rate: .08, mag: 80, sp: .035, bloom: .01, bloomMax: .14, range: 44, r0: 15, r1: 40, fall: .7, stun: .15, pel: 1, rl: 3, snd: [.8, 2000, .85], len: 1, kick: .06, shake: .08, res: 160, fx: 1.2, slow: .72, tr: 1.5, noise: 22 },
  rpg: { n: 'Lança-foguetes', rate: 1, mag: 1, rl: 1.8, snd: [.9, 900, .5], len: .95, th: 2.2, kick: .4, shake: .35, res: 6, fx: 2, rocket: 1, noise: 20 },
  // armas dos NPCs (não aparecem no inventário)
  enemy: { dmg: 8, range: 40, sp: .14, pel: 1, snd: [.5, 2200, 1], fx: .8, len: .75 },
  ally: { dmg: 18, range: 40, sp: .07, pel: 1, snd: [.45, 2400, 1], fx: .8, noise: 16, len: .75 }
};
export const ORDER = ['pistol', 'smg', 'rifle', 'shotgun', 'sniper', 'lmg', 'rpg'];   // ordem no inventário
export const WIDS = [...ORDER, 'enemy', 'ally'];                                         // índice enviado pela rede

// velocidade inicial para a granada cair em (tx, tz)
export function grenadeVel(sx, sz, tx, tz) { const sy = 1.4, d = Math.hypot(tx - sx, tz - sz), T = .35 + d * .05; return { sy, vx: (tx - sx) / T, vz: (tz - sz) / T, vy: (.13 - sy + .5 * G * T * T) / T, T }; }

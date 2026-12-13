// Definição das armas (dados). O servidor usa dano, cadência e munição; o cliente usa som, coice e tamanho.
import { G } from './config.js';

export const WD = {
  pistol: { n: 'Pistola', dmg: 30, rate: .18, mag: 12, sp: .03, pel: 1, rl: .9, snd: [.55, 2600, 1], len: .35, kick: .06, shake: .06, res: Infinity, fx: 1, noise: 12 },
  smg: { n: 'Submetralhadora', dmg: 15, rate: .055, mag: 32, sp: .09, pel: 1, rl: 1.3, snd: [.45, 3200, 1.3], len: .5, kick: .035, shake: .04, res: 128, fx: .8, noise: 14 },
  rifle: { n: 'Fuzil', dmg: 27, rate: .1, mag: 30, sp: .045, pel: 1, rl: 1.6, snd: [.7, 2200, .95], len: .85, kick: .07, shake: .07, res: 90, fx: 1.1, noise: 20 },
  shotgun: { n: 'Escopeta', dmg: 15, rate: .7, mag: 6, sp: .17, pel: 9, rl: 2, snd: [1, 1500, .7], len: .7, kick: .3, shake: .28, res: 24, fx: 1.7, knock: .12, force: 6, shell: 1, noise: 22 },
  sniper: { n: 'Rifle de precisão', dmg: 150, rate: 1, mag: 5, sp: .004, pel: 1, rl: 2.2, snd: [1, 1900, .6], len: 1.15, kick: .35, shake: .35, res: 20, fx: 1.9, pierce: 3, tr: 2.6, knock: .5, force: 8, noise: 26 },
  lmg: { n: 'Metralhadora', dmg: 22, rate: .075, mag: 80, sp: .085, pel: 1, rl: 3, snd: [.8, 2000, .85], len: 1, kick: .06, shake: .08, res: 160, fx: 1.2, slow: .72, tr: 1.5, noise: 22 },
  rpg: { n: 'Lança-foguetes', rate: 1, mag: 1, rl: 1.8, snd: [.9, 900, .5], len: .95, th: 2.2, kick: .4, shake: .35, res: 6, fx: 2, rocket: 1, noise: 20 },
  // armas dos NPCs (não aparecem no inventário)
  enemy: { dmg: 6, sp: .14, pel: 1, snd: [.5, 2200, 1], fx: .8, len: .75 },
  ally: { dmg: 16, sp: .07, pel: 1, snd: [.45, 2400, 1], fx: .8, noise: 16, len: .75 }
};
export const ORDER = ['pistol', 'smg', 'rifle', 'shotgun', 'sniper', 'lmg', 'rpg'];   // ordem no inventário
export const WIDS = [...ORDER, 'enemy', 'ally'];                                         // índice enviado pela rede

// velocidade inicial para a granada cair em (tx, tz)
export function grenadeVel(sx, sz, tx, tz) { const sy = 1.4, d = Math.hypot(tx - sx, tz - sz), T = .35 + d * .05; return { sy, vx: (tx - sx) / T, vz: (tz - sz) / T, vy: (.13 - sy + .5 * G * T * T) / T, T }; }

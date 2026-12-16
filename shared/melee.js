// Corpo a corpo: socos em sequência, chute, faca e objetos contundentes. Dados usados pelo servidor (dano) e pelo cliente (gesto).
//   dmg, cd   dano e intervalo de cada golpe da sequência (o terceiro é o forte)
//   reach     alcance (m); arc: meio ângulo (rad); stun: s atordoado em cada golpe; push: empurrão
//   down      força com que o golpe forte derruba (0 não derruba); prop: dano em objetos; noise: raio do barulho do acerto
//   take      duração do abate pelas costas (s)
import { throwable } from './stealth.js';

export const MELEE = {
  fist: { n: 'Punhos', dmg: [30, 30, 50], cd: [.36, .36, .6], reach: 1.8, arc: 1.1, stun: [.45, .45, 1], push: .35, down: 0, prop: 20, noise: 6, take: 1 },
  knife: { n: 'Faca', dmg: [48, 48, 75], cd: [.34, .34, .56], reach: 1.95, arc: .95, stun: [.3, .3, .7], push: .15, down: 0, prop: 14, noise: 3, take: .75 },
  bat: { n: 'Taco', dmg: [55, 55, 80], cd: [.6, .6, .85], reach: 2.25, arc: 1.35, stun: [.8, .8, 1.2], push: .8, down: 4, prop: 34, noise: 7, take: .65 },
  pipe: { n: 'Cano de ferro', dmg: [66, 66, 95], cd: [.72, .72, .95], reach: 2.1, arc: 1.2, stun: [1, 1, 1.4], push: .9, down: 5, prop: 60, noise: 9, take: .65 }
};
export const KICK = { dmg: 20, cd: .8, reach: 1.9, arc: 1.1, stun: 1.3, push: 1.4, prop: 30 };
export const MIDS = ['fist', 'knife', 'bat', 'pipe'];   // índice enviado pela rede
export const COMBO = .9;                                // s para emendar o próximo golpe
export const GRAB = { reach: 2.1, gap: .52 };           // abate: de onde dá para agarrar e a que distância das costas o atacante fica
// pegar do chão: alcance, quanto o gesto dura, quando a mão chega e o que mais sai junto (m)
export const PICK = { reach: 1.5, T: .58, at: .28, near: .7 };

// o item serve para quem está assim? s: { hp, leg, rocks, bottles, cans, mel }
export const canTake = (kind, s) => kind === 'med' ? s.hp < 100 || s.leg > 0 : throwable(kind) ? (s[throwable(kind).bag] || 0) < throwable(kind).max : MELEE[kind] ? s.mel !== kind : true;
// a porta ou gaveta mais perto que o item tem a vez (senão trocar de faca ao lado da porta a deixaria presa)
export const partFirst = (c, part, k) => !!part && Math.hypot(part.x - c.x, part.z - c.z) < Math.hypot(k.x - c.x, k.z - c.z);
// item do chão ao alcance: o mais perto. list: { kind, x, y, z }; ok: filtro a mais (parede no meio, item ainda caindo)
export function findPickup(c, list, s, ok = () => true) {
  let best = null, bd = PICK.reach; for (const k of list) { const d = Math.hypot(k.x - c.x, k.z - c.z); if (d < bd && Math.abs((k.y || 0) - (c.y || 0)) < 1.2 && canTake(k.kind, s) && ok(k)) { bd = d; best = k; } } return best;
}

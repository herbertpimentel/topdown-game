// Ferimentos: onde a bala acertou e o que isso faz com o corpo. Usado pelo servidor (dano) e pelo cliente (mira e efeitos).
//
//   altura do acerto -> região (cabeça, peito, barriga, perna)
//   região           -> multiplicador de dano, colete, mancar
//   vida zerada      -> cai ferido (ainda atira ou rasteja) ou morre de vez
//
// Alturas em metros a partir dos pés do personagem EM PÉ. A altura da mira também viaja pela rede nessa medida:
// quem está agachado encolhe (CROUCH_K) e o servidor converte, então "peito" é sempre peito.

export const BODY_ZONES = ['legs', 'belly', 'chest', 'head'];
export const ZONE_ID = { legs: 0, belly: 1, chest: 2, head: 3 };
export const ZONE_TOP = { legs: .84, belly: 1.0, chest: 1.36 };   // acima de 1.36 é cabeça
export const ZONE_MUL = { legs: .7, belly: 1.05, chest: 1, head: 2.4 };
export const CROUCH_K = .72;
// altura mirada em cada região; a mira padrão (controle, toque ou cursor fora de um corpo) é o peito
export const AIM = { legs: .45, belly: .92, chest: 1.15, head: 1.6 };
export const AIM_DEFAULT = AIM.chest;
// altura do cano: em pé ou agachado atira por cima do abrigo; caído, rente ao chão
// low: corpo no chão, ferido (down) ou rastejando de propósito (prone, ver movement.js)
export const low = c => !!(c.down || c.prone);
export const muzzleY = c => low(c) ? .45 : 1.2;

// região atingida por uma bala que chega na altura h (relativa aos pés)
export function hitZone(h, crouch) {
  const k = crouch ? CROUCH_K : 1;
  if (h < ZONE_TOP.legs * k) return 'legs';
  if (h < ZONE_TOP.belly * k) return 'belly';
  if (h < ZONE_TOP.chest * k) return 'chest';
  return 'head';
}
// altura do corpo inteiro (a bala passa por cima de quem está agachado ou caído)
export const bodyTop = c => low(c) ? .55 : c.crouch ? 1.86 * CROUCH_K : 1.86;
// corpo caído ocupa quase 2 m no chão: três círculos ao longo dele [x, z, raio, região].
// Quem caiu de costas tem os pés para a mira; o civil e quem rasteja de propósito ficam de bruços, com a cabeça para a frente (prone).
const LYING = [[.52, .3, 'legs'], [-.08, .34, 'chest'], [-.62, .24, 'head']];
export function lyingParts(x, z, ang, prone) {
  const s = Math.sin(ang) * (prone ? -1 : 1), c = Math.cos(ang) * (prone ? -1 : 1);
  return LYING.map(([d, r, zone]) => [x + s * d, z + c * d, r, zone]);
}

// colete: só cobre o peito. Absorve quase tudo até gastar; o tiro vira faísca e um tranco.
export const VEST = { hp: 160, absorb: .9, zones: ['chest'] };

// capacete: segura um tiro e sai voando; o próximo na cabeça mata. Arma que perfura (pierce) tira o capacete e ainda fere.
export const HELMET = { mul: .3, max: 12, stun: .8, pierceMul: .7 };

// perna: cada tiro piora o mancar (0..1); melhora devagar sozinho e na hora com kit médico
export const LIMP = { perHit: .45, heal: .015, slow: .45, noSprint: .5 };

// queda, em metros do último chão até o pouso. Até hurt só amortece; daí em diante machuca e deixa mancando; de die para cima, mata
export const FALL = { hurt: 2.8, die: 6.5, dmg: [14, 80], limp: [.6, 1] };
export function fallHarm(h) { const k = Math.min(1, (h - FALL.hurt) / (FALL.die - FALL.hurt)), at = ([a, b]) => a + (b - a) * k; return h < FALL.hurt ? null : h >= FALL.die ? { die: true } : { dmg: Math.round(at(FALL.dmg)), leg: at(FALL.limp) }; }

// cair ferido em vez de morrer: chance por tipo, vida que sobra no chão e quanto sangra por segundo
export const DOWN = {
  gunman: { chance: .6, hp: 26, bleed: 1.1 },
  civ:    { chance: 1, hp: 40, bleed: .8 },
  ally:   { chance: .8, hp: 30, bleed: 1 },
  player: { chance: 1, hp: 45, bleed: 1.8 },
  speed:  { gunman: .55, civ: .9, ally: .6, player: .26 },
  maxOverkill: 45,   // dano que passou muito do que faltava: morre na hora
  maxForce: 9        // explosão ou escopeta colada: não dá para segurar
};
export const REVIVE_HP = 35;

// desmembramento: cada membro acumula o dano das balas que leva; passou do limite, é arrancado. Arma fraca quase nunca
// consegue, rajada longa, escopeta de perto, rifle de precisão e explosão conseguem. Só inimigos perdem membro vivos;
// jogador, aliado e civil, só ao morrer. Quem arranca e quem pode perder o quê: habilidades de desmembramento, por classe.
//   perna: infectado continua rastejando, soldado cai de vez · braço: soldado larga a arma e foge sangrando
//   cabeça: só com o tiro que mata
export const LIMBS = ['head', 'armL', 'armR', 'legL', 'legR'];   // bit em c.gone = 1 << índice
export const LEG_BITS = 8 | 16, ARM_BITS = 2 | 4;
export const SEVER = { hp: { head: 60, arm: 60, leg: 78 }, dead: .6, armAt: .24, armMul: .65, bleed: 3 };
// habilidade que diz se o personagem pode perder o membro i
export const limbAbility = i => i === 0 ? 'perder_cabeca' : i < 3 ? 'perder_braco' : 'perder_perna';
// lado atingido: posição do acerto de través no corpo (negativo = esquerda do avatar, índice 0)
export const sideX = (c, x, z) => (x - c.x) * Math.cos(c.ang) - (z - c.z) * Math.sin(c.ang);
// membro que a bala pegou, ou -1 (tronco)
export function limbAt(zone, lx) {
  if (zone === 'head') return 0;
  if (zone === 'legs') return lx < 0 ? 3 : 4;
  return Math.abs(lx) > SEVER.armAt ? (lx < 0 ? 1 : 2) : -1;
}
export const limbHp = i => i === 0 ? SEVER.hp.head : i < 3 ? SEVER.hp.arm : SEVER.hp.leg;

// escopeta (ou arma de vários projéteis) de perto arremessa o corpo
export function closeBlast(wd, dist) {
  if (!wd || (wd.pel || 1) < 2) return 1;
  return 1 + Math.max(0, 1 - dist / 4.5) * 2.4;
}
// ...e derruba até quem sobrevive (o colete segura o chumbo, não o empurrão): chumbos mínimos, distância, tempo no chão
export const KNOCK = { pellets: 4, dist: 3.4, t: [2.6, 3.8] };

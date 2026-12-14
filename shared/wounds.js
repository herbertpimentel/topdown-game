// Ferimentos: onde a bala acertou e o que isso faz com o corpo. Usado pelo servidor (dano) e pelo cliente (mira e efeitos).
//
//   altura do acerto -> região (cabeça, peito, barriga, perna)
//   região           -> multiplicador de dano, colete, mancar
//   vida zerada      -> cai ferido (ainda atira ou rasteja) ou morre de vez
//
// Alturas em metros a partir dos pés do personagem em pé. Agachado, o corpo encolhe (CROUCH_K).

export const BODY_ZONES = ['legs', 'belly', 'chest', 'head'];
export const ZONE_ID = { legs: 0, belly: 1, chest: 2, head: 3 };
export const ZONE_TOP = { legs: .84, belly: 1.0, chest: 1.36 };   // acima de 1.36 é cabeça
export const ZONE_MUL = { legs: .7, belly: 1.05, chest: 1, head: 2.4 };
export const CROUCH_K = .72;
export const AIM_DEFAULT = 1.15;   // mira padrão (peito) para controle e toque

// região atingida por uma bala que chega na altura h (relativa aos pés)
export function hitZone(h, crouch) {
  const k = crouch ? CROUCH_K : 1;
  if (h < ZONE_TOP.legs * k) return 'legs';
  if (h < ZONE_TOP.belly * k) return 'belly';
  if (h < ZONE_TOP.chest * k) return 'chest';
  return 'head';
}
// altura do corpo inteiro (a bala passa por cima de quem está agachado ou caído)
export const bodyTop = c => c.down ? .55 : c.crouch ? 1.86 * CROUCH_K : 1.86;

// colete: só cobre o peito. Absorve quase tudo até gastar; o tiro vira faísca e um tranco.
export const VEST = { hp: 160, absorb: .9, zones: ['chest'] };

// perna: cada tiro piora o mancar (0..1); melhora devagar sozinho e na hora com kit médico
export const LIMP = { perHit: .45, heal: .015, slow: .45, noSprint: .5 };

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

// escopeta (ou arma de vários projéteis) de perto arremessa o corpo
export function closeBlast(wd, dist) {
  if (!wd || (wd.pel || 1) < 2) return 1;
  return 1 + Math.max(0, 1 - dist / 4.5) * 2.4;
}

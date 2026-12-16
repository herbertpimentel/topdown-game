// Materiais: cada um reage diferente a cada tipo de dano (bala, explosão, golpe, fogo e, no carro, a própria batida: ram).
// solid = indestrutível (bordas do mapa, prédios, piso de mezanino).
export const MATS = {
  wood: { bullet: 1, blast: 1.3, melee: 1.2, fire: 1 },
  concrete: { bullet: .16, blast: 1, melee: .06, fire: 0 },
  brick: { bullet: .28, blast: 1.15, melee: .1, fire: 0 },
  metal: { bullet: .45, blast: .9, melee: .25, fire: .6, ram: 1 },
  sheet: { bullet: .9, blast: 1.2, melee: .6, fire: .6 },   // chapa fina: tambor, lixeira, banco
  glass: { bullet: 5, blast: 5, melee: 4, fire: 1 },
  chain: { bullet: 0, blast: .8, melee: .35, fire: 0 },     // alambrado: bala atravessa
  solid: {}
};
export const DAMAGE = { BULLET: 'bullet', BLAST: 'blast', MELEE: 'melee', FIRE: 'fire' };
export const dmgMul = (o, kind = 'bullet') => (MATS[o.m] || MATS.solid)[kind] ?? 0;

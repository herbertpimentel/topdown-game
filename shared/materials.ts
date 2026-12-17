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
// Descrições para o editor: estes materiais afetam dano, não a aparência do modelo.
export const MATERIAL_INFO = {
  wood: { name: 'Madeira', description: 'Recebe dano normal de tiros e fogo, e um pouco mais de explosões e golpes.' },
  concrete: { name: 'Concreto', description: 'Resiste bastante a tiros e golpes, recebe dano de explosões e não sofre dano de fogo.' },
  brick: { name: 'Tijolo', description: 'Resiste a tiros e golpes; explosões causam mais dano, e fogo não causa dano.' },
  metal: { name: 'Metal', description: 'Reduz dano de tiros, golpes e fogo; também resiste um pouco a explosões.' },
  sheet: { name: 'Chapa', description: 'Chapa fina: recebe quase todo o dano de tiros e explosões e reduz parte do dano de golpes e fogo.' },
  glass: { name: 'Vidro', description: 'Recebe muito mais dano de tiros, explosões e golpes; recebe dano normal de fogo.' },
  chain: { name: 'Alambrado', description: 'Não recebe dano de tiros ou fogo; reduz parte do dano de explosões e golpes.' },
  solid: { name: 'Indestrutível', description: 'Não recebe dano dos tipos comuns. Usado em estruturas que não podem ser destruídas.' }
};
export const DAMAGE = { BULLET: 'bullet', BLAST: 'blast', MELEE: 'melee', FIRE: 'fire' };
export const dmgMul = (o, kind = 'bullet') => (MATS[o.m] || MATS.solid)[kind] ?? 0;

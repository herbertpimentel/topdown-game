import level from './level.js';

export default {
  id: 'capitulo2', n: "O rastro da água", level,
  ending: "Tião lê o bilhete: Bia estava viva e seguia para a estação.",
  npcs: {
    guia: { n: "Tião", voice: 'soldado', look: { skin: 3, hair: 'buzz', top: 'tee', pants: 'jeans' } },
    contato: { n: "Marta", voice: 'policia', look: { skin: 2, hair: 'bun', top: 'tee', pants: 'jeans' } }
  },
  items: { bilhete: { n: "Bilhete de Bia", d: "Pai, a água da praça está contaminada. Vou procurar a estação de bombeamento. Não me siga pela avenida.", m: 'bilhete' } },
  docs: {}, props: { mesa_banca: { gaveta_1: { do: [['give', 'bilhete']] } } }, puzzles: {},
  start: [['quest', 'caminho']],
  quests: { caminho: { n: "O rastro da água", stages: [
    { id: 'orientacao', t: "Fale com Tião", at: 'npc:guia', until: 'orientado' },
    { id: 'buscar', t: 'Procure o bilhete na gaveta da banca', at: 'prop:mesa_banca', until: 'had:bilhete' },
    { id: 'conversar', t: "Fale com Marta", at: 'npc:contato', until: 'concluido' }
  ], do: [['end']] } },
  talks: {
    guia: { start: [{ go: 'inicio' }], nodes: { inicio: { t: ['A Lúcia conseguiu cuidar do Davi. Obrigado por tudo.', 'Bia foi buscar água na praça e não voltou. A Marta costumava trabalhar na banca. Veja se ela sabe de alguma coisa.'], do: [['flag', 'orientado']] } } },
    contato: { start: [{ when: 'item:bilhete', go: 'entrega' }, { go: 'espera' }], nodes: {
      espera: { t: 'Bia deixou um bilhete na banca, mas tive que fugir para cá. Cuidado na praça: eles cercaram a entrada.' },
      entrega: { t: ['É a letra dela. Bia percebeu que a água estava deixando as pessoas doentes.', 'Ela foi para a estação de bombeamento. Conheço uma passagem até lá; vamos avisar o Tião.'], opts: [{ t: 'Vamos atrás dela.', do: [['take', 'bilhete'], ['flag', 'concluido']] }] }
    } }
  },
  triggers: [{ in: 'inicio', do: [['checkpoint', 'inicio']] }]
};

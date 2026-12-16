import level from './level.js';

export default {
  id: 'capitulo4', n: "O abrigo da escola", level,
  ending: "Bia aceita voltar à clínica com a amostra e reencontrar Tião.",
  npcs: {
    guia: { n: "Rui", voice: 'soldado', look: { skin: 3, hair: 'buzz', top: 'tee', pants: 'jeans' } },
    contato: { n: "Bia", voice: 'policia', look: { skin: 2, hair: 'bun', top: 'tee', pants: 'jeans' } }
  },
  items: { amostra: { n: "Amostra de água", d: "Um frasco lacrado com água da praça. Bia precisa levá-lo à clínica para que Lúcia possa examiná-lo.", m: 'remedio' } },
  docs: {}, props: { armario_amostra: { portas: { do: [['give', 'amostra']] } } }, puzzles: {},
  start: [['quest', 'caminho']],
  quests: { caminho: { n: "O abrigo da escola", stages: [
    { id: 'orientacao', t: "Fale com Rui", at: 'npc:guia', until: 'orientado' },
    { id: 'buscar', t: 'Procure a amostra no armário da sala de aula', at: 'prop:armario_amostra', until: 'had:amostra' },
    { id: 'conversar', t: "Fale com Bia", at: 'npc:contato', until: 'concluido' }
  ], do: [['end']] } },
  talks: {
    guia: { start: [{ go: 'inicio' }], nodes: { inicio: { t: "O abrigo fica na escola. Encontre Bia e leve notícias de Tião.", do: [['flag', 'orientado']] } } },
    contato: { start: [{ when: 'item:amostra', go: 'entrega' }, { go: 'espera' }], nodes: {
      espera: { t: 'Meu pai está vivo? Graças a Deus! Deixei a amostra na sala de aula quando trouxemos os feridos. Pode buscá-la?' },
      entrega: { t: ['Esse é o frasco. Separei a amostra antes que fechassem a bomba.', 'A Lúcia pode examiná-la na clínica. Vamos voltar juntos, mas a avenida está tomada.'], opts: [{ t: 'Vamos encontrar outro caminho.', do: [['take', 'amostra'], ['flag', 'concluido']] }] }
    } }
  },
  triggers: [{ in: 'inicio', do: [['checkpoint', 'inicio']] }]
};

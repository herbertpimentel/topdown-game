import level from './level.js';

export default {
  id: 'capitulo6', n: "A porta aberta", level,
  ending: "Tião reencontra Bia. Na clínica, Lúcia guarda a amostra: ainda há perguntas sobre a água.",
  npcs: {
    guia: { n: "Bia", voice: 'soldado', look: { skin: 3, hair: 'buzz', top: 'tee', pants: 'jeans' } },
    contato: { n: "Dona Lúcia", voice: 'policia', look: { skin: 2, hair: 'bun', top: 'tee', pants: 'jeans' } },
    tiao: { n: 'Tião', voice: 'soldado', look: { skin: 4, hair: 'buzz', hat: 'cap', top: 'tank', pants: 'cargo' } }
  },
  items: { amostra: { n: "Amostra de água", d: "O frasco recolhido na estação, trazido por Bia para a clínica.", m: 'remedio' } },
  docs: {}, props: {}, puzzles: {},
  start: [['quest', 'caminho']],
  quests: { caminho: { n: "A porta aberta", stages: [
    { id: 'orientacao', t: "Fale com Bia", at: 'npc:guia', until: 'orientado' },
    { id: 'reencontro', t: 'Avise Tião que Bia voltou', at: 'npc:tiao', until: 'reencontro' },
    { id: 'conversar', t: "Fale com Dona Lúcia", at: 'npc:contato', until: 'concluido' }
  ], do: [['end']] } },
  talks: {
    guia: { start: [{ when: 'orientado', go: 'depois' }, { go: 'inicio' }], nodes: {
      inicio: { t: 'Estamos perto da clínica. Leve a amostra até Dona Lúcia para que ela possa examiná-la.', do: [['flag', 'orientado'], ['give', 'amostra']] },
      depois: { t: 'Meu pai está perto da entrada. Depois, vamos entregar a amostra à Dona Lúcia.' }
    } },
    contato: { start: [{ when: 'item:amostra', go: 'entrega' }, { go: 'espera' }], nodes: {
      espera: { t: "Procure amostra de água por perto." },
      entrega: { t: ['A amostra chegou. Vou guardá-la até conseguirmos examiná-la.', 'Davi está se recuperando. E agora Tião sabe que a filha voltou. Esta clínica continua de portas abertas.'], opts: [{ t: 'Até logo, Dona Lúcia.', do: [['take', 'amostra'], ['flag', 'concluido']] }] }
    } },
    tiao: { start: [{ when: 'reencontro', go: 'depois' }, { go: 'inicio' }], nodes: {
      inicio: { t: ['Bia? Você voltou! Achei que nunca mais ia te ver.', 'Obrigado por trazê-la de volta. Vou ajudar a manter a entrada da clínica segura.'], opts: [{ t: 'Ela está bem.', do: [['flag', 'reencontro']] }] },
      depois: { t: 'A Lúcia está lá dentro. Leve a amostra para ela.' }
    } }
  },
  triggers: [{ in: 'inicio', do: [['checkpoint', 'inicio']] }]
};

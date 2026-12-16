import level from './level.js';

export default {
  id: 'capitulo3', n: "A estação de bombeamento", level,
  ending: "O registro aponta para o abrigo da escola e confirma o perigo da água.",
  npcs: {
    guia: { n: "Marta", voice: 'soldado', look: { skin: 3, hair: 'buzz', top: 'tee', pants: 'jeans' } },
    contato: { n: "Rui", voice: 'policia', look: { skin: 2, hair: 'bun', top: 'tee', pants: 'jeans' } }
  },
  items: { registro: { n: "Registro da estação", d: "Bomba sul isolada. Amostra recolhida por Bia para análise no abrigo da escola. Evitar a água da praça.", m: 'bilhete' } },
  docs: { operacao: { n: 'Procedimento de isolamento', t: 'Feche a válvula da bomba sul antes de entrar na sala de controle. O intertravamento libera a porta quando a bomba estiver isolada.' } },
  props: {
    aviso: { ler: { do: [['read', 'operacao']] } },
    valvula: { puxar: { do: [['flag', 'bomba_isolada'], ['open', 'porta_controle'], ['noise', 'area', 30], ['spawn', 'area', 'infected', 3], ['toast', 'A bomba parou. O barulho atraiu infectados.']] } }
  }, puzzles: {},
  start: [['quest', 'caminho']],
  quests: { caminho: { n: "A estação de bombeamento", stages: [
    { id: 'orientacao', t: "Fale com Marta", at: 'npc:guia', until: 'orientado' },
    { id: 'bomba', t: 'Isole a bomba sul para abrir a sala de controle', at: 'prop:valvula', until: 'bomba_isolada' },
    { id: 'buscar', t: "Encontre: Registro da estação", at: 'destino', until: 'had:registro' },
    { id: 'conversar', t: "Fale com Rui", at: 'npc:contato', until: 'concluido' }
  ], do: [['end']] } },
  talks: {
    guia: { start: [{ go: 'inicio' }], nodes: { inicio: { t: "Bia passou pela estação. Procure o registro que ela deixou e descubra para onde foi.", do: [['flag', 'orientado']] } } },
    contato: { start: [{ when: 'item:registro', go: 'entrega' }, { go: 'espera' }], nodes: {
      espera: { t: "Procure registro da estação por perto." },
      entrega: { t: "Ela ajudou a desligar a bomba contaminada. Levou uma amostra para a escola, onde montaram um abrigo.", opts: [{ t: 'Vamos em frente.', do: [['take', 'registro'], ['flag', 'concluido']] }] }
    } }
  },
  triggers: [{ in: 'inicio', do: [['checkpoint', 'inicio']] }]
};

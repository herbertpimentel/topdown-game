// Piloto "A clínica": exemplo curto para validar o modo história. Usa um pouco de tudo: conversa com escolhas, missão principal
// e secundária, chave que abre porta, item que se instala, alavancas em sequência, teclado com código, bilhetes e uma emboscada.
import level from './level.js';
import quests from './quests.js';
import talks from './dialogues.js';
import { npcs, items, docs } from './cast.js';

export default {
  id: 'piloto', n: 'A clínica', level, quests, talks, npcs, items, docs,
  ending: 'Davi vai ficar bem, e a clínica voltou a ter luz.',
  start: [['quest', 'remedio']],

  // objetos da fase (sid em level.js) -> o que acontece
  props: {
    prancheta_luz: { ler: { do: [['read', 'manual']] } },
    retrato: { ler: { do: [['read', 'retrato']] } },
    recado: { ler: { do: [['read', 'recado']] } },
    mesa_oficina: { gaveta_1: { do: [['give', 'foto']] } },
    quadro: { fusivel: { do: [['flag', 'fusivel_ok'], ['effect', 'disjuntores'], ['toast', 'O quadro estala. Faltam os disjuntores.']] } },
    teclado: { usar: { when: 'energia', do: [['puzzle', 'codigo']], else: [['toast', 'O teclado está apagado: sem energia.']] } },
    armario_farmacia: { portas: { do: [['give', 'antibiotico']] } }
  },

  puzzles: {
    disjuntores: {
      type: 'sequencia', n: 'Disjuntores', props: ['disj_vermelho', 'disj_amarelo', 'disj_azul'], order: ['disj_azul', 'disj_amarelo', 'disj_vermelho'],
      do: [['flag', 'energia'], ['effect', 'disjuntores'], ['open', 'teclado'], ['toast', 'A luz voltou!'], ['noise', 'rua', 40], ['spawn', 'rua', 'infected', 5], ['say', 'lucia', 'O gerador chamou atenção. Eles estão vindo!']],
      fail: [['toast', 'Os disjuntores desarmam. A ordem está errada.']]
    },
    codigo: {
      type: 'codigo', n: 'Porta da farmácia', code: '7891', hint: '4 números',
      do: [['flag', 'farmacia'], ['open', 'porta_farmacia'], ['toast', 'A porta da farmácia destravou']], fail: [['toast', 'Código errado']]
    }
  },

  triggers: [
    { in: 'recepcao', do: [['checkpoint', 'recepcao']] },
    { in: 'frente_oficina', when: 'quest:remedio', do: [['say', 'tiao', 'Cuidado aí, tem uns três rondando a oficina!']] }
  ]
};

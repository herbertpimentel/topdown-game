import level from './level.js';

export default {
  id: 'capitulo5', n: "Caminho de volta", level,
  ending: "Com a rota em mãos, o grupo acompanha Bia de volta à clínica.",
  npcs: {
    guia: { n: "Bia", voice: 'soldado', look: { skin: 3, hair: 'buzz', top: 'tee', pants: 'jeans' } },
    contato: { n: "Marta", voice: 'policia', look: { skin: 2, hair: 'bun', top: 'tee', pants: 'jeans' } }
  },
  items: { mapa: { n: "Mapa de serviço", d: "Um trajeto pelo pátio de manutenção contorna a avenida e termina perto da Clínica Boa Vista.", m: 'bilhete' } },
  docs: { aviso: { n: 'Recado da manutenção', t: 'O código do escritório é o ano em que a Clínica Boa Vista foi inaugurada. Está na foto da recepção: 1987.' } },
  props: {
    aviso: { ler: { do: [['read', 'aviso']] } },
    teclado: { usar: { do: [['puzzle', 'codigo']] } },
    mesa_mapa: { gaveta_1: { do: [['give', 'mapa']] } }
  },
  puzzles: { codigo: { type: 'codigo', n: 'Escritório de manutenção', code: '1987', hint: 'Ano de inauguração da clínica', do: [['flag', 'escritorio_aberto'], ['open', 'porta_escritorio']], fail: [['toast', 'Código incorreto.']] } },
  start: [['quest', 'caminho']],
  quests: { caminho: { n: "Caminho de volta", stages: [
    { id: 'orientacao', t: "Fale com Bia", at: 'npc:guia', until: 'orientado' },
    { id: 'abrir', t: 'Descubra o código e abra o escritório', at: 'prop:teclado', until: 'escritorio_aberto' },
    { id: 'buscar', t: 'Procure o mapa na mesa do escritório', at: 'prop:mesa_mapa', until: 'had:mapa' },
    { id: 'conversar', t: "Fale com Marta", at: 'npc:contato', until: 'concluido' }
  ], do: [['end']] } },
  talks: {
    guia: { start: [{ go: 'inicio' }], nodes: { inicio: { t: "A passagem até a clínica está bloqueada. Procure uma rota segura para levar a amostra.", do: [['flag', 'orientado']] } } },
    contato: { start: [{ when: 'item:mapa', go: 'entrega' }, { go: 'espera' }], nodes: {
      espera: { t: "Procure mapa de serviço por perto." },
      entrega: { t: ['Esse mapa mostra a saída de serviço atrás dos contêineres.', 'A rota passa pela praça, perto da clínica. Vou ficar aqui para orientar quem vier depois de vocês.'], opts: [{ t: 'Obrigado, Marta.', do: [['take', 'mapa'], ['flag', 'concluido']] }] }
    } }
  },
  triggers: [{ in: 'inicio', do: [['checkpoint', 'inicio']] }]
};

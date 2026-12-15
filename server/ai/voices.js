// Falas por categoria. prio: quem interrompe quem; every: intervalo mínimo da categoria no canal (s); dur: duração (s);
// ttl: por quanto tempo vale a pena esperar para dizer; radio: sai pelo rádio quando há esquadrão; gesture: 1 aponta,
// 2 chama o grupo, 3 arremesso; cut: false = não pode ser interrompida. A condição de validade vem de quem pede a fala.
const BASE = {
  contato:      { prio: 8, every: 6, dur: 1.2, ttl: .8, radio: 1, gesture: 1, lines: ['Contato visual!', 'Contato!', 'Alvo à vista!'] },
  infectado:    { prio: 7, every: 5, dur: 1.1, ttl: .8, lines: ['Infectado!', 'Mordedor chegando!', 'Infectado em cima!'] },
  granada_vindo:{ prio: 10, every: 2, dur: 1, ttl: .5, cut: false, lines: ['Granada!', 'Granada, saiam!'] },
  granada:      { prio: 9, every: 3, dur: 1.2, ttl: .6, radio: 1, gesture: 3, cut: false, lines: ['Lançando granada!', 'Granada indo!'] },
  caiu:         { prio: 7, every: 4, dur: 1.4, ttl: 2, radio: 1, lines: ['Homem caído!', 'Perdemos um!'] },
  flanco:       { prio: 6, every: 6, dur: 1.4, ttl: 1, radio: 1, gesture: 2, lines: ['Vou pelo flanco!', 'Contornando!', 'Me cubram, vou pelo lado!'] },
  suprimir:     { prio: 5, every: 7, dur: 1.3, ttl: 1, radio: 1, lines: ['Fogo de supressão!', 'Segurando ele lá!'] },
  avancar:      { prio: 5, every: 7, dur: 1.2, ttl: 1, radio: 1, gesture: 2, lines: ['Avançando!', 'Pressionando!'] },
  recarregando: { prio: 5, every: 3, dur: 1.1, ttl: .8, lines: ['Recarregando!', 'Me cubram, recarregando!'] },
  perdido:      { prio: 4, every: 8, dur: 1.4, ttl: 1.5, radio: 1, lines: ['Perdi contato.', 'Sumiu de vista.', 'Não vejo mais o alvo.'] },
  entendido:    { prio: 2, every: 6, dur: .9, ttl: 1.6, radio: 1, lines: ['Entendido.', 'Copiado.', 'A caminho.'] },
  cobertura:    { prio: 2, every: 9, dur: 1, ttl: .8, lines: ['Cobertura!', 'Me protegendo!'] },
  aguardando:   { prio: 1, every: 12, dur: 1.2, ttl: 1, radio: 1, lines: ['Aguardando.', 'Em posição.', 'Segurando posição.'] },
  sem_caminho:  { prio: 3, every: 10, dur: 1.4, ttl: 1.5, radio: 1, lines: ['Não consigo chegar.', 'Caminho bloqueado.'] },
  ouviu:        { prio: 3, every: 8, dur: 1.4, ttl: 1.2, lines: ['Ouviram isso?', 'Que barulho foi esse?', 'Tem alguém aí?'] },
  corpo:        { prio: 5, every: 10, dur: 1.6, ttl: 2, radio: 1, lines: ['Homem morto aqui!', 'Encontrei um corpo!'] },
  investigar:   { prio: 3, every: 8, dur: 1.3, ttl: 1.2, radio: 1, gesture: 1, lines: ['Vou verificar.', 'Deixa comigo, vou olhar.'] },
  limpo:        { prio: 2, every: 8, dur: 1.2, ttl: 2, radio: 1, lines: ['Limpo.', 'Nada aqui.', 'Área limpa.'] },
  procurar:     { prio: 3, every: 10, dur: 1.4, ttl: 1.5, radio: 1, gesture: 2, lines: ['Espalhem e procurem!', 'Ele está por perto.'] },
  reagrupar:    { prio: 3, every: 12, dur: 1.3, ttl: 2, radio: 1, gesture: 2, lines: ['Reagrupando.', 'Voltando à formação.'] },
  posicao:      { prio: 3, every: 5, dur: 1.1, ttl: 2, radio: 1, lines: ['Em posição.', 'Pronto.'] },
  posicionar:   { prio: 6, every: 5, dur: 1.3, ttl: 2, radio: 1, lines: ['Posições!', 'Todos em posição!', 'Preparem-se!'] },
  atacar:       { prio: 8, every: 5, dur: 1.2, ttl: 1.5, radio: 1, gesture: 2, lines: ['Agora!', 'Ataquem!'] },
  ferido:       { prio: 6, every: 6, dur: 1.4, ttl: 1, lines: ['Fui atingido!', 'Me acertaram!'] }
};
// troca só o texto, herdando prioridade, intervalos e gestos
const reword = (base, lines) => Object.fromEntries(Object.entries(base).map(([k, c]) => [k, lines[k] ? { ...c, lines: lines[k] } : c]));
export const VOICES = {
  soldado: BASE,
  policia: reword(BASE, {
    contato: ['Suspeito à vista!', 'Contato visual!', 'Polícia! Parado!'], caiu: ['Policial ferido!', 'Oficial caído!'], avancar: ['Avançando!', 'Entrando!'],
    perdido: ['Perdi contato visual.', 'Suspeito evadiu.'], entendido: ['Copiado, central.', 'Entendido.', 'QSL.'], limpo: ['Área segura.', 'Nada encontrado.']
  }),
  rebelde: reword(BASE, {
    contato: ['Olha eles ali!', 'Achei!', 'Tão ali!'], caiu: ['Pegaram um dos nossos!', 'Não!'], flanco: ['Vou dar a volta!', 'Vou pelas costas!'], avancar: ['Pra cima!', 'Bora, bora!'],
    suprimir: ['Prende ele aí!', 'Chumbo nele!'], perdido: ['Cadê?', 'Sumiu!'], entendido: ['Beleza!', 'Tô indo!'], aguardando: ['Tô de olho.', 'Quieto...'], limpo: ['Nada não.', 'Tá limpo.'],
    reagrupar: ['Volta todo mundo.', 'Juntando!'], granada: ['Lá vai bomba!', 'Segura essa!'], atacar: ['É agora!', 'Pega!']
  })
};

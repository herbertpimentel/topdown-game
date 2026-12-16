// Modo de jogo: o que muda entre a fase de ação (teste) e a história. A simulação (combate, IA, física, itens) é a mesma;
// o Game chama estes ganchos e cada modo responde. A fase escolhe o modo no campo "mode" (sem isso, ação).
import { TEAM } from '../entities/Character.js';

export class Mode {
  id = '';
  interactions = [];                       // usos do E que vêm antes dos comuns (mesmo formato de InteractionSystem)
  grace = 0;                               // segundos que a partida vazia espera alguém voltar antes de recomeçar
  constructor(game) { this.game = game; }
  get W() { return this.game.world; }
  start() { }                              // fase recém-montada
  joined(p) { }                            // jogador entrou (o pacote inicial já foi)
  left(p) { }
  update(dt) { }                           // a cada tick, antes da IA
  atExit(p) { }                            // alguém chegou à saída da fase
  wiped() { }                              // todos mortos
  respawnPoint() { return this.W.start; }  // onde renasce quem não tem colega vivo
  recruitable(c) { return c.team === TEAM.NEUTRAL; }
  unlock(p, o) { return false; }           // tentou abrir um objeto trancado: true = destrancou
  partUsed(p, o, part, open) { }           // parte de um objeto aberta, fechada ou usada
  collect(p, k) { return false; }          // item que o LootSystem não conhece: true = pegou
  action(p, a) { return false; }           // comando do cliente próprio do modo: true = tratado
  packet(p) { return null; }               // estado do modo no pacote inicial
}

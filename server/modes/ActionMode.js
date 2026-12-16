// Ação: a fase de teste. Atravessar os setores até a extração; o diretor monta a cidade conforme o grupo avança.
import { Mode } from './Mode.js';

export class ActionMode extends Mode {
  id = 'acao';
  start() {
    const G = this.game;
    // fase procedural: começa com o posto e o setor seguinte; o resto é montado conforme o grupo avança
    if (this.W.procedural) { G.extendWorld(true); G.extendWorld(true); }
    G.director.reset();
  }
  update(dt) { this.game.director.update(dt); }
  atExit(p) { this.game.end(true, `${p.name} chegou à extração.`); }
  wiped() { this.game.end(false, 'O esquadrão caiu.'); }
}

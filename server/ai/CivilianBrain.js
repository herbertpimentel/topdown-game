// Civil: fica parado olhando para o jogador mais próximo, esperando ser recrutado (E).
import { turn } from '../../shared/math.js';
import { Brain } from './Brain.js';

export class CivilianBrain extends Brain {
  speed = 0;
  update(c, dt) {
    let best = null, bd = 6;
    for (const p of this.game.players.values()) if (p.alive) { const d = Math.hypot(p.char.x - c.x, p.char.z - c.z); if (d < bd) { bd = d; best = p.char; } }
    if (best) c.ang = turn(c.ang, Math.atan2(best.x - c.x, best.z - c.z), dt * 3);
    return null;   // não anda
  }
}

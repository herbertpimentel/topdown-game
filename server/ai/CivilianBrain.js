// Civil: fica parado olhando para o jogador mais próximo, esperando ser recrutado (E).
// Atingido, cai e rasteja para longe de quem atirou e de inimigos por perto, sangrando.
import { turn } from '../../shared/math.js';
import { Brain } from './Brain.js';

export class CivilianBrain extends Brain {
  speed = 0;
  update(c, dt) {
    if (c.down) return this.crawl(c, dt);
    let best = null, bd = 6;
    for (const p of this.game.players.values()) if (p.alive) { const d = Math.hypot(p.char.x - c.x, p.char.z - c.z); if (d < bd) { bd = d; best = p.char; } }
    if (best) c.ang = turn(c.ang, Math.atan2(best.x - c.x, best.z - c.z), dt * 3);
    return null;   // não anda
  }
  crawl(c, dt) {
    let fx = 0, fz = 0;
    const away = (o, w) => { const dx = c.x - o.x, dz = c.z - o.z, d = Math.hypot(dx, dz) || 1; if (d < 14) { fx += dx / d * w / d; fz += dz / d * w / d; } };
    for (const e of this.W.chars) if (!e.dead && e.team === 'e') away(e, 1);
    if (c.lastSrc && !c.lastSrc.dead) away(c.lastSrc, 1.5);
    const m = Math.hypot(fx, fz); if (m < 1e-3) return [0, 0];
    const [mx, mz] = this.unstick(c, fx / m, fz / m, dt, .15, [.6, 1.2]);
    c.ang = turn(c.ang, Math.atan2(mx, mz), dt * 2.5);   // rasteja de cabeça para a frente
    return [mx, mz, 1];
  }
}

// Infectado: vaga devagar, ouve barulho de longe (ver AwarenessSystem), persegue e ataca de perto.
// Porta fechada no caminho: esmurra até ceder.
import { rand, TAU, turn, boxDist } from '../../shared/math.js';
import { HostileBrain } from './Brain.js';
import { perceive } from './Perception.js';

export class InfectedBrain extends HostileBrain {
  think(e, dt) {
    const ai = e.ai, G = this.game, W = this.W; e.crouch = false; ai.atk = (ai.atk || 0) - dt;
    if (ai.idle) return this.wander(e, dt);
    // alvo: jogador mais perto (diferença de altura pesa: não sobe atrás de quem está no mezanino)
    ai.losT = (ai.losT || 0) - dt;
    if (ai.losT <= 0 || !ai.tg || ai.tg.dead) { ai.losT = .3; let bd = 1e9; ai.tg = null; for (const c of W.chars) { if (c.dead || (c.team !== 'p' && !(c.team === 'n' && !c.down && Math.hypot(c.x - e.x, c.z - e.z) < 9))) continue; const d = Math.hypot(c.x - e.x, c.z - e.z) + Math.abs((c.y || 0) - e.y) * 3; if (d < bd) { bd = d; ai.tg = c; } } }
    const tg = ai.tg; if (!tg) return [0, 0];
    const dx = tg.x - e.x, dz = tg.z - e.z, d = Math.hypot(dx, dz) || 1;
    if (d < 1.25 && Math.abs((tg.y || 0) - e.y) < 1) {   // ataque corpo a corpo
      e.ang = turn(e.ang, Math.atan2(dx, dz), dt * 8);
      if (ai.atk <= 0) { ai.atk = rand(.9, 1.3); e.act = 1; e.actT = .45; W.emit('ml', e.id, 0, 1); G.damage.hurt(tg, rand(10, 16), dx / d, dz / d, e, tg.x, tg.z, .25, 2); }
      return [0, 0];
    }
    const [mx, mz] = this.unstick(e, dx / d, dz / d, dt, .25, [.6, 1.4]);
    for (const o of W.obs) if (o.t === 'door' && !o.open && boxDist(o, e.x + mx * .6, e.z + mz * .6) < .45) return this.bangDoor(e, o, dt);
    e.ang = turn(e.ang, Math.atan2(mx, mz), dt * 5);
    return [mx, mz, e.spd || 2.3];
  }
  wander(e, dt) {
    const ai = e.ai, r = perceive(this.game, e, dt); ai.wan = (ai.wan || rand(1, 4)) - dt;
    if (ai.wan <= 0) { ai.wan = rand(2, 6); ai.wa = Math.random() < .5 ? null : rand(0, TAU); }
    if (ai.wa != null && !(ai.sus > .3)) { e.ang = turn(e.ang, ai.wa, dt * 2); return [Math.sin(e.ang) * .35, Math.cos(e.ang) * .35, 1.2]; }
    return r;
  }
  bangDoor(e, o, dt) {
    const ai = e.ai, G = this.game; ai.bang = (ai.bang || 0) - dt;
    if (ai.bang <= 0) { ai.bang = 1; e.act = 1; e.actT = .45; this.W.emit('ml', e.id, 0, 2); G.damage.damageProp(o, 22, 0, 0, 'melee'); if (o.hp < 40) G.interaction.setDoor(o, true, true); }
    return [0, 0];
  }
}

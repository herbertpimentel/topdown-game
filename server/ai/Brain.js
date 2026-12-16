// Base dos "brains" (comportamentos de IA). Um brain decide, a cada tick, para onde o personagem anda:
// update(c, dt) devolve [mx, mz, velocidade]. Ações (atirar, granada, porta) vão pelos sistemas do jogo.
import { boxDist, turn } from '../../shared/math.js';
import { npcWeapon } from '../../shared/weapons.js';

export class Brain {
  constructor(game) { this.game = game; }
  get W() { return this.game.world; }
  speed = 2.6;                     // velocidade padrão se update() não disser
  update(c, dt) { return [0, 0]; }

  // anda até (x, z); se ficar preso, desvia para o lado por um tempo; abre porta fechada no caminho
  goTo(c, x, z, sp, dt, { openDoors = true, face = true } = {}) {
    const ai = c.ai; let mx = x - c.x, mz = z - c.z; const d = Math.hypot(mx, mz) || 1; mx /= d; mz /= d;
    [mx, mz] = this.unstick(c, mx, mz, dt, .3, [.5, 1.1]);
    if (openDoors) for (const o of this.W.obs) if (o.t === 'door' && !o.open && boxDist(o, c.x + mx * .6, c.z + mz * .6) < .5) { this.game.interaction.setDoor(o, true, false, c); break; }
    if (face) c.ang = turn(c.ang, Math.atan2(mx, mz), dt * 6);
    return [mx, mz, sp];
  }
  // detecta quando não saiu do lugar e escolhe um desvio lateral
  unstick(c, mx, mz, dt, minMove, [d0, d1]) {
    const ai = c.ai; ai.chk = (ai.chk || 0) + dt;
    if (ai.chk > .5) { if (ai.lx !== undefined && Math.hypot(c.x - ai.lx, c.z - ai.lz) < minMove && !(ai.detour > 0)) { const R = c.mind ? c.mind.R : Math.random, s = R() < .5 ? -1 : 1; ai.ddx = -mz * s; ai.ddz = mx * s; ai.detour = d0 + R() * (d1 - d0); } ai.lx = c.x; ai.lz = c.z; ai.chk = 0; }
    if (ai.detour > 0) { ai.detour -= dt; return [ai.ddx, ai.ddz]; }
    return [mx, mz];
  }
}

// base dos inimigos: tempo de fala, supressão, recarga e atordoamento valem para todos
export class HostileBrain extends Brain {
  update(e, dt) {
    const ai = e.ai; e.bark -= dt; if (ai.sup > 0) ai.sup -= dt;
    if (e.rl > 0) { e.rl -= dt; if (e.rl <= 0) e.mag = npcWeapon(e.weapon).mag; }
    if (ai.stun > 0) { ai.stun -= dt; e.crouch = false; return [0, 0]; }
    if (e.down && e.inf && !e.crawl) return [0, 0];   // infectado derrubado: espera levantar (sem perna, rasteja)
    if (e.stag > 0) return [0, 0];   // cambaleando contra a parede
    return this.think(e, dt);
  }
  think(e, dt) { return [0, 0]; }
}

// Aliado (civil recrutado): segue o dono em formação, atira em inimigos visíveis, foge de granada e avisa.
import { rand, angDiff, turn } from '../../shared/math.js';
import { GR } from '../../shared/config.js';
import { WD } from '../../shared/weapons.js';
import { shotClear } from '../../shared/physics.js';
import { can } from '../../shared/abilities.js';
import { Brain } from './Brain.js';

export class AllyBrain extends Brain {
  speed = 4;
  update(a, dt) {
    const ai = a.ai, G = this.game, W = this.W; ai.losT = (ai.losT || 0) - dt; a.bark -= dt;
    let owner = G.players.get(a.owner);
    if (!owner || !owner.alive) owner = [...G.players.values()].filter(p => p.alive).sort((p, q) => Math.hypot(p.char.x - a.x, p.char.z - a.z) - Math.hypot(q.char.x - a.x, q.char.z - a.z))[0];
    if (!can(a, 'atirar')) ai.tg = null;
    else if (ai.losT <= 0) {
      ai.losT = .25; const had = ai.tg; ai.tg = null; let bd = 18;
      for (const c of W.chars) { if (c.team !== 'e' || c.dead) continue; const d = Math.hypot(c.x - a.x, c.z - a.z); if ((!c.ai.idle || d < 10) && d < bd && shotClear(a, c, W.obs)) { bd = d; ai.tg = c; } }
      if (ai.tg && !had) G.bark(a, 'Contato!', 6);
    }
    if (ai.tg && ai.tg.dead) ai.tg = null;
    let [mx, mz] = owner && !a.down && can(a, 'seguir') ? this.formation(a, owner) : [0, 0];
    if (a.stag > 0) mx = mz = 0;
    if (can(a, 'fugir')) for (const g of W.grenades) { const gd = Math.hypot(g.x - a.x, g.z - a.z); if (!g.rock && g.src.team === 'e' && gd < GR + .5) { mx = (a.x - g.x) / (gd || 1); mz = (a.z - g.z) / (gd || 1); } }
    if (a.rl > 0) { a.rl -= dt; if (a.rl <= 0) a.mag = 24; }
    else if (ai.tg) {
      const ta = Math.atan2(ai.tg.x - a.x, ai.tg.z - a.z); a.ang = turn(a.ang, ta, dt * 6); a.cd -= dt;
      if (a.cd <= 0 && Math.abs(angDiff(a.ang, ta)) < .2) { if (G.combat.friendAhead(a, ai.tg)) a.cd = .15; else { G.combat.fire(a, WD.ally, 'ally'); a.cd = rand(.22, .4); if (--a.mag <= 0) { a.rl = 1.6; a.bark = 0; G.bark(a, 'Recarregando!', 3); } } }
    }
    if (!ai.tg && (mx || mz)) a.ang = turn(a.ang, Math.atan2(mx, mz), dt * 6);
    return [mx, mz];
  }
  // posição na formação: atrás do dono, alternando lados conforme a vaga (slot)
  formation(a, owner) {
    const pc = owner.char, s = Math.sin(owner.aim), c = Math.cos(owner.aim), side = (a.slot || 1) % 2 ? 1 : -1;
    const tx = pc.x - s * 1.8 + c * 1.6 * side, tz = pc.z - c * 1.8 - s * 1.6 * side;
    let mx = tx - a.x, mz = tz - a.z; const d = Math.hypot(mx, mz);
    if (d < 1) return [0, 0]; mx /= d; mz /= d; if (d < 3) { mx *= .6; mz *= .6; }
    return [mx, mz];
  }
}

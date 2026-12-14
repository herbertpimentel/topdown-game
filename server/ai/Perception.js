// Percepção de quem ainda não foi alertado: cone de visão na frente, só curta distância por trás;
// agachado é visto de bem mais perto, correndo é visto de longe. Corpo de aliado também alerta.
// A suspeita sobe aos poucos ("?") e ao chegar em 1 o inimigo entra em combate.
import { rand, TAU, angDiff, turn } from '../../shared/math.js';
import { los, shotClear } from '../../shared/physics.js';

export function perceive(game, e, dt) {
  const W = game.world, ai = e.ai; ai.sus = ai.sus || 0; ai.scan = (ai.scan ?? rand(0, .2)) - dt;
  // olha o mundo 5 vezes por segundo, não 30: a percepção é cara (raios contra todos os props) e ninguém nota a diferença
  if (ai.scan <= 0) {
    ai.scan = .2; let gain = 0;
    for (const c of W.chars) {
      if (c.dead && !(c.team === 'e' && c.id !== e.id)) continue;
      const d = Math.hypot(c.x - e.x, c.z - e.z); if (d > 16) continue;
      // cone de visão: o ângulo até o alvo (atan2) comparado com para onde o inimigo olha. 1,05 rad ≈ 60° para cada lado
      const cone = Math.abs(angDiff(Math.atan2(c.x - e.x, c.z - e.z), e.ang)) < 1.05;
      if (c.dead) { if (cone && d < 10 && los(e.x, e.z, c.x, c.z, W.obs, e.y, c.y)) { gain = Math.max(gain, 3); ai.sx = c.x; ai.sz = c.z; } continue; }
      if (c.team !== 'p') continue;
      const moving = Math.hypot(c.vx ?? 1, c.vz ?? 1) > .6, range = cone ? (c.crouch ? 7 : c.sprint ? 17 : 14) : (c.crouch ? 1 : c.sprint ? 7 : moving ? 3.5 : 1.6);
      if (d < range && shotClear(e, c, W.obs)) { const g = .4 + (1 - d / range) * 2.6; if (g > gain) { gain = g; ai.sx = c.x; ai.sz = c.z; } }
    }
    // suspeita acumula aos poucos (um vislumbre não basta) e esfria quando ninguém é visto: dá chance de se esconder
    ai.sus = gain ? ai.sus + gain * .2 : Math.max(0, ai.sus - .05);
    if (ai.sus > .3 && !ai.q) { ai.q = true; W.emit('q', e.id); }
    if (ai.sus < .05) ai.q = false;
    if (ai.sus >= 1) { game.awareness.alert(e); return [0, 0]; }
  }
  if (ai.sus > .3 && ai.sx !== undefined) { e.ang = turn(e.ang, Math.atan2(ai.sx - e.x, ai.sz - e.z), dt * 2.5); return [0, 0]; }
  // olha em volta de vez em quando
  ai.look = (ai.look || 0) - dt; if (ai.look <= 0) { ai.look = rand(1.5, 4); ai.la = rand(0, TAU); }
  e.ang = turn(e.ang, ai.la ?? e.ang, dt * 1.5); return [0, 0];
}

// Tarefas do infectado: vagar, perseguir e morder. Porta fechada no caminho ele esmurra (doors: 'esmurra' no arquétipo) ou, com a habilidade arrombar, chuta.
import { turn, TAU, boxDist } from '../../../shared/math.js';
import { ARM_BITS } from '../../../shared/wounds.js';
import { val } from '../../../shared/abilities.js';
import { defineTask as T, RUNNING, DONE, FAILED } from '../core/registry.js';
import { speedOf, doorAhead, bang, breaks } from './move.js';

// distância até a presa; quem está no carro é mordido pela janela
const gap = (e, t) => t.car ? boxDist(t.car, e.x, e.z) + .4 : Math.hypot(t.x - e.x, t.z - e.z);
export const inReach = (e, t) => gap(e, t) < 1.25 && Math.abs((t.y || 0) - (e.y || 0)) < 1;

T('Vagar', {
  start(m, p, d) { d.t = m.val(p.t); d.a = m.chance(.5) ? null : m.rand(0, TAU); m.npc.crouch = false; },
  update(m, p, d, dt) { const e = m.npc; if (d.a !== null) { e.ang = turn(e.ang, d.a, dt * 2); m.mv = [Math.sin(e.ang) * .35, Math.cos(e.ang) * .35, m.def.speed.patrol]; } return (d.t -= dt) <= 0 ? DONE : RUNNING; }
});
// vai atrás da presa: em linha reta quando dá, senão pelo caminho; sem ver, vai até onde acha que ela está
T('Perseguir', {
  start(m, p, d) { d.re = 0; d.path = null; d.lost = 0; m.npc.crouch = false; },
  update(m, p, d, dt) {
    const e = m.npc, E = m.enemy; if (!E) return DONE; const q = E.visible ? E.ch : E; if (E.visible && inReach(e, E.ch)) return DONE;
    if (!E.visible && Math.hypot(q.x - e.x, q.z - e.z) < .8) { E.checked = true; E.conf *= .3; return DONE; }
    if ((d.re -= dt) <= 0) { const r = m.nav.find(e, q.x, q.z, q.y || 0); if (r !== undefined) { d.re = m.rand(.4, .7); d.path = r; d.i = 0; d.lost = r ? 0 : d.lost + 1; if (d.lost > m.def.temper.navTries) { m.noPath('inimigo', q); E.checked = true; return FAILED; } } }
    let g = q; if (d.path) { while (d.i < d.path.length - 1 && Math.hypot(d.path[d.i].x - e.x, d.path[d.i].z - e.z) < .45) d.i++; g = d.i >= d.path.length - 1 ? q : d.path[d.i]; }
    const o = doorAhead(m, g); if (o) { if (breaks(m)) return bang(m, o, dt); if (m.def.doors === 'abre') m.game.interaction.setDoor(o, true, false, e); }
    const l = Math.hypot(g.x - e.x, g.z - e.z) || 1, [mx, mz] = m.brain.unstick(e, (g.x - e.x) / l, (g.z - e.z) / l, dt, .25, [.6, 1.4]); e.ang = turn(e.ang, Math.atan2(mx, mz), dt * 5); m.mv = [mx, mz, speedOf(m, 'run')]; return RUNNING;
  }
});
T('Morder', {
  update(m, p, d, dt) {
    const e = m.npc, ai = e.ai, E = m.enemy, tg = E?.ch; if (!E?.visible || tg.dead) return DONE; const x = tg.x - e.x, z = tg.z - e.z, l = Math.hypot(x, z) || 1; if (gap(e, tg) > 1.35) return DONE;
    e.ang = turn(e.ang, Math.atan2(x, z), dt * 8);
    if (m.now >= (m.tBite || 0)) { m.tBite = m.now + m.rand(.9, 1.3); e.act = 1; e.actT = .45; m.W.emit('ml', e.id, 0, 1); m.game.damage.hurt(tg, m.rand(10, 16) * val(e, 'morder', 'dano', 1) * (e.gone & ARM_BITS ? .6 : 1), x / l, z / l, e, tg.x, tg.z, .25, 2); if (tg.team === 'e' && !tg.dead) tg.ai.stun = Math.max(tg.ai.stun || 0, .35); }
    return RUNNING;
  }
});

// Tarefas de combate armado: atirar, abrigo, flanco, supressão, granada, defesa contra infectado e luta no chão.
import { turn, angDiff } from '../../../shared/math.js';
import { npcWeapon } from '../../../shared/weapons.js';
import { isLow, los } from '../../../shared/physics.js';
import { defineTask as T, RUNNING, DONE, FAILED } from '../core/registry.js';
import { can, val } from '../../../shared/abilities.js';
import { findCover, flankPoint, coverValid } from '../Tactics.js';

const gun = m => npcWeapon(m.npc.weapon);
const toward = (c, p) => { const x = p.x - c.x, z = p.z - c.z, d = Math.hypot(x, z) || 1; return [x / d, z / d, d]; };

// aponta e atira em rajadas, com pausa. t: alvo à vista (ou um ponto, com blind, para supressão)
export function shoot(m, dt, t, extra = 0, blind = false) {
  const e = m.npc, ai = e.ai; if (!t || (!blind && !m.enemy?.visible) || e.rl > 0 || e.disarmed || !can(e, 'atirar')) return false;
  const ta = Math.atan2(t.x - e.x, t.z - e.z); e.ang = turn(e.ang, ta, dt * 6);
  if (ai.cd === undefined) ai.cd = m.rand(.2, .6); ai.cd -= dt; if (ai.cd > 0 || Math.abs(angDiff(e.ang, ta)) >= .25) return false;
  if (m.chance(.92) && m.game.combat.friendAhead(e, t)) { ai.cd = .15; if (!(ai.blk > 0)) ai.blkS = m.chance(.5) ? -1 : 1; ai.blk = .5; return false; }   // não atira através do colega (quase sempre repara)
  const wd = gun(m); m.game.combat.fire(e, wd, e.weapon || 'enemy', extra);
  if (ai.burst === undefined) ai.burst = Math.round(m.rand(...wd.burst)); ai.burst--;
  if (--e.mag <= 0) { e.rl = wd.rl; ai.burst = undefined; ai.cd = m.rand(.6, 1); m.wake = true; }
  else if (ai.burst <= 0) { ai.burst = undefined; ai.cd = m.rand(...wd.rest); } else ai.cd = wd.gap;
  return true;
}
// colega na frente: sai de lado até abrir a linha de tiro
function sidestep(m, dx, dz) { const s = m.npc.ai.blkS || 1; m.mv = [dz * s, -dx * s, 2.4]; return RUNNING; }

// troca tiro a descoberto: procura a distância da arma e anda de lado
T('Engajar', {
  start(m, p, d) { d.t = m.val(p.t); d.want = m.rand(...gun(m).want); d.s = m.chance(.5) ? -1 : 1; d.st = m.rand(1, 2.5); m.leaveCover(); m.npc.crouch = false; },
  update(m, p, d, dt) {
    const E = m.enemy, e = m.npc; if (!E?.visible || (d.t -= dt) <= 0) return DONE; const [dx, dz, l] = toward(e, E.ch); shoot(m, dt, E.ch, .05);
    if (e.ai.blk > 0) return sidestep(m, dx, dz); if ((e.y || 0) > .6) return RUNNING;   // na sacada, atira parado
    let mx = 0, mz = 0; if (l > d.want) { mx = dx; mz = dz; } else if (l < d.want - 2) { mx = -dx * .6; mz = -dz * .6; }
    if ((d.st -= dt) <= 0) { d.s *= -1; d.st = m.rand(1, 2.5); } m.mv = [mx - dz * d.s * .6, mz + dx * d.s * .6, m.def.speed.walk]; return RUNNING;
  }
});
/* ---------- abrigo ---------- */
const TFIND = T('AcharCobertura', {
  start(m) {
    const t = m.enemy || m.lastKnown; if (!t || (m.npc.y || 0) > .6) return FAILED;
    const cv = findCover(m.W, m.npc, t.x, t.z, (x, z) => m.points.taken(m.id, x, z) || m.avoid.some(a => a.until > m.now && Math.hypot(a.x - x, a.z - z) < 1)); if (!cv) return FAILED;
    m.cover = cv; m.points.claim(m.id, cv.x, cv.z);
  }
});
// já está protegido? fica nele; senão procura outro
T('GarantirCobertura', { start: m => m.is('EM_COBERTURA') ? DONE : TFIND.start(m) ?? DONE });
T('EsperarRecarga', { update(m, p, d, dt) { const e = m.npc, t = m.enemy; e.crouch = true; if (t) e.ang = turn(e.ang, Math.atan2(t.x - e.x, t.z - e.z), dt * 4); return e.rl > 0 ? RUNNING : DONE; } });
const coverOk = m => m.cover && m.W.obs.includes(m.cover.o) && (!m.enemy || coverValid(m.cover.o, m.cover.x, m.cover.z, m.enemy.x, m.enemy.z));
// agacha atrás do abrigo; não sai enquanto recarrega nem enquanto as balas passam perto
T('Esconder', {
  start(m, p, d) { d.t = m.val(p.t); d.max = d.t + 2.5; d.chk = 0; },
  update(m, p, d, dt) {
    const e = m.npc, t = m.enemy || m.lastKnown; e.crouch = true; if (t) e.ang = turn(e.ang, Math.atan2(t.x - e.x, t.z - e.z), dt * 4);
    if (m.cover) { if ((d.chk -= dt) <= 0) { d.chk = .5; if (!coverOk(m)) { m.leaveCover(); return FAILED; } } if (Math.hypot(m.cover.x - e.x, m.cover.z - e.z) > .35) m.mv = m.brain.goTo(e, m.cover.x, m.cover.z, 2.4, dt, { face: false }); }
    d.t -= dt; d.max -= dt; return e.rl > 0 || (d.t > 0) || (e.ai.sup > 0 && d.max > 0) ? RUNNING : DONE;
  }
});
// espia atirando: em abrigo baixo levanta; em abrigo alto dá um passo para o lado
T('Espiar', {
  start(m, p, d) { d.t = m.val(p.t); m.npc.crouch = false; },
  update(m, p, d, dt) {
    const e = m.npc, cv = m.cover, E = m.enemy; e.crouch = false; if (!cv || !E) return DONE; const p0 = E.visible ? E.ch : E, [dx, dz] = toward(e, p0);
    if (E.visible) shoot(m, dt, E.ch); else e.ang = turn(e.ang, Math.atan2(dx, dz), dt * 6);
    if ((d.t -= dt) <= 0 || e.rl > 0 || (e.ai.sup > .9 && m.chance(dt))) return DONE; if (e.ai.blk > 0 && E.visible) return sidestep(m, dx, dz);
    if (!isLow(cv.o) && !E.visible) { const s = cv.side || (cv.side = m.chance(.5) ? -1 : 1), x = cv.x - dz * s * 1.2, z = cv.z + dx * s * 1.2; if (Math.hypot(x - e.x, z - e.z) > .2) m.mv = m.brain.goTo(e, x, z, 2.6, dt, { face: false }); }
    return RUNNING;
  }
});
/* ---------- flanco e supressão ---------- */
T('AcharFlanco', {
  start(m) {
    const t = m.enemy; if (!t || (m.npc.y || 0) > .6) return FAILED; const other = m.squad?.members.find(o => o !== m && o.flank && m.squad.slots.has('flanco', o.id));
    m.flank = flankPoint(m.W, m.npc, t.x, t.z, other ? -other.flank.side : m.chance(.5) ? 1 : -1, (x, z) => m.nav.free(x, z) && !m.points.taken(m.id, x, z, 2)); if (!m.flank) return FAILED; m.leaveCover(); m.points.claim(m.id, m.flank.x, m.flank.z);
  }
});
// segura o inimigo onde ele foi visto pela última vez, mesmo sem enxergar
T('Suprimir', {
  start(m, p, d) { d.t = m.val(p.t); m.npc.crouch = false; },
  update(m, p, d, dt) {
    const E = m.enemy, e = m.npc; if (!E || e.rl > 0 || (d.t -= dt) <= 0) return DONE; const [dx, dz, l] = toward(e, E), q = Math.min(l, 4);
    if (!los(e.x, e.z, e.x + dx * q, e.z + dz * q, m.W.obs, e.y, e.y)) return DONE;   // parede colada: só gastaria munição
    shoot(m, dt, E.visible ? E.ch : E, .06, true); if (e.ai.blk > 0) return sidestep(m, dx, dz); return RUNNING;
  }
});
T('LancarGranada', {
  start(m) {
    const t = m.enemy, e = m.npc; if (!t) return FAILED; m.tGrenade = m.now + m.rand(10, 18) * val(e, 'granada', 'intervalo', 14) / 14; e.crouch = false; e.ang = Math.atan2(t.x - e.x, t.z - e.z); if (!m.game.explosions) return FAILED;
    m.game.explosions.throwGrenade(e, t.x + m.rand(-1.2, 1.2), t.z + m.rand(-1.2, 1.2));
  }
});
/* ---------- infectado em cima ---------- */
// atira recuando de frente para ele e, se encostar, dá um chute para abrir espaço
T('DefenderDeInfectado', {
  start(m) { m.leaveCover(); m.npc.crouch = false; },
  update(m, p, d, dt) {
    const E = m.enemy, e = m.npc, ai = e.ai; e.crouch = false; ai.mel = (ai.mel || 0) - dt; if (!E?.inf || !E.visible || E.ch.dead) return DONE; const tg = E.ch, [dx, dz, l] = toward(e, tg);
    if (l < 1.8) {
      e.ang = turn(e.ang, Math.atan2(dx, dz), dt * 9);
      if (ai.mel <= 0) { ai.mel = m.rand(1, 1.7); e.act = 2; e.actT = .45; m.W.emit('ml', e.id, 1, 1); m.game.damage.hurt(tg, 20 * val(e, 'chute', 'dano', 1), dx, dz, e, tg.x, tg.z, 1.2, 5); if (!tg.dead) tg.ai.stun = Math.max(tg.ai.stun || 0, .9); }
      m.mv = [-dx, -dz, 3.2]; return RUNNING;
    }
    shoot(m, dt, tg); if (l > 7) return RUNNING;
    let fx = 0, fz = 0; for (const r of m.mem) { if (!r.inf || !r.visible) continue; const x = e.x - r.ch.x, z = e.z - r.ch.z, q = Math.hypot(x, z); if (q < 8) { fx += x / (q * q + .1); fz += z / (q * q + .1); } }
    const k = Math.hypot(fx, fz) || 1, [mx, mz] = m.brain.unstick(e, fx / k, fz / k, dt, .2, [.5, 1]); m.mv = [mx, mz, e.rl > 0 ? 3.6 : 2.2]; return RUNNING;
  }
});
/* ---------- caído ---------- */
// de costas no chão: continua atirando no alvo e se arrasta para longe dele
T('LutarCaido', {
  start(m, p, d) { d.t = m.val(p.t); },
  update(m, p, d, dt) {
    const e = m.npc, E = m.enemy; e.crouch = false; if ((d.t -= dt) <= 0) return DONE; if (!E) return RUNNING; const q = E.visible ? E.ch : E, [dx, dz, l] = toward(e, q);
    if (E.visible) shoot(m, dt, E.ch, .12); else e.ang = turn(e.ang, Math.atan2(dx, dz), dt * 3);
    if (l < 9) m.mv = [-dx, -dz, E.visible && !(e.rl > 0) ? .4 : 1.1]; return RUNNING;   // atirando, quase não sai do lugar; recarregando, empurra o chão com os pés
  }
});

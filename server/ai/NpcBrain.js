// Cérebro único de todos os NPCs hostis. Não sabe ser soldado nem infectado: roda o ciclo e o arquétipo
// (shared/npcs.js) diz com quais sentidos, temperamento e agendas. Ciclo:
//   sentidos -> memória -> rádio do esquadrão -> condições -> estado geral -> interrupção -> escolha -> tarefa
// Sentidos e decisão rodam em intervalos próprios, desencontrados entre NPCs; a tarefa e o movimento, em todo tick.
import { HostileBrain } from './Brain.js';
import { STATE, EV, PASSIVE } from './core/registry.js';
import { look, listen, tell, suspect } from './Senses.js';
import { nextState, pickEnemy } from './states.js';

export class NpcBrain extends HostileBrain {
  constructor(game, arch) { super(game); this.arch = arch; }
  think(c, dt) {
    const m = this.game.ai.mindOf(c); if (!m) return [0, 0]; if (c.ai.blk > 0) c.ai.blk -= dt; m.mv = [0, 0, 0];
    const now = m.now;
    if (now >= m.tSense) { m.tSense = now + m.def.temper.think; this.sense(m); }
    if (now >= m.tThink || m.wake) this.reason(m);
    m.exec.tick(dt);
    if (!m.exec.cur) { this.reason(m); m.exec.tick(dt); }   // terminou: já emenda a próxima
    return m.mv;
  }
  // 1 a 3: observa e atualiza a memória; conta ao grupo o que está vendo
  sense(m) {
    look(m, this.game); listen(m, this.game); m.mem.expire(m.now); if (!m.squad) return;
    for (const r of m.mem) if (r.visible) { const q = m.squad.mem.get(r.id); if (!q || m.now - q.t > .8) m.squad.report(m, r); }
  }
  // 4 e 5: o que os outros disseram
  radio(m) {
    const S = m.squad; if (!S) return;
    for (const e of S.read(m)) {
      if (e.type === EV.SEEN) { const knew = m.enemy && !m.enemy.checked; if (tell(m, e.data) && !knew && !m.enemy?.visible) m.say('entendido', () => !m.enemy?.visible); }
      else if (e.type === EV.SOUND) suspect(m, { x: e.data.x, z: e.data.z, y: e.data.y, t: e.t, conf: e.data.conf, src: 'som', cat: e.data.categoria });
      else if (e.type === EV.CLEAR) {   // alguém já olhou lá
        const near = p => p && Math.hypot(p.x - e.data.x, p.z - e.data.z) < 3.5; if (near(m.place)) m.place = null; if (near(m.lastKnown)) m.lastKnown.checked = true;
        for (const r of m.mem) if (!r.visible && r.t < e.t && near(r)) r.checked = true;
      } else if (e.type === EV.NO_PATH) m.avoid.push({ x: e.data.x, z: e.data.z, until: m.now + 6 });
      else if (e.type === EV.LEAVE && e.data.motivo === 'morto' && m.state !== STATE.DOWN) m.say('caiu');
    }
  }
  // 6 a 10
  reason(m) {
    const c = m.npc, now = m.now; m.wake = false; m.tThink = now + m.def.temper.think; this.radio(m); m.refresh(); pickEnemy(m);
    if (m.avoid.length) m.avoid = m.avoid.filter(a => a.until > now);
    for (let i = 0; i < 3; i++) {   // uma mudança de estado pode levar a outra no mesmo pensamento
      const was = m.state, [s, why] = nextState(m); if (!m.setState(s, why)) break; c.ai.idle = PASSIVE.has(s);
      if (s === STATE.COMBAT && now - (m.tCry ?? -1e9) > 8) { m.tCry = now; this.W.emit('a', c.id); }
      if (was === STATE.COMBAT) { m.leaveCover(); m.squad?.slots.releaseAll(c.id); } if (s === STATE.SEARCH) m.searched = []; if (was === STATE.SEARCH) m.points.unclaim(c.id);
      if (was === STATE.DOWN || s === STATE.DOWN) m.leaveCover(); if (!PASSIVE.has(s) && s !== STATE.COMBAT) m.calmFor = undefined;
    }
    m.decide(); c.ai.st = m.exec.id; if (PASSIVE.has(m.state) && !m.point) c.crouch = false;
  }
}

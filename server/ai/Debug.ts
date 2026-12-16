// Observabilidade da IA. Desligada em produção: só existe com DEV=1 ou AI_DEBUG=1 no servidor.
//   AI_LOG=1  escreve cada decisão no console, em texto estruturado (AI_LOG=json: uma linha JSON por evento)
//   tecla J   no jogo, mostra estado, agenda, tarefa, visão, sons, memória, caminhos, pontos e reservas (evento 'ai')
import { round2 as r2 } from '../../shared/math.js';
import { EV, PASSIVE } from './core/registry.js';

const ON = () => !!(process.env.DEV || process.env.AI_DEBUG), LOG = () => process.env.AI_LOG;
const NEAR = 42, EVERY = .15;

// texto no formato do exemplo da especificação
export function format(m, e) {
  const L = [`NPC: ${m.def.name}-${String(m.id).padStart(2, '0')}`, `Estado: ${m.state}`];
  if (e.ev === 'ESTADO') L.push(`Mudança: ${e.de} -> ${e.para}`); if (e.antes) L.push(`Agenda anterior: ${e.antes}`);
  const s = [...m.signals]; if (s.length) L.push(`Evento: ${s.join(', ')}`);
  if (e.agenda) L.push(`${e.ev === EV.START ? 'Agenda selecionada' : e.ev === EV.END ? 'Agenda concluída' : 'Agenda interrompida'}: ${e.agenda}`);
  if (e.motivo) L.push(`Motivo: ${e.motivo}`); const R = m.squad?.slots.list().filter(h => h.id === m.id).map(h => h.cat); if (R?.length) L.push(`Reserva: ${R.join(', ')}`);
  if (m.exec.taskName) L.push(`Tarefa atual: ${m.exec.taskName}`); return L.join('\n');
}
export class AiDebug {
  constructor(ai) { this.ai = ai; this.watchers = new Set(); this.t = 0; this.notes = []; }
  reset() { this.notes = []; }
  get enabled() { return ON(); }
  attach(m) { if (LOG()) m.trace = (mm, e) => console.log(LOG() === 'json' ? JSON.stringify(e) : format(mm, e) + '\n'); }
  note(e) { this.notes.push({ t: +this.ai.W.t.toFixed(2), ...e }); if (this.notes.length > 30) this.notes.shift(); if (LOG()) console.log(JSON.stringify(e)); }
  toggle(p) { if (!ON()) return false; if (this.watchers.delete(p.id)) p.sock.emit('ai', null); else this.watchers.add(p.id); return true; }
  // retrato de um NPC, para a tela e para os testes
  snapshot(m) {
    const c = m.npc, S = m.def.senses, now = m.now, passive = PASSIVE.has(m.state);
    return {
      id: m.id, arch: m.def.name, x: r2(c.x), z: r2(c.z), y: r2(c.y || 0), ang: r2(c.ang), state: m.state, sched: m.exec.id, task: m.exec.taskName, why: m.why,
      fov: passive ? S.fov : S.fovAlert, range: passive ? S.range : S.combat, squad: m.squad?.id || null, lead: m.squad?.leader === m, order: m.order ? m.order.id : null,
      mem: [...m.mem].map(r => [r.id, r2(r.x), r2(r.z), r2(m.mem.conf(r, now)), r.visible ? 1 : 0, r.src]), place: m.place ? [r2(m.place.x), r2(m.place.z), m.place.src] : null,
      path: m.path ? m.path.pts.slice(m.path.i).map(p => [r2(p.x), r2(p.z)]) : null, slots: m.squad ? m.squad.slots.list().filter(h => h.id === m.id).map(h => h.cat) : [],
      scores: m.scores.filter(s => !s.no).sort((a, b) => b.score - a.score).slice(0, 5).map(s => [s.id, Math.round(s.score)]), no: m.scores.filter(s => s.no && !s.no.startsWith('estado')).map(s => [s.id, s.no]),
      log: m.log.slice(-6).map(e => `${e.t.toFixed(1)} ${e.ev === 'ESTADO' ? `${e.de} → ${e.para}` : `${e.ev} ${e.agenda || ''}`}${e.motivo ? ` (${e.motivo})` : ''}`)
    };
  }
  update(dt) {
    if (!this.watchers.size || (this.t -= dt) > 0) return; this.t = EVERY; const ai = this.ai, G = ai.game;
    for (const id of this.watchers) {
      const p = G.players.get(id); if (!p) { this.watchers.delete(id); continue; } const c = p.char, near = q => Math.hypot(q.x - c.x, q.z - c.z) < NEAR;
      p.sock.emit('ai', {
        npcs: [...ai.minds.values()].filter(m => near(m.npc)).map(m => this.snapshot(m)),
        points: ai.points.list.filter(near).map(q => [r2(q.x), r2(q.z), r2(q.ang), q.uses.join('/'), q.occ.size, q.cap]), spots: [...ai.points.spots.values()].filter(near).map(s => [r2(s.x), r2(s.z)]),
        sounds: G.awareness.sounds.filter(near).map(s => [r2(s.x), r2(s.z), r2(s.r), s.cat]),
        squads: ai.squads.filter(s => s.members.some(m => near(m.npc))).map(s => ({ id: s.id, tag: s.tag, state: s.state, n: s.members.length, slots: s.slots.list().map(h => [h.cat, h.id]), ev: s.events.slice(-6).map(e => `${e.t.toFixed(1)} ${e.type} #${e.by}`) })),
        enc: ai.encounters.list.filter(x => near(x.def) || x.state === 'ativo').map(x => ({ id: x.def.id, state: x.state, stage: x.def.stages[x.i]?.name || null, x: x.def.x, z: x.def.z, w: x.def.w, d: x.def.d }))
      });
    }
  }
}

// Esquadrão: informação e coordenação compartilhadas. Não dá ordens: cada integrante escolhe a própria agenda.
import { Memory } from './Memory.js';
import { Slots } from './Slots.js';
import { Channel } from './Comms.js';
import { EV, STATE } from './registry.js';

const KEEP = 80;   // eventos guardados no barramento

export class Squad {
  constructor(id, cfg, clock, { tag = null, speak = () => { } } = {}) {
    this.id = id; this.cfg = cfg; this.clock = clock; this.tag = tag;
    this.members = []; this.mem = new Memory(cfg.persist ?? 10); this.seenDead = new Set(); this.points = new Set();
    this.events = []; this.seq = 0; this.channel = new Channel(speak);
    this.slots = new Slots(cfg.slots || {}, () => this.members.length, (op, cat, nid) => {
      this.publish(op === 'take' ? EV.TAKE : EV.FREE, nid, { reserva: cat });
      if (op === 'free') for (const m of this.members) if (m.id !== nid) m.signal('RESERVA_LIVRE');   // quem esperava pode decidir de novo
    });
  }
  get now() { return this.clock(); }
  get leader() { return this.members.find(m => m.state !== STATE.DOWN) || this.members[0] || null; }
  // estado do grupo: o mais grave entre os integrantes
  get state() { for (const s of [STATE.COMBAT, STATE.SEARCH, STATE.INVESTIGATE, STATE.ALERT, STATE.REGROUP, STATE.PATROL]) if (this.members.some(m => m.state === s)) return s; return STATE.IDLE; }
  add(m) { if (this.members.includes(m)) return; m.squad?.remove(m, 'trocou'); this.members.push(m); m.squad = this; m.busSeq = this.seq; this.publish(EV.JOIN, m.id, {}); }
  // saiu do grupo (morto, recrutado, removido): nada do que era dele fica preso
  remove(m, why = 'morto') {
    const i = this.members.indexOf(m); if (i < 0) return;
    m.exec.cancel('saiu do esquadrão'); this.members.splice(i, 1); this.slots.releaseAll(m.id); this.channel.drop(m.id); m.squad = null;
    this.publish(EV.LEAVE, m.id, { motivo: why, x: m.npc.x, z: m.npc.z });
    if (why === 'morto') for (const o of this.members) o.signal('COLEGA_CAIU');
  }
  publish(type, by, data) { this.events.push({ seq: ++this.seq, type, by, squad: this.id, t: this.now, data }); if (this.events.length > KEEP) this.events.shift(); }
  // eventos dos outros que já chegaram pelo rádio (há um atraso) e ainda não foram lidos por m
  read(m) {
    const out = [], lim = this.now - (this.cfg.radioDelay ?? .35);
    for (const e of this.events) { if (e.seq <= m.busSeq) continue; if (e.t > lim) break; m.busSeq = e.seq; if (e.by !== m.id) out.push(e); }
    return out;
  }
  // relato de um integrante: entra na memória coletiva e segue no barramento com origem, instante e confiança
  report(m, r) {
    const now = this.now, o = { id: r.id, ch: r.ch, x: r.x, y: r.y, z: r.z, t: r.visible ? now : r.t, src: r.src, conf: m.mem.conf(r, now), from: m.id };
    if (this.mem.put(o, now)) this.publish(EV.SEEN, m.id, o);
  }
  update(now) {
    for (const [, id] of this.slots.expire(now)) this.members.find(m => m.id === id)?.signal('RESERVA_EXPIRADA');
    this.mem.expire(now); this.channel.update(now);
  }
}

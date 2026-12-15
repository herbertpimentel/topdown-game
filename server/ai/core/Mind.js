// Mente de um NPC: estado geral, memória, condições, agenda atual e sorteio próprio (com semente).
// Não conhece o jogo; quem liga a mente ao mundo é o NpcBrain.
import { rng } from '../../../shared/math.js';
import { STATE, EV, condition, schedule } from './registry.js';
import { Memory } from './Memory.js';
import { Executor } from './Executor.js';
import { Channel } from './Comms.js';
import { select, reject } from './Selector.js';

const LOG = 24;

export class Mind {
  constructor(npc, def, seed, clock, speak = () => { }) {
    this.npc = npc; this.id = npc.id; this.def = def; this.clock = clock; this.R = rng(seed);
    this.state = STATE.IDLE; this.stateAt = clock(); this.mem = new Memory(def.memory.persist); this.enemy = null; this.place = null;   // place: lugar suspeito (som, corpo, vulto)
    this.conds = new Map(); this.signals = new Set(); this.inbox = new Set();
    this.squad = null; this.busSeq = 0; this.own = new Channel(speak); this.exec = new Executor(this); this.cool = new Map(); this.jit = new Map();
    this.order = null; this.log = []; this.scores = []; this.why = ''; this.wake = true; this.dirty = false; this.tThink = clock() + this.R() * .2; this.tSense = clock() + this.R() * .2; this.tDecide = 0;
    this.mv = [0, 0, 0];   // movimento pedido pela tarefa neste tick
    this.post = { x: npc.x, z: npc.z, y: npc.y, ang: npc.ang };
    this.mood = .85 + this.R() * .3;   // ritmo próprio: uns reagem mais rápido que outros
  }
  get now() { return this.clock(); }
  get stateT() { return this.now - this.stateAt; }
  /* ---------- sorteio ---------- */
  rand(a, b) { return a + this.R() * (b - a); }
  chance(p) { return this.R() < p; }
  val(v) { return Array.isArray(v) ? this.rand(v[0], v[1]) : v; }
  // variação pequena e estável da pontuação de cada agenda, sorteada de novo a cada decisão
  jitter(id) { let j = this.jit.get(id); if (j === undefined) this.jit.set(id, j = this.rand(0, this.def.temper.jitter ?? 3)); return j; }
  /* ---------- condições ---------- */
  is(name) { let v = this.conds.get(name); if (v === undefined) { v = this.signals.has(name) || !!condition(name)(this); this.conds.set(name, v); } return v; }
  signal(name) { this.inbox.add(name); this.wake = true; }
  // começa um pensamento: os sinais recebidos viram condições e o resto é reavaliado quando alguém perguntar
  refresh() { this.signals = this.inbox; this.inbox = new Set(); this.conds.clear(); }
  /* ---------- estado e agenda ---------- */
  setState(s, why = '') { if (s === this.state) return false; this.record('ESTADO', { de: this.state, para: s, motivo: why }); this.state = s; this.stateAt = this.now; this.conds.clear(); return true; }
  can(id) { return !reject(this, schedule(id)); }
  // interrompe se for preciso e escolhe de novo quando não há agenda ou chegou a hora de reconsiderar
  decide() {
    const x = this.exec, why = x.interrupted(); if (why) x.cancel(why);
    if (x.cur && (this.now < this.tDecide || x.age < x.cur.minT)) return;
    this.tDecide = this.now + this.val(this.def.temper.decide) * this.mood; this.jit.clear();
    for (let n = 0; n < 4; n++) {
      const r = select(this); this.scores = r.list; if (!r.id) { if (x.cur) x.cancel('nenhuma agenda serve'); return; }
      if (r.id === x.id) return;
      const motivo = why ? `${why}; maior utilidade (${r.score.toFixed(0)})` : `condições satisfeitas e maior utilidade (${r.score.toFixed(0)})`;
      this.why = motivo; if (x.start(r.id, motivo)) return;   // perdeu a disputa pela reserva: escolhe outra
      this.conds.clear();
    }
  }
  onScheduleEnd() { this.wake = true; this.dirty = true; }
  /* ---------- comunicação ---------- */
  emit(type, data) { if (this.squad) this.squad.publish(type, this.id, data); }
  get channel() { return this.squad ? this.squad.channel : this.own; }
  say(cat, valid) { const v = this.def.lines?.[cat]; return v ? this.channel.say(this, cat, v, this.now, valid) : false; }
  /* ---------- registro ---------- */
  record(ev, data) {
    const e = { t: +this.now.toFixed(2), npc: this.id, ev, estado: this.state, ...data }; this.log.push(e); if (this.log.length > LOG) this.log.shift();
    if (this.trace) this.trace(this, e);
  }
}

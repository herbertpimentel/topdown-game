// Executa uma agenda: uma tarefa por vez, na ordem. Cancelar, falhar ou concluir sempre devolve as reservas.
import { RUNNING, DONE, FAILED, EV, schedule, task } from './registry.js';

export class Executor {
  constructor(mind) { this.m = mind; this.cur = null; this.i = 0; this.d = null; this.t0 = 0; this.begun = false; this.armed = null; this.last = null; this.depth = 0; }
  get id() { return this.cur ? this.cur.id : null; }
  get taskName() { return this.cur ? this.cur.tasks[this.i]?.[0] || null : null; }
  get age() { return this.m.now - this.t0; }

  // ocupa as reservas e começa; devolve false (sem efeito nenhum) se alguma não estiver livre
  start(id, why = '') {
    const m = this.m, s = schedule(id);
    if (this.cur) this.cancel(`trocada por ${id}: ${why}`);
    if (s.slots.length && m.squad && !m.squad.slots.acquire(s.slots, m.id, m.now)) return false;
    this.cur = s; this.i = 0; this.begun = false; this.d = {}; this.t0 = m.now;
    if (s.cooldown) m.cool.set(id, m.now + m.val(s.cooldown));
    // condições que já valiam no início não interrompem; só depois de deixarem de valer e voltarem
    this.armed = new Set(s.interrupt.filter(c => !m.is(c)));
    m.record(EV.START, { agenda: id, antes: this.last, motivo: why }); this.last = id; m.emit(EV.START, { agenda: id });
    return true;
  }
  // motivo para parar, ou null
  interrupted() {
    const m = this.m, s = this.cur; if (!s) return null;
    if (!s.states.includes(m.state)) return `estado mudou para ${m.state}`;
    if (this.age > s.maxT) return 'tempo máximo';
    for (const c of s.slots) if (m.squad && !m.squad.slots.has(c, m.id)) return `reserva ${c} expirou`;
    for (const c of s.interrupt) { const on = m.is(c); if (on && this.armed.has(c)) return c; if (!on) this.armed.add(c); }
    return null;
  }
  tick(dt) {
    for (let n = 0; this.cur && n < 12; n++) {
      const step = this.cur.tasks[this.i]; if (!step) return this.close(EV.END, 'concluída');
      const T = task(step[0]), p = step[1] || {}; let r;
      if (!this.begun) { this.begun = true; this.d = {}; r = T.start ? T.start(this.m, p, this.d) : undefined; if (!this.cur) return; }
      if (r === undefined || r === RUNNING) r = T.update ? T.update(this.m, p, this.d, dt) : DONE;
      if (!this.cur || r === RUNNING) return;
      if (r === FAILED) { if (T.cancel) T.cancel(this.m, p, this.d); return this.fail(step[0]); }
      if (T.finish) T.finish(this.m, p, this.d);
      this.i++; this.begun = false;
    }
  }
  release() { const s = this.cur; this.cur = null; if (s.slots.length && this.m.squad) this.m.squad.slots.release(s.slots, this.m.id); this.m.onScheduleEnd(); }
  stopTask() { if (!this.begun) return; const step = this.cur.tasks[this.i]; if (!step) return; const T = task(step[0]); if (T.cancel) T.cancel(this.m, step[1] || {}, this.d); }
  close(ev, why) { const id = this.cur.id; this.release(); this.m.record(ev, { agenda: id, motivo: why }); this.m.emit(ev, { agenda: id }); }
  cancel(why) { if (!this.cur) return; this.stopTask(); this.close(EV.BREAK, why); }
  // falhou: descansa essa agenda um pouco e tenta a alternativa
  fail(taskName) {
    const m = this.m, s = this.cur, until = m.now + (s.retry ?? 2.5); this.close(EV.BREAK, `falhou em ${taskName}`);
    m.cool.set(s.id, Math.max(m.cool.get(s.id) || 0, until));
    if (s.onFail && this.depth < 3 && m.can(s.onFail)) { this.depth++; this.start(s.onFail, `alternativa de ${s.id}`); this.depth--; }
  }
}

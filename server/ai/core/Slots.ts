// Reservas estratégicas: recursos do esquadrão com capacidade limitada (quem ataca, quem flanqueia, quem investiga).
// defs: { categoria: { cap: número ou (tamanho do grupo) => número, ttl: segundos até expirar } }
export class Slots {
  constructor(defs, size, onChange = () => { }) { this.defs = defs; this.size = size; this.onChange = onChange; this.held = new Map(); }
  cap(cat) { const d = this.defs[cat]; if (!d) return Infinity; return typeof d.cap === 'function' ? d.cap(this.size()) : d.cap; }
  holders(cat) { let h = this.held.get(cat); if (!h) this.held.set(cat, h = new Map()); return h; }
  available(cat, id) { const h = this.holders(cat); return h.has(id) || h.size < this.cap(cat); }
  // tudo ou nada: ou consegue todas as categorias, ou não ocupa nenhuma
  acquire(cats, id, now) {
    if (!cats.every(c => this.available(c, id))) return false;
    for (const c of cats) { const h = this.holders(c); if (h.has(id)) continue; h.set(id, { t: now, exp: now + (this.defs[c]?.ttl ?? Infinity) }); this.onChange('take', c, id); }
    return true;
  }
  has(cat, id) { return this.holders(cat).has(id); }
  release(cats, id) { for (const c of cats) if (this.holders(c).delete(id)) this.onChange('free', c, id); }
  releaseAll(id) { this.release([...this.held.keys()], id); }
  // devolve [categoria, id] do que venceu (e já libera)
  expire(now) { const out = []; for (const [c, h] of this.held) for (const [id, s] of h) if (now >= s.exp) { h.delete(id); out.push([c, id]); this.onChange('free', c, id); } return out; }
  list() { const out = []; for (const [c, h] of this.held) for (const [id, s] of h) out.push({ cat: c, id, t: s.t, exp: s.exp }); return out; }
}

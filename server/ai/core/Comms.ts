// Comunicação que o jogador percebe: uma fila por canal (esquadrão, ou o próprio NPC quando está sozinho).
// Uma fala por vez; a mais importante primeiro; o que perdeu o sentido antes de ser dito é descartado.
// Categoria de fala (ver voices.js): { lines, prio, every, dur, ttl, radio, gesture, cut }
export class Channel {
  constructor(speak) { this.speak = speak; this.queue = []; this.cur = null; this.last = new Map(); this.lastLine = new Map(); }
  // valid(): ainda faz sentido dizer isso?
  say(m, cat, c, now, valid = () => true) {
    if (!c || now < (this.last.get(cat) ?? -1e9) + (c.every ?? 4) || this.queue.some(q => q.cat === cat)) return false;
    this.queue.push({ m, cat, c, valid, exp: now + (c.ttl ?? 1.5) }); return true;
  }
  update(now) {
    this.queue = this.queue.filter(q => now <= q.exp && !q.m.npc.dead && q.valid());
    if (this.cur && now >= this.cur.until) this.cur = null;
    if (this.cur && (this.cur.m.npc.dead || !this.cur.valid())) { if (this.cur.c.cut !== false) this.speak(this.cur.m, null); this.cur = null; }
    if (!this.queue.length) return;
    let q = this.queue[0]; for (const o of this.queue) if ((o.c.prio || 0) > (q.c.prio || 0)) q = o;
    if (this.cur) { if ((q.c.prio || 0) <= (this.cur.c.prio || 0) || this.cur.c.cut === false) return; this.speak(this.cur.m, null); }   // só interrompe quem é menos importante
    this.queue.splice(this.queue.indexOf(q), 1); this.last.set(q.cat, now);
    const L = q.c.lines, prev = this.lastLine.get(q.cat); let i = q.m.R() * L.length | 0; if (i === prev && L.length > 1) i = (i + 1) % L.length; this.lastLine.set(q.cat, i);
    this.cur = { m: q.m, c: q.c, cat: q.cat, valid: q.valid, until: now + (q.c.dur ?? 1.4) };
    this.speak(q.m, { cat: q.cat, text: L[i], radio: !!q.c.radio && !!q.m.squad, dur: q.c.dur ?? 1.4, gesture: q.c.gesture || 0 });
  }
  drop(id) { this.queue = this.queue.filter(q => q.m.id !== id); if (this.cur?.m.id === id) this.cur = null; }
}

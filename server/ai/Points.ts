// Pontos de comportamento: lugares onde a IA faz alguma coisa (patrulhar, vigiar, emboscar). Vêm da fase
// (prefab 'ai_point') e também são criados na hora para abrigos, para dois NPCs não disputarem o mesmo canto.
// Ponto: { id, tag, x, z, y, ang, uses: [comportamentos], cap, prio, when (condição para estar ativo), anim: { enter, stay, exit }, occ }
import { condition } from './core/registry.js';

export class Points {
  constructor(nav = null) { this.nav = nav; this.list = []; this.n = 1; this.spots = new Map(); }
  add(p) {
    const q = { id: p.id ?? 'P' + this.n++, tag: p.tag || null, x: p.x, z: p.z, y: p.y || 0, ang: p.ang ?? 0, uses: p.uses || ['guarda'], cap: p.cap || 1, prio: p.prio || 0, when: p.when || null, anim: p.anim || {}, squad: p.squad || null, off: !!p.off, occ: new Set() };
    this.list.push(q); return q;
  }
  remove(id) { const i = this.list.findIndex(p => p.id === id); if (i >= 0) this.list.splice(i, 1); }
  get(id) { return this.list.find(p => p.id === id); }
  // livre, ativo e com chão para pisar (um prop pode ter caído em cima)
  usable(p, m) { return !p.off && (p.occ.has(m.id) || p.occ.size < p.cap) && (!p.when || condition(p.when)(m)) && (p.y > .6 || !this.nav || this.nav.near(p.x, p.z, 2) >= 0); }
  // melhor ponto livre para um comportamento: prioridade narrativa primeiro, depois distância
  pick(m, { use = null, tag = null, max = 40, skip = null }) {
    let best = null, bs = -1e9;
    for (const p of this.list) {
      if ((use && !p.uses.includes(use)) || (tag && p.tag !== tag) || (p.squad && p.squad !== m.squad?.tag) || (skip && skip(p)) || !this.usable(p, m)) continue;
      const d = Math.hypot(p.x - m.npc.x, p.z - m.npc.z); if (d > max) continue; const s = p.prio * 10 - d; if (s > bs) { bs = s; best = p; }
    }
    return best;
  }
  occupy(p, id) { if (p.off || (!p.occ.has(id) && p.occ.size >= p.cap)) return false; p.occ.add(id); return true; }
  vacate(p, id) { p.occ.delete(id); }
  // abrigo escolhido na hora: reserva um raio em volta
  claim(id, x, z) { this.spots.set(id, { x, z }); }
  unclaim(id) { this.spots.delete(id); }
  taken(id, x, z, r = 1.3) { for (const [o, s] of this.spots) if (o !== id && Math.hypot(s.x - x, s.z - z) < r) return true; return false; }
  releaseAll(id) { this.unclaim(id); for (const p of this.list) p.occ.delete(id); }
}

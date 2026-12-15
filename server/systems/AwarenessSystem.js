// Eventos sonoros virtuais (não dependem do áudio do cliente) e os alertas que chegam ao corpo do NPC.
// Som: { seq, id, x, y, z, r (alcance), cat, t, by (quem fez, opcional), info (só em grito: o que o colega viu) }
// Categorias: tiro, explosao, impacto, porta, golpe, passo, voz. Quem ouve, e o que faz com isso, é a IA (server/ai/Senses.js).
import { pain } from '../ai/Senses.js';
import { PASSIVE } from '../ai/core/registry.js';

const LIFE = 1.2, STEP = { sprint: 8, walk: 2.2 };

export class AwarenessSystem {
  constructor(game) { this.game = game; this.reset(); }
  get W() { return this.game.world; }
  reset() { this.sounds = []; this.seq = 0; }
  noise(x, z, r, by = null, cat = by ? 'tiro' : 'impacto', extra = null) { const s = { seq: ++this.seq, id: 'S' + this.seq, x, y: by ? by.y || 0 : 0, z, r, cat, t: this.W.t, by, ...extra }; this.sounds.push(s); return s; }
  // grito de contato: quem é do mesmo lado e está perto fica sabendo, mesmo fora do esquadrão
  shout(m, rec) { const e = m.npc, r = m.def.senses.shout; if (r) this.noise(e.x, e.z, r, e, 'voz', { info: { id: rec.id, ch: rec.ch, x: rec.x, y: rec.y, z: rec.z, t: rec.t, conf: 1 } }); }
  // levou tiro, queimou, foi empurrado ou quase atingido: acorda. src: de onde veio (só uma ideia aproximada)
  alert(e, npc = false, src = null) {
    const m = this.game.ai?.mindOf(e); if (m) { pain(m, src); if (PASSIVE.has(m.state)) m.signal('ALERTADO'); }
    if (e.ai.idle) { e.ai.idle = false; if (!m) this.W.emit('a', e.id); }   // já não dá para abater em silêncio
  }
  update() {
    const W = this.W; while (this.sounds.length && W.t - this.sounds[0].t > LIFE) this.sounds.shift();
    // passos de quem anda de pé
    for (const c of W.chars) {
      if (c.team !== 'p' || c.dead || c.down) continue; const p = c.stepAt || (c.stepAt = { x: c.x, z: c.z });
      if (Math.hypot(c.x - p.x, c.z - p.z) < 1.7) continue; p.x = c.x; p.z = c.z; if (!c.crouch) this.noise(c.x, c.z, c.sprint ? STEP.sprint : STEP.walk, c, 'passo');
    }
  }
}

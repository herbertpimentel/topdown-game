// Eventos sonoros virtuais (não dependem do áudio do cliente) e os alertas que chegam ao corpo do NPC.
// Som: { seq, id, x, y, z, r (alcance), cat, t, by (quem fez, opcional), info (só em grito: o que o colega viu) }
// Categorias: tiro, explosao, impacto, porta, golpe, passo, voz, bala (impacto de tiro; src é quem atirou, que o som não revela). Quem ouve, e o que faz com isso, é a IA (server/ai/Senses.js).
import { pain } from '../ai/Senses.js';
import { PASSIVE } from '../ai/core/registry.js';
import { lightAt, isGrass, inGrass, exposure, IMPACT, impactNoise } from '../../shared/stealth.js';
import { boxDist } from '../../shared/math.js';
import { propType } from '../../shared/props.js';
import { can } from '../../shared/abilities.js';

const LIFE = 1.2, SHADE = .15, STEP = { sprint: 8, walk: 2.2 };

export class AwarenessSystem {
  constructor(game) { this.game = game; this.reset(); }
  get W() { return this.game.world; }
  reset() { this.sounds = []; this.seq = 0; }
  noise(x, z, r, by = null, cat = by ? 'tiro' : 'impacto', extra = null) { const s = { seq: ++this.seq, id: 'S' + this.seq, x, y: by ? by.y || 0 : 0, z, r, cat, t: this.W.t, by, ...extra }; this.sounds.push(s); return s; }
  // bala que acertou alguma coisa (m: material). Quem está perto se assusta; quem está longe só ouve a batida
  impact(c, x, z, y, m, dx, dz) {
    const L = c.hitSnd, t = this.W.t; if (L && t >= L.t && t - L.t < IMPACT.every && Math.hypot(x - L.x, z - L.z) < IMPACT.merge) return; c.hitSnd = { t, x, z };
    const b = c.y || 0; this.noise(x - dx * .15, z - dz * .15, impactNoise(m), null, 'bala', { y: y > b - .3 && y < b + 2.5 ? b : Math.max(0, y - 1.2), src: c });
  }
  // grito de contato: quem é do mesmo lado e está perto fica sabendo, mesmo fora do esquadrão
  shout(m, rec) { const e = m.npc, r = m.def.senses.shout; if (r) this.noise(e.x, e.z, r, e, 'voz', { info: { id: rec.id, ch: rec.ch, x: rec.x, y: rec.y, z: rec.z, t: rec.t, conf: 1 } }); }
  // levou tiro, queimou, foi empurrado ou quase atingido: acorda. src: de onde veio (só uma ideia aproximada)
  alert(e, npc = false, src = null) {
    const m = this.game.ai?.mindOf(e); if (m) { pain(m, src); if (PASSIVE.has(m.state)) m.signal('ALERTADO'); }
    if (e.ai.idle) { e.ai.idle = false; if (!m) this.W.emit('a', e.id); }   // já não dá para abater em silêncio
  }
  // quanto a luz e o mato escondem cada jogador (algumas vezes por segundo)
  shade() {
    const W = this.W; if (W.t < (this.shadeT || 0) && W.t > (this.shadeT || 0) - 1) return; this.shadeT = W.t + SHADE;
    const D = W.level.decos || []; if (this.decoN !== D.length || this.decoOf !== D) { this.decoN = D.length; this.decoOf = D; this.grass = D.filter(isGrass); }
    for (const c of W.chars) {
      if (!c.pid || c.dead) continue; const y = c.y || 0, low = !!(c.crouch || c.down), light = lightAt(W, c.x, y, c.z, this.game.env), grass = !c.car && inGrass(this.grass, c.x, y, c.z);
      const nook = low && light < .6 && W.obs.some(o => !propType(o).ghost && (o.y0 || 0) < y + .5 && o.h > y + .7 && Math.abs(o.x - c.x) < o.w / 2 + 1 && Math.abs(o.z - c.z) < o.d / 2 + 1 && boxDist(o, c.x, c.z) < .9);
      const k = c.car ? 1 : exposure({ light, grass, low, nook, moving: Math.hypot(c.vx || 0, c.vz || 0) > .6, lamp: c.lamp }); c.hid = { k: can(c, 'esconder') ? k : Math.max(1, k), light, grass };
    }
  }
  update() {
    this.shade();
    const W = this.W; while (this.sounds.length && W.t - this.sounds[0].t > LIFE) this.sounds.shift();
    // passos de quem anda de pé
    for (const c of W.chars) {
      if (c.team !== 'p' || c.dead || c.down || c.car) continue; const p = c.stepAt || (c.stepAt = { x: c.x, z: c.z });
      if (Math.hypot(c.x - p.x, c.z - p.z) < 1.7) continue; p.x = c.x; p.z = c.z; if (!c.crouch) this.noise(c.x, c.z, c.sprint ? STEP.sprint : STEP.walk, c, 'passo');
    }
  }
}

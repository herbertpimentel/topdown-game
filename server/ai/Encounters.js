// Encontros coordenados, configurados pela fase (prefab 'encounter'). Um encontro não move ninguém: dá a cada
// participante uma ordem (um ponto a ocupar e/ou bônus em certas agendas) e cada NPC segue decidindo sozinho,
// com os próprios sentidos e interrupções. Formato:
//   { id, x, z, w, d,                       região (usada pelo gatilho de região)
//     squad: 'etiqueta' | [etiquetas],      esquadrões participantes (opção sq dos prefabs)
//     trigger: { region: true } | { event: 'nome' } | { interact: 'cache' | 'door' | ..., r: 4 },
//     stages: [{ name, say, gesture, until, maxT,
//                roles: [{ n: 1 | 'resto', point: 'etiqueta', agendas: { Flanquear: 40 } }] }],
//     cancel: ['contato'], once: true }
// until e cancel usam CHECKS. A etapa passa quando until vale ou quando maxT acaba.
import { EV, STATE } from './core/registry.js';

const alive = p => p.filter(m => m.state !== STATE.DOWN);
export const CHECKS = {
  prontos: x => { const p = alive(x.people).filter(m => m.order?.point); return !p.length || p.every(m => m.order.ready); },
  contato: x => x.people.some(m => m.enemy?.visible),
  combate: x => x.people.some(m => m.state === STATE.COMBAT),
  inimigo_na_regiao: (x, G) => [...G.players.values()].some(p => p.alive && x.inside(p.char)),
  inimigo_fora: (x, G) => ![...G.players.values()].some(p => p.alive && x.inside(p.char)),
  sem_inimigo: x => !x.people.some(m => m.state === STATE.COMBAT || m.state === STATE.SEARCH),
  baixas: x => x.people.length <= x.start / 2
};
export const defineCheck = (name, fn) => { CHECKS[name] = fn; };

class Encounter {
  constructor(def) { this.def = def; this.state = 'armado'; this.people = []; this.i = -1; this.t = 0; this.start = 0; }
  inside(c) { const D = this.def; return Math.abs(c.x - D.x) < D.w / 2 && Math.abs(c.z - D.z) < D.d / 2; }
}

export class Encounters {
  constructor(ai) { this.ai = ai; this.list = []; this.fired = []; }
  get G() { return this.ai.game; }
  add(def) {
    for (const s of def.stages) for (const c of [s.until].flat().filter(Boolean)) if (!CHECKS[c]) throw new Error('verificação desconhecida no encontro: ' + c);
    const x = new Encounter(def); this.list.push(x); return x;
  }
  get(id) { return this.list.find(x => x.def.id === id); }
  // acontecimento narrativo ou interação: { interact: nome, x, z }
  fire(event, data = {}) { this.fired.push({ event, ...data }); }
  triggered(x) {
    const T = x.def.trigger || { region: true };
    if (T.region) return CHECKS.inimigo_na_regiao(x, this.G);
    return this.fired.some(f => T.event ? f.event === T.event : T.interact && f.event === 'interact' && f.name === T.interact && Math.hypot(f.x - x.def.x, f.z - x.def.z) < (T.r || 4));
  }
  update(dt) {
    for (const x of this.list) {
      if (x.state === 'armado') { if (this.triggered(x)) this.begin(x); continue; } if (x.state !== 'ativo') continue;
      x.people = x.people.filter(m => !m.npc.dead && this.ai.minds.has(m.id)); if (!x.people.length) { this.end(x, 'cancelado', 'sem integrantes'); continue; }
      const bad = (x.def.cancel || []).find(c => CHECKS[c](x, this.G)); if (bad) { this.end(x, 'cancelado', bad); continue; }
      const S = x.def.stages[x.i]; x.t += dt;
      if ([S.until].flat().filter(Boolean).some(c => CHECKS[c](x, this.G)) || x.t >= (S.maxT ?? 12)) this.next(x);
      else if (x.lost !== x.people.length) this.assign(x);   // alguém saiu: redistribui os papéis
    }
    this.fired.length = 0;
  }
  begin(x) {
    const tags = [x.def.squad].flat().filter(Boolean), squads = this.ai.squads.filter(s => tags.includes(s.tag)); x.squads = squads; x.people = squads.flatMap(s => [...s.members]); if (!x.people.length) { x.state = 'cancelado'; return; }
    x.state = 'ativo'; x.start = x.people.length; for (const s of squads) s.publish(EV.ENCOUNTER, 0, { encontro: x.def.id }); for (const m of x.people) m.signal('ENCONTRO_ATIVADO'); this.next(x);
  }
  next(x) {
    for (const m of x.people) if (m.order?.enc === x) m.order.released = true; if (++x.i >= x.def.stages.length) { this.end(x, 'concluido', 'todas as etapas'); return; }
    x.t = 0; const S = x.def.stages[x.i]; for (const m of x.people) m.order = null; this.assign(x);
    const L = alive(x.people)[0]; if (S.say && L) L.say(S.say); if (S.gesture) for (const m of alive(x.people)) m.gesture(S.gesture);   // gesto sincronizado do grupo
  }
  // distribui os papéis: quem já tem um papel válido fica nele; os pontos vão para quem está mais perto
  assign(x) {
    const S = x.def.stages[x.i]; x.lost = x.people.length; const free = alive(x.people).filter(m => !m.order || m.order.enc !== x);
    (S.roles || []).forEach((r, k) => {
      const have = x.people.filter(m => m.order?.enc === x && m.order.role === k).length; let need = (r.n === 'resto' ? Infinity : r.n ?? 1) - have; const P = r.point && this.ai.points.list.filter(p => p.tag === r.point);
      if (P && P.length) free.sort((a, b) => Math.min(...P.map(p => Math.hypot(p.x - a.npc.x, p.z - a.npc.z))) - Math.min(...P.map(p => Math.hypot(p.x - b.npc.x, p.z - b.npc.z))));
      while (need-- > 0 && free.length) { const m = free.shift(); m.order = { enc: x, id: x.def.id, role: k, point: r.point || null, agendas: r.agendas || null, ready: false, released: false }; m.signal('ORDEM_NOVA'); }
    });
  }
  // acabou: todo mundo volta a ser autônomo
  end(x, state, why) { x.state = state; x.why = why; for (const m of x.people) if (m.order?.enc === x) { m.order = null; m.wake = true; } this.ai.debug.note({ ev: 'ENCONTRO', id: x.def.id, estado: state, motivo: why }); if (x.def.once === false && state === 'concluido') { x.state = 'armado'; x.i = -1; } }
}

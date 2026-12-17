// Missões: uma fila de etapas. Cada etapa tem texto, lugar no mapa e a condição que a encerra; quando ela vale, a missão anda
// sozinha (se a condição já valia, pula: pegar o fusível antes da hora não trava nada).
//   { n: nome, side: true (secundária), stages: [{ id, t: objetivo, at: 'lugar' | 'npc:id' | 'prop:sid', until, do }], do: efeitos no fim }
import { check, run } from './rules.js';

export class Quests {
  constructor(T) { this.T = T; }
  def(id) { return this.T.chapter.quests[id]; }
  start(id) {
    const S = this.T.state; if (S.quests.has(id)) return;
    S.quests.set(id, { stage: this.def(id).stages[0].id, done: false }); this.T.notify('quest', this.def(id).n);
  }
  goto(id, st) { const q = this.T.state.quests.get(id); if (q && !q.done && q.stage !== st) { this.T.need(this.def(id).stages.some(s => s.id === st), 'etapa', `${id}.${st}`); q.stage = st; this.T.touch(); } }
  finish(id, p = null) {
    const q = this.T.state.quests.get(id); if (!q || q.done) return;
    q.done = true; this.T.notify('done', this.def(id).n); run(this.T, p, this.def(id).do);
  }
  // avança tudo o que já pode avançar; true = algo mudou
  advance() {
    let moved = false;
    for (const [id, q] of this.T.state.quests) for (let n = 0; !q.done && n < 50; n++) {
      const D = this.def(id), i = D.stages.findIndex(s => s.id === q.stage), s = D.stages[i]; if (!s.until || !check(this.T, s.until)) break;
      moved = true; const next = D.stages[i + 1]; if (next) q.stage = next.id; run(this.T, null, s.do); if (!next) this.finish(id);
    }
    return moved;
  }
  view() {
    return [...this.T.state.quests].map(([id, q]) => { const D = this.def(id), s = D.stages.find(s => s.id === q.stage); return { id, n: D.n, side: !!D.side, done: q.done, t: q.done ? '' : s.t, at: q.done ? null : this.T.place(s.at) }; });
  }
}

// Diálogo: uma conversa por jogador, conduzida pelo servidor (o cliente só recebe a fala atual e as respostas possíveis).
//   talks: { npc: { start: [{ when, go }], nodes: { id: { t: fala ou [falas], who, do, opts: [{ t, go, when, do, once }], go } } } }
// start: a primeira entrada cuja condição vale decide onde a conversa começa. Nó sem opts e sem go encerra.
import { check, run } from './rules.js';

const FAR = 4;   // quem se afasta encerra a conversa

export class Dialogue {
  constructor(T) { this.T = T; this.open = new Map(); }
  talk(p, npc) {
    const D = this.T.chapter.talks[npc], s = D?.start.find(s => check(this.T, s.when)); if (!s) return;
    this.open.set(p.id, { npc, hp: p.char.hp, node: null, opts: [] }); this.enter(p, s.go);
  }
  enter(p, id) {
    const T = this.T, V = this.open.get(p.id), N = T.chapter.talks[V.npc].nodes[id]; if (!N) { this.close(p); T.need(N, 'nó', `${V.npc}.${id}`); }
    V.node = id; run(T, p, N.do); if (this.open.get(p.id) !== V) return;   // um efeito pode ter fechado a conversa (enigma, fim)
    const all = N.opts || []; V.opts = all.map((o, i) => [i, o]).filter(([i, o]) => check(T, o.when) && !(o.once && T.state.once.has(`fala:${V.npc}.${id}.${i}`)));
    p.sock.emit('dlg', { n: id, npc: T.npcs.get(V.npc)?.id || 0, who: (T.chapter.npcs[N.who] || T.chapter.npcs[V.npc]).n, t: [N.t].flat(), o: V.opts.map(([, o]) => o.t), more: !V.opts.length && !!N.go });
  }
  // resposta do cliente: o nó a que ela se refere (a atrasada é ignorada) e o índice da opção, ou nada para continuar
  answer(p, node, i) {
    const T = this.T, V = this.open.get(p.id); if (!V || V.node !== node) return; const N = T.chapter.talks[V.npc].nodes[V.node];
    if (!V.opts.length) return N.go ? this.enter(p, N.go) : this.close(p);
    const e = V.opts[i]; if (!e) return; const [k, o] = e;
    if (o.once) T.state.once.add(`fala:${V.npc}.${V.node}.${k}`);
    run(T, p, o.do); if (this.open.get(p.id) !== V) return; o.go ? this.enter(p, o.go) : this.close(p);
  }
  close(p) { if (this.open.delete(p.id)) p.sock.emit('dlg', null); }
  // longe, ferido ou caído: a conversa acaba
  update() {
    for (const [id, V] of this.open) {
      const p = this.T.game.players.get(id), n = this.T.npcs.get(V.npc); if (!p) { this.open.delete(id); continue; }
      const c = p.char; if (c.dead || c.down || c.hp < V.hp - .5 || !n || Math.hypot(c.x - n.x, c.z - n.z) > FAR) this.close(p); else V.hp = c.hp;
    }
  }
}

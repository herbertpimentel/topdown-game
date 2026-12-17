// Enigmas. Cada tipo é um objeto com as suas regras; o capítulo só dá os dados:
//   codigo     { n, code: '7891', hint, do, fail }                         teclado numérico, abre na tela de quem usa
//   sequencia  { props: [sids], order: [sids], hint, do, fail }            alavancas na ordem certa; errou, voltam todas
// do: efeitos ao resolver; fail: ao errar. Tipo novo: uma entrada em TYPES. O cliente nunca recebe a solução.
import { run } from './rules.js';

export const TYPES = {
  codigo: {
    check: P => /^\d{1,8}$/.test(P.code),
    view: P => ({ k: 'codigo', len: P.code.length }),
    answer: (P, S, v) => String(v) === P.code
  },
  sequencia: {
    check: P => P.order.length > 0 && P.order.every(s => P.props.includes(s)),
    // uma alavanca foi puxada: true = resolveu, false = errou, null = certo até aqui
    pulled(P, S, sid) { const at = S.at || 0; if (P.order[at] !== sid) { S.at = 0; return false; } S.at = at + 1; return S.at === P.order.length ? true : null; }
  }
};

export class Puzzles {
  constructor(T) { this.T = T; this.using = new Map(); }
  def(id) { return this.T.chapter.puzzles[id]; }
  // abre o painel do enigma na tela do jogador
  open(p, id) {
    const P = this.T.need(this.def(id), 'enigma', id), V = TYPES[P.type].view; if (!V) return;
    if (this.T.state.puzzle(id).solved) { p.toast('Já está liberado'); return; }
    this.using.set(p.id, id); p.sock.emit('pz', { id, n: P.n, hint: P.hint || '', ...V(P) });
  }
  answer(p, v) {
    const id = this.using.get(p.id); if (!id) return; const P = this.def(id), S = this.T.state.puzzle(id); if (S.solved || !TYPES[P.type].answer) return;
    const ok = TYPES[P.type].answer(P, S, v); p.sock.emit('pzr', ok); if (ok) { this.close(p); this.solve(id, p); } else run(this.T, p, P.fail);
  }
  close(p) { this.using.delete(p.id); }
  solve(id, p) { const S = this.T.state.puzzle(id); if (S.solved) return; S.solved = true; run(this.T, p, this.def(id).do); this.T.touch(); }
  // um objeto que faz parte de uma sequência foi usado
  pulled(p, sid) {
    for (const [id, P] of Object.entries(this.T.chapter.puzzles || {})) {
      if (!P.props?.includes(sid)) continue; const S = this.T.state.puzzle(id); if (S.solved) return; const r = TYPES[P.type].pulled(P, S, sid);
      if (r === true) this.solve(id, p); else if (r === false) { this.T.W.later(.45, () => { S.at = 0; for (const s of P.props) if (this.T.sids.has(s)) this.T.setProp(s, null, false); }); run(this.T, p, P.fail); }
    }
  }
}

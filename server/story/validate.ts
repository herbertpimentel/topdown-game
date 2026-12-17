// Confere um capítulo: todo nome citado (item, missão, etapa, lugar, objeto, personagem, texto, enigma, nó de diálogo) precisa existir.
// Devolve a lista de erros. Roda nos testes e quando o capítulo é carregado, para o erro de digitação aparecer na hora.
import { CONDITIONS, EFFECTS } from './rules.js';
import { TYPES } from './Puzzles.js';
import { npcNames } from '../../shared/npcs.js';

export function validate(C, L, unit = null) {
  const bad = [], sids = new Set(L.obs.map(o => o.sid).filter(Boolean)), has = (o, k) => !!o && Object.hasOwn(o, k);
  const need = (ok, at, what) => { if (!ok) bad.push(`${at}: ${what}`); };
  const ref = { item: (k, at) => need(has(C.items, k), at, 'item desconhecido ' + k), quest: (k, at) => need(has(C.quests, k), at, 'missão desconhecida ' + k), spot: (k, at) => need(has(L.spots, k), at, 'lugar desconhecido ' + k), sid: (k, at) => need(sids.has(k), at, 'objeto sem sid na fase ' + k),
    npc: (k, at) => need(has(C.npcs, k), at, 'personagem desconhecido ' + k), doc: (k, at) => need(has(C.docs, k), at, 'texto desconhecido ' + k), puzzle: (k, at) => need(has(C.puzzles, k), at, 'enigma desconhecido ' + k),
    stage: (q, s, at) => { ref.quest(q, at); need(C.quests[q]?.stages.some(x => x.id === s), at, `etapa desconhecida ${q}.${s}`); } };
  const set = new Set(), asked = [];   // marcas ligadas e marcas perguntadas
  const when = (w, at) => {
    if (!w) return; if (Array.isArray(w)) return w.forEach(x => when(x, at)); if (w.any) return w.any.forEach(x => when(x, at)); if (w[0] === '!') return when(w.slice(1), at);
    const i = w.indexOf(':'); if (i < 0) { asked.push([w, at]); return; } const k = w.slice(0, i), v = w.slice(i + 1); if (!CONDITIONS[k]) return need(false, at, 'condição desconhecida ' + k);
    if (k === 'stage') ref.stage(...v.split('.'), at); else (ref[{ had: 'item', done: 'quest', clear: 'spot', solved: 'puzzle' }[k] || k])(v, at);
  };
  const ARG = { give: 'item', take: 'item', quest: 'quest', done: 'quest', open: 'sid', close: 'sid', unlock: 'sid', read: 'doc', puzzle: 'puzzle', say: 'npc', spawn: 'spot', noise: 'spot', checkpoint: 'spot', effect: 'spot' };
  const fx = (list, at) => { for (const [k, a, b] of list || []) { if (!EFFECTS[k]) { need(false, at, 'efeito desconhecido ' + k); continue; } if (k === 'flag') set.add(a); if (k === 'stage') ref.stage(a, b, at); else if (ARG[k]) ref[ARG[k]](a, at); if (k === 'spawn') need(npcNames().includes(b) || unit?.(b), at, 'inimigo desconhecido ' + b); } };
  const place = (a, at) => { if (!a) return; const [k, v] = a.includes(':') ? a.split(':') : ['spot', a]; need(['spot', 'npc', 'prop'].includes(k), at, 'lugar inválido ' + a); (k === 'prop' ? ref.sid : ref[k])?.(v, at); };

  fx(C.start, 'start');
  for (const [id, Q] of Object.entries(C.quests)) { fx(Q.do, 'missão ' + id); for (const s of Q.stages) { const at = `missão ${id}.${s.id}`; when(s.until, at); fx(s.do, at); place(s.at, at); } }
  for (const [id, D] of Object.entries(C.talks)) {
    ref.npc(id, 'diálogo'); need(D.start.some(s => !s.when), 'diálogo ' + id, 'start precisa de uma entrada sem condição no fim');
    const to = (n, at) => need(has(D.nodes, n), at, 'nó desconhecido ' + n); for (const s of D.start) { when(s.when, 'diálogo ' + id); to(s.go, 'diálogo ' + id); }
    for (const [n, N] of Object.entries(D.nodes)) { const at = `diálogo ${id}.${n}`; need(N.t?.length, at, 'sem fala'); if (N.who) ref.npc(N.who, at); fx(N.do, at); if (N.go) to(N.go, at); for (const o of N.opts || []) { when(o.when, at); fx(o.do, at); if (o.go) to(o.go, at); } need(!N.opts || N.opts.some(o => !o.when && !o.once), at, 'nenhuma resposta sempre disponível'); }
  }
  for (const [sid, A] of Object.entries(C.props)) { const at = 'objeto ' + sid; ref.sid(sid, at); for (const R of Object.values(A).flat()) { when(R.when, at); fx(R.do, at); fx(R.else, at); } }
  for (const [i, t] of (C.triggers || []).entries()) { const at = 'gatilho ' + i; if (t.in) ref.spot(t.in, at); when(t.when, at); fx(t.do, at); }
  for (const [id, P] of Object.entries(C.puzzles || {})) { const at = 'enigma ' + id; need(TYPES[P.type], at, 'tipo desconhecido ' + P.type); need(!TYPES[P.type] || TYPES[P.type].check(P), at, 'dados inválidos'); for (const s of P.props || []) ref.sid(s, at); fx(P.do, at); fx(P.fail, at); }
  for (const n of L.npcs) ref.npc(n.id, 'fase'); for (const k of L.pickups) if (k.kind.startsWith('q:')) ref.item(k.kind.slice(2), 'fase');
  for (const o of L.obs) if (o.lock) { if (o.lock.item) ref.item(o.lock.item, 'tranca de ' + o.sid); when(o.lock.flag, 'tranca de ' + o.sid); }
  for (const [f, at] of asked) need(set.has(f), at, 'marca que ninguém liga ' + f);
  return bad;
}

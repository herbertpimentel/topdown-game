// Escolhe a agenda: primeiro as condições obrigatórias, depois a pontuação de utilidade.
//   pontos = prioridade + bônus das condições + ajuste do arquétipo (bias) + ordem do encontro + continuidade + variação
import { schedule } from './registry.js';

export const CONTINUITY = 12;   // a agenda atual só perde para outra bem melhor

export function reject(m, s) {
  if (!s.states.includes(m.state)) return `estado ${m.state}`;
  if ((m.cool.get(s.id) || 0) > m.now && m.exec.id !== s.id) return 'em intervalo';
  for (const c of s.when) if (!m.is(c)) return `falta ${c}`;
  for (const c of s.unless) if (m.is(c)) return `impede ${c}`;
  if (m.squad) for (const c of s.slots) if (!m.squad.slots.available(c, m.id)) return `reserva ${c} ocupada`;
  return null;
}
export function scoreOf(m, s) {
  let v = s.prio + (m.def.bias?.[s.id] || 0) + (m.order?.agendas?.[s.id] || 0);
  for (const c in s.bonus) if (m.is(c)) v += s.bonus[c];
  if (m.exec.id === s.id) v += m.def.continuity ?? CONTINUITY;
  return v + m.jitter(s.id);
}
// devolve { id, score, list }; list guarda todas as candidatas, para a depuração
export function select(m) {
  const list = []; let best = null;
  for (const id of m.def.schedules) {
    const s = schedule(id), no = reject(m, s), score = no ? -1 : scoreOf(m, s); list.push({ id, score, no });
    if (!no && (!best || score > best.score)) best = { id, score };
  }
  return { id: best?.id || null, score: best?.score ?? 0, list };
}

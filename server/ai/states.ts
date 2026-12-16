// Estado geral: delimita quais agendas podem rodar. Muda por condições, memória e tempo, nunca por uma ação específica.
import { STATE as S, PASSIVE } from './core/registry.js';

const ENTER = .5;   // confiança para entrar em combate (para sair, ver STALE na memória)

export function nextState(m) {
  const c = m.npc, s = m.state, T = m.def.temper, E = m.enemy;
  if (c.down && !c.crawl) return [S.DOWN, 'caído'];
  if (E && !E.checked && (E.visible || m.mem.conf(E, m.now) >= (s === S.COMBAT ? .35 : ENTER))) return [S.COMBAT, E.visible ? 'inimigo visível' : `informação por ${E.src}`];
  if (s === S.DOWN) return [S.ALERT, 'levantou'];
  if (s === S.COMBAT) {
    if (m.lastKnown && !m.lastKnown.inf) { m.searchFor = m.rand(...T.search); return [S.SEARCH, 'perdeu o inimigo']; }
    return [S.ALERT, 'ameaça acabou'];
  }
  if (s === S.SEARCH) { if (m.stateT < m.searchFor) return [s]; m.lastKnown = null; m.place = null; return [S.ALERT, 'desistiu de procurar']; }
  if (m.place) return [S.INVESTIGATE, `${m.place.src} percebido`];
  if (s === S.INVESTIGATE) return [S.ALERT, 'lugar verificado'];
  if (m.order?.point && !m.order.released) return [S.ALERT, 'encontro'];
  if (s === S.ALERT) {
    m.calmFor ??= m.rand(...T.calm); if (m.stateT < m.calmFor) return [s]; m.calmFor = undefined;
    return (c.y || 0) < .6 && (m.is('LIDER_LONGE') || m.is('LONGE_DO_POSTO')) ? [S.REGROUP, 'voltando ao lugar'] : [S.IDLE, 'tudo calmo'];
  }
  if (s === S.REGROUP) return m.stateT > 30 || (!m.is('LONGE_DO_POSTO') && m.stateT > 1) ? [S.IDLE, 'de volta'] : [s];
  if (PASSIVE.has(s)) {
    if (m.is('ALERTADO') || m.is('FERIDO') || !c.ai.idle) return [S.ALERT, 'alertado'];
    return m.def.behaviors.includes('patrulha') && (m.is('SOU_LIDER') ? m.is('TEM_PATRULHA') : m.squad.state === S.PATROL) ? [S.PATROL, 'há ronda para fazer'] : [S.IDLE, 'em guarda'];
  }
  return [s];
}
// quem é a ameaça agora: perto e visível primeiro. Infectado só conta para quem está armado se estiver à vista e perto
export function pickEnemy(m) {
  const e = m.npc, now = m.now; let best = null, bs = 1e9;
  for (const r of m.mem) {
    const p = r.visible ? r.ch : r, d = Math.hypot(p.x - e.x, p.z - e.z), k = m.mem.conf(r, now); if (k < .2) continue;
    if (!e.inf && r.inf && !(r.visible && d < 14)) continue;
    const sc = d - (r.visible ? 8 : 0) + (1 - k) * 12 + (e.inf ? Math.abs((p.y || 0) - (e.y || 0)) * 3 : r.inf ? (d < 6 ? -8 : 4) : 0) + (r.checked ? 20 : 0); if (sc < bs) { bs = sc; best = r; }
  }
  m.enemy = best; if (best && !best.inf && !best.checked) m.lastKnown = { x: best.x, y: best.y, z: best.z, vx: best.vx, vz: best.vz, t: best.t, checked: false }; else if (best?.checked && m.lastKnown) m.lastKnown.checked = true;
  return best;
}

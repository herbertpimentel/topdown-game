// Condições do jogo: propriedades verificáveis que as agendas usam para começar, pontuar e parar.
import { GR } from '../../shared/config.js';
import { npcWeapon } from '../../shared/weapons.js';
import { covered } from '../../shared/physics.js';
import { can } from '../../shared/abilities.js';
import { defineCondition as C, defineSignal as S, STATE } from './core/registry.js';
import { STALE } from './core/Memory.js';
import { coverValid, throwClear } from './Tactics.js';
import { inReach } from './tasks/bite.js';

export const dist = (m, p) => Math.hypot(p.x - m.npc.x, p.z - m.npc.z);
const foe = m => m.enemy, human = m => m.enemy && !m.enemy.inf ? m.enemy : null, conf = m => m.mem.conf(m.enemy, m.now);
const mates = m => m.squad ? m.squad.members.filter(o => o !== m && o.state !== STATE.DOWN) : [];

/* ---------- sinais: valem durante um pensamento, logo depois do acontecimento ---------- */
for (const s of ['INIMIGO_NOVO', 'INIMIGO_SUMIU', 'SOM_PERCEBIDO', 'LUZ_PERCEBIDA', 'CORPO_VISTO', 'RELATO_RECEBIDO', 'FERIDO', 'TIRO_PERTO', 'ALERTADO', 'COLEGA_CAIU', 'RESERVA_LIVRE', 'RESERVA_EXPIRADA', 'ENCONTRO_ATIVADO', 'SEM_CAMINHO', 'ORDEM_NOVA']) S(s);

/* ---------- inimigo ---------- */
C('TEM_INIMIGO', m => !!foe(m));
C('INIMIGO_VISIVEL', m => !!foe(m)?.visible);
C('INIMIGO_CONHECIDO', m => !!human(m) && conf(m) >= STALE && !m.enemy.checked);
C('INFO_DESATUALIZADA', m => !!foe(m) && conf(m) < STALE);
C('PERDIDO_HA_POUCO', m => !!human(m) && !m.enemy.visible && !m.enemy.checked && m.now - m.enemy.t < 4);
C('VISTO_POR_MIM', m => m.seenAt !== undefined);
C('ALVO_INFECTADO', m => !!foe(m)?.inf && m.enemy.visible);
C('INFECTADO_PERTO', m => { for (const r of m.mem) if (r.inf && r.visible && dist(m, r.ch) < 6 && !m.npc.inf) return true; return false; });
C('INIMIGO_PERTO', m => !!foe(m) && dist(m, m.enemy) < 6);
C('INIMIGO_LONGE', m => !!foe(m) && dist(m, m.enemy) > 14);
C('FORA_DO_ALCANCE', m => !!foe(m) && !m.npc.inf && dist(m, m.enemy) > npcWeapon(m.npc.weapon).want[1] + 4);
C('INIMIGO_ABRIGADO', m => !!human(m) && m.enemy.visible && covered(m.enemy.ch));
C('PRESA_AO_ALCANCE', m => !!foe(m)?.visible && inReach(m.npc, m.enemy.ch));
/* ---------- arma e corpo ---------- */
C('ARMADO', m => !m.npc.inf && !m.npc.disarmed && can(m.npc, 'atirar'));
C('DESARMADO', m => !!m.npc.disarmed);
C('RECARREGANDO', m => m.npc.rl > 0);
C('ARMA_DE_INVESTIDA', m => !!m.npc.weapon && (npcWeapon(m.npc.weapon).rush || 0) > 0);
C('ARMA_DE_PRECISAO', m => !!m.npc.weapon && (npcWeapon(m.npc.weapon).sight || 0) > 25);
C('SUPRIMIDO', m => m.npc.ai.sup > 0);
C('VIDA_BAIXA', m => m.npc.hp < m.npc.max * .45);
C('DERRUBADO', m => m.npc.knock > 0);
C('NO_ALTO', m => (m.npc.y || 0) > .6);
C('GRANADA_PERTO', m => m.W.grenades.some(g => !g.rock && m.npc.isHostileTo(g.src) && dist(m, g) < GR + .8));
C('PODE_GRANADA', m => {
  const e = human(m); if (!e || (m.npc.y || 0) > .6 || m.now < (m.tGrenade ??= m.now + m.rand(5, 10))) return false; const d = dist(m, e); if (d < 6 || d > 13) return false;
  if (!(e.visible ? covered(e.ch) : m.now - e.t > 1.2 && m.now - e.t < 7)) return false;
  if (m.W.chars.some(o => o !== m.npc && !o.dead && !m.npc.isHostileTo(o) && Math.hypot(o.x - e.x, o.z - e.z) < GR + .7)) return false;   // não em cima dos nossos
  return throwClear(m.W, m.npc, e.x, e.z);
});
/* ---------- abrigo ---------- */
C('EM_COBERTURA', m => !!m.cover && dist(m, m.cover) < 1.7 && m.W.obs.includes(m.cover.o) && (!m.enemy || coverValid(m.cover.o, m.cover.x, m.cover.z, m.enemy.x, m.enemy.z)));
/* ---------- grupo ---------- */
C('TEM_ESQUADRAO', m => mates(m).length > 0);
C('SOU_LIDER', m => !m.squad || m.squad.leader === m);
C('SEGUE_LIDER', m => !!m.squad && m.squad.leader !== m && m.squad.state !== STATE.IDLE);
C('LIDER_LONGE', m => !!m.squad && m.squad.leader !== m && Math.abs((m.squad.leader.npc.y || 0) - (m.npc.y || 0)) < 1 && dist(m, m.squad.leader.npc) > 4.5);
C('COLEGA_ATACANDO', m => !!m.squad && [...m.squad.slots.holders('ataque').keys(), ...m.squad.slots.holders('supressao').keys()].some(id => id !== m.id));
C('COLEGA_FLANQUEANDO', m => !!m.squad && [...m.squad.slots.holders('flanco').keys()].some(id => id !== m.id));
C('COLEGA_VENDO', m => mates(m).some(o => [...o.mem].some(r => r.visible)));
/* ---------- suspeita e lugar ---------- */
C('SUSPEITA', m => m.npc.ai.sus > .3);
C('LUGAR_SUSPEITO', m => !!m.place);
C('LUGAR_PERTO', m => !!m.place && dist(m, m.place) < 22);
C('SOM_FORTE', m => !!m.place && m.place.src === 'som' && m.place.cat !== 'passo');
C('ULTIMA_POSICAO', m => !!m.lastKnown && !m.lastKnown.checked);
C('LONGE_DO_POSTO', m => Math.abs((m.post.y || 0) - (m.npc.y || 0)) < 1 && dist(m, m.post) > 2.5);
/* ---------- pontos e encontros ---------- */
C('TEM_PATRULHA', m => !(m.npc.y > .6) && !!m.points.pick(m, { use: 'patrulha', max: 45, skip: p => p.id === m.lastPoint }));
C('TEM_VIGIA', m => !!m.points.pick(m, { use: 'guarda', max: 18 }));
C('ORDEM_PONTO', m => !!m.order?.point && !m.order.released);
C('ORDEM_CUMPRIDA', m => !!m.order?.ready);
C('ENCONTRO_LIBERADO', m => !m.order || m.order.released);

// Sentidos: transformam o mundo em observações na memória. Aqui não se decide nada.
//   visão    alcance, campo de visão, postura do alvo, tempo fechado e obstáculos; reconhecer leva tempo
//   audição  eventos sonoros virtuais do AwarenessSystem, abafados por parede e chuva
import { angDiff, clamp } from '../../shared/math.js';
import { los, shotClear } from '../../shared/physics.js';
import { npcWeapon } from '../../shared/weapons.js';
import { PASSIVE, EV } from './core/registry.js';
import { HIDE, LAMP, IMPACT } from '../../shared/stealth.js';
import { can } from '../../shared/abilities.js';

const MURK = { clear: 1, wet: 1, rain: .9, fog: .7, storm: .75 }, DAMP = { clear: 1, wet: 1, rain: .8, fog: 1, storm: .65 };

// quem este NPC quer ver morto
export const hostile = (m, o) => m.npc.isHostileTo(o) || (m.def.huntsCivilians && o.team === 'n' && !o.down && !o.npc);   // personagem da história fica fora da briga

// quanto um alvo no chão ou agachado chama a atenção: parado some ainda mais, e em combate é mais difícil reencontrar quem deitou
const STILL = { prone: .6, crouch: .8 }, REFIND = { prone: .45, crouch: .75 };
const posture = c => c.prone ? 'prone' : c.crouch ? 'crouch' : null;
// percepção mais alta entre os inimigos (0 oculto .. 1 visto); some sozinha em pouco mais de 1 s
const HOLD = .5, FADE = 1.4;
export const spotted = (c, t) => c.seenK * clamp(1 - (t - c.seenT - HOLD) * FADE, 0, 1);
const mark = (c, k, t) => { if (c.pid && k >= spotted(c, t)) { c.seenK = k; c.seenT = t; } };

export function look(m, game) {
  const e = m.npc, W = game.world, S = m.def.senses, now = m.now, passive = PASSIVE.has(m.state), murk = MURK[game.env[1]] || 1;
  const step = now - (m.tLook ?? now - m.def.temper.think); m.tLook = now; const far = passive ? S.sprint : Math.max(S.combat, e.weapon && npcWeapon(e.weapon).sight || 0);
  const sees = can(e, 'perceber'), notes = can(e, 'notar');
  let top = 0; m.notice = m.notice || new Map();
  for (const c of W.chars) {
    const d = Math.hypot(c.x - e.x, c.z - e.z); if (c.lamp && notes) glow(m, c, d, murk, game); if (c === e || d > far) { drop(m, c, now); continue; }
    if (c.dead) { const r = m.mem.get(c.id); if (r && (r.visible || (d < 12 && los(e.x, e.z, c.x, c.z, W.obs, e.y, c.y)))) m.mem.forget(c.id); if (notes) body(m, c, d, W); continue; }   // só sabe que morreu quem vê
    if (!hostile(m, c)) { m.mem.forget(c.id); continue; }
    if (!sees) { drop(m, c, now); continue; }
    if (c.team === 'e' && !e.near && passive) continue;   // NPC contra NPC só começa com um jogador por perto
    const rec = m.mem.get(c.id), known = rec && (rec.visible || (!passive && now - rec.t < 4)), off = Math.abs(angDiff(Math.atan2(c.x - e.x, c.z - e.z), e.ang));
    const cone = off < (passive ? S.fov : S.fovAlert) && Math.abs(Math.atan2((c.y || 0) - (e.y || 0), d)) < S.vfov, moving = Math.hypot(c.vx ?? 1, c.vz ?? 1) > .6;
    let range = cone ? (passive ? (c.prone ? S.prone : c.crouch ? S.crouch : c.sprint ? S.sprint : S.range) : far) : (c.prone ? S.backProne : c.crouch ? S.backCrouch : c.sprint ? S.backSprint : moving ? S.back : S.backStill);
    if (!passive && !cone) range = Math.max(range, c.prone ? 2 : 4); range *= murk;
    const ps = posture(c); if (ps && c.pid && !(c.peek > 0)) { if (passive) { if (!moving) range *= STILL[ps]; } else if (cone && !known) range *= REFIND[ps]; }   // acabou de atirar: o clarão entrega a posição
    // escuro, mato e canto escondem; lanterna acesa entrega (shared/stealth.js). Colado no nariz não adianta
    if (c.hid && !known && !(c.peek > 0)) { range *= c.hid.k; if (cone) range = Math.max(range, HIDE.min); }
    if (d >= range || !shotClear(e, c, W.obs)) { drop(m, c, now); continue; }
    // reconhecer: a suspeita sobe conforme a distância; quem já sabe que há inimigo reconhece bem mais rápido
    let k = (m.notice.get(c.id) || 0) + (.4 + (1 - d / range) * 2.6) * S.gain * (passive ? 1 : 5) * step; if (known) k = 1; m.notice.set(c.id, Math.min(1, k)); mark(c, Math.min(1, k), now);
    if (k < 1) { if (k > top) { top = k; m.glimpse = { x: c.x, z: c.z, t: now }; } continue; }
    const fresh = !rec || (!rec.visible && (rec.src !== 'visao' || now - rec.t > 5)); m.mem.put({ id: c.id, ch: c, x: c.x, y: c.y || 0, z: c.z, t: now, src: 'visao', conf: 1, visible: true, inf: !!c.inf }, now);
    if (!rec?.visible) m.seenAt = now;
    if (fresh) { m.signal('INIMIGO_NOVO'); m.record('OBSERVACAO', { alvo: c.id, origem: 'visao' }); game.awareness.shout(m, m.mem.get(c.id)); }
    top = 1;
  }
  for (const [id, k] of m.notice) if (!m.mem.get(id)?.visible) { const v = k - .25 * step; if (v <= 0) m.notice.delete(id); else m.notice.set(id, v); }
  e.ai.sus = passive ? Math.max(top, ...m.notice.values(), 0) : 0;
  if (passive && e.ai.sus > .3 && !e.ai.q) { e.ai.q = true; W.emit('q', e.id); } if (e.ai.sus < .05) e.ai.q = false;
  // olhou para onde achava que ele estava e não há ninguém: a informação perde o valor
  for (const r of m.mem) {
    if (r.visible || r.checked || now - r.t < .8) continue; const d = Math.hypot(r.x - e.x, r.z - e.z);
    if (d < 9 && Math.abs(r.y - (e.y || 0)) < 1.5 && Math.abs(angDiff(Math.atan2(r.x - e.x, r.z - e.z), e.ang)) < 1.2 && los(e.x, e.z, r.x, r.z, W.obs, e.y, r.y)) { r.checked = true; r.conf *= .3; }
  }
}
// lanterna acesa no escuro: quem olha para aquele lado nota de longe, e quem está no facho nota até de costas. Vai ver o que é
function glow(m, c, d, murk, game) {
  const e = m.npc, now = m.now; if (!c.hid || c.dead || c.car || d < 1 || !hostile(m, c)) return; const dark = 1 - c.hid.light; if (dark < .3 || now < (m.glowT || 0) || m.mem.get(c.id)?.visible) return;
  const to = Math.atan2(c.x - e.x, c.z - e.z), front = d < LAMP.see * murk * dark && Math.abs(angDiff(to, e.ang)) < m.def.senses.fov, lit = d < LAMP.beam && Math.abs(angDiff(to + Math.PI, c.ang)) < LAMP.half;
  if (!(front || lit) || !los(e.x, e.z, c.x, c.z, game.world.obs, e.y, c.y)) return;
  m.glowT = now + LAMP.every; const k = Math.min(2.5, d * .1); suspect(m, { x: c.x + m.rand(-k, k), z: c.z + m.rand(-k, k), y: c.y || 0, t: now, conf: lit ? .7 : .55, src: 'luz' }); m.signal('LUZ_PERCEBIDA');
}
function drop(m, c, now) {
  const r = m.mem.get(c.id); if (!r || !r.visible) return; m.mem.lose(c.id, now); m.signal('INIMIGO_SUMIU'); m.emit(EV.LOST, { alvo: c.id });
}
// corpo de colega alerta, menos se foi outro NPC que matou; cada corpo só uma vez por grupo
function body(m, c, d, W) {
  const e = m.npc, seen = m.squad ? m.squad.seenDead : m.seenDead || (m.seenDead = new Set());
  if (c.faction !== e.faction || c.byNpc || seen.has(c.id) || d > 10 || Math.abs(angDiff(Math.atan2(c.x - e.x, c.z - e.z), e.ang)) > 1.05 || !los(e.x, e.z, c.x, c.z, W.obs, e.y, c.y)) return;
  seen.add(c.id); suspect(m, { x: c.x, z: c.z, y: c.y || 0, t: m.now, conf: .9, src: 'corpo' }); m.signal('CORPO_VISTO');
}
// lugar que merece uma olhada (fica o mais confiável)
export function suspect(m, p) { const o = m.place; if (o && o.conf * Math.exp(-(m.now - o.t) / m.def.memory.persist) > p.conf) return false; m.place = p; return true; }

export function listen(m, game) {
  const e = m.npc, hears = can(e, 'perceber'), notes = can(e, 'notar'), A = game.awareness, S = m.def.senses, now = m.now, damp = DAMP[game.env[1]] || 1, from = m.heard ?? A.seq; m.heard = A.seq;
  for (const s of A.sounds) {
    if (s.seq <= from || s.by === e) continue; const ally = s.by && s.by.faction === e.faction; if (ally && !s.info) continue;
    if (s.src && (s.src === e || s.src.faction === e.faction || s.src.team === 'e' && !e.near && !e.inf)) continue;   // bala dos nossos, ou briga de NPC longe do jogador
    const d = Math.hypot(s.x - e.x, s.z - e.z); let r = s.r * S.hearing * damp; if (d > r) continue;
    if (d > 3 && !los(e.x, e.z, s.x, s.z, game.world.obs, e.y, s.y)) r *= .75; if (d > r) continue;
    const loud = 1 - d / r; m.lastSound = s; m.sounds = [...(m.sounds || []).slice(-4), s];
    // grito de um colega: ele conta o que viu
    if (s.info) { if (hostile(m, s.info.ch)) tell(m, { ...s.info, from: s.by.id }); continue; }
    if (s.cat === 'bala' && !e.inf && d < IMPACT.near && (d < 1.5 || los(e.x, e.z, s.x, s.z, game.world.obs, e.y, s.y))) { if (notes) danger(m, s); continue; }
    if (!hears) continue;
    // NPC barulhento só interessa a quem já pode brigar com ele
    if (s.by && s.by.team === 'e' && !e.near && !e.inf) continue;
    const err = Math.min(4, d * .12), x = s.x + m.rand(-err, err), z = s.z + m.rand(-err, err), conf = clamp(m.def.memory.soundTrust * (s.by ? 1 : .6) * (.75 + loud * .5), .1, .95);
    if (s.by && hostile(m, s.by)) m.mem.put({ id: s.by.id, ch: s.by, x, y: s.y, z, t: now, src: 'audicao', conf, inf: !!s.by.inf }, now);
    suspect(m, { x, z, y: s.y, t: now, conf: Math.max(.2, conf), src: 'som', cat: s.cat, id: s.id });
    m.signal('SOM_PERCEBIDO'); m.emit(EV.SOUND, { x, z, y: s.y, conf: conf * .8, categoria: s.cat });
  }
}
// bala bateu do lado: estão atirando nele. Não sabe quem nem onde exatamente, só de que lado veio; acorda, se abaixa e procura abrigo
function danger(m, s) {
  const e = m.npc, c = s.src; m.signal('TIRO_PERTO'); if (PASSIVE.has(m.state)) m.signal('ALERTADO'); e.ai.idle = false; e.ai.sup = Math.max(e.ai.sup || 0, 1.2); m.emit(EV.SOUND, { x: s.x, z: s.z, y: s.y, conf: .4, categoria: s.cat });
  if (c.dead || !hostile(m, c)) return; const k = Math.min(6, 1 + Math.hypot(c.x - e.x, c.z - e.z) * .2);
  m.mem.put({ id: c.id, ch: c, x: c.x + m.rand(-k, k), y: c.y || 0, z: c.z + m.rand(-k, k), t: m.now, src: 'audicao', conf: .6, inf: !!c.inf }, m.now);
}
// informação de um colega: vale menos que ver e nunca vira "estou vendo"
export function tell(m, o) {
  const r = m.mem.put({ id: o.id, ch: o.ch, x: o.x, y: o.y, z: o.z, t: o.t, src: 'comunicacao', conf: o.conf * .85, inf: !!o.ch?.inf, from: o.from }, m.now); if (r) m.signal('RELATO_RECEBIDO'); return r;
}
// levou tiro: sabe mais ou menos de onde veio
export function pain(m, src) {
  const e = m.npc; m.signal('FERIDO'); if (!src || src.dead || !hostile(m, src)) return;
  const d = Math.hypot(src.x - e.x, src.z - e.z), k = Math.min(3.5, d * .12); m.mem.put({ id: src.id, ch: src, x: src.x + m.rand(-k, k), y: src.y || 0, z: src.z + m.rand(-k, k), t: m.now, src: 'audicao', conf: .8, inf: !!src.inf }, m.now);
}

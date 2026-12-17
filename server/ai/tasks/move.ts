// Tarefas de movimento, orientação, espera e fala. Servem a qualquer arquétipo.
import { turn, angDiff, TAU, boxDist } from '../../../shared/math.js';
import { GR } from '../../../shared/config.js';
import { defineTask as T, RUNNING, DONE, FAILED, EV, condition } from '../core/registry.js';
import { shoot } from './gun.js';
import { val } from '../../../shared/abilities.js';

const ease = (c, x, z, k) => { c.ang = turn(c.ang, Math.atan2(x - c.x, z - c.z), k); };
export const speedOf = (m, k = 'walk') => typeof k === 'number' ? k : m.def.speed[k] ?? m.npc.spd ?? 2.3;
// lugares que uma agenda pode citar pelo nome
export function place(m, key) {
  if (key === 'inimigo') return m.enemy || (m.lastKnown && !m.lastKnown.checked ? m.lastKnown : null);
  if (key === 'ultima') return m.lastKnown;
  if (key === 'suspeita') return m.place;
  if (key === 'posto') return m.post;
  if (key === 'cobertura') return m.cover;
  if (key === 'flanco') return m.flank;
  if (key === 'busca') return m.searchPt;
  if (key === 'ponto') return m.point && m.points.usable(m.point, m) ? m.point : null;
  if (key === 'lider') {   // formação em duas colunas atrás do líder
    const L = m.squad?.leader; if (!L || L === m) return null; const i = m.squad.members.indexOf(m), row = Math.ceil(i / 2), side = i % 2 ? 1 : -1, s = Math.sin(L.npc.ang), c = Math.cos(L.npc.ang);
    const x = L.npc.x - s * 1.7 * row + c * 1.1 * side, z = L.npc.z - c * 1.7 * row - s * 1.1 * side; return m.nav.clear(L.npc.x, L.npc.z, x, z) ? { x, z, y: L.npc.y } : { x: L.npc.x, z: L.npc.z, y: L.npc.y };
  }
  return null;
}
const live = p => p.visible && p.ch ? p.ch : p;
const any = (m, list) => !!list && list.some(c => m.is(c));

T('PedirCaminho', {
  start(m, p) { m.path = null; return place(m, p.to) ? RUNNING : FAILED; },
  update(m, p) {
    const t = place(m, p.to); if (!t) return FAILED; const q = live(t), r = m.nav.find(m.npc, q.x, q.z, q.y || 0);
    if (r === undefined) return RUNNING; if (!r) { m.noPath(p.to, q); return FAILED; }
    m.path = { to: p.to, x: q.x, z: q.z, pts: r, i: 0 }; return DONE;
  }
});
// segue o caminho pedido. p: sp (velocidade), near (distância de chegada), shoot (atira andando, com essa dispersão extra),
// until (condições que encerram antes), follow (refaz o caminho se o destino mudar)
T('Andar', {
  start(m, p, d) { const c = m.npc; if (!m.path) return FAILED; c.crouch = false; Object.assign(d, { sp: speedOf(m, p.sp), px: c.x, pz: c.z, chk: 0, bad: 0, re: 0 }); },
  update(m, p, d, dt) {
    const c = m.npc, P = m.path; if (!P) return FAILED; if (any(m, p.until)) return DONE;
    const t = place(m, P.to); if (!t) return FAILED; const q = live(t);
    if (p.follow !== false && Math.hypot(q.x - P.x, q.z - P.z) > 2 && (d.re -= dt) <= 0) { const r = m.nav.find(c, q.x, q.z, q.y || 0); if (r) Object.assign(P, { pts: r, i: 0, x: q.x, z: q.z }); else if (r === null) { m.noPath(P.to, q); return FAILED; } d.re = .7; }
    while (P.i < P.pts.length - 1 && Math.hypot(P.pts[P.i].x - c.x, P.pts[P.i].z - c.z) < .4) P.i++;
    const g = P.pts[P.i], left = Math.hypot(g.x - c.x, g.z - c.z); if (P.i >= P.pts.length - 1 && left < (p.near ?? .5)) return DONE;
    // travou? refaz o caminho; depois de algumas tentativas, desiste
    if ((d.chk += dt) > 1) { const moved = Math.hypot(c.x - d.px, c.z - d.pz); d.chk = 0; d.px = c.x; d.pz = c.z; if (moved < .3) { if (++d.bad >= m.def.temper.navTries) { m.noPath(P.to, q); return FAILED; } const r = m.nav.find(c, q.x, q.z, q.y || 0); if (r) { P.pts = r; P.i = 0; } } else d.bad = 0; }
    const aiming = p.shoot !== undefined && m.enemy?.visible; if (aiming) shoot(m, dt, m.enemy.ch, p.shoot);
    if (breaks(m)) { const o = doorAhead(m, g); if (o) return bang(m, o, dt); }
    m.mv = m.brain.goTo(c, g.x, g.z, d.sp, dt, { face: !aiming, openDoors: !m.def.doors || m.def.doors === 'abre' }); return RUNNING;
  },
  finish(m) { m.path = null; }, cancel(m) { m.path = null; }
});
export function doorAhead(m, g) { const c = m.npc, d = Math.hypot(g.x - c.x, g.z - c.z) || 1, x = c.x + (g.x - c.x) / d * .6, z = c.z + (g.z - c.z) / d * .6; return m.W.obs.find(o => o.t === 'door' && !o.open && boxDist(o, x, z) < .45); }
export const breaks = m => m.def.doors === 'esmurra' || m.def.doors === 'arromba';
// porta fechada no caminho: abre com um chute ('arromba') ou bate até ceder ('esmurra')
export function bang(m, o, dt) {
  const e = m.npc, ai = e.ai, G = m.game; ai.bang = (ai.bang || 0) - dt;
  const kick = m.def.doors === 'arromba';
  if (ai.bang <= 0) { ai.bang = 1; e.act = kick ? 2 : 1; e.actT = .45; m.W.emit('ml', e.id, kick ? 1 : 0, 2); if (!kick) G.damage.damageProp(o, 22 * val(e, 'forcar', 'dano', 1), 0, 0, 'melee'); if (kick || o.hp < 40) G.interaction.setDoor(o, true, true, e); }
  return RUNNING;
}

T('Virar', {
  start(m, p, d) { d.t = 0; },
  update(m, p, d, dt) { const q = place(m, p.to), c = m.npc; if (!q) return DONE; const l = live(q); ease(c, l.x, l.z, dt * (p.k || 7)); d.t += dt; return d.t > 1 || Math.abs(angDiff(Math.atan2(l.x - c.x, l.z - c.z), c.ang)) < .15 ? DONE : RUNNING; }
});
// p: t, face (lugar para onde olhar), crouch, until
T('Esperar', {
  start(m, p, d) { d.t = m.val(p.t) * (p.mood ? m.mood : 1); m.npc.crouch = !!p.crouch; },
  update(m, p, d, dt) { if (any(m, p.until)) return DONE; const q = p.face && place(m, p.face); if (q) { const l = live(q); ease(m.npc, l.x, l.z, dt * 5); } return (d.t -= dt) <= 0 ? DONE : RUNNING; }
});
T('EsperarReacao', {
  start(m, p, d) { d.t = m.val(m.def.temper.react) * m.mood; },
  update(m, p, d, dt) { if (m.enemy) { const l = live(m.enemy); ease(m.npc, l.x, l.z, dt * 8); } return (d.t -= dt) <= 0 ? DONE : RUNNING; }
});
T('OlharEmVolta', {
  start(m, p, d) { d.t = m.val(p.t); d.look = 0; d.a = m.npc.ang; m.npc.crouch = !!p.crouch; },
  update(m, p, d, dt) {
    if ((d.look -= dt) <= 0) { d.look = m.rand(p.quick ? .7 : 1.5, p.quick ? 1.4 : 4); d.a = p.around === undefined ? m.rand(0, TAU) : (p.around === 'posto' ? m.post.ang : m.npc.ang) + m.rand(-1.1, 1.1); }
    m.npc.ang = turn(m.npc.ang, d.a, dt * (p.quick ? 3 : 1.5)); return (d.t -= dt) <= 0 ? DONE : RUNNING;
  }
});
// olha para o vulto que chamou atenção
T('OlharVulto', { start(m, p, d) { d.t = m.val(p.t); }, update(m, p, d, dt) { const g = m.glimpse; if (g) ease(m.npc, g.x, g.z, dt * 2.5); return (d.t -= dt) <= 0 || !m.is('SUSPEITA') ? DONE : RUNNING; } });
// p: cat, se (condição de validade), wait (s parado sinalizando, para o jogador ler a intenção)
T('Falar', {
  start(m, p, d) { const ok = p.se && condition(p.se); m.say(p.cat, ok ? () => !!ok(m) : undefined); d.t = p.wait || 0; },
  update(m, p, d, dt) { if (d.t > 0 && m.enemy) { const l = live(m.enemy); ease(m.npc, l.x, l.z, dt * 7); } return (d.t -= dt) <= 0 ? DONE : RUNNING; }
});
T('PublicarEvento', { start(m, p) { m.emit(p.tipo, { ...(p.dados || {}), x: m.npc.x, z: m.npc.z }); } });
// reserva pedida no meio da agenda (as da própria agenda são automáticas)
T('PedirReserva', { start: (m, p) => !m.squad || m.squad.slots.acquire([p.cat], m.id, m.now) ? DONE : FAILED });
T('LiberarReserva', { start(m, p) { m.squad?.slots.release([p.cat], m.id); } });
// o lugar foi conferido: não há ninguém
T('MarcarVerificado', {
  start(m, p) {
    if (p.o === 'suspeita') m.place = null;
    if (p.o === 'ultima' && m.lastKnown) { m.lastKnown.checked = true; for (const r of m.mem) if (!r.visible && Math.hypot(r.x - m.npc.x, r.z - m.npc.z) < 3) { r.checked = true; r.conf *= .3; } }
    m.emit(EV.CLEAR, { x: m.npc.x, z: m.npc.z });
  }
});
// ninguém foi lá e o tempo passou: deixa para lá
T('DesistirDoLugar', { start(m, p) { if (m.place && m.now - m.place.t > p.t) m.place = null; } });
// ponto para vasculhar: em volta da última posição, cada vez mais longe, na direção em que ele ia, longe do que já foi visto
T('AcharBusca', {
  start(m) {
    const L = m.lastKnown; if (!L) return FAILED; const r = 3 + Math.min(11, m.stateT * .8), seen = m.searched || (m.searched = []); let best = null, bs = -1e9;
    for (let i = 0; i < 10; i++) {
      const a = m.rand(0, TAU), k = r * Math.sqrt(m.rand(.15, 1)), x = L.x + (L.vx || 0) * 1.5 + Math.sin(a) * k, z = L.z + (L.vz || 0) * 1.5 + Math.cos(a) * k; if (!m.nav.free(x, z) || m.points.taken(m.id, x, z, 4)) continue;
      const near = Math.min(12, ...seen.map(s => Math.hypot(s.x - x, s.z - z))), s = near - Math.hypot(x - m.npc.x, z - m.npc.z) * .3; if (s > bs) { bs = s; best = { x, z, y: 0 }; }
    }
    if (!best) return FAILED; m.searchPt = best; seen.push(best); if (seen.length > 8) seen.shift(); m.points.claim(m.id, best.x, best.z);
  }
});
/* ---------- pontos de comportamento ---------- */
T('AcharPonto', {
  start(m, p) {
    const o = m.order, q = p.use ? m.points.pick(m, { use: p.use, max: p.max, skip: p.use === 'patrulha' ? r => r.id === m.lastPoint : null }) : o && (m.points.get(o.point) || m.points.pick(m, { tag: o.point, max: 90 }));
    if (!q || !m.points.occupy(q, m.id)) return FAILED; m.point = q;
  }
});
// fica no ponto: entrada, permanência e saída. p: t; ou ready = fica até o encontro liberar
T('OcuparPonto', {
  start(m, p, d) { const q = m.point; if (!q) return FAILED; d.t = p.ready ? Infinity : m.val(p.t); d.look = m.rand(1, 3); d.a = q.ang; if (q.anim.enter) m.gesture(q.anim.enter); if (q.anim.stay === 'agachado') m.npc.crouch = true; if (p.ready && m.order) { m.order.ready = true; m.say('posicao'); } },
  update(m, p, d, dt) {
    const q = m.point; if (!q || !m.points.usable(q, m)) return FAILED;
    if ((d.look -= dt) <= 0) { d.look = m.rand(1.5, 3); d.a = q.ang + m.rand(-.6, .6); } m.npc.ang = turn(m.npc.ang, d.a, dt * 2);
    return (d.t -= dt) <= 0 || (p.ready && m.is('ENCONTRO_LIBERADO')) ? DONE : RUNNING;
  },
  finish(m) { if (m.point?.anim.exit) m.gesture(m.point.anim.exit); m.lastPoint = m.point?.id; m.npc.crouch = false; }, cancel(m) { m.npc.crouch = false; }
});
/* ---------- fugas ---------- */
T('FugirDaGranada', {
  update(m, p, d, dt) {
    const e = m.npc, g = m.W.grenades.filter(g => !g.rock && e.isHostileTo(g.src)).sort((a, b) => Math.hypot(a.x - e.x, a.z - e.z) - Math.hypot(b.x - e.x, b.z - e.z))[0]; if (!g) return DONE;
    const l = Math.hypot(g.x - e.x, g.z - e.z) || 1; if (l > GR + 1.2) return DONE; e.crouch = false; const [mx, mz] = m.brain.unstick(e, (e.x - g.x) / l, (e.z - g.z) / l, dt, .3, [.3, .6]); e.ang = turn(e.ang, Math.atan2(mx, mz), dt * 8); m.mv = [mx, mz, 4.2]; return RUNNING;
  }
});
// sem braço: larga a briga e corre para longe, sangrando
T('FugirDaLuta', {
  update(m, p, d, dt) {
    const e = m.npc, t = m.enemy || m.lastKnown; e.crouch = false; if (!t) return DONE; const q = live(t), l = Math.hypot(e.x - q.x, e.z - q.z) || 1; if (l > 22) return DONE;
    const [mx, mz] = m.brain.unstick(e, (e.x - q.x) / l, (e.z - q.z) / l, dt, .3, [.5, 1.1]); e.ang = turn(e.ang, Math.atan2(mx, mz), dt * 6); m.mv = [mx, mz, 3.4]; return RUNNING;
  }
});

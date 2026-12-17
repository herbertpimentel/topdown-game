// IA dos NPCs: sentidos, memória, agendas, reservas, esquadrão, pontos, falas, encontros e determinismo.
import { makeGame, check, done } from './helpers.mjs';
import { STATE, EV, RUNNING, DONE, FAILED, defineCondition, defineTask, defineSchedule } from '../server/ai/core/registry.js';
import { Memory } from '../server/ai/core/Memory.js';
import { Slots } from '../server/ai/core/Slots.js';
import { Channel } from '../server/ai/core/Comms.js';
import { PACKS } from '../server/ai/schedules/index.js';
import { throwClear } from '../server/ai/Tactics.js';
import { archetype } from '../server/ai/index.js';
import { defineNpc } from '../shared/npcs.js';
import { buildLevel } from '../shared/prefabs.js';
import { rng } from '../shared/math.js';

const { g, p, step } = makeGame('galpao'), c = p.char; let W = g.world, A = g.ai, log = [];
const hook = () => { const em = W.emit.bind(W); W.emit = (...e) => { log.push(e); em(...e); }; }; hook();
// campo aberto, só o jogador; a IA recomeça com a semente pedida
const clear = (seed = 1) => { W.chars.splice(0, W.chars.length, c); W.obs.length = 0; W.fires.length = 0; W.grenades.length = 0; W.pickups.clear(); A.reset(seed); log = []; Object.assign(c, { x: 0, z: 0, y: 0, hp: 100, god: 1, down: false, dead: false, crouch: false, sprint: false, ang: Math.PI }); g.state = 'play'; };
const npc = (x, z, o = {}) => { const e = A.spawn(o.arch || 'militia', { x, z, ang: o.ang ?? 0, hp: o.hp || 100, w: o.w || 'rifle' }); return e; };
const wall = (x, z, w, d, o = {}) => { const q = { id: 5000 + W.obs.length, x, z, w, d, h: 3, y0: 0, t: 'wall', m: 'solid', hp: Infinity, ...o }; W.obs.push(q); return q; };
const until = (f, max = 300, inp = {}) => { for (let i = 0; i < max; i++) { if (f()) return i; step(inp, 1); } return f() ? max : -1; };
const away = () => { c.x = -14; c.z = 70; };   // longe, mas não o bastante para a IA dormir
const said = () => log.filter(e => e[0] === 'b').map(e => e[2]);

/* ---------- percepção visual ---------- */
clear(); let e = npc(0, -9), m = A.mindOf(e); step({}, 2); check('reconhecer leva tempo', m.state !== STATE.COMBAT);
const took = until(() => m.enemy?.visible); check('vê quem está na frente, sem obstáculo', took > 0 && m.mem.get(c.id).src === 'visao', `${(took / 30).toFixed(1)} s`);
check('e entra em combate', until(() => m.state === STATE.COMBAT, 30) >= 0 && !e.ai.idle);
clear(); wall(0, -4, 12, .4); e = npc(0, -9); m = A.mindOf(e); step({ c: true }, 120); check('parede impede a visão', !m.mem.size && m.state === STATE.IDLE);
clear(); e = npc(0, -9, { ang: Math.PI }); m = A.mindOf(e); m.R = () => .99; step({ c: true }, 20); check('fora do campo de visão não vê', !m.mem.size);
clear(); e = npc(0, -18); m = A.mindOf(e); step({ c: true }, 90); check('longe demais não vê', !m.mem.size);

/* ---------- percepção auditiva ---------- */
clear(); c.x = 15; e = npc(0, 0, { ang: -Math.PI / 2 }); m = A.mindOf(e); wall(8, 0, .4, 40); step({}, 2); const s0 = g.awareness.noise(c.x, c.z, 24, c, 'tiro');
check('evento sonoro tem origem, alcance, categoria, instante e emissor', s0.id && s0.x === 15 && s0.r === 24 && s0.cat === 'tiro' && s0.t === W.t && s0.by === c);
until(() => m.mem.size, 20); let r = m.mem.get(c.id); check('ouve sem ver: posição aproximada e confiança baixa', r && r.src === 'audicao' && !r.visible && r.conf < .6 && Math.hypot(r.x - c.x, r.z - c.z) < 5 && m.place, r && `conf=${r.conf.toFixed(2)}`);
check('vai investigar', until(() => m.state === STATE.INVESTIGATE && m.exec.id === 'InvestigarLugar', 60) >= 0, m.state);
clear(); c.x = 15; e = npc(0, 0); m = A.mindOf(e); step({}, 2); g.awareness.noise(15, 0, 6, c, 'passo'); step({}, 15); check('som fraco e longe não é ouvido', !m.place);

/* ---------- bala batendo perto ---------- */
// jogador longe o bastante para o disparo não chegar (alcance do fuzil 48 m, barulho menor); de costas, sem linha de visão com ele
{
  const fire = (ang) => { c.ang = ang; g.combat.fire(c, { dmg: 20, sp: 0, range: 60, pel: 1, noise: 1 }, 'rifle'); };
  const scene = (o = {}) => { clear(); const q = npc(o.x ?? 0, o.z ?? 0, { ang: o.ang ?? 0, arch: o.arch }), mm = A.mindOf(q); mm.R = () => .5; wall(3, 1, .4, 4, { m: 'metal' }); Object.assign(c, { x: -2 + 5 - 25, z: o.cz ?? 2.4 }); step({ c: true }, 3); return [q, mm]; };
  let [q, mm] = scene(); check('antes do tiro, calmo', mm.state === STATE.IDLE && q.ai.idle); fire(Math.PI / 2); const b = g.awareness.sounds.find(s => s.cat === 'bala');
  check('o impacto faz som próprio, no lugar da batida', b && Math.abs(b.x - 2.65) < .3 && b.r === 13 && !b.by, b && `x=${b.x.toFixed(2)} r=${b.r}`);
  until(() => mm.state !== STATE.IDLE, 30, { c: true }); r = mm.mem.get(c.id); check('bala batendo do lado é perigo: acorda, acuado, com ideia do lado', !q.ai.idle && q.ai.sup > 0 && r && !r.visible && Math.hypot(r.x - c.x, r.z - c.z) < 9 && mm.state === STATE.COMBAT, mm.state);
  [q, mm] = scene({ z: -8 }); fire(Math.PI / 2); until(() => mm.place, 30, { c: true }); check('mais longe, é só um barulho a investigar', mm.place?.cat === 'bala' && !mm.mem.get(c.id) && !(q.ai.sup > 0) && until(() => mm.state === STATE.INVESTIGATE, 30, { c: true }) >= 0, mm.state);
  [q, mm] = scene({ z: -30 }); fire(Math.PI / 2); step({ c: true }, 20); check('fora do alcance, nem ouve', !mm.place && mm.state === STATE.IDLE);
  [q, mm] = scene({ x: 5.5, z: 1.5 }); fire(Math.PI / 2); step({ c: true }, 20); check('do outro lado da parede ouve, mas não é perigo', !(q.ai.sup > 0) && !!mm.place);
  [q, mm] = scene(); const ally = npc(-20, 3); ally.ang = Math.PI / 2; step({ c: true }, 2); g.awareness.sounds.length = 0; g.awareness.impact(ally, 2.6, 2.4, 1.2, 'metal', 1, 0); step({ c: true }, 15); check('bala dos nossos não assusta', !(q.ai.sup > 0) && !mm.place);
  [q, mm] = scene(); for (let i = 0; i < 9; i++) g.awareness.impact(c, 2.6, 2.4 + i * .1, 1.2, 'metal', 1, 0); check('chumbo no mesmo lugar é uma batida só', g.awareness.sounds.filter(s => s.cat === 'bala').length === 1);
}

/* ---------- memória ---------- */
const M = new Memory(8); M.put({ id: 1, x: 0, z: 0, t: 0, src: 'visao', conf: 1, visible: true }, 0); M.lose(1, 1);
check('a confiança cai com o tempo', M.conf(M.get(1), 1) > M.conf(M.get(1), 5) && M.stale(M.get(1), 12)); M.expire(40); check('informação velha é descartada', !M.size);
M.put({ id: 2, x: 0, z: 0, t: 0, src: 'visao', conf: 1, visible: true }, 0); check('relato não substitui o que se vê', M.put({ id: 2, x: 9, z: 9, t: 1, src: 'comunicacao', conf: 1 }, 1) === null && M.get(2).x === 0);
M.lose(2, 1); check('relato mais novo e confiável substitui memória velha', M.put({ id: 2, x: 9, z: 9, t: 9, src: 'comunicacao', conf: .85 }, 9) && M.get(2).x === 9);
clear(); e = npc(0, -8); m = A.mindOf(e); until(() => m.enemy?.visible); wall(0, -4, 60, .4); step({ c: true }, 10); r = { ...m.mem.get(c.id) }; c.x = 14; c.z = 12; step({ c: true }, 20);
check('não é onisciente: a posição conhecida congela', m.mem.get(c.id) && Math.hypot(m.mem.get(c.id).x - r.x, m.mem.get(c.id).z - r.z) < .5 && !m.mem.get(c.id).visible);
check('perdeu contato: passa a procurar', until(() => m.state === STATE.SEARCH, 600, { c: true }) >= 0); const back = until(() => m.state === STATE.IDLE, 30 * 70, { c: true }); check('e acaba desistindo', back >= 0, `${(back / 30).toFixed(0)} s`);

/* ---------- agendas e tarefas (com peças novas, sem mexer no núcleo) ---------- */
let trace = [], flag = false, broken = false;
defineCondition('T_FLAG', () => flag); defineCondition('T_SIM', () => true); defineCondition('T_NAO', () => false);
defineTask('T_passo', { start(m, p, d) { d.n = 0; trace.push('inicio ' + p.k); }, update: (m, p, d) => ++d.n >= (p.n || 1) ? DONE : RUNNING, finish: (m, p) => trace.push('fim ' + p.k), cancel: (m, p) => trace.push('cancela ' + p.k) });
defineTask('T_falha', { update: () => broken ? FAILED : DONE });
const ALL = Object.values(STATE);
defineSchedule('T_seq', { states: ALL, prio: 10, tasks: [['T_passo', { k: 'a', n: 3 }], ['T_passo', { k: 'b' }], ['T_falha'], ['T_passo', { k: 'c', n: 9999 }]], interrupt: ['T_FLAG'], onFail: 'T_plano_b', slots: ['unico'], minT: Infinity });
defineSchedule('T_plano_b', { states: ALL, prio: 1, tasks: [['T_passo', { k: 'alternativa', n: 9999 }]] });
defineSchedule('T_impossivel', { states: ALL, prio: 99, when: ['T_NAO'], tasks: [['T_passo', { k: 'x' }]] });
defineSchedule('T_bonus', { states: ALL, prio: 2, bonus: { T_FLAG: 50 }, unless: ['T_NAO'], when: ['T_SIM'], tasks: [['T_passo', { k: 'bonus', n: 9999 }]] });
PACKS.teste = ['T_seq', 'T_plano_b', 'T_impossivel', 'T_bonus'];
defineNpc('cobaia', 'soldier', { abstract: false, behaviors: ['teste'], squad: { slots: { unico: { cap: 1, ttl: Infinity } } }, temper: { jitter: 0 } });
const guinea = (n = 1) => Array.from({ length: n }, (_, i) => { const q = npc(i * 3, 60, { arch: 'cobaia' }); return A.mindOf(q); });
clear(); c.x = 0; c.z = 20; [m] = guinea(); step({}, 2); check('seleciona a agenda válida de maior pontuação', m.exec.id === 'T_seq' && m.scores.find(s => s.id === 'T_impossivel').no === 'falta T_NAO', m.why);
step({}, 6); check('tarefas em sequência, uma por vez', trace.join() === 'inicio a,fim a,inicio b,fim b,inicio c', trace.join());
flag = true; step({}, 15); check('condição interrompe a agenda e cancela a tarefa atual', trace.at(-2) === 'cancela c' && m.exec.id === 'T_bonus', `${trace.slice(-2)} -> ${m.exec.id}`); check('fica registrado o motivo', m.log.some(l => l.ev === EV.BREAK && l.motivo === 'T_FLAG'));
flag = false; trace = []; broken = true; clear(); c.z = 20;[m] = guinea(); step({}, 12); check('tarefa que falha leva à agenda alternativa', m.exec.id === 'T_plano_b' && trace.includes('inicio alternativa')); broken = false;

/* ---------- reservas ---------- */
const S = new Slots({ a: { cap: 1, ttl: 5 }, b: { cap: 2 } }, () => 3);
check('reserva é atômica: tudo ou nada', S.acquire(['a'], 1, 0) && !S.acquire(['b', 'a'], 2, 0) && !S.has('b', 2) && S.acquire(['b'], 2, 0)); check('reserva expira', S.expire(4).length === 0 && S.expire(5).length === 1 && S.available('a', 2));
clear(); c.z = 20; let ms = guinea(3), sq = A.squad(ms.map(q => q.npc)); step({}, 5); let got = ms.filter(q => q.exec.id === 'T_seq');
check('disputa pela mesma reserva: só um consegue, os outros fazem outra coisa', got.length === 1 && ms.every(q => q.exec.cur) && sq.slots.list().length === 1, ms.map(q => q.exec.id).join());
const holder = got[0]; holder.exec.cancel('teste'); check('agenda cancelada devolve a reserva', sq.slots.list().length === 0); step({}, 10); got = ms.filter(q => q.exec.id === 'T_seq'); check('e alguém a ocupa de novo', got.length === 1);
const dead = got[0]; g.damage.kill(dead.npc, 0, 0, c, 1); step({}, 45);
check('integrante morto sai do grupo e libera o que tinha', sq.members.length === 2 && !sq.slots.has('unico', dead.id) && !sq.slots.list().length); sq.members[0].exec.cancel('teste'); step({}, 45); check('e a vaga volta a ser usada', sq.members.some(q => q.exec.id === 'T_seq')); check('a saída é publicada', sq.events.some(v => v.type === EV.LEAVE && v.by === dead.id && v.squad === sq.id && v.t > 0));

/* ---------- esquadrão ---------- */
clear(); wall(8, -10, .4, 30); let s1 = npc(0, -9), s2 = npc(14, -9, { ang: Math.PI }), lone = npc(17, 20, { ang: Math.PI }); let a = A.mindOf(s1), b = A.mindOf(s2), z = A.mindOf(lone); sq = A.squad([s1, s2]); let early = false;
until(() => a.enemy?.visible); until(() => { if (b.mem.size && !b.mem.get(c.id).from && b.mem.get(c.id).src !== 'comunicacao') early = true; return b.mem.size; }, 60); r = b.mem.get(c.id);
check('colega recebe a posição pelo rádio, sem tratá-la como visão', r && r.src === 'comunicacao' && r.from === a.id && !r.visible && r.conf < 1 && !early, r && `conf=${r.conf.toFixed(2)}`); check('memória coletiva guarda origem e autor', sq.mem.get(c.id)?.from === a.id && sq.mem.get(c.id).src === 'visao'); check('quem está fora do esquadrão não recebe', !z.mem.size);
check('quem ouviu entra em combate', until(() => b.state === STATE.COMBAT, 30) >= 0); check('fala corresponde ao que aconteceu', said().some(t => archetype('militia').lines.contato.lines.includes(t)), said().join(' | '));
// grupo inteiro em combate: papéis complementares, sem estourar a capacidade das reservas
clear(7); for (const [x, q] of [[-4, -4], [4, -5], [-9, -9], [8, -10], [0, -12]]) wall(x, q, 2.2, 1, { t: 'crate', h: 1, m: 'wood' }); const team = [-5, -2, 1, 4, 7].map(x => npc(x, -11.5, { hp: 1e4 })); sq = A.squad(team); const used = new Set(), over = []; let spread = 0;
for (let i = 0; i < 30 * 25; i++) { step({}, 1); const ids = team.map(t => t.mind.exec.id); ids.forEach(k => used.add(k)); if (new Set(ids).size >= 3) spread++; for (const k in sq.cfg.slots) if (sq.slots.holders(k).size > sq.slots.cap(k)) over.push(k); }
check('integrantes executam agendas distintas ao mesmo tempo', spread > 200 && used.has('Flanquear') && (used.has('AtacarDaCobertura') || used.has('Engajar')), `${used.size} agendas: ${[...used].filter(Boolean).join(', ')}`); check('nenhuma reserva passa da capacidade', !over.length, over.join());
for (const t of team.slice(0, 4)) g.damage.kill(t, 0, 0, c, 1); step({}, 60); check('com quatro baixas, o último segue agindo', sq.members.length === 1 && team[4].mind.exec.cur && team[4].mind.state === STATE.COMBAT);
clear(); e = npc(0, -9); m = A.mindOf(e); let shots = 0; until(() => (shots += log.filter(q => q[0] === 'f' && q[1] === e.id).length, shots > 0), 200); check('sozinho, sem esquadrão, também luta', !m.squad && shots > 0);

/* ---------- navegação e pontos ---------- */
clear(); wall(0, -6, 16, .4); wall(-8, -2, .4, 8); wall(8, -2, .4, 8); e = npc(0, -9); let path = A.nav.find(e, 0, 0); check('A* contorna a parede', path?.length > 1 && path.some(q => Math.abs(q.x) > 7.5), path && path.map(q => `${q.x},${q.z}`).join(' '));
wall(0, 2, 16.4, .4); W.t += 1; check('cercado: sem caminho', A.nav.find(e, 0, 0) === null); W.obs.push({ id: 7000, x: 0, z: -6, w: 1.4, d: .2, h: 2.6, y0: 0, t: 'door', m: 'wood', hp: 100, open: false }); W.obs[0].w = 7; W.obs[0].x = -4.4; wall(4.4, -6, 7, .4); W.t += 1; path = A.nav.find(e, 0, 0); check('porta fechada é passagem (mais cara)', !!path);
clear(); for (const [x, q, w, d] of [[0, -14, 6, .4], [0, -20, 6, .4], [-3, -17, .4, 6], [3, -17, .4, 6]]) wall(x, q, w, d); away(); c.z = 12; e = npc(0, -5, { ang: 0 }); m = A.mindOf(e); step({}, 2); m.place = { x: 0, z: -17, y: 0, t: W.t, conf: .9, src: 'som', cat: 'tiro' }; m.wake = true;
const alt = until(() => m.log.some(l => l.agenda === 'InvestigarLugar' && l.motivo?.startsWith('falhou')), 120); check('falha de navegação leva a um comportamento alternativo', alt >= 0 && m.log.some(l => l.agenda === 'CobrirInvestigacao' && l.motivo.startsWith('alternativa')), m.exec.id); step({}, 50); check('e ele avisa', said().some(t => archetype('militia').lines.sem_caminho.lines.includes(t)), said().join(' | '));
clear(); away(); c.z = 20; c.x = -17; e = npc(0, 0); m = A.mindOf(e); const P1 = A.points.add({ x: 5, z: 0, uses: ['patrulha'], ang: 1 }), P2 = A.points.add({ x: -5, z: 0, uses: ['patrulha'], ang: 2 }); const vis = new Set(); until(() => { for (const q of [P1, P2]) if (Math.hypot(e.x - q.x, e.z - q.z) < .6) vis.add(q.id); return vis.size === 2; }, 900, { c: true }); check('faz a ronda entre os pontos', vis.size === 2 && m.state === STATE.PATROL);
until(() => m.point && m.exec.taskName === 'Andar', 400, { c: true }); const was = m.point; was.off = true; step({ c: true }, 8); check('ponto indisponível: larga e escolhe outra coisa', m.point !== was && !was.occ.size && m.exec.cur, m.exec.id);
const P3 = A.points.add({ x: 0, z: 3, uses: ['guarda'], cap: 1 }); check('ponto respeita a capacidade', A.points.occupy(P3, 1) && !A.points.occupy(P3, 2) && (A.points.vacate(P3, 1), A.points.occupy(P3, 2)));

clear(); wall(0, -4, 60, .4, { h: 4 }); e = npc(0, -8); m = A.mindOf(e); m.tGrenade = 0; m.mem.put({ id: c.id, ch: c, x: 0, y: 0, z: 0, t: W.t - 2, src: 'visao', conf: 1 }, W.t); step({ c: true }, 60); check('não joga granada na parede', !log.some(q => q[0] === 'g'));
clear(); wall(0, -4, 60, .4, { h: 1.2 }); e = npc(0, -8); m = A.mindOf(e); check('mas joga por cima do muro baixo', throwClear(W, e, 0, 0));

/* ---------- falas ---------- */
{
  const out = [], ch = new Channel((m, l) => out.push(l && l.cat)), who = { id: 1, npc: {}, R: rng(1) }, L = (prio, o = {}) => ({ prio, lines: ['x', 'y'], dur: 1, ttl: 2, every: 3, ...o }); let ok = true;
  ch.say(who, 'baixa', L(1), 0); ch.say(who, 'alta', L(9), 0); ch.update(0); check('fala mais importante sai primeiro, uma por vez', out.join() === 'alta'); ch.update(.5); check('sem falas sobrepostas', out.length === 1); ch.update(1.1); check('a outra espera a vez', out.join() === 'alta,baixa');
  ch.say(who, 'urgente', L(10), 1.2); ch.update(1.2); check('urgente interrompe a menos importante', out.slice(-2).join() === ',urgente'); ch.say(who, 'velha', L(5), 1.3, () => ok); ok = false; ch.update(2.5); check('fala que perdeu o sentido é descartada', !out.includes('velha')); check('repetição respeita o intervalo', !ch.say(who, 'urgente', L(10), 3) && ch.say(who, 'urgente', L(10), 5));
}

/* ---------- encontros ---------- */
const setup = (trigger, extra = {}) => {
  clear(3); away(); c.x = -15; c.z = 30; const L = buildLevel({ id: 't', place: [['rebel_squad', 0, 0, { n: 3, sq: 'grupo', ang: 0 }], ['ai_point', -6, 2, { tag: 'pos', uses: ['emboscada'], anim: { stay: 'agachado', enter: 'sinal' } }], ['ai_point', 6, 2, { tag: 'pos', uses: ['emboscada'] }], ['ai_point', 0, 4, { tag: 'pos', uses: ['emboscada'] }],
    ['encounter', -15, 24, { w: 8, d: 4, id: 'teste', squad: 'grupo', trigger, stages: [{ name: 'posicionar', say: 'posicionar', gesture: 'chamar', roles: [{ n: 'resto', point: 'pos' }], until: ['prontos'], maxT: 12 }, { name: 'atacar', roles: [{ n: 1, agendas: { Flanquear: 40 } }], maxT: 2 }], ...extra }]] }, 1);
  A.populate(L); return [A.encounters.get('teste'), A.squads[0]];
};
let [x, gsq] = setup({ region: true }); step({ c: true }, 30); check('encontro espera o gatilho', x.state === 'armado' && gsq.members.length === 3); c.z = 24; step({ c: true }, 3); check('entrar na região ativa', x.state === 'ativo' && gsq.events.some(v => v.type === EV.ENCOUNTER));
const ready2 = until(() => x.i === 1, 400, { c: true }), spots = A.points.list.filter(q => q.tag === 'pos'); check('cada um assume um ponto diferente', ready2 >= 0 && gsq.members.every(q => spots.some(s => Math.hypot(s.x - q.npc.x, s.z - q.npc.z) < 1.2)), `${(ready2 / 30).toFixed(1)} s`); check('o gesto do grupo é sincronizado', log.filter(q => q[0] === 'an').length >= 3);
until(() => x.state === 'concluido', 120, { c: true }); step({ c: true }, 5); check('conclui e devolve a autonomia', x.state === 'concluido' && gsq.members.every(q => !q.order && q.exec.cur));
[x, gsq] = setup({ event: 'alarme' }); A.encounters.fire('alarme'); step({ c: true }, 10); check('acontecimento narrativo ativa', x.state === 'ativo'); g.damage.kill(gsq.members[0].npc, 0, 0, c, 1); step({ c: true }, 20); check('continua com um integrante a menos', x.state === 'ativo' && x.people.length === 2); for (const q of [...gsq.members]) g.damage.kill(q.npc, 0, 0, c, 1); step({ c: true }, 3); check('sem integrantes, é cancelado', x.state === 'cancelado');
[x, gsq] = setup({ interact: 'door', r: 6 }); W.obs.push({ id: 8000, x: -15, z: 25, w: 1.4, d: .2, h: 2.6, y0: 0, t: 'door', m: 'wood', hp: 100, open: false }); c.z = 26; g.interaction.interact(p); step({ c: true }, 2); check('interação com objeto ativa', x.state === 'ativo');
[x, gsq] = setup({ region: true }, { cancel: ['combate'] }); c.z = 24; step({ c: true }, 5); A.mindOf(gsq.members[0].npc); gsq.members[0].mem.put({ id: c.id, ch: c, x: 0, y: 0, z: 10, t: W.t, src: 'visao', conf: 1 }, W.t); step({ c: true }, 20); check('condição de cancelamento encerra a sequência', x.state === 'cancelado' && gsq.members.every(q => !q.order), x.why);

/* ---------- arquétipos ---------- */
clear(); const reb = npc(0, -8, { arch: 'rebel' }), sol = npc(0, -14, { arch: 'police' }); check('rebelde: mesmas agendas do soldado, outra facção, arma e aparência', archetype('rebel').schedules.join() === archetype('police').schedules.join() && reb.isHostileTo(sol) && reb.isHostileTo(c) && reb.skin === 3 && !reb.vest && sol.vest > 0);
reb.ang = Math.PI; c.x = 12; step({ c: true }, 30 * 8); check('rebeldes e soldados brigam entre si', reb.hp < 100 || sol.hp < 100 || reb.dead || sol.dead);
clear(); e = npc(0, -9, { arch: 'infected' }); m = A.mindOf(e); c.god = 0; until(() => c.hp < 100, 300); check('infectado usa o mesmo núcleo, sem esquadrão', c.hp < 100 && m.squad === null && m.log.some(l => l.agenda === 'Morder'), [...new Set(m.log.map(l => l.agenda).filter(Boolean))].join()); c.god = 1;

/* ---------- determinismo e depuração ---------- */
const run = seed => { const real = Math.random; Math.random = rng(99); clear(seed); W.t = 0; W.ids.char = 1000; for (const [bx, bz] of [[-4, -4], [4, -5], [0, -9]]) wall(bx, bz, 2.2, 1, { t: 'crate', h: 1, m: 'wood' }); const es = [-4, -1, 2, 5].map(x => npc(x, -13, { hp: 1e4 })); A.squad(es); c.vx = c.vz = 0; step({}, 30 * 12); Math.random = real; return JSON.stringify(es.map(q => [q.x.toFixed(4), q.z.toFixed(4), q.mind.log])); };
const r1 = run(11), r2 = run(11), r3 = run(12); check('mesma semente repete o cenário', r1 === r2); check('outra semente muda', r1 !== r3);
clear(); e = npc(0, -9); sq = A.squad([e, npc(2, -9)]); until(() => e.mind.state === STATE.COMBAT); step({}, 30); const snap = A.debug.snapshot(e.mind);
check('decisões podem ser inspecionadas', snap.state && snap.sched && snap.task && snap.why && snap.scores.length && snap.no.length && snap.mem.length, `${snap.sched}: ${snap.why}`); delete process.env.DEV; delete process.env.AI_DEBUG; check('depuração desligada fora do desenvolvimento', A.debug.toggle(p) === false);
done();

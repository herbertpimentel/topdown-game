// Habilidades e classes: herança, kit, efeito no motor de cada ligar/desligar, personagens no mapa, mecânica plugada e a API.
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { makeGame, check, done } from './helpers.mjs';
import { ABILITIES, ROLES, defineAbility, paramsFor, statusOf } from '../shared/abilities.js';
import { blocked, characterOf, classList, classOf, engineClasses, kitOf, parentOf, unitOf } from '../shared/classes.js';
import { npcDef, npcNames, PACKS } from '../shared/npcs.js';
import { defineMechanic } from '../server/mechanics.js';
import { stepPlayer } from '../shared/movement.js';
import { move } from '../shared/physics.js';
import { applyMe } from '../shared/selfState.js';
import { STATE, schedule } from '../server/ai/core/registry.js';

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b), cls = (base, abilities, x = {}) => ({ id: 'x', name: 'X', base, abilities, ...x });
const kitWith = (base, abilities) => kitOf(classOf('x', { x: cls(base, abilities) }));

/* ---------- registro ---------- */
check('toda habilidade tem nome, categoria e vale para alguém', Object.values(ABILITIES).every(A => A.n && (A.applies.player || A.applies.npc)));
check('necessidades apontam para habilidades que existem', Object.values(ABILITIES).every(A => A.needs.every(n => ABILITIES[n])));
const agendas = Object.values(ABILITIES).flatMap(A => A.agendas); check('agendas existem e cada uma é de uma só habilidade', new Set(agendas).size === agendas.length && agendas.every(s => !!schedule(s)));
check('pendentes aparecem nas classes e nunca no kit', Object.keys(ROLES).length === 5 && classOf('player').abilities.voar && !classOf('player').abilities.voar.on && !kitWith('player', { voar: { on: true } }).voar && statusOf('voar', 'player') === 'pendente');

/* ---------- classes do motor: iguais ao que já existia ---------- */
for (const n of npcNames()) { const a: any = npcDef(n), d = unitOf(n).npc, pack = [...new Set(a.behaviors.flatMap(b => PACKS[b]))];
  check(`${n}: mesmas agendas, sentidos, corpo e velocidades do arquétipo`, same(d.schedules, pack) && same(d.senses, a.senses) && same(d.body, a.body) && same(d.speed, a.speed) && same(d.bias, a.bias || {}) && d.arsenal === (a.arsenal ?? null) && d.doors === (a.doors || 'abre'), d.schedules.filter(s => !pack.includes(s)).join()); }
check('jogador do motor tem tudo o que está pronto', Object.values(ABILITIES).every(A => A.off || !A.ready.includes('player') || kitOf(classOf('player'))[A.id]));

/* ---------- herança ---------- */
const docs: any = { atleta: { id: 'atleta', name: 'Atleta', base: 'player', abilities: { correr: { fator: 3 }, nadar: { on: false } } }, velocista: { id: 'velocista', name: 'Velocista', base: 'atleta', abilities: { correr: { folego: 20 }, nadar: { on: true }, saltar: { impulso: 999 }, nada: { on: true }, escalar: { altura: 'x' } } } };
const V = classOf('velocista', docs); check('herda da origem e soma as mudanças', V.abilities.correr.fator === 3 && V.abilities.correr.folego === 20 && V.abilities.nadar.on && !classOf('atleta', docs).abilities.nadar.on && V.role === 'player' && V.root === 'player');
check('valor fora do limite é ajustado, inválido e desconhecido são ignorados', V.abilities.saltar.impulso === 15 && V.abilities.escalar.altura === classOf('player').abilities.escalar.altura && !V.abilities.nada);
const ana = characterOf({ id: 'ana', name: 'Ana', class: 'velocista', look: {}, abilities: { correr: { fator: 2 } } }, docs); check('o personagem muda a classe dele', ana.abilities.correr.fator === 2 && ana.abilities.correr.folego === 20);
const over = { player: { id: 'player', name: 'Jogador', abilities: { saltar: { on: false } } }, ...docs }; check('personalizar a classe do motor alcança quem deriva dela', !classOf('velocista', over).abilities.saltar.on && parentOf(over.player, over).abilities.saltar.on);
check('herança em círculo, consigo mesma ou sem origem é acusada', ['a', 'c', 'd'].every(id => classOf(id, { a: cls('b', {}, { id: 'a' }), b: cls('a', {}, { id: 'b' }), c: cls('c', {}, { id: 'c' }), d: cls('zzz', {}, { id: 'd' }) }).broken) && !unitOf('d', { d: cls('zzz', {}) }));
check('classe inexistente cai na padrão e avisa', characterOf({ id: 'q', name: 'Q', class: 'zzz', playable: true }, docs).problems.length === 1 && unitOf('zzz', docs) === null && unitOf('@q', docs, {}) === null);
check('o que falta é explicado', blocked(classOf('x', { x: cls('player', { correr: { on: false } }) }), 'deslizar') === 'Correr' && !kitWith('player', { correr: { on: false } }).deslizar && !kitWith('police', { andar: { on: false } }).patrulhar);
check('lista junta motor e projeto sem repetir', classList(over).length === engineClasses().length + 2);

/* ---------- efeito no jogador ---------- */
const { g, p, step } = makeGame('galpao'), c = p.char, W = g.world, A = g.ai;
const clear = (abilities = {}) => { W.chars.splice(0, W.chars.length, c); W.obs.length = 0; W.fires.length = 0; W.grenades.length = 0; W.pickups.clear(); A.reset(1); Object.assign(c, { x: 0, z: 0, y: 0, gy: 0, vx: 0, vz: 0, god: 1, down: false, dead: false, crouch: false, sprint: false, stam: 1, jump: 0, ang: Math.PI }); g.equipKit(c, { kit: kitWith('player', abilities) }); g.state = 'play'; step({}, 5); };
const run = (abilities, inp, n = 20) => { clear(abilities); c.x = c.z = 0; step(inp, n); return Math.hypot(c.x, c.z); };
const walk = run({}, { mx: 1 }), fast = run({}, { mx: 1, sp: true });
check('andar: velocidade e desligar', Math.abs(run({ andar: { velocidade: classOf('player').abilities.andar.velocidade * 2 } }, { mx: 1 }) / walk - 2) < .25 && run({ andar: { on: false } }, { mx: 1 }) < .05, `${walk.toFixed(2)} m`);
check('correr: desligado só anda, fator maior vai mais longe', fast > walk * 1.2 && Math.abs(run({ correr: { on: false } }, { mx: 1, sp: true }) - walk) < .1 && run({ correr: { fator: 3 } }, { mx: 1, sp: true }) > fast * 1.2);
check('agachar desligado', (clear({ agachar: { on: false } }), step({ c: true }, 5), !c.crouch) && (clear(), step({ c: true }, 5), !!c.crouch));
clear({ corpo: { vida: 250 } }); check('vida vem da classe', c.hp === 250 && c.max === 250);
const shot = abilities => { clear(abilities); const e = A.spawn('militia', { x: 0, z: -5, hp: 500 }); e.brain = null; for (let i = 0; i < 10; i++) g.combat.fire(c, { dmg: 10, sp: 0, range: 30, pel: 1, noise: 1 }, 'rifle'); return 500 - e.hp; };
const normal = shot({}); check('dano do tiro por classe', normal > 0 && shot({ atirar: { dano: 2 } }) > normal * 1.6, `${normal} / ${shot({ atirar: { dano: 2 } })}`);

/* ---------- efeito nos NPCs ---------- */
g.content = { ...g.content, unit: id => unitOf(id, defs, cast) }; const defs: any = {}, cast: any = {};
const npc = (base, abilities, o: any = {}) => { defs.t = cls(base, abilities, { id: 't' }); return A.spawn('t', { x: 0, z: -9, ang: 0, ...o }); }, until = (f, n = 300) => { for (let i = 0; i < n; i++) { if (f()) return true; step({}, 1); } return f(); };
clear(); let e = npc('police', {}), m = A.mindOf(e); check('soldado de classe do projeto percebe e combate', until(() => m.state === STATE.COMBAT));
clear(); e = npc('police', { perceber: { on: false } }); m = A.mindOf(e); check('sem perceber, não nota o jogador', !until(() => m.state === STATE.COMBAT, 150));
clear(); e = npc('police', { corpo: { vida: 333 } }); check('vida da classe, e a do level vence', e.max === 333 && npc('police', { corpo: { vida: 333 } }, { hp: 40 }).hp === 40);
clear(); e = npc('police', { andar: { on: false } }); const x0 = e.x, z0 = e.z; step({}, 150); check('sem andar, fica plantado', Math.hypot(e.x - x0, e.z - z0) < .3);
check('sem atirar: sem arsenal e sem agendas de tiro', (u => !u.kit.atirar && !u.npc.arsenal && !['Suprimir', 'Flanquear', 'LutarCaido'].some(s => u.npc.schedules.includes(s)))(unitOf('x', { x: cls('police', { atirar: { on: false } }) })));
check('ligar o que o arquétipo não tem acrescenta a agenda', !unitOf('police').npc.schedules.includes('Vagar') === !!unitOf('x', { x: cls('police', { vagar: { on: true } }) }).npc.schedules.includes('Vagar'));
check('preferência e portas', unitOf('x', { x: cls('police', { suprimir: { preferencia: 30 } }) }).npc.bias.Suprimir === (npcDef('police').bias?.Suprimir || 0) + 30 && unitOf('x', { x: cls('police', { abrir: { on: false } }) }).npc.doors !== 'abre');
{ const fall = abilities => { clear(); const q = npc('militia', abilities, { z: -30 }); q.ai.idle = false; const R = Math.random; Math.random = () => .01; let down = 0; try { for (let i = 0; i < 40 && !q.dead; i++) { g.damage.hurt(q, 30, 0, 1, c, q.x, q.z); if (q.down) { down = 1; break; } } } finally { Math.random = R; } return down; };
  check('cai ferido; sem a habilidade, morre direto', fall({}) && !fall({ cair_ferido: { on: false } })); }
for (const n of npcNames()) { clear(); defs.t = cls(n, Object.fromEntries(Object.keys(classOf(n).abilities).map(id => [id, { on: false }])), { id: 't' }); let err = ''; try { A.spawn('t', { x: 0, z: -5 }); step({ mx: 1 }, 90); } catch (x) { err = x.stack; } check(`${n} com tudo desligado não quebra a partida`, !err, err); }
for (const id of Object.keys(ABILITIES)) for (const n of ['police', 'infected']) if (statusOf(id, classOf(n).role) === 'pronta' && !ABILITIES[id].fixed) { clear(); let err = ''; try { const on = classOf(n).abilities[id].on; npc(n, { [id]: { on: !on } }); step({ mx: .5 }, 60); } catch (x) { err = x.stack; } if (err) check(`${n} com ${id} trocada`, false, err); }
for (const id of Object.keys(ABILITIES)) if (statusOf(id, 'player') === 'pronta' && !ABILITIES[id].fixed) { let err = ''; try { clear({ [id]: { on: false } }); step({ mx: 1, sp: true, c: true }, 20); } catch (x) { err = x.stack; } if (err) check(`jogador sem ${id}`, false, err); }
check('nenhuma habilidade trocada sozinha quebra a partida', true);

/* ---------- portas: arrombar (um chute) e forçar (várias pancadas) ---------- */
const door = (x, z) => { const o = { id: 9000, x, z, w: 1.4, d: .2, h: 2.6, y0: 0, t: 'door', m: 'wood', hp: 140, open: false, on: 0 }; W.obs.push(o); return o; };
const beat = (abilities, kick, n) => { clear(abilities); const o: any = door(0, -1); c.x = c.z = 0; c.ang = Math.PI; let hits = 0; while (hits < n && !o.open && !o.dead) { p.melCd = 0; c.busy = 0; g.combat.melee(p, kick); hits++; } return o.open || o.dead ? hits : 0; };
const off = { on: false }, slow = beat({}, false, 20);
check('jogador: o chute arromba na hora e o soco força aos poucos', beat({}, true, 20) === 1 && slow > 1, slow + ' socos');
check('sem arrombar, o chute só força; sem forçar, o soco não derruba', beat({ arrombar: off }, true, 20) > 1 && beat({ forcar: off }, false, 20) === 0 && beat({ forcar: off }, true, 20) === 1 && beat({ arrombar: off, forcar: off }, true, 20) === 0);
check('mais força, menos golpes', beat({ forcar: { dano: 5 } }, false, 20) < slow);
const through = abilities => { clear(); c.x = 0; c.z = 3; W.obs.push({ id: 9001, x: -5.7, z: -3, w: 10, d: .4, h: 3, y0: 0, t: 'wall', m: 'solid', hp: Infinity }, { id: 9002, x: 5.7, z: -3, w: 10, d: .4, h: 3, y0: 0, t: 'wall', m: 'solid', hp: Infinity }); const o: any = door(0, -3), q = npc('infected', abilities, { z: -5 }); let bangs = 0, em = W.emit; W.emit = (...a) => { if (a[0] === 'ml' && a[1] === q.id && !o.open) bangs++; em.apply(W, a); }; g.awareness.alert(q, false, c); until(() => o.open || o.dead, 450); W.emit = em; return o.open || o.dead ? bangs : 0; };
const many = through({}), one = through({ arrombar: { on: true } }); check('infectado força a porta; com arrombar, abre de uma vez; sem nenhuma, não passa', many > 1 && one === 1 && through({ forcar: off }) === 0, `${many} / ${one}`);

/* ---------- água funda sem saber nadar: boia, se afoga ou afunda ---------- */
const pool = (y0 = -3, x = 0, z = 5, w = 8, d = 8) => W.obs.push({ id: 9100 + W.obs.length, x, z, w, d, h: 0, y0, t: 'water', m: 'solid', hp: Infinity } as any);
const dive = (agua, more: any = {}, y0 = -3) => { clear(agua ? { nadar: { on: false, agua, ...more } } : {}); pool(y0); Object.assign(c, { x: 0, z: 5, y: 0, god: 0, hp: 100, air: 1 }); p.regenT = 99; step({}, 60); };
const lives = () => { c.dead = false; c.hp = c.max; p.respawn = 0; };
check('o kit leva o que acontece com quem não sabe', kitWith('player', { nadar: { on: false, agua: 'afunda' } }).corpo.sem.nadar.agua === 'afunda' && !kitOf(classOf('player')).corpo.sem);
dive(null); step({}, 600); check('quem nada fica na superfície e não perde ar', c.swim && c.air === 1 && c.hp === 100);
dive('boia'); step({}, 600); check('boia: na superfície, sem risco', c.swim && Math.abs(c.y + 1.35) < .05 && c.air === 1 && c.hp === 100); const slow0 = c.z; step({ mz: 1 }, 60); check('e vai devagar até a borda, de onde sai', c.z > slow0 + .8 && c.z < slow0 + 1.6); step({ mz: 1 }, 240); step({ mz: 1, r: true, a: 0 }); step({}, 60); check('saiu', c.y === 0 && !c.swim, c.y);
dive('afoga', { ar: 5, dano: 50 }); check('se afoga: na superfície, o ar vai acabando', c.swim && c.air < .75 && c.air > .5 && c.hp === 100, c.air); step({}, 100); check('sem ar, perde vida', c.air === 0 && c.hp < 100 && !c.dead, c.hp.toFixed(0)); step({}, 90); check('e morre', c.dead); lives();
dive('afoga', { ar: 20 }); step({ mz: 1 }, 260); step({ mz: 1, r: true, a: 0 }); step({}, 120); check('alcança a borda a tempo, sai e recupera o ar', !c.dead && c.y === 0 && c.air === 1, c.y + ' ' + c.air);
dive('afunda', { ar: 30 }); step({}, 60); check('afunda até o fundo', c.sunk && !c.swim && Math.abs(c.y + 3) < .02 && c.air < 1, c.y); step({ mz: 1 }, 260); step({ mz: 1, r: true, a: 0 }, 5); check('no fundo não alcança a borda nem salta', Math.abs(c.y + 3) < .02 && !c.vault, c.y); step({}, 900); check('e morre sem ar', c.dead); lives();
dive('afunda', {}, -1.4); step({}, 200); check('onde a cabeça fica de fora, respira', c.sunk && c.air === 1 && c.y === -1.4, c.y); step({ mz: 1 }, 200); step({ mz: 1, r: true, a: 0 }); step({}, 60); check('e consegue sair', c.y === 0, c.y);
dive('afunda', { ar: 60 }); pool(-.9, 0, 11, 8, 4); step({ mz: 1 }, 300); check('do fundo não atravessa a parede para o raso', c.y === -3 && c.z < 9.1, c.z + ' ' + c.y);
// a previsão do cliente dá no mesmo lugar
for (const agua of ['afoga', 'afunda']) { clear({ nadar: { on: false, agua, ar: 100 } }); pool(); Object.assign(c, { x: 0, z: -1, god: 1 }); let me = null, worst = 0; const em = p.sock.emit; p.sock.emit = (t, d) => { if (t === 's') me = d.me; em.call(p.sock, t, d); }; step(); let n = 0; for (let i = 0; i < 260; i++) { const inp = { mx: i % 40 < 10 ? .5 : 0, mz: i > 200 ? -1 : 1, a: 0 }, q: any = applyMe({ r: .42, kit: c.kit }, me); stepPlayer(q, inp, 1 / 30, W.obs); step(inp); worst = Math.max(worst, Math.hypot(q.x - c.x, q.y - c.y, q.z - c.z)); if (c.swim || c.sunk) n++; } p.sock.emit = em; check(agua + ': a previsão bate com o servidor', worst < .04 && n > 100, worst.toFixed(4)); }
// NPC
const toss = (abilities, o: any = {}) => { clear(); c.x = 0; c.z = -12; pool(); const q = npc('infected', abilities, { x: 0, z: 2.2 }); Object.assign(q, { y: -.5, ...o }); return q; };
let q1 = toss({ nadar: { on: false, agua: 'afunda', ar: 3, dano: 100 } }, { z: 5 }); check('NPC que afunda morre no fundo', until(() => q1.dead, 400) && q1.y < -2, q1.y);
q1 = toss({ nadar: { on: false, agua: 'boia' } }); check('NPC que boia volta para a margem', until(() => q1.y >= 0 && !q1.swim, 400) && !q1.dead, q1.y + ' ' + q1.z);
q1 = toss({ nadar: { on: false, agua: 'afoga', ar: 60 } }); check('NPC que se afoga também tenta sair', until(() => q1.y >= 0 && !q1.swim, 400) && !q1.dead);
q1 = toss({}); check('NPC que sabe nadar sai sozinho', until(() => q1.y >= 0 && !q1.swim, 600) && !q1.dead, q1.y + ' ' + q1.z);
{ clear(); pool(); const q = npc('infected', { nadar: { on: false, agua: 'afunda' } }, { x: 0, z: 0 }); q.ai.idle = false; let wet = false; for (let i = 0; i < 90; i++) { move(q, 0, 1, 3, 1 / 30, W.obs); wet ||= q.y < -.1; } check('quem não sabe nadar não entra andando na água', !wet && q.z < 1.1, q.z); }

/* ---------- inventário ---------- */
const gear = abilities => { clear(abilities); p.resetLoadout(); c.mel = 'fist'; g.items.outfit(p); return p.inventory; }, owns = () => [p.meds, p.gren, p.rocks, p.bottles, p.cans];
const take = (kind, more = {}) => { const k = { id: W.ids.pickup++, kind, x: c.x, z: c.z, y: 0, ...more }; W.pickups.set(k.id, k); const r = g.loot.reachable(p); if (r) g.loot.grab(p, r); step({}, 25); return !!r; };
check('toda classe de jogador nasce com inventário ligado, e a granada só lança', classOf('player').abilities.inventario.on && !('inicio' in classOf('player').abilities.granada));
gear({}); check('sem mudar nada, começa com o de sempre', same(p.inventory.slots.map(s => s.id), ['pistol', 'smg']) && same(owns(), [1, 3, ...owns().slice(2)]) && p.inventory.slots[1].res === 96);
gear({ inventario: { arma: 'rifle', grenade: 5, med: 0 } }); check('o conteúdo inicial vem da classe', same(p.inventory.slots.map(s => s.id), ['pistol', 'rifle']) && p.gren === 5 && p.meds === 0);
gear({ inventario: { arma: 'nenhuma', grenade: 5 }, granada: { on: false } }); check('mas não o que não sabe usar', same(p.inventory.slots.map(s => s.id), ['pistol']) && p.gren === 0);
const none = { on: false };
gear({ inventario: none }); check('sem inventário, só o que está na mão', p.inventory.hand === 'pistol' && owns().every(n => !n)); g.action(p, { k: 'sw', id: 'fist' }); check('e não troca', p.inventory.hand === 'pistol');
check('pegar outro larga o atual', take('rifle', { ammo: { mag: 7, res: 9 } }) && p.inventory.hand === 'rifle' && p.inventory.current.mag === 7 && [...W.pickups.values()].some(k => k.kind === 'pistol') && !g.items.holds(p, 'pistol'));
W.pickups.clear(); check('troca arma por faca e faca por granada', take('knife') && p.inventory.hand === 'knife' && c.mel === 'knife' && [...W.pickups.values()].some(k => k.kind === 'rifle' && k.ammo.mag === 7) && (W.pickups.clear(), take('grenade')) && p.inventory.hand === 'grenade' && c.mel === 'fist' && p.gren > 0);
W.pickups.clear(); p.gren = 1; g.action(p, { k: 'gr', x: 8, z: 0 }); check('lançou a última: mãos vazias', p.inventory.hand === 'fist' && p.gren === 0); W.grenades.length = 0; step({ f: true }, 10); check('e continua jogando', p.inventory.hand === 'fist');
W.pickups.clear(); check('de mãos vazias, pega', take('pistol') && p.inventory.hand === 'pistol'); W.pickups.clear(); g.action(p, { k: 'dp', id: 'pistol' }); step({}, 5); check('e larga', p.inventory.hand === 'fist' && W.pickups.size === 1);
gear({ inventario: { on: false, objeto: 'med' } }); c.god = 1; c.hp = 40; W.pickups.clear(); step({}, 2); step({ f: true }, 2); step({}, 120); check('começa com o objeto escolhido; usou o kit, acabou', c.hp > 80 && p.inventory.hand === 'fist', c.hp + p.inventory.hand);
gear({ inventario: { on: false, objeto: 'rifle' }, atirar: { on: false } }); check('objeto que não sabe usar: mãos vazias', p.inventory.hand === 'fist');

/* ---------- desmembramento ---------- */
const cut = (abilities, i, mine = {}, base = 'militia') => { clear(mine); const q = npc(base, abilities, { z: -30, hp: 5000 }); q.vest = 0; q.helmet = null; const zone = i === 0 ? 'head' : i < 3 ? 'chest' : 'legs', lx = i === 1 || i === 3 ? -.3 : .3; let n = 0; while (!(q.gone & 1 << i) && !q.dead && n < 60) { n++; q.down = false; g.damage.hurt(q, 10, 0, 1, c, q.x + lx * Math.cos(q.ang), q.z - lx * Math.sin(q.ang), 0, 1, { zone, h: 1, dist: 9 }); } return { q, n, off: !!(q.gone & 1 << i) }; };
const arm = cut({}, 2), leg = cut({}, 4); check('tiros arrancam braço e perna', arm.off && leg.off, arm.n + ' ' + leg.n);
check('resistência e facilidade mudam quantos tiros', cut({ perder_braco: { resistencia: 3 } }, 2).n > arm.n * 2 && cut({}, 2, { arrancar: { forca: 3 } }).n < arm.n);
check('desligado, não perde; e quem não sabe arrancar, não arranca', !cut({ perder_braco: none }, 2).off && !cut({ perder_perna: none }, 4).off && !cut({}, 2, { arrancar: none }).off);
{ const k = cut({ perder_braco: { quando: 'morte' } }, 2); check('só ao morrer', !k.off && (g.damage.kill(k.q, 0, 1, c, 1), g.damage.sever(k.q, 2, 0, 1, c))); }
{ const h = npc('militia', {}), k = npc('militia', { perder_cabeca: none }); for (const q of [h, k]) g.damage.kill(q, 0, 1, c, 1); check('cabeça', g.damage.sever(h, 0, 0, 1, c) && !g.damage.sever(k, 0, 0, 1, c)); }
{ clear(); const z = npc('infected', {}, { hp: 500 }), y = npc('infected', { sem_perna: none }, { hp: 500 }), x = npc('infected', { sem_braco: none }, { hp: 60 }); g.damage.sever(z, 3, 0, 1, c); g.damage.sever(y, 3, 0, 1, c); check('infectado sem perna rasteja; sem a habilidade, morre', z.crawl && !z.dead && y.dead); g.damage.sever(x, 1, 0, 1, c); check('sem braço e sem a habilidade, sangra até morrer', !x.dead && until(() => x.dead, 400)); }
{ clear({ arrancar: none }); const q = npc('militia', {}, { hp: 20 }); g.damage.kill(q, 0, 1, c, 1); g.damage.blastLimbs(q, 200, 0, 1, c); g.damage.tear(q, 'head', 0, 1, 5, c); check('explosão e escopeta também respeitam', q.gone === 0); }

/* ---------- personagem no mapa ---------- */
cast.ze = { id: 'ze', name: 'Zé', class: 'rebel', look: { skin: '#123456' }, abilities: { corpo: { vida: 77 } } }; cast.bia = { id: 'bia', name: 'Bia', class: 'ally', look: { skin: '#654321' } };
clear(); e = A.spawn('@ze', { x: 0, z: -9 }); check('personagem do projeto vira inimigo com a ficha e a aparência dele', e.max === 77 && e.look.skin === '#123456' && e.kind !== 'ally');
const ally = A.spawn('@bia', { x: 2, z: 2 }); step({}, 30); check('e aliado', ally.kind === 'ally' && ally.brain && ally.look.skin === '#654321');
clear(); { const at = { plan: null, enemies: [{ x: 0, z: -9, arch: '@ze' }, { x: 3, z: -9, arch: 'ally' }, { x: 5, z: -9, arch: '@bia' }, { x: 7, z: -9, arch: 'civilian' }, { x: -5, z: -9, arch: 'infected' }, { x: -9, z: -9, arch: 'sumiu' }] }, err = console.error; console.error = () => {}; A.populate(at); console.error = err; step({}, 10);
  const n = k => W.chars.filter(q => q !== c && k(q)).length; check('um level com classe de todo tipo, e uma que não existe mais, monta a partida', n(q => q.kind === 'ally') === 2 && n(q => q.kind === 'civ') === 1 && n(q => q.kind === 'enemy') === 3 && n(q => q.inf) === 1, W.chars.map(q => q.kind).join()); }
{ const heroes = [{ id: 'h1', kit: kitWith('player', { corpo: { vida: 60 } }), look: {} }, { id: 'h2', kit: kitWith('player', { corpo: { vida: 160 } }), look: {} }]; g.content = { ...g.content, playables: heroes };
  const q = g.join({ id: 's2', emit() { } }, 'Dois', undefined, 'h2'); check('quem entra joga com o personagem que escolheu', g.heroOf(q).id === 'h2' && q.char.max === 160 && q.char.kit === heroes[1].kit); }

/* ---------- mecânica plugada ---------- */
{ let born = 0, ticks = 0, used = [];
  defineAbility('teste_grito', { n: 'Grito', cat: 'combate', player: true, npc: ['soldado'], off: true, key: 'KeyU', params: { raio: { n: 'Raio', v: 4, min: 1, max: 20 }, espera: { n: 'Espera', v: 2, min: 0, max: 60 } } });
  defineMechanic('teste_grito', { cooldown: 'espera', spawn: () => born++, tick: () => ticks++, use: (g, c, kit, a) => { used.push([kit.raio, a.x]); } });
  check('mecânica nova aparece desligada em todas as classes', classOf('player').abilities.teste_grito.on === false && classOf('police').abilities.teste_grito.raio === 4 && paramsFor('teste_grito', 'player').length === 2);
  const act = () => g.action(p, { k: 'ab', id: 'teste_grito', x: 3, z: 0 });
  clear(); act(); check('desligada não age', !used.length && !ticks); clear({ teste_grito: { on: true, raio: 9 } }); step({}, 5); act(); act(); check('ligada: prepara, conta os ticks, usa com o parâmetro da classe e respeita a espera', born === 1 && ticks >= 5 && same(used, [[9, 3]]), JSON.stringify([born, ticks, used]));
  step({}, 70); act(); check('passada a espera, usa de novo', used.length === 2); let err = ''; try { defineMechanic('nao_existe', {}); } catch (x) { err = x.message; } check('mecânica sem ficha é recusada', err.includes('sem ficha')); }

/* ---------- API do projeto ---------- */
const dir = mkdtempSync(join(tmpdir(), 'habilidades-')), port = 21000 + Math.floor(Math.random() * 20000), base = `http://127.0.0.1:${port}`, child = spawn(process.execPath, ['.build/server/index.js'], { env: { ...process.env, PORT: String(port), PROJECTS_DIR: dir, NODE_ENV: '' }, stdio: 'ignore' });
const call = async (method, path, body = undefined) => { const r = await fetch(base + path, { method, headers: { 'Content-Type': 'application/json', 'X-Editor': '1' }, body: body && JSON.stringify(body) }); return [r.status, await r.json()] as [number, any]; };
try {
  let up = false; for (let i = 0; i < 100 && !up; i++) { try { up = (await fetch(base + '/health')).ok; } catch { await delay(100); } }
  const [, J] = await call('POST', '/api/projects', { name: 'Classes' }), P = '/api/projects/' + J.id, put = async (kind, id, d, q = '') => (await call('PUT', `${P}/${kind}/${id}${q}`, d))[0];
  check('cria classe, derivada e personagem', await put('classes', 'ninja', { name: 'Ninja', base: 'player', abilities: { saltar: { impulso: 9 } } }) === 200 && await put('classes', 'mestre', { name: 'Mestre', base: 'ninja', abilities: {} }) === 200 && await put('characters', 'ana', { name: 'Ana', class: 'mestre', playable: true, look: {}, abilities: { saltar: { custo: 0 } } }) === 200);
  check('recusa origem inexistente, círculo, classe inexistente e NPC jogável', await put('classes', 'ruim', { name: 'R', base: 'nada' }) === 400 && await put('classes', 'ninja', { name: 'Ninja', base: 'mestre', abilities: {} }, '?overwrite=true') === 400 && await put('characters', 'b', { name: 'B', class: 'nada', look: {} }) === 400 && await put('characters', 'b', { name: 'B', class: 'police', playable: true, look: {} }) === 400);
  check('personaliza e restaura classe do motor', await put('classes', 'police', { name: 'Tropa', abilities: { corpo: { vida: 200 } } }) === 200 && (await call('GET', P))[1].classes.find(k => k.id === 'police').custom && (await call('DELETE', P + '/classes/police'))[0] === 200 && !(await call('GET', P))[1].classes.find(k => k.id === 'police').custom);
  const [, O] = await call('GET', P); check('visão geral traz classes, personagens e jogáveis', O.classes.find(k => k.id === 'mestre').uses === 1 && O.characters[0].className === 'Mestre' && O.characters[0].role === 'player' && O.playables[0].id === 'ana');
  check('não exclui classe em uso', (await call('DELETE', P + '/classes/ninja'))[0] === 409 && (await call('DELETE', P + '/classes/mestre'))[0] === 409); await call('DELETE', P + '/characters/ana'); check('livre, exclui', (await call('DELETE', P + '/classes/mestre'))[0] === 200);
} finally { child.kill(); await delay(200); rmSync(dir, { recursive: true, force: true, maxRetries: 5 }); }
done();

// Corpo a corpo, abate com tempo, pegar do chão e porta que abre para longe de quem empurra.
import { makeGame, buildObs0, check, done } from './helpers.mjs';
import { MELEE, PICK, GRAB, MIDS } from '../shared/melee.js';
import { stepPlayer } from '../shared/movement.js';

const { g, p, step } = makeGame('galpao'), c = p.char, W = g.world, A = g.ai; let log = []; g.director.t = 1e9;
const em = W.emit.bind(W); W.emit = (...e) => { log.push(e); em(...e); };
const clear = (mel = 'fist') => { W.chars.splice(0, W.chars.length, c); W.obs.length = 0; W.pickups.clear(); A.reset(1); log = []; Object.assign(c, { x: 0, z: 0, y: 0, vx: 0, vz: 0, hp: 100, dead: false, down: false, busy: 0, ang: 0, mel, crouch: false }); p.inventory.hand = mel; p.melCd = 0; p.comboT = -9; };
const of = k => log.filter(e => e[0] === k), foe = (z = 1.2, hp = 1000) => { const e = A.spawn('militia', { x: 0, z, ang: 0, hp, w: 'rifle' }); return e; }, still = e => { e.ai.idle = false; e.ai.stun = 99; };
const hit = (kick = false) => { p.melCd = 0; g.combat.melee(p, kick); };

// sequência
for (const mel of MIDS) { clear(mel); const e = foe(); still(e); const d = []; for (let i = 0; i < 3; i++) { const h = e.hp; hit(); d.push(h - e.hp); e.x = 0; e.z = 1.2; } check(`${MELEE[mel].n}: três golpes, o último é o forte`, of('ml').map(l => l[4]).join() === '0,1,2' && d[2] > d[0] && d[0] > 0, d.map(Math.round).join(' ')); check(`${MELEE[mel].n}: a arma vai no evento`, of('ml')[0][5] === MIDS.indexOf(mel)); }
clear(); hit(); step({}, 60); hit(); check('parar de bater recomeça a sequência', of('ml')[1][4] === 0);
clear(); p.melCd = 0; g.combat.melee(p); g.combat.melee(p); check('não bate antes do intervalo', of('ml').length === 1);
clear('bat'); { const e = foe(); still(e); for (let i = 0; i < 3; i++) { e.x = 0; e.z = 1.2; hit(); } check('taco derruba no golpe forte', of('dn').length === 1 || e.down); }
clear(); { const e = foe(); still(e); hit(true); check('chute empurra e atordoa', of('ml')[0][2] === 1 && e.hp < 1000); }

// abate
for (const mel of MIDS) { clear(mel); const e = foe(1.2, 100); e.ai.idle = true; hit(); const t = of('tk')[0]; check(`abate com ${MELEE[mel].n}: agarra, não mata na hora`, t && !e.dead && e.grabbed === c && c.busy > 0 && Math.abs(Math.hypot(e.x - c.x, e.z - c.z) - GRAB.gap) < .05); const x = c.x; step({ mz: 1, mx: 1 }, 5); check('  preso no gesto', c.x === x); step({}, Math.ceil(MELEE[mel].take * 30) + 2); check('  morre no fim', e.dead); }
clear(); { const e = foe(1.2, 100); e.ai.idle = true; hit(); step({}, 5); c.down = true; step({}, 40); check('atacante caiu no meio: a vítima se solta', !e.dead && !e.grabbed && !e.ai.idle); c.down = false; }

// pegar do chão
clear(); g.loot.spawn('rock', .6, .6, 0); const r0 = p.rocks; step({ mx: .3, mz: .3 }, 20); check('passar por cima não pega', p.rocks === r0);
clear(); g.loot.spawn('rock', .6, .6, 0); g.loot.spawn('ammo', .9, .7, 0); g.interaction.interact(p); check('E abaixa antes de pegar', of('pu').length === 1 && p.rocks === r0 && W.pickups.size === 2); step({}, Math.ceil(PICK.at * 30) + 2); check('a mão chega e leva o que está junto', p.rocks === r0 + 1 && W.pickups.size === 0);
clear('knife'); g.loot.spawn('bat', .5, .5, 0); g.interaction.interact(p); step({}, 20); check('troca a arma branca e deixa a antiga', c.mel === 'bat' && [...W.pickups.values()].some(k => k.kind === 'knife'));
clear(); W.obs.push(buildObs0({ id: 9001, t: 'wall', x: 0, z: .7, w: 4, d: .2, h: 3, y0: 0, m: 'brick' })); g.loot.spawn('ammo', 0, 1.2, 0); check('não pega através da parede', !g.loot.reachable(p));

// porta
for (const [x, z, w, d, n] of [[0, 1, 1, .2, 'de sul'], [0, -1, 1, .2, 'de norte'], [1, 0, .2, 1, 'de oeste'], [-1, 0, .2, 1, 'de leste']]) {
  clear(); const o = buildObs0({ id: 9002, t: 'door', x, z, w, d, h: 2.6, y0: 0, hinge: -1, open: false }); W.obs.push(o); W.byId?.set?.(9002, o); g.interaction.interact(p); const want = (w > d ? z : x) > 0 ? 1 : -1;
  check(`porta abre para longe de quem empurra (${n})`, o.open && o.dir === want && of('dr')[0][5] === want && of('hd')[0][2] === 1); step({}, 5); log = []; g.interaction.interact(p); check('  fechar puxa com a mão', !o.open && of('hd')[0][2] === 0);
}

clear(); { const o = buildObs0({ id: 9003, t: 'door', x: 0, z: .7, w: 1, d: .2, h: 2.6, y0: 0, hinge: -1, open: false }); W.obs.push(o); g.loot.spawn('bat', .9, -.6, 0); check('porta mais perto que o item abre primeiro', g.interaction.interact(p) === 'door' && o.open); c.x = .8; c.z = -.5; check('item mais perto que a porta é pego', g.interaction.interact(p) === 'pick'); }

// predição: servidor e cliente andam igual com o gesto no meio
{ const mk = () => ({ x: 0, z: 0, y: 0, vx: 2, vz: 0, vy: 0, r: .35, sta: 1, busy: .3, slow: 1, roll: 0, rollCd: 0, slideCd: 0, slide: 0, staD: 0 }), a = mk(), b = mk(); for (let i = 0; i < 30; i++) stepPlayer(a, { mx: 1, mz: 0, a: 0 }, 1 / 30, [], []); for (let i = 0; i < 60; i++) stepPlayer(b, { mx: 1, mz: 0, a: 0 }, 1 / 60, [], []); check('gesto trava o passo e depois solta, em qualquer taxa de quadros', a.x > .5 && Math.abs(a.x - b.x) < .25, `${a.x.toFixed(2)} ${b.x.toFixed(2)}`); }
done();

// Escada vertical: agarrar, subir, descer, pular fora, entrar pelo alto, giros e predição do cliente.
import { makeGame, buildObs0, check, done } from './helpers.mjs';
import { stepPlayer, jumpAction } from '../shared/movement.js';
import { LADDER, ladderFrame, findLadder, handsFull, faceLock } from '../shared/traverse.js';
import { applyMe } from '../shared/selfState.js';
import { buildLevel } from '../shared/prefabs.js';
import { World } from '../server/World.js';

// plataforma de z=2 a 6 e a escada na beirada dela, virada para quem vem de -z
function arena(h = 5, ...props) {
  const T = makeGame('galpao'), W = T.W = T.g.world; W.obs.length = 0; W.chars = [T.c]; W.fires.length = 0; W.pickups.clear(); W.level.exit = { x: 999, z: 999 }; T.g.director.t = 1e9;
  T.at = (x, z, y = 0) => Object.assign(T.c, { x, z, y, gy: y, vy: 0, vx: 0, vz: 0, ang: 0 }); T.at(0, 1.2);
  T.o = [['plat', 0, 4, 6, 4, h, { y0: h - .3 }], ['ladder', 0, 1.9, .6, .12, h, { ax: 'z', dir: -1 }], ...props].map(([t, x, z, w, d, H, ex]) => { const o = buildObs0({ id: W.ids.prop++, t, x, z, w, d, h: H, vs: 1, y0: 0, ...ex }); W.obs.push(o); return o; });
  T.s = (inp = {}, n = 1) => T.step({ a: 0, ...inp }, n); T.until = (f, inp = {}, max = 300) => { let i = 0; for (; i < max && !f(T.c); i++) T.s(inp); return i < max; }; T.s(); return T;
}
const UP = { mz: 1 }, DOWN = { mz: -1 };
{
  const T = arena(); check('avisa que dá para subir', jumpAction(T.c, 0, 1, T.W.obs)?.t === 'Subir a escada'); T.s({ r: true }); check('Espaço agarra', !!T.c.lad && handsFull(T.c)); T.s({}, 15); check('parado, fica parado', T.c.y === 0 && Math.abs(T.c.z - (1.9 - LADDER.off)) < .01);
  T.s(UP, 30); const y = T.c.y; check('contra a escada: sobe', y > 1.3 && y < 1.9, y.toFixed(2)); check('de frente para ela', Math.abs(faceLock(T.c, T.W.obs)) < .01); T.s({}, 30); check('solta o comando: fica onde está', Math.abs(T.c.y - y) < .12); T.s(DOWN, 10); check('para longe: desce', T.c.y < y - .3);
  const mag = T.p.inventory.current.mag; T.s({ f: true }, 4); check('não atira com as mãos nos degraus', T.p.inventory.current.mag === mag); check('chega ao alto e passa a perna', T.until(c => !c.lad && !c.vault, UP) && Math.abs(T.c.y - 5) < .01 && T.c.z > 2, `y=${T.c.y} z=${T.c.z.toFixed(2)}`); check('sem se machucar', T.c.hp === 100);
  T.at(0, 2.4, 5); T.s(); check('no alto avisa que dá para descer', jumpAction(T.c, 0, -1, T.W.obs)?.t === 'Descer a escada'); T.s({ r: true }); check('vira e entra por cima', T.c.vault && T.c.vault.lad === T.o[1].id); T.until(c => !!c.lad); check('já agarrado, abaixo da beirada', Math.abs(T.c.y - 4) < .05, T.c.y.toFixed(2)); check('desce até o chão e solta', T.until(c => !c.lad, DOWN) && T.c.y === 0 && T.c.hp === 100);
}
{ const f = sp => { const T = arena(6); T.s({ r: true }); T.s({ ...UP, sp }, 45); return T.c.y; }; check('correndo, sobe mais depressa e cansa', f(true) > f(false) * 1.25, `${f(true).toFixed(2)} / ${f(false).toFixed(2)}`); const T = arena(6); T.at(0, 2.4, 6); T.s({ r: true }); T.until(c => !!c.lad); let n = 0; T.until(c => (n++, !c.lad), { ...DOWN, sp: true }); check('e para baixo escorrega', n < 48, `${n} passos`); }
{ const T = arena(6); T.s({ r: true }); T.until(c => c.y > 4, UP); T.s({ r: true }); check('Espaço pula para trás', !T.c.lad && T.c.vz < -1); T.s({}, 60); check('cair do alto da escada machuca', T.c.y === 0 && T.c.hp < 100 && !T.c.dead, `${T.c.hp}`); }
{ const T = arena(6); T.s({ r: true }); T.until(c => c.y > 2, UP); T.g.damage.goDown(T.c, 0, -1, null); T.s({}, 3); check('ferido, larga a escada', !T.c.lad && T.c.y < 2); }
{ const T = arena(5, ['rail', 0, 2.1, 6, .2, 6, { y0: 5 }]); T.s({ r: true }); T.s(UP, 160); check('guarda-corpo no alto: não passa', T.c.lad && Math.abs(T.c.y - 4) < .02); T.W.obs.splice(T.W.obs.indexOf(T.o[1]), 1); T.s({}, 3); check('a escada sumiu: cai', !T.c.lad); }
{ const T = arena(5, ['crate', 0, 1.5, 1.2, 1.2, 3, { y0: 2.4 }]); T.s({ r: true }); T.s(UP, 90); check('algo no caminho segura', T.c.y < 1 && !!T.c.lad, T.c.y.toFixed(2)); }
{ const T = arena(); T.at(.8, 1.2); T.s({ r: true }); check('um pouco de lado também agarra', !!T.c.lad); T.s({}, 10); check('e vai para o meio dela', Math.abs(T.c.x) < .01); }
{ const T = arena(); T.at(0, 3); check('por trás não agarra', !findLadder(T.c, T.W.obs)); T.at(1.5, 1.4); check('de longe também não', !findLadder(T.c, T.W.obs)); T.c.x = 0; T.c.carry = {}; check('nem carregando', !findLadder(T.c, T.W.obs)); }
{ const T = arena(); T.W.obs.length = 0; for (const a of [['water', 0, 4, 8, 4, 0, { y0: -2.4 }], ['ladder', 0, 2.1, .6, .12, 0, { y0: -2.2, ax: 'z', dir: 1 }]] as any[]) { const [t, x, z, w, d, h, ex] = a; T.W.obs.push(buildObs0({ id: T.W.ids.prop++, t, x, z, w, d, h, vs: 1, ...ex })); } T.at(0, 2.8, -1.35); T.s({}, 3); check('nadando, agarra a escada da piscina', T.c.swim); T.s({ r: true }); const on = !!T.c.lad; T.until(c => !c.lad && !c.vault, DOWN); check('e sai da água por ela', on && T.c.y === 0 && T.c.z < 2, `y=${T.c.y.toFixed(2)} z=${T.c.z.toFixed(2)}`); }
// giros: o lado de subir acompanha o prefab
for (const [rot, fx, fz] of [[0, 0, 1], [1, -1, 0], [2, 0, -1], [3, 1, 0]]) { const o = buildLevel({ place: [['ladder', 0, 0, { rot, h: 4 }]], start: {}, exit: {} }).obs[0], F = ladderFrame(o); check(`girada ${rot * 90}°`, Math.abs(F.fx - fx) + Math.abs(F.fz - fz) < .01 && o.h === 4 && (fx ? o.d > o.w : o.w > o.d)); }
{ // predição
  const T = arena(5); let me = null, worst = 0, at = '', seen = 0; const emit = T.p.sock.emit, D = 1 / 30; T.p.sock.emit = (t, d) => { if (t === 's') me = d.me; emit(t, d); }; T.s();
  let up = true, idle = 0, trips = 0; for (let i = 0; i < 900; i++) {   // sobe, espera no alto, entra por cima, desce, e de novo
    const c = T.c, on = c.lad || c.vault; if (on) idle = 0; else if (++idle === 1 && i) { up = !up; trips++; } const go = on || idle > 12, p = applyMe({ r: .42 }, me), inp = { mx: 0, mz: !c.lad ? 0 : up ? 1 : -1, a: up ? 0 : Math.PI, sp: i % 70 > 40, r: !on && go };
    if (c.lad) seen++; stepPlayer(p, inp, D, T.W.obs); T.s(inp); const e = Math.hypot(p.x - c.x, p.y - c.y, p.z - c.z); if (e > worst) { worst = e; at = `passo ${i}`; }
  }
  check('predição do cliente bate com o servidor', worst < .03 && seen > 60 && trips > 3, `${worst.toFixed(4)} ${at}, ${seen} na escada, ${trips} viagens`);
}
done();

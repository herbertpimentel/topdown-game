// Esconder-se no escuro e no mato, lanterna que entrega a posição e pedra que atrai pelo barulho.
import { makeGame, buildObs0, check, done } from './helpers.mjs';
import { skyLight, lightAt, inGrass, exposure, LAMP, ROCK } from '../shared/stealth.js';
import { World } from '../server/World.js';

const { g, p, step } = makeGame('galpao'), c = p.char, W = g.world, A = g.ai;
W.level.rooms = [];
const clear = (h = 0) => { g.env = [h, 'clear']; W.level.decos = []; W.chars.splice(0, W.chars.length, c); W.obs.length = 0; W.fires.length = 0; W.grenades.length = 0; W.pickups.clear(); g.awareness.reset(); g.awareness.shadeT = 0; A.reset(1); Object.assign(c, { x: 0, z: 0, y: 0, vx: 0, vz: 0, hp: 100, god: 1, down: false, crouch: false, prone: false, seenK: 0, seenT: -9, peek: 0, roll: 0, hid: null, lamp: false }); p.rocks = ROCK.start; p.grenCd = 0; };
const npc = (z, ang = 0, x = 0) => { const e = A.spawn('militia', { x, z, ang, hp: 100, w: 'rifle' }); A.mindOf(e).R = () => .5; return e; };
const UP = {}, CR = { c: true }, L = { l: true };
const reach = (inp, h, set) => { for (let d = 18; d > .5; d -= .5) { clear(h); set?.(); const m = A.mindOf(npc(-d)); for (let i = 0; i < 120; i++) { step(inp); Object.assign(m.npc, { x: 0, z: -d, ang: 0 }); if (m.mem.get(c.id)?.src === 'visao') return d; } } return 0; };
const grass = () => { W.level.decos = [{ k: 'tall_grass', x: 0, z: 0, w: 3, d: 3 }]; };

/* ---------- luz ---------- */
check('noite escura, meio-dia claro, tempestade no meio', skyLight(0, 'clear') < .2 && skyLight(12, 'clear') === 1 && skyLight(12, 'storm') < .8 && skyLight(24, 'clear') === skyLight(0, 'clear'));
clear(); const dark = lightAt(W, 0, 0, 0, g.env), post = buildObs0({ id: 9001, t: 'lamp', x: 2, z: 0, w: .3, d: .3, h: 4.2, y0: 0, vs: 1 }); W.obs.push(post); const lit = lightAt(W, 0, 0, 0, g.env);
check('poste ilumina; quebrado, volta o escuro', lit > .8 && dark < .2 && (post.dead = true) && lightAt(W, 0, 0, 0, g.env) === dark);
post.dead = false; W.level.rooms = [{ x: 0, z: 0, w: 2, d: 2, y: 0, h: 3 }]; check('poste da rua não ilumina dentro de casa', lightAt(W, 0, 0, 0, g.env) < .2); W.level.rooms = [];
check('mato é retângulo, arbusto é círculo', inGrass([{ k: 'tall_grass', x: 0, z: 0, w: 4, d: 2 }], 1.9, 0, 0) && !inGrass([{ k: 'tall_grass', x: 0, z: 0, w: 4, d: 2 }], 0, 0, 1.2) && inGrass([{ k: 'bush', x: 0, z: 0 }], .5, 0, .5) && !inGrass([{ k: 'bush', x: 0, z: 0 }], 1, 0, 1));

/* ---------- o que o inimigo vê ---------- */
const day = reach(UP, 12), night = reach(UP, 0), low = reach(CR, 0), wild = reach(CR, 0, grass), tall = reach(UP, 12, grass), torch = reach(L, 0);
check('no escuro aparece menos', night < day * .75 && night > 3, `${day} -> ${night} m`); check('agachado no escuro, menos ainda', low < night, `${low} m`);
check('agachado no mato quase some', wild < low && wild > 0 && wild <= 1.5, `${wild} m`); check('de pé no mato ajuda pouco', tall < day && tall > day * .7, `${tall} m`); check('lanterna acesa aparece mais que no claro', torch > day, `${torch} m`);
check('canto escuro soma; no claro não faz diferença', exposure({ light: .1, low: 1, nook: 1 }) < exposure({ light: .1, low: 1 }) && exposure({ light: 1, low: 1, nook: 1 }) === 1);
check('andar no mato mexe as folhas', exposure({ light: 1, low: 1, grass: 1, moving: 1 }) > exposure({ light: 1, low: 1, grass: 1 }));

/* ---------- lanterna chama a atenção ---------- */
const look = (inp, z, ang, a, h = 0, x = 0) => { clear(h); const m = A.mindOf(npc(z, ang, x)); for (let i = 0; i < 45 && !m.place; i++) { step({ ...inp, a }); m.npc.ang = ang; } return m.place?.src; };
const PI = Math.PI; check('de longe, olhando para ele, nota a luz', look(L, -21, 0, 0) === 'luz'); check('apagada, não', !look(UP, -21, 0, 0)); check('de dia a lanterna não chama ninguém', !look(L, -21, 0, 0, 12));
check('facho nas costas também é notado', look(L, -12, PI, PI) === 'luz'); check('de costas e fora do facho, não', !look(L, -12, PI, 0));
clear(); W.obs.push(buildObs0({ id: 9002, t: 'wall', x: 0, z: -6, w: 8, d: .3, h: 3.2, y0: 0, vs: 1 })); const mw = A.mindOf(npc(-12)); step(L, 45); check('parede tapa a luz', !mw.place);
clear(); const mv = A.mindOf(npc(-20)); step(L, 60); const z0 = mv.npc.z; step(UP, 240); check('vai ver o que era a luz', mv.npc.z > z0 + 2, `andou ${(mv.npc.z - z0).toFixed(1)} m`);

/* ---------- pedra ---------- */
clear(); const e = npc(-9, PI, 9), m = A.mindOf(e); step(); g.action(p, { k: 'sw', id: 'rock' }); g.action(p, { k: 'rk', x: 9, z: 0 }); check('gasta uma pedra', p.rocks === ROCK.start - 1 && W.grenades.length === 1 && W.grenades[0].rock === 1);
let src = null; for (let i = 0; i < 60; i++) { step(); src ||= m.place && { ...m.place }; } check('o barulho atrai para onde ela caiu', src?.src === 'som' && Math.hypot(src.x - 9, src.z) < 4 && Math.hypot(src.x, src.z) > 5, src && `${src.x.toFixed(1)}, ${src.z.toFixed(1)}`);
check('não entrega quem jogou nem explode', !m.mem.get(c.id) && c.hp === 100 && !W.grenades.length); const k = [...W.pickups.values()].find(q => q.kind === 'rock'); check('a pedra fica no chão para pegar de novo', !!k && Math.hypot(k.x - 9, k.z) < 4);
clear(); p.rocks = 0; g.action(p, { k: 'rk', x: 3, z: 0 }); check('sem pedra não joga', !W.grenades.length);
clear(); const win = buildObs0({ id: 9003, t: 'window', x: 0, z: 4, w: 2, d: .15, h: 2.6, y0: 0, vs: 1 }); W.obs.push(win); step({ a: 0 }); g.action(p, { k: 'sw', id: 'rock' }); g.action(p, { k: 'rk', x: 0, z: 6 }); step({}, 60); check('quebra vidraça', win.dead);

/* ---------- fases ---------- */
for (const s of [1, 7, 42]) { const V = new World('cidade', s); while (!V.complete) V.extend(); const G = V.level.decos.filter(d => d.k === 'tall_grass'), hit = G.filter(d => V.obs.some(o => Math.abs(o.x - d.x) < (o.w + d.w) / 2 - .05 && Math.abs(o.z - d.z) < (o.d + d.d) / 2 - .05)); check(`semente ${s}: tem mato alto, fora dos objetos`, G.length > 6 && !hit.length, `${G.length} moitas ${hit.map(h => h.x.toFixed(0) + ',' + h.z.toFixed(0))}`); }
done();

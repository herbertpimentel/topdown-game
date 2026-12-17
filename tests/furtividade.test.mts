// Furtividade: deitar e rastejar, quanto cada postura aparece para a IA, cobertura baixa e o aviso "notado" do jogador.
import { makeGame, check, done } from './helpers.mjs';
import { shotClear } from '../shared/physics.js';
import { muzzleY, bodyTop } from '../shared/wounds.js';
import { spotted } from '../server/ai/Senses.js';

const { g, p, step } = makeGame('galpao'), c = p.char, W = g.world, A = g.ai;
const clear = () => { W.chars.splice(0, W.chars.length, c); W.obs.length = 0; W.fires.length = 0; W.grenades.length = 0; W.pickups.clear(); A.reset(1); Object.assign(c, { x: 0, z: 0, y: 0, vx: 0, vz: 0, hp: 100, god: 1, down: false, dead: false, crouch: false, prone: false, seenK: 0, seenT: -9, sta: 1, peek: 0, roll: 0, rollCd: 0 }); };
const npc = (z, ang = 0) => { const e = A.spawn('militia', { x: 0, z, ang, hp: 100, w: 'rifle' }); A.mindOf(e).R = () => .5; return e; };
const UP = {}, CR = { c: true }, PR = { c: true, pr: true };

/* ---------- movimento ---------- */
const pace = inp => { clear(); step({ ...inp, mx: 1 }, 30); const x = c.x; step({ ...inp, mx: 1 }, 30); return c.x - x; };
const vu = pace(UP), vc = pace(CR), vp = pace(PR);
check('rasteja mais devagar que agachado, que é mais devagar que de pé', vp > .5 && vp < vc * .75 && vc < vu * .75, `${vu.toFixed(1)} / ${vc.toFixed(1)} / ${vp.toFixed(1)} m/s`);
clear(); step(PR, 3); check('deitar também conta como agachado', c.prone && c.crouch); step(CR, 1); check('volta a agachar', !c.prone && c.crouch);
step({ pr: true }, 1); check('deitar sem agachar não vale', !c.prone);
clear(); step(PR, 3); step({ ...PR, r: true, mx: 1 }, 2); check('deitado não salta', c.prone && !(c.jump > 0)); clear(); step({ r: true, mx: 1 }, 2); check('de pé, salta', c.jump > 0 && c.y > 0);
clear(); c.down = true; step(PR, 2); check('ferido no chão não é deitado', !c.prone); c.down = false;

/* ---------- corpo e balas ---------- */
clear(); step(PR, 2); check('deitado o corpo é baixo e o cano também', bodyTop(c) < .6 && muzzleY(c) < .6);
W.obs.push({ id: 9001, x: 0, z: -3, w: 3, d: .5, h: .75, y0: 0, t: 'wall', m: 'solid', hp: Infinity });
const e0 = npc(-9); check('mureta baixa esconde quem deita', !shotClear(e0, c, W.obs)); step(UP, 2); check('mas não quem está de pé', shotClear(e0, c, W.obs));

/* ---------- o que o inimigo vê ---------- */
// maior distância em que um inimigo calmo, de frente, reconhece o jogador em até 4 s
const reach = (inp, ang = 0) => { for (let d = 18; d > .5; d -= .5) { clear(); const m = A.mindOf(npc(-d, ang)); m.npc.ai.hold = true; for (let i = 0; i < 120; i++) { step(inp); Object.assign(m.npc, { x: 0, z: -d, ang }); if (m.mem.get(c.id)?.src === 'visao') return d; } } return 0; };
const ru = reach(UP), rc = reach(CR), rp = reach(PR); check('deitado aparece menos que agachado, e agachado menos que de pé', rp < rc && rc < ru && rp > 0, `${ru} / ${rc} / ${rp} m`);

/* ---------- aviso ---------- */
clear(); check('sozinho ninguém nota', spotted(c, W.t) === 0); npc(-8); let top = 0, mid = 0; for (let i = 0; i < 90; i++) { step(UP); const s = spotted(c, W.t); if (s > 0 && s < 1) mid++; top = Math.max(top, s); }
check('o aviso sobe aos poucos até "visto"', mid > 2 && top === 1, `${mid} quadros subindo`);
W.chars.splice(0, W.chars.length, c); step(PR, 60); check('e some quando ninguém mais olha', spotted(c, W.t) === 0);
done();

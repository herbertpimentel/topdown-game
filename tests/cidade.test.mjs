// Cidade: percorre a rota inteira até a delegacia (sem inimigos) e confere a vitória.
import { makeGame, check, done } from './helpers.mjs';
const { g, p, step } = makeGame('cidade'); const c = p.char;
for (const e of g.world.chars) if (e.team === 'e') e.dead = true;
for (const f of g.world.fires) f.t = 0;
const ROUTE = [[-9, 60], [-9, 56.5], [-7, 56.5], [-7, 46], [-12, 46], [-12, 42.8], [-4.5, 42.8], [-4.5, 24], [8, 20], [10.8, 14], [10.8, 2], [-0.3, -16.5], [-0.3, -20], [-6.7, -20], [-6.7, -24], [3.5, -46], [2.5, -55], [0, -58.5], [0, -60], [0, -64], [2.8, -65], [2.8, -69], [0, -72.5]];
let stuck = null;
for (const [tx, tz] of ROUTE) {
  let t = 0; while (Math.hypot(c.x - tx, c.z - tz) > .4 && t < 600 && g.state === 'play') {
    const dx = tx - c.x, dz = tz - c.z, d = Math.hypot(dx, dz); step({ mx: dx / d, mz: dz / d }); t++;
    if (t % 15 === 0) for (const o of g.world.obs) if (o.t === 'door' && !o.open && Math.hypot(o.x - c.x, o.z - c.z) < 2) g.interaction.interact(p);
  }
  if (t >= 600) { stuck = [tx, tz, c.x.toFixed(2), c.z.toFixed(2)]; break; }
  if (g.state !== 'play') break;
}
check('rota sem travar', !stuck, stuck ? JSON.stringify(stuck) : '');
check('chega à extração', g.state === 'win');
done();

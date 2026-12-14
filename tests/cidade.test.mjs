// Cidade procedural: para várias sementes monta todos os setores, acha caminho do início à delegacia numa grade
// (portas contam como abertas) e confere as costuras entre setores. Numa semente, percorre a rota com o
// personagem de verdade (sem inimigos) até a vitória, com os setores sendo montados enquanto ele anda.
import { makeGame, check, done } from './helpers.mjs';
import { World } from '../server/World.js';
import { blocksAt } from '../shared/physics.js';

const S = .5, R = .45;
function grid(W) {
  const B = W.level.bounds, nx = Math.ceil((B.x1 - B.x0) / S), nz = Math.ceil((B.z1 - B.z0) / S), free = new Uint8Array(nx * nz);
  const solid = W.obs.filter(o => o.t !== 'door' && blocksAt(o, 0));
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
    const x = B.x0 + (i + .5) * S, z = B.z0 + (j + .5) * S;
    free[i + j * nx] = solid.every(o => Math.abs(x - o.x) > o.w / 2 + R || Math.abs(z - o.z) > o.d / 2 + R) ? 1 : 0;
  }
  const cell = (x, z) => [Math.floor((x - B.x0) / S), Math.floor((z - B.z0) / S)];
  const bfs = (sx, sz) => {
    const [si, sj] = cell(sx, sz), prev = new Int32Array(nx * nz).fill(-2), q = [si + sj * nx]; prev[q[0]] = -1;
    for (let h = 0; h < q.length; h++) {
      const k = q[h], i = k % nx, j = (k / nx) | 0;
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const a = i + di, b = j + dj, n = a + b * nx; if (a < 0 || b < 0 || a >= nx || b >= nz || !free[n] || prev[n] !== -2) continue; prev[n] = k; q.push(n); }
    }
    return prev;
  };
  return { B, nx, nz, cell, bfs };
}

let bad = 0;
for (const seed of [1, 2, 3, 7, 42, 99, 1234, 5555, 31337, 777777]) {
  const W = new World('cidade', seed); while (!W.complete) W.extend();
  const g = grid(W), prev = g.bfs(W.start.x, W.start.z), [ei, ej] = g.cell(W.exit.x, W.exit.z);
  const ok = prev[ei + ej * g.nx] !== -2;
  // costura: em cada divisa entre setores há pelo menos uma passagem alcançável
  const seams = W.level.plan.slice(0, -1).every(p => { const j = g.cell(0, p.z1)[1]; for (let i = 0; i < g.nx; i++) if (prev[i + j * g.nx] !== -2) return true; return false; });
  if (!ok || !seams) { bad++; console.log('  semente', seed, W.level.plan.map(p => p.k + (p.mirror ? '*' : '')).join(' > ')); }
}
check('10 sementes: sempre há caminho até a delegacia', bad === 0, `(${bad} falharam)`);

// percorre uma rota de verdade, com os setores sendo montados durante a caminhada
const { g, p, step } = makeGame('cidade'); const c = p.char, W = g.world;
const plan = W.level.plan; check('plano com início, 7 setores e delegacia', plan.length === 9 && plan[0].k === 'posto' && plan[8].k === 'delegacia', plan.map(q => q.k).join(' > '));
check('começa só com 2 setores montados', W.level.built === 2);
// rota calculada sobre o mapa completo de uma cópia com a mesma semente
const W2 = new World('cidade', W.level.seed); while (!W2.complete) W2.extend();
const G2 = grid(W2), prev = G2.bfs(c.x, c.z), [ei, ej] = G2.cell(W2.exit.x, W2.exit.z);
const path = []; for (let k = ei + ej * G2.nx; k >= 0; k = prev[k]) path.push(k); path.reverse();
const pts = path.filter((_, i) => i % 4 === 0 || i === path.length - 1).map(k => [G2.B.x0 + (k % G2.nx + .5) * S, G2.B.z0 + (((k / G2.nx) | 0) + .5) * S]);
c.god = true; g.director.t = 1e9;
let stuck = null;
for (const [tx, tz] of pts) {
  for (const e of W.chars) if (e.team === 'e') e.dead = true;
  for (const f of W.fires) f.t = 0;
  let t = 0; while (Math.hypot(c.x - tx, c.z - tz) > .5 && t < 300 && g.state === 'play') {
    const dx = tx - c.x, dz = tz - c.z, d = Math.hypot(dx, dz); step({ mx: dx / d, mz: dz / d }); t++;
    if (t % 10 === 0) for (const o of W.obs) if (o.t === 'door' && !o.open && Math.hypot(o.x - c.x, o.z - c.z) < 2.2) g.interaction.interact(p);
  }
  if (t >= 300) { stuck = [tx, tz, c.x.toFixed(2), c.z.toFixed(2)]; break; }
  if (g.state !== 'play') break;
}
check('percorre a rota sem travar', !stuck, stuck ? JSON.stringify(stuck) : `(${(path.length * S).toFixed(0)} m)`);
check('setores montados durante a caminhada', W.complete);
check('chega à extração', g.state === 'win');
done();

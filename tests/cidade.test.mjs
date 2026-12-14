// Cidade: acha um caminho do início à delegacia numa grade (portas contam como abertas), confere que cada
// bloqueio tem mais de uma passagem e percorre o caminho com o personagem (sem inimigos) até a vitória.
import { makeGame, check, done } from './helpers.mjs';
import { blocksAt } from '../shared/physics.js';

const { g, p, step } = makeGame('cidade'); const c = p.char, W = g.world, L = W.level, B = L.bounds;
for (const e of W.chars) if (e.team === 'e') e.dead = true;
for (const f of W.fires) f.t = 0;

// grade de 0,5 m: célula livre se um círculo de raio .45 não encosta em nada que bloqueia no chão
const S = .5, R = .45, nx = Math.ceil((B.x1 - B.x0) / S), nz = Math.ceil((B.z1 - B.z0) / S);
const free = new Uint8Array(nx * nz);
const solid = W.obs.filter(o => o.t !== 'door' && blocksAt(o, 0));
for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
  const x = B.x0 + (i + .5) * S, z = B.z0 + (j + .5) * S;
  free[i + j * nx] = solid.every(o => Math.abs(x - o.x) > o.w / 2 + R || Math.abs(z - o.z) > o.d / 2 + R) ? 1 : 0;
}
const cell = (x, z) => [Math.floor((x - B.x0) / S), Math.floor((z - B.z0) / S)];
const [si, sj] = cell(L.start.x, L.start.z), [ei, ej] = cell(L.exit.x, L.exit.z);
const prev = new Int32Array(nx * nz).fill(-2); const q = [si + sj * nx]; prev[q[0]] = -1;
for (let h = 0; h < q.length; h++) {
  const k = q[h], i = k % nx, j = (k / nx) | 0;
  for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const a = i + di, b = j + dj, n = a + b * nx; if (a < 0 || b < 0 || a >= nx || b >= nz || !free[n] || prev[n] !== -2) continue; prev[n] = k; q.push(n); }
}
const reach = prev[ei + ej * nx] !== -2;
check('existe caminho do início à delegacia', reach);

// passagens alcançáveis em cada linha de bloqueio (trechos contínuos de células livres e alcançadas)
const gaps = z => { const j = cell(0, z)[1]; let n = 0, inG = false; for (let i = 0; i < nx; i++) { const ok = prev[i + j * nx] !== -2; if (ok && !inG) n++; inG = ok; } return n; };
for (const [nome, z] of [['saída do posto', 165], ['bloqueio da rua do comércio', 108.5], ['entrada do pátio', 92], ['bloqueio da avenida', 38], ['portão dos contêineres', 10], ['saída do pátio', -40]])
  check(`${nome} tem mais de um caminho`, gaps(z) >= 2, `(${gaps(z)})`);

// percorre o caminho achado (pontos a cada 2 m) com o personagem de verdade
const path = []; for (let k = ei + ej * nx; k >= 0; k = prev[k]) path.push(k); path.reverse();
const pts = path.filter((_, i) => i % 4 === 0 || i === path.length - 1).map(k => [B.x0 + (k % nx + .5) * S, B.z0 + (((k / nx) | 0) + .5) * S]);
let stuck = null;
for (const [tx, tz] of pts) {
  let t = 0; while (Math.hypot(c.x - tx, c.z - tz) > .5 && t < 300 && g.state === 'play') {
    const dx = tx - c.x, dz = tz - c.z, d = Math.hypot(dx, dz); step({ mx: dx / d, mz: dz / d }); t++;
    if (t % 10 === 0) for (const o of W.obs) if (o.t === 'door' && !o.open && Math.hypot(o.x - c.x, o.z - c.z) < 2.2) g.interaction.interact(p);
  }
  if (t >= 300) { stuck = [tx, tz, c.x.toFixed(2), c.z.toFixed(2)]; break; }
  if (g.state !== 'play') break;
}
check('percorre o caminho sem travar', !stuck, stuck ? JSON.stringify(stuck) : `(${(path.length * S).toFixed(0)} m)`);
check('chega à extração', g.state === 'win');
done();

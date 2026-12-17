// Navegação: A* numa grade de 0,5 m no nível do chão, com porta fechada custando mais (a IA abre ou arromba) e o lado
// de fora do mapa custando muito mais. A grade é refeita quando um prop some, aparece ou uma porta muda.
// Quem está no alto (sacada, mezanino) não usa a grade: só anda em linha reta no mesmo piso.
import { blocksAt, groundAt } from '../../shared/physics.js';
import { boxDist } from '../../shared/math.js';
import { W as GW, D as GD } from '../../shared/config.js';

const CELL = .5, R = .4, PAD = 12, MAX_NODES = 9000, PER_TICK = 5;
const DIRS = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414]];

export class Nav {
  constructor(world) { this.W = world; this.sig = null; this.tSync = -1; this.used = 0; this.builds = 0; }
  // orçamento de buscas por tick: quem passar do limite espera o próximo
  beginTick() { this.used = 0; }
  get busy() { return this.used >= PER_TICK; }

  sync() {
    const W = this.W; if (this.sig !== null && W.t - this.tSync < .4 && W.t >= this.tSync) return; this.tSync = W.t;
    let s = W.obs.length; for (const o of W.obs) s = (Math.imul(s, 31) + o.id * 2 + (o.open ? 1 : 0) + (o.held ? 5 : 0) + (o.yaw === undefined && !o.moved ? 0 : Math.round(o.x * 2) * 7 + Math.round(o.z * 2) * 13 + Math.round((o.yaw || 0) * 5) * 17)) | 0; if (s === this.sig) return; this.sig = s; this.build();
  }
  build() {
    const B = this.W.level.bounds || { x0: -GW / 2, x1: GW / 2, z0: -GD / 2, z1: GD / 2 }; this.builds++;
    this.x0 = B.x0 - PAD; this.z0 = B.z0 - PAD; const nx = Math.ceil((B.x1 - B.x0 + PAD * 2) / CELL), nz = Math.ceil((B.z1 - B.z0 + PAD * 2) / CELL), N = nx * nz;
    if (nx !== this.nx || nz !== this.nz) { this.nx = nx; this.nz = nz; this.g = new Uint8Array(N); this.cost = new Float32Array(N); this.prev = new Int32Array(N); this.stamp = new Uint32Array(N); this.done = new Uint32Array(N); this.run = 0; }
    const g = this.g; g.fill(3);   // 0 livre, 1 parede, 2 porta fechada, 3 fora do mapa
    const i0 = PAD / CELL, i1 = nx - PAD / CELL, j0 = PAD / CELL, j1 = nz - PAD / CELL; for (let j = j0; j < j1; j++) g.fill(0, j * nx + i0, j * nx + i1);
    for (const o of this.W.obs) {
      if (!blocksAt(o, 0) && o.t !== 'water') continue; const v = o.t === 'door' ? 2 : 1;
      const a = Math.max(0, Math.ceil((o.x - o.w / 2 - R - this.x0) / CELL - .5)), b = Math.min(nx - 1, Math.floor((o.x + o.w / 2 + R - this.x0) / CELL - .5));
      const c = Math.max(0, Math.ceil((o.z - o.d / 2 - R - this.z0) / CELL - .5)), d = Math.min(nz - 1, Math.floor((o.z + o.d / 2 + R - this.z0) / CELL - .5));
      for (let j = c; j <= d; j++) for (let i = a; i <= b; i++) { if (o.yaw !== undefined && boxDist(o, this.x0 + (i + .5) * CELL, this.z0 + (j + .5) * CELL) > R) continue; const k = i + j * nx; if (g[k] !== 1) g[k] = v; }
    }
  }
  at(x, z) { const i = Math.floor((x - this.x0) / CELL), j = Math.floor((z - this.z0) / CELL); return i < 0 || j < 0 || i >= this.nx || j >= this.nz ? 3 : this.g[i + j * this.nx]; }
  free(x, z) { this.sync(); return this.at(x, z) === 0; }
  // dá para andar em linha reta?
  clear(ax, az, bx, bz) {
    this.sync(); const d = Math.hypot(bx - ax, bz - az), n = Math.ceil(d / .22);
    for (let i = 1; i <= n; i++) { const v = this.at(ax + (bx - ax) * i / n, az + (bz - az) * i / n); if (v === 1 || v === 2) return false; }
    return true;
  }
  // célula livre mais perto de (x, z), até 2,5 m
  near(x, z, R = 5) {
    this.sync();
    const i = Math.floor((x - this.x0) / CELL), j = Math.floor((z - this.z0) / CELL); let best = -1, bd = 1e9;
    for (let r = 0; r <= R && best < 0; r++) for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) {
      if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue; const a = i + di, b = j + dj; if (a < 0 || b < 0 || a >= this.nx || b >= this.nz) continue;
      if (this.g[a + b * this.nx] === 1) continue; const d = di * di + dj * dj; if (d < bd) { bd = d; best = a + b * this.nx; }
    }
    return best;
  }
  // devolve a lista de pontos até (tx, tz), null se não há caminho, ou undefined se o orçamento do tick acabou
  find(c, tx, tz, ty = 0) {
    this.sync(); const y = c.y || 0;
    if (y > .6 || ty > .6) return Math.abs(y - ty) < .5 && this.sameFloor(c, tx, tz, y) ? [{ x: tx, z: tz }] : null;
    if (this.clear(c.x, c.z, tx, tz)) return [{ x: tx, z: tz }];
    if (this.busy) return undefined; this.used++;
    const nx = this.nx, g = this.g, s = this.near(c.x, c.z), e = this.near(tx, tz); if (s < 0 || e < 0) return null;
    const run = ++this.run, cost = this.cost, prev = this.prev, stamp = this.stamp, done = this.done, ei = e % nx, ej = e / nx | 0;
    const h = k => { const a = Math.abs(k % nx - ei), b = Math.abs((k / nx | 0) - ej); return Math.max(a, b) + .414 * Math.min(a, b); };
    const heap = new Heap(); cost[s] = 0; prev[s] = -1; stamp[s] = run; heap.push(s, h(s)); let n = 0, ok = false;
    while (heap.size) {
      const k = heap.pop(); if (done[k] === run) continue; done[k] = run; if (k === e) { ok = true; break; } if (++n > MAX_NODES) break;
      const i = k % nx, j = k / nx | 0;
      for (const [di, dj, w] of DIRS) {
        const a = i + di, b = j + dj; if (a < 0 || b < 0 || a >= nx || b >= this.nz) continue; const q = a + b * nx, v = g[q]; if (v === 1 || done[q] === run) continue;
        if (di && dj && (g[i + di + j * nx] % 3 || g[i + (j + dj) * nx] % 3)) continue;   // não corta quina
        const nc = cost[k] + w * (v === 2 ? 5 : v === 3 ? 25 : 1); if (stamp[q] === run && nc >= cost[q]) continue; cost[q] = nc; prev[q] = k; stamp[q] = run; heap.push(q, nc + h(q));
      }
    }
    if (!ok) return null;
    const raw = []; for (let k = e; k >= 0; k = prev[k]) raw.push({ x: this.x0 + (k % nx + .5) * CELL, z: this.z0 + ((k / nx | 0) + .5) * CELL, door: g[k] === 2 }); raw.reverse();
    if (this.at(tx, tz) !== 1) raw.push({ x: tx, z: tz });
    return this.smooth(c, raw);
  }
  // puxa a corda: pula os pontos que se enxergam em linha reta
  smooth(c, raw) {
    const out = []; let ax = c.x, az = c.z, i = 0;
    while (i < raw.length) { let j = Math.min(raw.length - 1, i + 40); while (j > i && !this.clear(ax, az, raw[j].x, raw[j].z)) j--; out.push(raw[j]); ax = raw[j].x; az = raw[j].z; i = j + 1; }
    return out;
  }
  sameFloor(c, tx, tz, y) {
    const d = Math.hypot(tx - c.x, tz - c.z), n = Math.ceil(d / .3) || 1;
    for (let i = 1; i <= n; i++) { const x = c.x + (tx - c.x) * i / n, z = c.z + (tz - c.z) * i / n; if (Math.abs(groundAt(x, z, y, this.W.obs, 0) - y) > .5) return false; if (this.W.obs.some(o => blocksAt(o, y) && Math.abs(x - o.x) < o.w / 2 + .3 && Math.abs(z - o.z) < o.d / 2 + .3)) return false; }
    return true;
  }
}
class Heap {
  constructor() { this.k = []; this.p = []; }
  get size() { return this.k.length; }
  push(k, p) { const K = this.k, P = this.p; let i = K.length; K.push(k); P.push(p); while (i) { const u = (i - 1) >> 1; if (P[u] <= p) break; K[i] = K[u]; P[i] = P[u]; i = u; } K[i] = k; P[i] = p; }
  pop() { const K = this.k, P = this.p, r = K[0], k = K.pop(), p = P.pop(), n = K.length; if (n) { let i = 0; for (; ;) { let l = 2 * i + 1; if (l >= n) break; if (l + 1 < n && P[l + 1] < P[l]) l++; if (P[l] >= p) break; K[i] = K[l]; P[i] = P[l]; i = l; } K[i] = k; P[i] = p; } return r; }
}

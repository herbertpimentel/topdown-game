// Diretor: monta os setores da fase procedural antes que o grupo chegue neles.
// O objetivo é progredir, não sobreviver: hordas ficam desligadas. Com HORDES=1 no servidor ele também manda infectados
// de tempos em tempos, nascidos fora da vista dos jogadores (o intervalo encurta e a horda cresce a cada setor).
import { rand, pick } from '../../shared/math.js';
import { blocksAt, los } from '../../shared/physics.js';
import { TEAM } from '../entities/Character.js';
import { difficulty } from '../../shared/levels/procedural.js';

const AHEAD = 110;   // monta o próximo setor quando alguém chega a essa distância do fim do que existe

export class DirectorSystem {
  constructor(game) { this.game = game; this.reset(); }
  get W() { return this.game.world; }
  hordesOn = process.env.HORDES === '1';
  reset() { this.t = 45; this.hordes = 0; }
  // índice do setor (no plano) onde está o jogador mais adiantado
  sectorIndex(z) { const L = this.W.level; if (!L.plan) return 0; const p = L.plan.find(p => z <= p.z0 && z > p.z1); return p ? p.i : 0; }

  update(dt) {
    const G = this.game, W = this.W; if (G.state !== 'play') return;
    const alive = [...G.players.values()].map(p => p.char).filter(c => !c.dead); if (!alive.length) return;
    const front = Math.min(...alive.map(c => c.z));
    // fase procedural: monta à frente
    while (W.procedural && !W.complete && front - AHEAD < W.frontier) G.extendWorld();
    if (!this.hordesOn) return;
    this.t -= dt; if (this.t > 0) return;
    const i = this.sectorIndex(front), D = difficulty(i);
    this.t = Math.max(18, 45 - i * 3.5) * rand(.8, 1.2);
    const near = W.chars.filter(c => c.team === TEAM.ENEMY && !c.dead && alive.some(a => Math.abs(a.z - c.z) < 45)).length;
    if (near > 34) return;
    const who = pick(alive), spot = this.findSpot(who, alive); if (!spot) return;
    const n = Math.round((3 + i * .8) * rand(.8, 1.25));
    for (let k = 0; k < n; k++) {
      const x = spot.x + rand(-1.6, 1.6), z = spot.z + rand(-1.6, 1.6); if (!this.free(x, z)) continue;
      const c = G.ai.spawn('infected', { x, z, hp: Math.round(110 * D.hp), ang: Math.atan2(who.x - x, who.z - z) }); c.spd = rand(2.2, 3); G.awareness.alert(c, false, who);   // a horda nasce sabendo mais ou menos onde ele está
    }
    this.hordes++; G.toastAll(this.hordes === 1 ? 'Ouviram vocês: vem uma horda!' : 'Outra horda vem vindo!');
  }
  free(x, z) { return this.W.obs.every(o => !blocksAt(o, 0) || Math.abs(x - o.x) > o.w / 2 + .6 || Math.abs(z - o.z) > o.d / 2 + .6); }
  // ponto livre a 22..34 m de um jogador, de preferência à frente, que nenhum jogador enxergue
  findSpot(who, alive) {
    const W = this.W, B = W.level.bounds, top = W.procedural ? 0 : (B ? B.z1 : 80);
    for (let tries = 0; tries < 24; tries++) {
      const dir = Math.random() < .7 ? -1 : 1, x = rand(-24, 24), z = who.z + dir * rand(22, 34);
      if (z > top - 2 || z < W.frontier + 2 || !this.free(x, z)) continue;
      if (alive.some(a => Math.hypot(a.x - x, a.z - z) < 16 || los(a.x, a.z, x, z, W.obs))) continue;
      return { x, z };
    }
    return null;
  }
}

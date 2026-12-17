// Explosões e projéteis (granada com quique, foguete que acelera).
import { rand, boxDist, inBox, rayBox, rayCircle, round2 as r2 } from '../../shared/math.js';
import { G, GR } from '../../shared/config.js';
import { grenadeVel } from '../../shared/weapons.js';
import { los, groundAt, passable, waterAt, WATER } from '../../shared/physics.js';
import { THROWS } from '../../shared/stealth.js';
import { propType } from '../../shared/props.js';
import { val } from '../../shared/abilities.js';

export class ExplosionSystem {
  constructor(game) { this.game = game; }
  get W() { return this.game.world; }

  explode(x, z, r = GR, dmg = 130, src = null, sc = 1, y = 0) {
    const W = this.W, G2 = this.game; W.emit('x', r2(x), r2(z), r2(r), r2(sc), r2(y));
    for (const c of W.chars) {
      const d = Math.hypot(c.x - x, c.z - z, ((c.y || 0) - y) * 1.3); if (d > r) continue;
      const ux = d > .01 ? (c.x - x) / d : rand(-1, 1), uz = d > .01 ? (c.z - z) / d : rand(-1, 1);
      if (c.dead) { if (c.fly) { c.fly.vx += ux * 8; c.fly.vz += uz * 8; } continue; }   // corpos são arremessados
      if (d > 1.2 && !los(x, z, c.x, c.z, W.obs, y - .9, (c.y || 0))) continue;
      const hit = dmg * Math.pow(1 - d / r, .6) + 5; G2.damage.hurt(c, hit, ux, uz, src, c.x, c.z, .6 * (1 - d / r), 9); G2.damage.blastLimbs(c, hit, ux, uz, src);
    }
    for (const o of [...W.obs]) {
      if (o.hp === Infinity || (o.y0 || 0) > y + 2 || o.h < y - 1) continue; const d = boxDist(o, x, z); if (d >= r) continue;
      const ux = o.x - x, uz = o.z - z, l = Math.hypot(ux, uz) || 1;
      if (propType(o).flammable && d < r * .8) G2.fire.ignite(o);
      G2.damage.damageProp(o, 160 * Math.max(1, sc) * (1 - d / r), ux / l, uz / l, 'blast');
    }
    G2.awareness.noise(x, z, 26, null, 'explosao');
  }
  throwGrenade(c, tx, tz) {
    const W = this.W, sx = c.x + Math.sin(c.ang) * .4, sz = c.z + Math.cos(c.ang) * .4, v = grenadeVel(sx, sz, tx, tz);
    W.grenades.push({ id: W.ids.proj++, x: sx, y: v.sy, z: sz, vx: v.vx, vz: v.vz, vy: v.vy, t: 1.9, src: c });
    W.emit('g', c.id);
    if (c.team === 'e') for (const a of W.chars) if (a.kind === 'ally' && !a.dead && Math.hypot(a.x - tx, a.z - tz) < 7) { a.bark = 0; this.game.bark(a, 'Granada!', 2); }
  }
  // pedra, garrafa ou lata (kind: posição em THROWS): voa como a granada, mas só faz barulho. Parada, volta a ser item; a garrafa quebra
  throwRock(c, tx, tz, kind = 0) {
    const W = this.W, sx = c.x + Math.sin(c.ang) * .4, sz = c.z + Math.cos(c.ang) * .4, y0 = c.y || 0, v = grenadeVel(sx, sz, tx, tz);
    W.grenades.push({ id: W.ids.proj++, x: sx, y: y0 + v.sy, z: sz, vx: v.vx, vz: v.vz, vy: v.vy, t: v.T + 1, src: c, rock: 1, kind, rings: THROWS[kind].rings }); W.emit('g', c.id);
  }
  // bateu em q (prop, pessoa ou o chão)
  clack(g, q = null) {
    if (g.rings <= 0 || this.W.t < (g.ringT || 0)) return; const W = this.W, T = THROWS[g.kind], L = Math.hypot(g.vx, g.vz) || 1, loud = g.rings-- / T.rings; g.rang = true; g.ringT = W.t + .12;
    W.emit('rk', r2(g.x), r2(g.z), r2(g.y), g.kind ? T.m : q && q.m || T.m, g.kind, r2(loud)); if (T.smash) { g.t = 0; g.gone = true; }
    this.game.awareness.noise(g.x, g.z, T.noise * (.4 + .6 * loud), null, 'impacto', { y: Math.max(0, g.y - .13) }); if (q && q.m === 'glass') this.game.damage.damageProp(q, 20, g.vx / L, g.vz / L, 'melee');
  }
  // caiu na água: o barulho é só o do respingo. No fundo não bate mais, e a garrafa não quebra
  sink(g) { if (g.sunk) return; g.sunk = true; g.rings = 0; this.game.awareness.noise(g.x, g.z, THROWS[g.kind].noise * .6, null, 'impacto', { y: 0 }); }
  fireRocket(c, x, z, dx, dz) { const W = this.W; W.rockets.push({ id: W.ids.proj++, x, z, y: (c.y || 0) + 1.2, dx, dz, v: 8, src: c, t: 2.5 }); }

  update(dt) {
    const W = this.W;
    for (let i = W.grenades.length - 1; i >= 0; i--) {
      const g = W.grenades[i]; g.vy -= G * dt;
      const nx = g.x + g.vx * dt, nz = g.z + g.vz * dt, ny = g.y + g.vy * dt; let bx = false, bz = false, struck = null;
      for (const o of W.obs) { if (ny > o.h || ny < (o.y0 || 0) || passable(o)) continue; if (inBox(o, nx, nz, .13)) { struck = o; if (Math.abs(g.x - o.x) >= o.w / 2 + .13) bx = true; else bz = true; } }
      // debaixo d'água: freia, afunda devagar e a parede da piscina segura
      if (g.y < WATER.level && waterAt(g.x, g.z, W.obs)) { const k = Math.exp(-3 * dt); g.vx *= k; g.vy *= k; g.vz *= k; if (g.rock) this.sink(g); if (!waterAt(nx, g.z, W.obs)) bx = true; if (!waterAt(g.x, nz, W.obs)) bz = true; }
      if (g.rock) {
        if (struck) this.clack(g, struck);
        const e = !g.rang && W.chars.find(q => q !== g.src && !q.dead && g.src.isHostileTo(q) && Math.hypot(q.x - nx, q.z - nz) < q.r + .1 && ny > (q.y || 0) && ny < (q.y || 0) + (q.down ? .5 : 1.75));
        if (e) { const L = Math.hypot(g.vx, g.vz) || 1; this.clack(g); this.game.damage.hurt(e, THROWS[g.kind].dmg, g.vx / L, g.vz / L, g.src, e.x, e.z, .1, 1); bx = bz = true; }
      }
      if (bx) g.vx *= -.45; else g.x = nx; if (bz) g.vz *= -.45; else g.z = nz; g.y = ny;
      const gg = groundAt(g.x, g.z, g.y - .13, W.obs, 0) + .13; if (g.y < gg) { g.y = gg; if (g.rock) this.clack(g); g.vy = -g.vy * (g.rock ? THROWS[g.kind].bounce : .35); g.vx *= .62; g.vz *= .62; }
      g.t -= dt; if (g.t <= 0) { W.grenades.splice(i, 1); if (g.rock) { if (!g.gone) this.game.loot.spawn(THROWS[g.kind].id, g.x, g.z, g.sunk ? groundAt(g.x, g.z, g.y - .13, W.obs, 0) : Math.max(0, g.y - .13)); continue; } this.explode(g.x, g.z, GR, 130, g.src, 1, g.y - .13); }
    }
    for (let i = W.rockets.length - 1; i >= 0; i--) {
      const r = W.rockets[i]; r.v = Math.min(30, r.v + 60 * dt); const step = r.v * dt; r.t -= dt;
      let t = step, hit = r.t <= 0;
      for (const o of W.obs) { if (passable(o) || r.y < (o.y0 || 0) || r.y > o.h) continue; const tt = rayBox(r.x, r.z, r.dx, r.dz, o); if (tt <= t) { t = tt; hit = true; } }
      for (const c of W.chars) { if (c.dead || c === r.src) continue; if (Math.abs((c.y || 0) + 1 - r.y) > 2) continue; const tt = rayCircle(r.x, r.z, r.dx, r.dz, c.x, c.z, c.r); if (tt <= t) { t = tt; hit = true; } }
      r.x += r.dx * t; r.z += r.dz * t;
      if (hit) { W.rockets.splice(i, 1); this.explode(r.x - r.dx * .3, r.z - r.dz * .3, 5, 170 * val(r.src, 'atirar', 'dano', 1), r.src, 1.3, Math.max(0, r.y - 1.2)); }
    }
  }
}

// Explosões e projéteis (granada com quique, foguete que acelera).
import { rand, boxDist, rayBox, rayCircle, round2 as r2 } from '../../shared/math.js';
import { G, GR } from '../../shared/config.js';
import { grenadeVel } from '../../shared/weapons.js';
import { los, groundAt, passable } from '../../shared/physics.js';
import { propType } from '../../shared/props.js';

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
      const hit = dmg * Math.pow(1 - d / r, .6) + 5; G2.damage.hurt(c, hit, ux, uz, src, c.x, c.z, .6 * (1 - d / r), 9); G2.damage.blastLimbs(c, hit, ux, uz);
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
  fireRocket(c, x, z, dx, dz) { const W = this.W; W.rockets.push({ id: W.ids.proj++, x, z, y: (c.y || 0) + 1.2, dx, dz, v: 8, src: c, t: 2.5 }); }

  update(dt) {
    const W = this.W;
    for (let i = W.grenades.length - 1; i >= 0; i--) {
      const g = W.grenades[i]; g.vy -= G * dt;
      const nx = g.x + g.vx * dt, nz = g.z + g.vz * dt, ny = g.y + g.vy * dt; let bx = false, bz = false;
      for (const o of W.obs) { if (ny > o.h || ny < (o.y0 || 0) || passable(o)) continue; if (Math.abs(nx - o.x) < o.w / 2 + .13 && Math.abs(nz - o.z) < o.d / 2 + .13) { if (Math.abs(g.x - o.x) >= o.w / 2 + .13) bx = true; else bz = true; } }
      if (bx) g.vx *= -.45; else g.x = nx; if (bz) g.vz *= -.45; else g.z = nz; g.y = ny;
      const gg = groundAt(g.x, g.z, g.y - .13, W.obs, 0) + .13; if (g.y < gg) { g.y = gg; g.vy = -g.vy * .35; g.vx *= .62; g.vz *= .62; }
      g.t -= dt; if (g.t <= 0) { W.grenades.splice(i, 1); this.explode(g.x, g.z, GR, 130, g.src, 1, g.y - .13); }
    }
    for (let i = W.rockets.length - 1; i >= 0; i--) {
      const r = W.rockets[i]; r.v = Math.min(30, r.v + 60 * dt); const step = r.v * dt; r.t -= dt;
      let t = step, hit = r.t <= 0;
      for (const o of W.obs) { if (passable(o) || r.y < (o.y0 || 0) || r.y > o.h) continue; const tt = rayBox(r.x, r.z, r.dx, r.dz, o); if (tt <= t) { t = tt; hit = true; } }
      for (const c of W.chars) { if (c.dead || c === r.src) continue; if (Math.abs((c.y || 0) + 1 - r.y) > 2) continue; const tt = rayCircle(r.x, r.z, r.dx, r.dz, c.x, c.z, c.r); if (tt <= t) { t = tt; hit = true; } }
      r.x += r.dx * t; r.z += r.dz * t;
      if (hit) { W.rockets.splice(i, 1); this.explode(r.x - r.dx * .3, r.z - r.dz * .3, 5, 170, r.src, 1.3, Math.max(0, r.y - 1.2)); }
    }
  }
}

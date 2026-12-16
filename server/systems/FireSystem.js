// Fogo: props inflamáveis queimam, fogo fere quem está perto, espalha e faz tambores explodirem.
import { rand, boxDist, round2 as r2 } from '../../shared/math.js';
import { propType } from '../../shared/props.js';

export class FireSystem {
  constructor(game) { this.game = game; }
  get W() { return this.game.world; }
  ignite(o, t = rand(7, 11)) {
    const W = this.W; if (o.burn || o.dead || W.fires.length > 28) return; o.burn = 1;
    const f = { id: W.ids.fire++, x: o.x, z: o.z, t, s: Math.min(1.5, Math.max(.7, Math.max(o.w, o.d) / 3.5)), o };
    W.fires.push(f); W.emit('f+', f.id, r2(f.x), r2(f.z), r2(f.s), o.id);
  }
  add(x, z, t, s) { const W = this.W, f = { id: W.ids.fire++, x, z, t, s }; W.fires.push(f); W.emit('f+', f.id, r2(x), r2(z), r2(s)); }
  // o prop que queimava sumiu: o fogo dele apaga logo (ou na hora, se virou carcaça com fogo próprio)
  detach(o, now) { for (const f of this.W.fires) if (f.o === o) { f.o = null; f.t = now ? 0 : Math.min(f.t, 4); } }
  update(dt) {
    const W = this.W, G = this.game;
    for (let i = W.fires.length - 1; i >= 0; i--) {
      const f = W.fires[i]; f.t -= dt;
      if (f.t <= 0) { if (f.o) f.o.burn = 0; W.fires.splice(i, 1); W.emit('f-', f.id); continue; }
      f.tick = (f.tick || 0) + dt; if (f.tick <= .4) continue; f.tick = 0;
      const rr = 1 + f.s;
      for (const c of W.chars) if (!c.dead && Math.hypot(c.x - f.x, c.z - f.z) < rr) G.damage.burn(c, 7);
      if (f.o) G.damage.damageProp(f.o, propType(f.o).burnDamage || 9, 0, 0, 'fire');
      // espalha: tambor perto esquenta (e explode), inflamável perto pega fogo
      if (Math.random() < .12) for (const o of W.obs) if (!o.burn && o.hp !== Infinity && boxDist(o, f.x, f.z) < 1.6 + f.s) {
        const T = propType(o); if (T.cookOff) G.damage.damageProp(o, T.cookOff, 0, 0, 'blast'); else if (T.flammable) this.ignite(o); break;
      }
    }
  }
}

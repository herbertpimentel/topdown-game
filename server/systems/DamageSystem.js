// Vida e dano: personagens (ferir, queimar, morrer) e props destrutíveis (material, explosão em cadeia, carcaça).
import { rand, round2 as r2 } from '../../shared/math.js';
import { collide } from '../../shared/physics.js';
import { dmgMul } from '../../shared/materials.js';
import { propType } from '../../shared/props.js';
import { LOOT, rollLoot } from '../../shared/items.js';
import { propRow } from '../net/Protocol.js';

export class DamageSystem {
  constructor(game) { this.game = game; }
  get W() { return this.game.world; }

  /* ---------- personagens ---------- */
  hurt(c, dmg, dx, dz, src, hx, hz, knock = .05, force = 2.5) {
    if (c.god || c.dead || (c.kind === 'player' && c.roll > 0)) return;   // rolando = invulnerável
    c.hp -= dmg; if (c.team === 'e') this.game.awareness.alert(c);
    c.x += dx * knock; c.z += dz * knock; collide(c, c.r, this.W.obs);
    this.W.emit('h', c.id, r2(hx), r2(hz), r2(dx), r2(dz), src ? src.id : 0, Math.round(dmg));
    this.pauseRegen(c);
    if (c.hp <= 0) this.kill(c, dx, dz, src, force);
  }
  burn(c, d) {
    if (c.dead || c.team === 'n' || (c.kind === 'player' && c.roll > 0)) return;
    c.hp -= d; if (c.team === 'e') this.game.awareness.alert(c);
    this.W.emit('u', c.id); this.pauseRegen(c);
    if (c.kind === 'ally') this.game.bark(c, 'Tô pegando fogo!', 5);
    if (c.hp <= 0) this.kill(c, rand(-1, 1), rand(-1, 1), null, 1.5);
  }
  pauseRegen(c) { if (c.kind === 'player') { const p = this.game.players.get(c.pid); if (p) p.regenT = 4; } }
  kill(c, dx, dz, src, force) {
    const W = this.W; c.dead = true; c.fly = { vx: dx * force, vz: dz * force, spin: rand(-1, 1) * force * .8 };   // ragdoll simples
    W.emit('k', c.id, r2(dx), r2(dz), r2(force), src ? src.id : 0);
    if (c.team === 'e') {
      W.kills++; if (src && src.kind === 'player') { const p = this.game.players.get(src.pid); if (p) p.kills++; }
      this.game.loot.spawn(rollLoot(LOOT.enemyDrop), c.x, c.z);
    } else if (c.kind === 'ally') this.game.toastAll('Aliado abatido');
    if (c.kind === 'player') { const p = this.game.players.get(c.pid); if (p) { p.respawn = 8; this.game.toastAll(`${p.name} caiu`, p); } }
  }

  /* ---------- props (Destructible) ---------- */
  // o dano depende do material: bala quase não arranha concreto, explosão derruba tijolo, vidro estoura com qualquer coisa
  damageProp(o, dmg, dx = 0, dz = 0, kind = 'bullet') {
    if (o.hp === Infinity || o.dead) return; const d = dmg * dmgMul(o, kind); if (d <= 0) return; o.hp -= d;
    const T = propType(o); if (T.ignitesBelow && o.hp < T.ignitesBelow) this.game.fire.ignite(o, 999);
    if (o.hp <= 0) this.destroyProp(o, dx, dz);
  }
  destroyProp(o, dx = 0, dz = 0) {
    const W = this.W, T = propType(o); if (o.dead) return; o.dead = true; W.removeProp(o);
    W.emit('d', o.id, r2(dx), r2(dz)); this.game.awareness.noise(o.x, o.z, 14);
    this.game.fire.detach(o, T.leavesWreck);
    if (T.explosive) W.later(T.explosive.delay, () => {
      const e = T.explosive; this.game.explosions.explode(o.x, o.z, e.r, e.dmg, null, e.scale);
      if (T.leavesWreck) { const wr = { id: W.ids.prop++, x: o.x, z: o.z, w: o.w * .95, d: o.d * .95, h: .9, t: 'wreck', hp: Infinity, vs: o.vs, y0: 0 }; W.obs.push(wr); W.emit('o+', propRow(wr)); }
      if (T.fireOnDestroy) this.game.fire.add(o.x, o.z, T.fireOnDestroy.t, T.fireOnDestroy.s);
    });
  }
}

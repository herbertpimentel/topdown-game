// Vida e dano: personagens (ferir, queimar, morrer) e props destrutíveis (material, explosão em cadeia, carcaça).
import { rand, round2 as r2 } from '../../shared/math.js';
import { collide, passable } from '../../shared/physics.js';
import { rayBox } from '../../shared/math.js';
import { ZONE_MUL, ZONE_ID, VEST, LIMP, DOWN, closeBlast } from '../../shared/wounds.js';
import { dmgMul } from '../../shared/materials.js';
import { propType } from '../../shared/props.js';
import { LOOT, rollLoot } from '../../shared/items.js';
import { propRow } from '../net/Protocol.js';

// tabela de queda (DOWN) de cada tipo de personagem
const downKind = c => c.kind === 'enemy' ? 'gunman' : c.kind;

export class DamageSystem {
  constructor(game) { this.game = game; }
  get W() { return this.game.world; }

  /* ---------- personagens ---------- */
  // hit (opcional, só balas): { zone, h (altura do acerto), wd, dist }. Sem hit o dano é "bruto" (explosão, golpe, mordida).
  hurt(c, dmg, dx, dz, src, hx, hz, knock = .05, force = 2.5, hit = null) {
    if (c.god || c.dead || (c.kind === 'player' && c.roll > 0)) return;   // rolando = invulnerável
    const zone = hit ? hit.zone : null; let armor = 0;
    if (zone) {
      dmg *= ZONE_MUL[zone];
      // colete: o peito só leva um tranco e solta faísca, até o colete ceder
      if (c.vest > 0 && VEST.zones.includes(zone) && !c.down) { const ab = dmg * VEST.absorb; c.vest -= ab; dmg -= ab; armor = c.vest > 0 ? 1 : 2; knock *= .6; }
      // perna: manca (e não corre) até se recuperar
      if (zone === 'legs') { if (!c.leg) c.legSide = Math.random() < .5 ? -1 : 1; c.leg = Math.min(1, (c.leg || 0) + LIMP.perHit); }
      if (hit.wd) { const k = closeBlast(hit.wd, hit.dist); force *= k; knock *= k; }
    }
    dmg = Math.max(1, Math.round(dmg)); const before = c.hp;
    c.hp -= dmg; if (c.team === 'e') this.game.awareness.alert(c);
    c.x += dx * knock; c.z += dz * knock; collide(c, c.r, this.W.obs);
    this.W.emit('h', c.id, r2(hx), r2(hz), r2(dx), r2(dz), src ? src.id : 0, dmg, zone ? ZONE_ID[zone] : -1, r2(hit ? hit.h : 1.1), armor, r2(force));
    this.pauseRegen(c); c.lastSrc = src; c.lastZone = zone;
    if (c.hp <= 0) {
      if (this.canGoDown(c, zone, dmg - before, force)) this.goDown(c, dx, dz, src);
      else this.kill(c, dx, dz, src, force);
    } else if (c.kind === 'civ' && !c.down) this.goDown(c, dx, dz, src, true);   // civil atingido cai e rasteja
    else this.wallStagger(c, dx, dz, dmg, force);
  }
  // ferido demais para ficar de pé, mas ainda não morto: cabeça, explosão e escopeta colada matam na hora
  canGoDown(c, zone, overkill, force) {
    const D = DOWN[downKind(c)]; if (!D || c.down || c.inf) return false;
    if (zone === 'head' || overkill > DOWN.maxOverkill || force >= DOWN.maxForce) return false;
    return c.forceDown || Math.random() < D.chance;   // forceDown: boneco de teste (DEV)
  }
  goDown(c, dx, dz, src, keepHp = false) {
    const D = DOWN[downKind(c)]; c.down = true; c.hp = keepHp ? Math.min(c.hp, D.hp) : D.hp; c.bleed = D.bleed;
    c.crouch = false; c.sprint = false; c.roll = 0; c.slide = 0; c.vault = null; c.ai.stun = 0;
    c.x += dx * .35; c.z += dz * .35; collide(c, c.r, this.W.obs);
    this.W.emit('dn', c.id, r2(dx), r2(dz), src ? src.id : 0);
    if (c.kind === 'player') { const p = this.game.players.get(c.pid); if (p) this.game.toastAll(`${p.name} está caído: E perto dele para levantar`, p); }
    else if (c.kind === 'ally') this.game.bark(c, 'Fui atingido!', 0);
    else if (c.kind === 'civ') this.game.bark(c, 'Socorro!', 0);
  }
  revive(c, hp) { c.down = false; c.hp = hp; c.bleed = 0; c.leg = Math.max(c.leg || 0, .5); this.W.emit('up', c.id); }
  // empurrado contra a parede: cambaleia, se apoia nela e perde alguns instantes
  wallStagger(c, dx, dz, dmg, force) {
    if (c.down || (force < 5 && dmg < 30)) return;
    for (const o of this.W.obs) {
      if (passable(o) || o.h < (c.y || 0) + 1.2 || (o.y0 || 0) > (c.y || 0) + .5) continue;
      const t = rayBox(c.x, c.z, dx, dz, o); if (t > .95) continue;
      c.stag = .9; this.W.emit('wl', c.id, r2(c.x + dx * t), r2(c.z + dz * t)); return;
    }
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
    const W = this.W, wasDown = c.down ? 1 : 0; c.dead = true; c.down = false; c.bleed = 0;
    c.fly = { vx: dx * force, vz: dz * force, spin: rand(-1, 1) * force * .8 };   // o servidor só desliza o corpo; o ragdoll é do cliente
    W.emit('k', c.id, r2(dx), r2(dz), r2(force), src ? src.id : 0, c.lastZone ? ZONE_ID[c.lastZone] : -1, wasDown);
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

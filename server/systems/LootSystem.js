// Collectable: itens no chão. E pega, com o gesto de abaixar; cada tipo tem o seu efeito em COLLECT.
import { rand, round2 as r2 } from '../../shared/math.js';
import { MELEE, PICK, findPickup, canTake } from '../../shared/melee.js';
import { WD } from '../../shared/weapons.js';
import { THROWS } from '../../shared/stealth.js';
import { groundAt, collide, los } from '../../shared/physics.js';

// efeito de cada item; devolve false quando não dá para pegar agora (ex.: vida cheia)
const COLLECT = {
  med(p, _, g) { if (p.char.hp >= 100 && !(p.char.leg > 0)) return false; if (p.char.down) g.damage.revive(p.char, p.char.hp); p.char.leg = 0; p.char.hp = Math.min(100, p.char.hp + 40); p.toast('+40 de vida'); },
  ammo(p) { p.inventory.addAmmoAll(); p.toast('Munição'); },
  grenade(p) { p.gren += 2; p.toast('+2 granadas'); },
  ...Object.fromEntries(THROWS.map(t => [t.id, p => { if (p[t.bag] >= t.max) return false; const n = ++p[t.bag]; p.toast(`${n} ${(n === 1 ? t.n : t.ns).toLowerCase()}`); }])),
  melee(p, kind, g, k) { const c = p.char, old = c.mel; c.mel = kind; p.toast('Pegou: ' + MELEE[kind].n); if (old !== 'fist') g.loot.spawn(old, k.x, k.z, k.y); },   // a que estava na mão fica no lugar
  weapon(p, kind, g, k) { p.inventory.addWeapon(kind, k.ammo); p.toast('Pegou: ' + WD[kind].n); }
};

export class LootSystem {
  constructor(game) { this.game = game; }
  get W() { return this.game.world; }
  spawn(kind, x, z, y = groundAt(x, z, 99, this.W.obs)) {
    const W = this.W, k = { id: W.ids.pickup++, kind, x, z, y }; W.pickups.set(k.id, k); W.emit('p+', k.id, kind, r2(x), r2(z), r2(y));
  }
  // itens que saltam de um recipiente aberto (carro, gaveta, baú) para o lado de quem abriu, sem atravessar parede
  spill(kinds, from, c) {
    const W = this.W, a0 = Math.atan2(c.x - from.x, c.z - from.z), y0 = c.y || 0;
    kinds.forEach((kind, i) => {
      const a = a0 + (i - (kinds.length - 1) / 2) * .9 + rand(-.15, .15), r = rand(.75, 1.05), p = { x: from.x + Math.sin(a) * r, z: from.z + Math.cos(a) * r, y: y0 }; collide(p, .3, W.obs);
      if (!los(c.x, c.z, p.x, p.z, W.obs, y0, y0)) { p.x = c.x; p.z = c.z; }
      const k = { id: W.ids.pickup++, kind, x: p.x, z: p.z, y: groundAt(p.x, p.z, y0, W.obs), at: W.t + .6 };   // at: só dá para pegar depois de cair
      W.pickups.set(k.id, k); W.emit('p+', k.id, kind, r2(k.x), r2(k.z), r2(k.y), r2(from.x), r2(from.z));
    });
  }
  // a arma escapa da mão de quem morreu: cai perto, na direção do empurrão, com o que restava no pente e um pente de reserva
  dropWeapon(c, dx, dz) {
    const W = this.W, id = c.weapon; if (!id || !WD[id]) return; c.weapon = null;
    const p = { x: c.x + dx * .8 + rand(-.3, .3), z: c.z + dz * .8 + rand(-.3, .3), y: c.y || 0 }; collide(p, .3, W.obs);
    const y = groundAt(p.x, p.z, p.y, W.obs), k = { id: W.ids.pickup++, kind: id, x: p.x, z: p.z, y, ammo: { mag: Math.max(0, Math.min(WD[id].mag, c.mag)), res: WD[id].mag } };
    W.pickups.set(k.id, k); W.emit('p+', k.id, id, r2(k.x), r2(k.z), r2(y), r2(c.x), r2(c.z));
  }
  collect(p, k) {
    const fx = WD[k.kind] ? COLLECT.weapon : MELEE[k.kind] ? COLLECT.melee : COLLECT[k.kind]; if (fx ? fx(p, k.kind, this.game, k) === false : !this.game.mode.collect(p, k)) return false;
    this.W.pickups.delete(k.id); this.W.emit('p-', k.id); return true;
  }
  // o que interessa saber do jogador para oferecer um item
  state(p) { const c = p.char; return { hp: c.hp, leg: c.leg, rocks: p.rocks, bottles: p.bottles, cans: p.cans, mel: c.mel }; }
  // item ao alcance da mão (o mais perto que serve), sem parede no meio
  reachable(p) { const c = p.char, W = this.W; return findPickup(c, [...W.pickups.values()], this.state(p), k => !(k.at > W.t) && los(c.x, c.z, k.x, k.z, W.obs, c.y || 0, k.y || 0)); }
  // abaixa e pega: a mão chega ao chão um pouco depois, e leva também o que estiver junto
  grab(p, k) {
    const c = p.char, W = this.W, dx = k.x - c.x, dz = k.z - c.z; if (Math.hypot(dx, dz) > .15) c.ang = Math.atan2(dx, dz);
    c.busy = PICK.T; W.emit('pu', c.id, r2((k.y || 0) - (c.y || 0)), r2(Math.min(.75, Math.hypot(dx, dz))));
    W.later(PICK.at, () => {
      if (c.dead || c.down) return; const near = [...W.pickups.values()].filter(q => q !== k && !(q.at > W.t) && !MELEE[q.kind] && Math.hypot(q.x - k.x, q.z - k.z) < PICK.near && Math.abs((q.y || 0) - (k.y || 0)) < .3);
      for (const q of [k, ...near]) if (W.pickups.has(q.id) && canTake(q.kind, this.state(p))) this.collect(p, q);
    });
  }
}

// Collectable: itens no chão. E pega, com o gesto de abaixar; cada tipo tem o seu efeito em COLLECT.
import { rand, round2 as r2 } from '../../shared/math.js';
import { MELEE, PICK, findPickup, canTake, canUse } from '../../shared/melee.js';
import { WD } from '../../shared/weapons.js';
import { BAG } from '../../shared/bag.js';
import { gearName } from '../../shared/inventory.js';
import { groundAt, collide, los } from '../../shared/physics.js';

// efeito de cada item: vai para o inventário. Devolve false quando não cabe
const COLLECT = {
  ammo(p) { p.inventory.addAmmoAll(); p.toast('Munição'); },
  bag(p, kind, g, k) { const B = BAG[kind]; if (p[B.bag] >= B.max) return false; p[B.bag] = Math.min(B.max, p[B.bag] + (k.n || B.pack)); p.toast(`${(p[B.bag] === 1 ? B.n : B.ns)}: ${p[B.bag]} de ${B.max}`); },
  // a que estava com ele fica no lugar
  melee(p, kind, g, k) { const c = p.char, old = c.mel, on = p.inventory.hand === old; c.mel = kind; if (on) g.items.equip(p, kind); p.toast('Pegou: ' + MELEE[kind].n); if (old !== 'fist') g.loot.spawn(old, k.x, k.z, k.y); },
  weapon(p, kind, g, k) { const out = p.inventory.addWeapon(kind, k.ammo); p.heal = 0; p.toast(out ? `Trocou ${gearName(out.id)} por ${WD[kind].n}` : 'Pegou: ' + WD[kind].n); if (out) g.loot.toss(out.id, p.char, k.x - p.char.x, k.z - p.char.z, { ammo: { mag: out.mag, res: out.res } }); }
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
  // largado de propósito por c, a (dx, dz) dele. more: { ammo } ou { n } (quantos)
  toss(kind, c, dx, dz, more = {}) {
    const W = this.W, p = { x: c.x + dx, z: c.z + dz, y: c.y || 0 }; collide(p, .3, W.obs); if (!los(c.x, c.z, p.x, p.z, W.obs, p.y, p.y)) { p.x = c.x; p.z = c.z; }
    const k = { id: W.ids.pickup++, kind, x: p.x, z: p.z, y: groundAt(p.x, p.z, p.y, W.obs), at: W.t + .6, ...more }; W.pickups.set(k.id, k); W.emit('p+', k.id, kind, r2(k.x), r2(k.z), r2(k.y), r2(c.x), r2(c.z));
  }
  collect(p, k) {
    if (this.game.items.single(p) && k.kind !== p.inventory.hand && (WD[k.kind] || MELEE[k.kind] || BAG[k.kind])) {   // sem inventário: troca o que tem na mão por este
      const old = p.inventory.hand; this.game.items.release(p, k.x - p.char.x, k.z - p.char.z); this.game.items.hold(p, k.kind, k); p.toast(old === 'fist' ? 'Pegou: ' + gearName(k.kind) : `Trocou ${gearName(old)} por ${gearName(k.kind)}`); this.W.pickups.delete(k.id); this.W.emit('p-', k.id); return true;
    }
    const fx = WD[k.kind] ? COLLECT.weapon : MELEE[k.kind] ? COLLECT.melee : BAG[k.kind] ? COLLECT.bag : COLLECT[k.kind]; if (fx ? fx(p, k.kind, this.game, k) === false : !this.game.mode.collect(p, k)) return false;
    this.W.pickups.delete(k.id); this.W.emit('p-', k.id); return true;
  }
  // o que interessa saber do jogador para oferecer um item
  state(p) { const c = p.char; const s: any = { mel: c.mel }; if (this.game.items.single(p)) s.only = p.inventory.hand; for (const B of Object.values(BAG)) s[B.bag] = p[B.bag]; return s; }
  // item ao alcance da mão (o mais perto que serve), sem parede no meio
  reachable(p) { const c = p.char, W = this.W; return findPickup(c, [...W.pickups.values()], this.state(p), k => !(k.at > W.t) && los(c.x, c.z, k.x, k.z, W.obs, c.y || 0, k.y || 0)); }
  // abaixa e pega: a mão chega ao chão um pouco depois, e leva também o que estiver junto
  grab(p, k) {
    const c = p.char, W = this.W, dx = k.x - c.x, dz = k.z - c.z; if (Math.hypot(dx, dz) > .15) c.ang = Math.atan2(dx, dz);
    c.busy = PICK.T; W.emit('pu', c.id, r2((k.y || 0) - (c.y || 0)), r2(Math.min(.75, Math.hypot(dx, dz))));
    W.later(PICK.at, () => {
      if (c.dead || c.down) return; const alone = this.game.items.single(p), near = [...W.pickups.values()].filter(q => !(alone && q.kind !== 'ammo') && q !== k && !(q.at > W.t) && !MELEE[q.kind] && !(WD[q.kind] && p.inventory.full && p.inventory.has(q.kind) < 0) && Math.hypot(q.x - k.x, q.z - k.z) < PICK.near && Math.abs((q.y || 0) - (k.y || 0)) < .3);
      for (const q of [k, ...near]) if (W.pickups.has(q.id) && canUse(c, q.kind) && canTake(q.kind, this.state(p))) this.collect(p, q);
    });
  }
}

// Collectable: itens no chão. Encostou, pegou; cada tipo tem o seu efeito em COLLECT.
import { round2 as r2 } from '../../shared/math.js';
import { WD } from '../../shared/weapons.js';
import { groundAt } from '../../shared/physics.js';

// efeito de cada item; devolve false quando não dá para pegar agora (ex.: vida cheia)
const COLLECT = {
  scrap(p) { const n = 2 + (Math.random() * 4 | 0); p.scrap += n; p.toast(`+${n} de sucata`); },
  med(p) { if (p.char.hp >= 100 && !(p.char.leg > 0)) return false; p.char.leg = 0; p.char.hp = Math.min(100, p.char.hp + 40); p.toast('+40 de vida'); },
  ammo(p) { p.inventory.addAmmoAll(); p.toast('Munição'); },
  grenade(p) { p.gren += 2; p.toast('+2 granadas'); },
  weapon(p, kind) { p.inventory.addWeapon(kind); p.toast('Pegou: ' + WD[kind].n); }
};

export class LootSystem {
  constructor(game) { this.game = game; }
  get W() { return this.game.world; }
  spawn(kind, x, z, y = groundAt(x, z, 99, this.W.obs)) {
    const W = this.W, k = { id: W.ids.pickup++, kind, x, z, y }; W.pickups.set(k.id, k); W.emit('p+', k.id, kind, r2(x), r2(z), r2(y));
  }
  collect(p, k) {
    const fx = WD[k.kind] ? COLLECT.weapon : COLLECT[k.kind]; if (!fx || fx(p, k.kind) === false) return false;
    this.W.pickups.delete(k.id); this.W.emit('p-', k.id); return true;
  }
  // pega o que estiver encostando no jogador
  update(p) {
    const c = p.char;
    for (const k of [...this.W.pickups.values()]) if (Math.hypot(k.x - c.x, k.z - c.z) < 1.1 && Math.abs((k.y || 0) - c.y) < 1.2) this.collect(p, k);
  }
}

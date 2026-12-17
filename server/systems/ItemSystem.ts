// Inventário em ação: equipar, largar e usar o que está na mão. Só se usa o que está equipado (o clique usa); soco e chute valem sempre.
import { rand } from '../../shared/math.js';
import { WD } from '../../shared/weapons.js';
import { MELEE, canUse } from '../../shared/melee.js';
import { can, lack, val } from '../../shared/abilities.js';
import { GMAX } from '../../shared/config.js';
import { THROWS, ROCK } from '../../shared/stealth.js';
import { BAG, HEAL } from '../../shared/bag.js';
import { HANDS, gearName } from '../../shared/inventory.js';
import { handsFull } from '../../shared/traverse.js';

export class ItemSystem {
  constructor(game) { this.game = game; }
  // sem a habilidade inventario só existe o que está na mão. A pistola continua na lista de armas, mas não conta
  single(p) { return !can(p.char, 'inventario'); }
  holds(p, id) { return this.single(p) && id !== 'fist' && id !== p.inventory.hand ? false : WD[id] ? p.inventory.has(id) >= 0 : MELEE[id] ? id === 'fist' || p.char.mel === id : !!BAG[id] && p[BAG[id].bag] > 0; }
  // põe na mão. Caído, só arma de fogo. Trocar entre item e arma com o botão apertado não dispara o que acabou de chegar
  equip(p, id) {
    const inv = p.inventory, c = p.char; if (typeof id !== 'string' || !HANDS.includes(id) || id === inv.hand || !this.holds(p, id) || !canUse(c, id) || c.down && !WD[id]) return false;
    if (!(WD[id] && inv.armed)) p.fireLock = true; p.heal = 0; inv.take(id); return true;
  }
  // volta ao que estava na mão antes; se já não tem, à última arma
  back(p) { const inv = p.inventory; return inv.prev !== inv.hand && this.equip(p, inv.prev) || this.equip(p, inv.current.id) || this.equip(p, inv.slots.find(w => w.id !== inv.hand)?.id); }
  // a mão ficou vazia (acabou, largou): guarda o lugar
  check(p) { if (!this.holds(p, p.inventory.hand)) { p.heal = 0; if (!this.back(p)) p.inventory.take('fist'); } }
  // larga no chão, à frente, para outra pessoa pegar. A pistola não sai
  drop(p, id) {
    const g = this.game, c = p.char, inv = p.inventory, B = BAG[id]; if (id === 'pistol' || id === 'fist' || !this.holds(p, id)) return;
    if (this.single(p) && !B) { this.release(p); g.world.emit('drop', c.id); p.toast('Largou: ' + gearName(id)); return; }
    let more = {};
    if (WD[id]) { if (inv.hand === id) { if (inv.prev === id || !WD[inv.prev] || !this.equip(p, inv.prev)) this.equip(p, 'pistol'); } const w = inv.remove(id); more = { ammo: { mag: w.mag, res: w.res } }; }
    else if (MELEE[id]) c.mel = 'fist';
    else { p[B.bag]--; more = { n: 1 }; }
    this.check(p); g.loot.toss(id, c, Math.sin(c.ang) * .9 + rand(-.15, .15), Math.cos(c.ang) * .9 + rand(-.15, .15), more); g.world.emit('drop', c.id); p.toast('Largou: ' + gearName(id));
  }
  // sem inventário: larga no chão o único objeto e fica de mãos vazias
  release(p, dx = Math.sin(p.char.ang) * .9, dz = Math.cos(p.char.ang) * .9) {
    const c = p.char, inv = p.inventory, id = inv.hand, B = BAG[id]; let more = {}; if (id === 'fist') return; p.heal = 0;
    if (WD[id]) { const w = id === 'pistol' ? null : inv.slots.splice(inv.has(id), 1)[0]; if (w) more = { ammo: { mag: w.mag, res: w.res } }; inv.cur = 0; inv.reloadT = 0; } else if (MELEE[id]) c.mel = 'fist'; else { more = { n: p[B.bag] }; if (!p[B.bag]) more = null; p[B.bag] = 0; }
    inv.hand = inv.prev = 'fist'; if (more) this.game.loot.toss(id, c, dx, dz, more);
  }
  // sem inventário: passa a ter só isto
  hold(p, id, k: any = {}) {
    const c = p.char, inv = p.inventory, B = BAG[id]; if (WD[id]) { if (inv.has(id) < 0) inv.addWeapon(id, k.ammo); } else if (MELEE[id]) c.mel = id; else if (B) p[B.bag] = Math.min(B.max, k.n || B.pack);
    inv.hand = id; inv.prev = 'fist'; inv.cur = Math.max(0, inv.has(id)); p.fireLock = true;
  }
  // quem nasce sem saber usar alguma coisa não a recebe, e começa de mãos vazias se não atira
  outfit(p) {
    const c = p.char, inv = p.inventory;
    if (this.single(p)) { const id = lack(c, 'inventario', 'objeto', 'pistol'); for (const B of Object.values<any>(BAG)) p[B.bag] = 0; inv.slots.length = 1; inv.cur = 0; inv.hand = inv.prev = 'fist'; if (id !== 'fist' && canUse(c, id)) this.hold(p, id); p.fireLock = false; return; }
    const gun = val(c, 'inventario', 'arma', 'smg'); if (gun !== 'smg') { inv.slots.length = 1; inv.prev = 'pistol'; if (WD[gun]) { inv.slots.push({ id: gun, mag: WD[gun].mag, res: WD[gun].res }); inv.prev = gun; } }
    for (const B of Object.values<any>(BAG)) p[B.bag] = canUse(c, B.id) ? val(c, 'inventario', B.id, p[B.bag]) : 0;
    if (!canUse(c, inv.hand)) inv.hand = inv.prev = 'fist';
  }
  // granada ('gr') ou coisa de distração ('rk', t: posição em THROWS): precisa estar na mão
  throw(p, a) {
    const c = p.char, T = a.k === 'gr' ? BAG.grenade : THROWS[a.t | 0]; if (!T || p.inventory.hand !== T.id || p[T.bag] <= 0 || p.grenCd > 0) return;
    p[T.bag]--; p.grenCd = a.k === 'gr' ? .5 : ROCK.cd;
    const dx = (+a.x || 0) - c.x, dz = (+a.z || 0) - c.z, d = Math.hypot(dx, dz) || 1, k = Math.min(GMAX, Math.max(1.5, d)) / d; c.ang = Math.atan2(dx, dz);
    if (a.k === 'gr') this.game.explosions.throwGrenade(c, c.x + dx * k, c.z + dz * k); else this.game.explosions.throwRock(c, c.x + dx * k, c.z + dz * k, a.t | 0);
    this.check(p);
  }
  // clique com algo que não é arma de fogo na mão
  use(p) {
    const c = p.char, id = p.inventory.hand; if (c.busy > 0 || handsFull(c) || c.down) return;
    if (MELEE[id]) this.game.combat.melee(p, false);
    else if (id === 'med' && !(p.heal > 0)) {
      p.fireLock = true; if (c.hp >= c.max && !(c.leg > 0)) return p.toast('Você não está ferido'); if (c.prone) return p.toast('Deitado não dá: levante para se curar'); p.heal = 1e-3;
    }
  }
  // curativo em andamento: anda devagar; correr, saltar, deitar, cair ou largar o kit interrompe (e não gasta)
  update(p, dt) {
    const c = p.char; if (!(p.heal > 0)) return;
    if (p.inventory.hand !== 'med' || c.sprint || c.jump > 0 || c.slide > 0 || c.prone || c.down || c.dead || c.car || c.carry || c.busy > 0 || c.swim || handsFull(c)) { p.heal = 0; return; }
    p.heal += dt; if (p.heal < HEAL.T) return; const hp = HEAL.hp;
    const gain = Math.round(Math.min(hp, c.max - c.hp)); p.heal = 0; p.meds--; c.hp = Math.min(c.max, c.hp + hp); c.leg = 0; this.game.world.emit('hl', c.id, gain); if (!this.back(p)) this.check(p);
  }
}

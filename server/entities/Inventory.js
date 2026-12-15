// Inventário de armas do jogador: pente, reserva, arma atual e recarga.
import { WD, ORDER } from '../../shared/weapons.js';

export class Inventory {
  constructor() {
    this.slots = [{ id: 'pistol', mag: 12, res: Infinity }, { id: 'smg', mag: 32, res: 96 }];
    this.cur = 0; this.reloadT = 0;
  }
  get current() { return this.slots[this.cur]; }
  get def() { return WD[this.current.id]; }
  has(id) { return this.slots.findIndex(w => w.id === id); }
  select(i) { const n = this.slots.length; if (n < 2) return; this.cur = Number.isInteger(i) && i >= 0 && i < n ? i : (this.cur + 1) % n; this.reloadT = 0; }
  startReload() { const w = this.current; if (this.reloadT > 0 || w.mag >= WD[w.id].mag || w.res <= 0) return; this.reloadT = WD[w.id].rl; }
  // avança a recarga; ao terminar, passa balas da reserva para o pente
  update(dt) {
    if (!(this.reloadT > 0)) return; this.reloadT -= dt; if (this.reloadT > 0) return;
    const w = this.current, take = Math.min(WD[w.id].mag - w.mag, w.res); w.mag += take; if (w.res !== Infinity) w.res -= take;
  }
  addAmmoAll() { for (const w of this.slots) if (w.res !== Infinity) w.res += WD[w.id].mag * 2; }
  // pega arma (ammo: munição que veio nela, quando foi largada por um inimigo): se já tem, vira munição; senão entra no inventário (na ordem) e já fica na mão
  addWeapon(id, ammo = null) {
    const have = this.has(id);
    if (have >= 0) { this.slots[have].res += ammo ? ammo.mag + ammo.res : WD[id].mag * 2; return; }
    this.slots.push({ id, mag: ammo ? ammo.mag : WD[id].mag, res: ammo ? ammo.res : WD[id].res }); this.slots.sort((a, b) => ORDER.indexOf(a.id) - ORDER.indexOf(b.id));
    this.cur = this.has(id); this.reloadT = 0;
  }
}

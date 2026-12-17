// Inventário do jogador: armas de fogo (pente, reserva, recarga) e o que está na mão. Os itens contados (kits, granadas, pedras...)
// ficam em PlayerSession, nos campos de BAG; a arma branca, no corpo (c.mel). Regras de uso em server/systems/ItemSystem.js.
import { WD } from '../../shared/weapons.js';
import { GUNS_MAX } from '../../shared/bag.js';

export class Inventory {
  constructor() {
    this.slots = [{ id: 'pistol', mag: 12, res: Infinity }, { id: 'smg', mag: 32, res: 96 }];
    this.cur = 0; this.reloadT = 0;          // cur: última arma de fogo que esteve na mão
    this.hand = 'pistol'; this.prev = 'smg';  // id do que está equipado e do que estava antes
  }
  get current() { return this.slots[this.cur]; }
  get def() { return WD[this.current.id]; }
  get armed() { return !!WD[this.hand]; }    // arma de fogo na mão
  get full() { return this.slots.length >= GUNS_MAX; }
  has(id) { return this.slots.findIndex(w => w.id === id); }
  take(id) { if (id === this.hand) return; this.prev = this.hand; this.hand = id; this.reloadT = 0; const i = this.has(id); if (i >= 0) this.cur = i; }
  startReload() { const w = this.current; if (!this.armed || this.reloadT > 0 || w.mag >= WD[w.id].mag || w.res <= 0) return; this.reloadT = WD[w.id].rl; }
  // avança a recarga; ao terminar, passa balas da reserva para o pente
  update(dt) {
    if (!(this.reloadT > 0)) return; this.reloadT -= dt; if (this.reloadT > 0) return;
    const w = this.current, take = Math.min(WD[w.id].mag - w.mag, w.res); w.mag += take; if (w.res !== Infinity) w.res -= take;
  }
  addAmmoAll() { for (const w of this.slots) if (w.res !== Infinity) w.res += WD[w.id].mag * 2; }
  // pega arma (ammo: munição que veio nela, quando foi largada): se já tem, vira munição; senão ocupa um lugar e já fica na mão.
  // Cheio, entra no lugar da que está na mão (ou da última, se for a pistola): devolve a que saiu
  addWeapon(id, ammo = null) {
    const have = this.has(id); if (have >= 0) { this.slots[have].res += ammo ? ammo.mag + ammo.res : WD[id].mag * 2; return null; }
    const w = { id, mag: ammo ? ammo.mag : WD[id].mag, res: ammo ? ammo.res : WD[id].res }; let out = null;
    if (this.full) { const i = this.current.id === 'pistol' ? this.slots.length - 1 : this.cur; out = this.slots[i]; this.slots[i] = w; if (this.prev === out.id) this.prev = 'pistol'; } else this.slots.push(w);
    this.take(id); this.cur = this.has(id); if (out && this.prev === out.id) this.prev = 'pistol'; return out;
  }
  // tira uma arma do inventário (quem chama garante que não é a que está na mão)
  remove(id) { const i = this.has(id), w = this.slots[i], on = this.current.id; if (!w) return null; this.slots.splice(i, 1); this.cur = Math.max(0, this.has(on)); if (this.prev === id) this.prev = 'pistol'; return w; }
}

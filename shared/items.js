// Itens coletáveis (Collectable): o que existe e o que cai de cada fonte.
// O efeito de pegar cada item fica no servidor (server/systems/LootSystem.js).
import { WD } from './weapons.js';

export const ITEMS = {
  scrap: { n: 'Sucata' }, ammo: { n: 'Munição' }, med: { n: 'Kit médico' }, grenade: { n: 'Granadas' },
  ...Object.fromEntries(Object.entries(WD).filter(([, w]) => w.n).map(([k, w]) => [k, { n: w.n, weapon: true }]))
};
// tabelas de saque: [chance acumulada, item]
export const LOOT = {
  enemyDrop: [[.35, 'ammo'], [.45, 'med'], [.55, 'grenade'], [1, 'scrap']],
  cache: [[.4, 'scrap'], [.6, 'ammo'], [.75, 'med'], [.88, 'grenade'], [1, 'weapon']],
  cacheWeapons: ['rifle', 'shotgun', 'smg', 'sniper', 'lmg', 'rpg']
};
export const rollLoot = (table, r = Math.random()) => table.find(([p]) => r < p)[1];

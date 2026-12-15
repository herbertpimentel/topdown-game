// Itens coletáveis (Collectable): o que existe e o que cai de cada fonte.
// O efeito de pegar cada item fica no servidor (server/systems/LootSystem.js).
import { WD } from './weapons.js';

export const ITEMS = {
  scrap: { n: 'Sucata' }, ammo: { n: 'Munição' }, med: { n: 'Kit médico' }, grenade: { n: 'Granadas' },
  ...Object.fromEntries(Object.entries(WD).filter(([, w]) => w.n).map(([k, w]) => [k, { n: w.n, weapon: true }]))
};
// tabelas de saque: [chance acumulada, item]
export const LOOT = {
  enemyDrop: [[.35, 'ammo'], [.45, 'med'], [.55, 'grenade'], [1, 'scrap']]
};
// o que sai de cada recipiente (baú, carro, gaveta...): n = [mínimo, máximo] de itens, drop = tabela de saque e
// weapons = quais armas 'weapon' pode virar. Os interagíveis apontam para cá pelo nome (does: { loot: 'gaveta' }).
const ARMS = ['rifle', 'shotgun', 'smg', 'sniper', 'lmg', 'rpg'];
export const CONTAINERS = {
  bau: { n: [2, 4], drop: [[.4, 'scrap'], [.6, 'ammo'], [.75, 'med'], [.88, 'grenade'], [1, 'weapon']] },
  porta_malas: { n: [1, 3], drop: [[.5, 'scrap'], [.74, 'ammo'], [.88, 'med'], [.96, 'grenade'], [1, 'weapon']], weapons: ['smg', 'shotgun', 'rifle'] },
  cabine: { n: [0, 1], drop: [[.5, 'scrap'], [.8, 'ammo'], [1, 'med']] },
  capo: { n: [0, 1], drop: [[1, 'scrap']] },
  sucata: { n: [1, 2], drop: [[.85, 'scrap'], [1, 'ammo']] },
  lixo: { n: [0, 2], drop: [[.9, 'scrap'], [1, 'ammo']] },
  armario: { n: [0, 2], drop: [[.45, 'scrap'], [.7, 'ammo'], [.9, 'med'], [.97, 'grenade'], [1, 'weapon']], weapons: ['smg', 'shotgun'] },
  gaveta: { n: [0, 1], drop: [[.45, 'scrap'], [.8, 'ammo'], [1, 'med']] },
  geladeira: { n: [0, 1], drop: [[.4, 'med'], [1, 'scrap']] },
  caixa: { n: [1, 2], drop: [[1, 'scrap']] },
  farmacia: { n: [0, 2], drop: [[.75, 'med'], [1, 'scrap']] },
  policia: { n: [1, 2], drop: [[.6, 'ammo'], [.75, 'grenade'], [.88, 'med'], [1, 'weapon']], weapons: ['smg', 'rifle', 'shotgun'] },
  cofre: { n: [2, 3], drop: [[.55, 'scrap'], [.8, 'grenade'], [1, 'weapon']] }
};
// sorteia o conteúdo de um recipiente: lista de itens
export function rollContainer(name, R = Math.random) {
  const C = CONTAINERS[name]; if (!C) throw new Error('recipiente desconhecido: ' + name);
  const n = C.n[0] + (R() * (C.n[1] - C.n[0] + 1) | 0), W = C.weapons || ARMS;
  return Array.from({ length: n }, () => { const k = rollLoot(C.drop, R()); return k === 'weapon' ? W[R() * W.length | 0] : k; });
}
export const rollLoot = (table, r = Math.random()) => table.find(([p]) => r < p)[1];

// Itens coletáveis (Collectable): o que existe e o que cai de cada fonte.
// O efeito de pegar cada item fica no servidor (server/systems/LootSystem.js).
import { WD } from './weapons.js';
import { MELEE } from './melee.js';

export const ITEMS = {
  ammo: { n: 'Munição' }, med: { n: 'Kit médico' }, grenade: { n: 'Granadas' }, rock: { n: 'Pedra' }, bottle: { n: 'Garrafa' }, can: { n: 'Lata' }, ...Object.fromEntries(Object.entries(MELEE).filter(([k]) => k !== 'fist').map(([k, m]) => [k, { n: m.n, melee: true }])),
  ...Object.fromEntries(Object.entries(WD).filter(([, w]) => w.n).map(([k, w]) => [k, { n: w.n, weapon: true }]))
};
// tabelas de saque: [chance acumulada, item]
export const LOOT = {
  enemyDrop: [[.25, 'ammo'], [.35, 'med'], [.42, 'grenade'], [1, null]]   // null: não deixa nada
};
// o que sai de cada recipiente (baú, carro, gaveta...): n = [mínimo, máximo] de itens, drop = tabela de saque e
// weapons = quais armas 'weapon' pode virar. Os interagíveis apontam para cá pelo nome (does: { loot: 'gaveta' }).
const ARMS = ['rifle', 'shotgun', 'smg', 'sniper', 'lmg', 'rpg'];
export const CONTAINERS = {
  bau: { n: [2, 3], drop: [[.4, 'ammo'], [.65, 'med'], [.82, 'grenade'], [1, 'weapon']] },
  porta_malas: { n: [0, 2], drop: [[.5, 'ammo'], [.75, 'med'], [.9, 'grenade'], [1, 'weapon']], weapons: ['smg', 'shotgun', 'rifle'] },
  cabine: { n: [0, 1], drop: [[.6, 'ammo'], [1, 'med']] },
  carga: { n: [1, 3], drop: [[.45, 'ammo'], [.7, 'med'], [.88, 'grenade'], [1, 'weapon']], weapons: ['shotgun', 'rifle', 'smg'] },   // furgão, caminhão e caçamba
  capo: { n: [0, 1], drop: [[1, 'ammo']] },
  carcaca: { n: [0, 1], drop: [[.8, 'ammo'], [1, 'grenade']] },
  lixo: { n: [0, 2], drop: [[.35, 'ammo'], [.45, 'rock'], [.7, 'bottle'], [.92, 'can'], [1, 'pipe']] },
  armario: { n: [0, 2], drop: [[.4, 'ammo'], [.68, 'med'], [.82, 'grenade'], [.92, 'bat'], [1, 'weapon']], weapons: ['smg', 'shotgun'] },
  gaveta: { n: [0, 1], drop: [[.5, 'ammo'], [.82, 'med'], [1, 'knife']] },
  geladeira: { n: [0, 2], drop: [[.4, 'med'], [.7, 'bottle'], [1, 'can']] },
  caixa: { n: [0, 1], drop: [[.7, 'ammo'], [1, 'grenade']] },
  farmacia: { n: [0, 2], drop: [[1, 'med']] },
  policia: { n: [1, 2], drop: [[.6, 'ammo'], [.75, 'grenade'], [.88, 'med'], [1, 'weapon']], weapons: ['smg', 'rifle', 'shotgun'] },
  cofre: { n: [1, 3], drop: [[.6, 'grenade'], [1, 'weapon']] }
};
// sorteia o conteúdo de um recipiente: lista de itens
export function rollContainer(name, R = Math.random) {
  const C = CONTAINERS[name]; if (!C) throw new Error('recipiente desconhecido: ' + name);
  const n = C.n[0] + (R() * (C.n[1] - C.n[0] + 1) | 0), W = C.weapons || ARMS;
  return Array.from({ length: n }, () => { const k = rollLoot(C.drop, R()); return k === 'weapon' ? W[R() * W.length | 0] : k; }).filter(Boolean);
}
export const rollLoot = (table, r = Math.random()) => table.find(([p]) => r < p)[1];

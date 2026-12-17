// Inventário: o que pode estar na mão. Só se usa o que está equipado; soco e chute valem sempre.
import { WD, WIDS } from './weapons.js';
import { MELEE, MIDS } from './melee.js';
import { BAG, GUNS_MAX, HEAL } from './bag.js';

// posição enviada pela rede: armas de fogo, armas brancas e o que se gasta
export const HANDS = [...WIDS, ...MIDS, ...Object.keys(BAG)];
export const isGun = id => !!WD[id];
export const isToss = id => id === 'grenade' || !!BAG[id]?.noise;   // o que se arremessa: segurar mira, soltar lança
export const gearName = id => id === 'fist' ? 'Mãos vazias' : (WD[id] || MELEE[id] || BAG[id])?.n || '';
// velocidade de andar com isto na mão
export const handSlow = (id, healing) => healing ? HEAL.slow : WD[id]?.slow || 1;
// lugares fixos do menu radial (e das teclas 1 a 0): armas, arma branca e itens; o último é guardar tudo (tecla Z). guns: ids na ordem; mel: arma branca; n(id): quantos tem
// id null: lugar vazio. kind: o que cabe ali
export function gearSlots(guns, mel, n) {
  return [...Array.from({ length: GUNS_MAX }, (_, i) => ({ kind: 'gun', id: guns[i] || null, n: 1 })), { kind: 'melee', id: mel && mel !== 'fist' ? mel : null, n: 1 },
    ...Object.keys(BAG).map(id => ({ kind: id, id: n(id) > 0 ? id : null, n: n(id) })), { kind: 'hand', id: 'fist', n: 1 }];
}

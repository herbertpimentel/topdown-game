// O que o jogador carrega além de armas: quanto cabe, com quanto começa e como se cura. Dados usados pelo servidor e pelo cliente.
import { THROWS } from './stealth.js';

export const GUNS_MAX = 4;   // armas de fogo. Cheio, pegar outra troca pela que está na mão (a pistola não sai)
// bag: campo em PlayerSession; me: posição em S.me (Protocol.js); pack: quantos vêm num item do chão
export const BAG = {
  med: { id: 'med', n: 'Kit médico', ns: 'Kits médicos', bag: 'meds', me: 38, max: 3, start: 1, pack: 1 },
  grenade: { id: 'grenade', n: 'Granada', ns: 'Granadas', bag: 'gren', me: 11, max: 6, start: 3, pack: 2 },
  ...Object.fromEntries(THROWS.map(t => [t.id, { ...t, pack: 1 }]))
};
// auto: a vida volta sozinha fora de combate? É o padrão do jogo: a fase pode dizer o contrário (autoHeal, no JSON ou no editor) e
// o servidor também (AUTO_HEAL=0). rate e wait: vida por segundo e quantos segundos sem levar dano
// kit: T segundos de curativo, hp que devolve, slow do andar enquanto isso
export const HEAL = { auto: true, rate: 3, wait: 4, T: 2.8, hp: 50, slow: .45 };

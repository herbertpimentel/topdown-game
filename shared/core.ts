// Índice do código compartilhado (servidor + cliente). Cada assunto tem o seu módulo:
//   config.js    constantes do jogo        math.js      matemática e raios
//   weapons.js   armas (dados)             materials.js materiais e multiplicadores de dano
//   props.js     tipos de prop por componentes        physics.js   colisão, chão, visão, tiro
//   movement.js  movimento do jogador (predição)      prefabs.js   prefabs e montagem de fases
//   traverse.js  subir, cabo, viga e para onde o corpo olha
//   bag.js, inventory.js  o que se carrega, quanto cabe e o que vai na mão
//   carry.js     carregar e empurrar objetos
//   vehicle.js   direção dos carros (predição)
//   interactables.js  o que abre com E: partes, alcance, movimento e efeito
//   abilities.js, abilityCatalog.js, classes.js  habilidades, parâmetros e classes de personagem
//   levels/      geradores de fases por seed; os mapas fixos são de cada projeto
export * from './config.js';
export * from './math.js';
export * from './weapons.js';
export * from './materials.js';
export * from './props.js';
export * from './physics.js';
export * from './movement.js';
export * from './traverse.js';
export * from './selfState.js';
export * from './carry.js';
export * from './vehicle.js';
export * from './tilt.js';
export * from './wounds.js';
export * from './stealth.js';
export * from './melee.js';
export * from './bag.js';
export * from './inventory.js';
export * from './interactables.js';
export * from './abilities.js';
export * from './classes.js';
export { genWorld } from './levels/galpao.js';


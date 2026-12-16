// Índice do código compartilhado (servidor + cliente). Cada assunto tem o seu módulo:
//   config.js    constantes do jogo        math.js      matemática e raios
//   weapons.js   armas (dados)             materials.js materiais e multiplicadores de dano
//   props.js     tipos de prop por componentes        physics.js   colisão, chão, visão, tiro
//   movement.js  movimento do jogador (predição)      prefabs.js   prefabs e montagem de fases
//   carry.js     carregar e empurrar objetos
//   vehicle.js   direção dos carros (predição)
//   interactables.js  o que abre com E: partes, alcance, movimento e efeito
//   levels/      geradores de fases por seed; mapas fixos ficam em levels/*.json na raiz
export * from './config.js';
export * from './math.js';
export * from './weapons.js';
export * from './materials.js';
export * from './props.js';
export * from './physics.js';
export * from './movement.js';
export * from './carry.js';
export * from './vehicle.js';
export * from './wounds.js';
export * from './stealth.js';
export * from './melee.js';
export * from './interactables.js';
export { genWorld } from './levels/galpao.js';


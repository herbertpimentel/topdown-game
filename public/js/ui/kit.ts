// Botões do toque que dependem da classe do personagem: o que ele não sabe fazer some da tela.
import { can } from '/shared/core.js';
import { $ } from '../core/util.js';

const NEEDS = { bRl: ['atirar'], bLu: ['lanterna'], bCr: ['agachar', 'deslizar'], bMl: ['soco', 'arma_branca', 'abate'], bKk: ['chute'], bSw: ['inventario'], bRo: ['saltar', 'escalar', 'escada', 'tirolesa', 'nadar'] };
export function kitButtons(c) { for (const [id, any] of Object.entries(NEEDS)) { const b = $(id); if (b) b.hidden = !any.some(a => can(c, a)); } }

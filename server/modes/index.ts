// Modos de jogo disponíveis. Um modo novo: uma classe que estende Mode e uma linha aqui.
import { ActionMode } from './ActionMode.js';
import { StoryMode } from './StoryMode.js';

export const createModes = game => ({ acao: new ActionMode(game), historia: new StoryMode(game) });

// Liga o React ao store do editor (public/js/level-editor/store.ts).
import { useSyncExternalStore } from 'react';
import { createStore } from '/js/level-editor/store.js';

export const store = createStore();
// f deve devolver algo estável (um pedaço do estado), não um objeto novo a cada chamada
(window as any).editor = store;   // para inspecionar pelo console
export const useEditor = <T,>(f: (s: any) => T): T => useSyncExternalStore(store.subscribe, () => f(store.get()));
export const key = (s: string) => s.replace('Ctrl', /Mac/.test(navigator.platform) ? '⌘' : 'Ctrl');

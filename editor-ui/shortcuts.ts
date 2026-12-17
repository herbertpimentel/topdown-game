// Atalhos de teclado. SHORTCUTS também alimenta a janela de ajuda.
import { store } from './editor';

export const SHORTCUTS: [string, [string, string][]][] = [
  ['Ferramentas', [['Q', 'Selecionar'], ['V', 'Mover'], ['E', 'Girar (X, Y e Z)'], ['R', 'Tamanho'], ['B', 'Desenhar edificação'], ['P', 'Parede (interior)'], ['O', 'Porta (interior)'], ['J', 'Janela (interior)'], ['Esc', 'Voltar um passo']]],
  ['Encaixe', [['G', 'Grade'], ['M', 'Ímã'], ['N', 'Apoiar em superfícies'], ['[  ]', 'Passo da grade'], ['Ctrl ao arrastar', 'Posição livre']]],
  ['Edição', [['Ctrl Z', 'Desfazer'], ['Ctrl Shift Z', 'Refazer'], ['Ctrl C / X / V', 'Copiar, recortar, colar'], ['Ctrl D', 'Duplicar'], ['Shift ao arrastar', 'Duplicar a seleção'], ['T', 'Girar 90°'], ['Setas', 'Mover um passo'], ['Ctrl A', 'Selecionar tudo'], ['Del', 'Excluir']]],
  ['Câmera', [['W A S D', 'Voar pelo mapa'], ['Shift', 'Voar mais rápido'], ['Botão direito', 'Olhar em volta'], ['Direito + Q / E', 'Descer, subir'], ['Alt + arrastar', 'Girar o mundo'], ['Botão do meio', 'Deslizar'], ['Arrastar até a borda', 'A vista acompanha'], ['Roda', 'Aproximar'], ['F', 'Enquadrar seleção'], [',  .', 'Girar o mundo 45°'], ['1 / 2 / 3', 'Livre, vista de pássaro, jogo'], ['H', 'Telhados']]],
  ['Arquivo', [['Ctrl S', 'Salvar'], ['Ctrl O', 'Abrir'], ['F5', 'Testar no jogo'], ['?', 'Esta ajuda']]]
];
export const STEPS = [.1, .25, .5, 1, 2];
const stepBy = (d: number) => { const s = store.get().snap.step, i = STEPS.findIndex(v => v >= s - 1e-6); store.setSnap({ step: STEPS[Math.max(0, Math.min(STEPS.length - 1, (i < 0 ? 2 : i) + d))] }); };
const toggle = (k: string) => store.setSnap({ [k]: !store.get().snap[k] });
const ARROWS: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

export function onShortcut(e: KeyboardEvent) {
  const el = e.target as HTMLElement, st = store.get(); if (e.defaultPrevented) return;
  const k = e.key.toLowerCase(), ctrl = e.ctrlKey || e.metaKey, run = (f: () => void) => { e.preventDefault(); f(); };
  if (ctrl && k === 's') return run(() => { (document.activeElement as HTMLElement)?.blur(); store.save(); });
  if (st.dialog) return;
  if (ctrl && k === 'o') return run(() => store.openDialog('open'));
  if (e.key === 'F5' && !ctrl) return run(() => store.play());
  if (el.closest('input,textarea,select,[contenteditable="true"]')) return;
  if (ctrl) {
    if (k === 'z') return run(e.shiftKey ? store.redo : store.undo); if (k === 'y') return run(store.redo); if (k === 'd') return run(() => store.duplicate()); if (k === 'a') return run(store.selectAll);
    if (k === 'c' && !getSelection()?.toString()) return run(store.copy); if (k === 'x') return run(store.cut); if (k === 'v') return run(() => store.paste()); return;
  }
  if (e.altKey) return;
  if (ARROWS[e.key]) { if (!st.selection.length || el.closest('[role="tree"]')) return; const n = st.snap.step * (e.shiftKey ? 5 : 1), [x, z] = ARROWS[e.key]; return run(() => store.move({ x: x * n, z: z * n })); }
  if (e.key === 'Escape') return run(() => { if (st.menu) store.setMenu(null); else if (!store.viewport?.cancel()) store.back(); });
  if (e.key === 'Delete' || e.key === 'Backspace') return run(() => store.remove());
  const turn = () => store.viewport?.spinGhost(e.shiftKey ? -90 : 90) || store.spin(e.shiftKey ? -90 : 90);
  if (k === 'r' && st.tool.type === 'place') return run(turn);
  const map: Record<string, () => void> = {
    q: () => store.setGizmo('select'), v: () => store.setGizmo('move'), e: () => store.setGizmo('rotate'), r: () => store.setGizmo('scale'), t: turn, b: () => store.setTool('building'), p: () => store.setTool('wall'), o: () => store.setTool('door'), j: () => store.setTool('window'),
    g: () => toggle('grid'), m: () => toggle('magnet'), n: () => toggle('surface'), '[': () => stepBy(-1), ']': () => stepBy(1), ',': () => store.viewport?.turnView(-45), '.': () => store.viewport?.turnView(45), f: () => store.viewport?.focus(st.selection), '1': () => store.setView({ camera: 'persp' }), '2': () => store.setView({ camera: 'top' }), '3': () => store.setView({ camera: 'game' }),
    h: () => store.setView({ roofs: !st.view.roofs }), '?': () => store.openDialog('help')
  };
  if (map[k]) run(map[k]);
}

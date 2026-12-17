import { useEffect, useRef, useState } from 'react';
import { store, useEditor } from '../editor';
import { onShortcut } from '../shortcuts';
import { TopBar, Toolbar } from './toolbar';
import { SceneTree } from './scene-tree';
import { Library } from './library';
import { Inspector } from './inspector';
import { Navigator } from './navigator';
import { ContextMenu, Dialogs, Hint, LiveReadout, StatusBar, Toasts } from './overlays';

// arrasta a divisa entre painéis; o tamanho fica guardado
function useSize(name: string, start: number, min: number, max: number) {
  const [size, setSize] = useState(() => Number(localStorage.getItem('level-editor-' + name)) || start);
  const grab = (axis: 'x' | 'y', sign: number) => (e: React.PointerEvent) => {
    e.preventDefault(); const from = axis === 'x' ? e.clientX : e.clientY, base = size; let last = base;
    const move = (ev: PointerEvent) => setSize(last = Math.max(min, Math.min(max, base + ((axis === 'x' ? ev.clientX : ev.clientY) - from) * sign)));
    const up = () => { removeEventListener('pointermove', move); removeEventListener('pointerup', up); localStorage.setItem('level-editor-' + name, String(last)); };
    addEventListener('pointermove', move); addEventListener('pointerup', up);
  };
  return [size, grab] as const;
}

function Stage() {
  const host = useRef<HTMLDivElement>(null), ready = useEditor(s => s.ready), loading = useEditor(s => s.loading), [error, setError] = useState('');
  useEffect(() => {
    let gone = false, view: any;
    (async () => {
      try {
        // a cena só é importada aqui: cria o WebGL e puxa os módulos de mundo do jogo
        const [{ createViewport }, { loadLibrary }] = await Promise.all([import('/js/level-editor/scene/viewport.js'), import('/js/level-editor/scene/views.js')]);
        if (gone) return; view = createViewport(store, host.current); await loadLibrary((n: number, t: number) => { if (n % 8 === 0 || n === t) store.setLoading(n, t); }); if (!gone) store.setReady();
      } catch (e) { console.error(e); setError((e as Error).message); }
    })();
    return () => { gone = true; view?.dispose(); };
  }, []);
  return <div className="stage" ref={host}>
    {!ready && <div className="stage-loading" role="status">{error ? <><strong>Não foi possível abrir a cena 3D</strong><span>{error}</span><button className="btn" onClick={() => location.reload()}>Tentar de novo</button></> : <><strong>Carregando modelos</strong><progress value={loading.done} max={loading.total || 1}/></>}</div>}
    {ready && <Navigator/>}<LiveReadout/><Hint/>
  </div>;
}

export function App() {
  const [left, grabLeft] = useSize('left', 268, 200, 460), [right, grabRight] = useSize('right', 300, 250, 480), [bottom, grabBottom] = useSize('bottom', 232, 120, 520), [dock, setDock] = useState(true);
  useEffect(() => {
    // a IDE abre um level pelo endereço; alterações não salvas dele, nesta aba, voltam
    const want = new URLSearchParams(location.search).get('level') || ''; if (!store.restoreDraft(want) && want) store.openFile(want);
    addEventListener('keydown', onShortcut);
    const leave = (e: BeforeUnloadEvent) => { store.saveDraft(); if (store.dirty()) { e.preventDefault(); e.returnValue = ''; } }; addEventListener('beforeunload', leave); addEventListener('pagehide', store.saveDraft);
    return () => { removeEventListener('keydown', onShortcut); removeEventListener('beforeunload', leave); removeEventListener('pagehide', store.saveDraft); };
  }, []);
  const file = useEditor(s => s.fileId); useEffect(() => { const u = new URL(location.href); file ? u.searchParams.set('level', file) : u.searchParams.delete('level'); if (file || store.get().doc !== store.get().saved) history.replaceState(null, '', u); }, [file]);
  return <div className="shell" style={{ '--left': left + 'px', '--right': right + 'px', '--bottom': dock ? bottom + 'px' : '34px' } as React.CSSProperties}>
    <TopBar/><Toolbar/>
    <aside className="panel panel-left"><SceneTree/><div className="grip grip-x grip-r" onPointerDown={grabLeft('x', 1)}/></aside>
    <main className="center"><Stage/><section className="dock">{dock && <div className="grip grip-y" onPointerDown={grabBottom('y', -1)}/>}<Library open={dock} toggle={() => setDock(!dock)}/></section></main>
    <aside className="panel panel-right"><div className="grip grip-x grip-l" onPointerDown={grabRight('x', -1)}/><Inspector/></aside>
    <StatusBar/><ContextMenu/><Dialogs/><Toasts/>
  </div>;
}

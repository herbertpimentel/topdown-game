import { memo, useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, Plus, Rotate3d, Search } from 'lucide-react';
import { catalog } from '/shared/prefabs.js';
import { labelOf, PROJECT_OBJECTS } from '/js/level-editor/prefabInfo.js';
import { store, useEditor } from '../editor';

type Entry = { n: string; cat: string; label: string };
// os modelos do projeto entram no catálogo antes de a interface abrir (main.tsx)
const represented = new Set(PROJECT_OBJECTS.filter(o => o.id === o.base).map(o => o.base));
const ENTRIES: Entry[] = catalog().filter((e: any) => e.n !== 'light' && !e.n.startsWith('asset:') && !represented.has(e.n)).map((e: any) => ({ ...e, label: labelOf(e.n) })), ORDER = ['Objetos do projeto', 'Luzes', 'Cobertura', 'Rua', 'Decoração', 'Veículos', 'Estrutura', 'Travessia', 'Piso', 'Construções', 'Móveis', 'Itens', 'Explosivos', 'Efeitos', 'Personagens', 'IA', 'Narrativa'], CATS = [...new Set(ENTRIES.map(e => e.cat))].sort((a, b) => (ORDER.indexOf(a) + 99) % 99 - (ORDER.indexOf(b) + 99) % 99);

export function Thumb({ kind }: { kind: string }) {
  const ready = useEditor(s => s.ready), ref = useRef<HTMLDivElement>(null), [url, setUrl] = useState('');
  useEffect(() => {
    if (!ready || !ref.current) return; let gone = false; setUrl('');
    const seen = new IntersectionObserver(([i]) => { if (!i.isIntersecting) return; seen.disconnect(); import('/js/level-editor/scene/thumbnails.js').then(m => m.thumbnail(kind)).then(u => { if (!gone) setUrl(u); }); }, { rootMargin: '120px' });
    seen.observe(ref.current); return () => { gone = true; seen.disconnect(); };
  }, [ready, kind]);
  return <div className="thumb" ref={ref}>{url && <img src={url} alt="" draggable={false}/>}</div>;
}
const Card = memo(function Card({ e, on, peek }: { e: Entry; on: boolean; peek: (kind: string) => void }) {
  return <button type="button" className={'card' + (on ? ' on' : '')} draggable title={`${e.label} (${e.n})`} aria-pressed={on} onPointerEnter={() => peek(e.n)} onFocus={() => peek(e.n)} onClick={ev => { store.setTool(on ? 'select' : { type: 'place', kind: e.n }); if (ev.detail) ev.currentTarget.blur(); }}
    onDragStart={ev => { ev.dataTransfer.setData('application/x-level-prefab', e.n); ev.dataTransfer.effectAllowed = 'copy'; ev.dataTransfer.setDragImage(new Image(), 0, 0); if (store.viewport) store.viewport.dragging = e.n; }} onDragEnd={() => { if (store.viewport) store.viewport.dragging = null; }}><Thumb kind={e.n}/><span>{e.label}</span></button>;
});

// modelo em 3D do objeto apontado ou escolhido, com as medidas reais
function Preview({ e, placing }: { e: Entry; placing: boolean }) {
  const ready = useEditor(s => s.ready), canvas = useRef<HTMLCanvasElement>(null), [view, setView] = useState<any>(null), [info, setInfo] = useState<any>(null), [auto, setAuto] = useState(true);
  useEffect(() => { if (!ready) return; let v: any, gone = false; import('/js/level-editor/scene/thumbnails.js').then(m => { if (gone || !canvas.current) return; v = m.createPreview(canvas.current); setView(v); }); return () => { gone = true; v?.dispose(); setView(null); }; }, [ready]);
  useEffect(() => { if (view) setInfo(view.show(e.n)); }, [view, e.n]); useEffect(() => { view?.auto(auto); }, [view, auto]);
  const n = (v: number) => v.toFixed(v < 10 ? 1 : 0).replace('.', ',');
  return <aside className="asset" aria-label="Preview do objeto"><div className="asset-view"><canvas ref={canvas} aria-label={`Modelo 3D: ${e.label}. Arraste para girar`}/><button type="button" className={'mini' + (auto ? ' set' : '')} aria-pressed={auto} title="Giro automático" onClick={() => setAuto(!auto)}><Rotate3d size={15}/></button></div>
    <div className="asset-info"><strong>{e.label}</strong><small>{e.cat} · {e.n}</small>{info && <small>{n(info.w)} × {n(info.d)} × {n(info.h)} m · {info.tris.toLocaleString('pt-BR')} triângulos</small>}<button type="button" className={'btn small' + (placing ? '' : ' primary')} onClick={() => store.setTool(placing ? 'select' : { type: 'place', kind: e.n })}>{placing ? 'Parar de colocar' : <><Plus size={14}/>Colocar no mapa</>}</button></div></aside>;
}

export function Library({ open, toggle }: { open: boolean; toggle: () => void }) {
  const tool = useEditor(s => s.tool), [cat, setCat] = useState(''), [query, setQuery] = useState(''), q = useDeferredValue(query).trim().toLocaleLowerCase();
  const [peeked, setPeeked] = useState(''), timer = useRef(0), peek = useCallback((kind: string) => { clearTimeout(timer.current); timer.current = window.setTimeout(() => setPeeked(kind), 140); }, []), placing = tool.type === 'place' ? tool.kind : '';
  useEffect(() => { if (placing) setPeeked(placing); }, [placing]); const rest = () => { clearTimeout(timer.current); if (placing) setPeeked(placing); };
  const list = useMemo(() => ENTRIES.filter(e => q ? `${e.label} ${e.n} ${e.cat}`.toLocaleLowerCase().includes(q) : !cat || e.cat === cat).sort((a, b) => CATS.indexOf(a.cat) - CATS.indexOf(b.cat)), [cat, q]);
  const shown = ENTRIES.find(e => e.n === peeked) || list[0];
  return <div className="library" aria-label="Biblioteca de objetos">
    <div className="panel-head"><button type="button" className="head-toggle" aria-expanded={open} onClick={toggle}>{open ? <ChevronDown size={15}/> : <ChevronUp size={15}/>}<h2>Biblioteca</h2></button><small>{list.length}</small>{open && <label className="search"><Search size={14}/><input type="search" placeholder="Buscar objetos" value={query} onChange={e => setQuery(e.target.value)}/></label>}</div>
    {open && <div className="library-body"><nav className="cats" aria-label="Categorias">{['', ...CATS].map(c => <button key={c} type="button" className={!q && cat === c ? 'on' : ''} aria-pressed={!q && cat === c} onClick={() => { setCat(c); setQuery(''); }}>{c || 'Tudo'}</button>)}</nav>
      <div className="cards" onPointerLeave={rest}>{list.map(e => <Card key={e.n} e={e} on={placing === e.n} peek={peek}/>)}{!list.length && <p className="empty">Nenhum objeto para “{query}”.</p>}</div>{shown && <Preview e={shown} placing={placing === shown.n}/>}</div>}
  </div>;
}

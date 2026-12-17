import { memo, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { Blocks, Bot, Box, Boxes, Building2, Car, ChevronDown, ChevronRight, DoorOpen, Eye, EyeOff, Flag, Layers, Lock, LockOpen, MapPin, MoreHorizontal, Plus, Search, Square, Trees, User, Waves, X } from 'lucide-react';
import { entitiesOf } from '/js/level-editor/document.js';
import { PREFABS } from '/shared/prefabs.js';
import { store, useEditor } from '../editor';
import { Menu } from './toolbar';

const BY_CAT: Record<string, any> = { 'Veículos': Car, 'Personagens': User, 'IA': Bot, 'Narrativa': MapPin, 'Decoração': Trees, 'Rua': Trees, 'Estrutura': Square, 'Travessia': Waves, 'Piso': Square, 'Construções': Building2 };
export const iconOf = (e: any) => e.type === 'marker' ? Flag : e.type === 'building' ? Building2 : e.type === 'wall' ? Square : e.type === 'opening' ? DoorOpen : e.repeat ? Boxes : BY_CAT[PREFABS[e.kind]?.cat] || Box;

const Row = memo(function Row({ e, on, editing, pick, edit, dim }: { e: any; on: boolean; editing: boolean; pick: (id: string, ev: React.MouseEvent) => void; edit: (id: string | null) => void; dim: boolean }) {
  const Icon = iconOf(e), ref = useRef<HTMLDivElement>(null), named = ['item', 'object', 'building'].includes(e.type);
  useEffect(() => { if (on) ref.current?.scrollIntoView({ block: 'nearest' }); }, [on]);
  const done = (v: string) => { edit(null); if (v.trim() !== e.name) store.rename(e.id, v); };
  return <div ref={ref} role="treeitem" aria-selected={on} tabIndex={on ? 0 : -1} className={'row' + (on ? ' on' : '') + (dim ? ' dim' : '')} draggable={named && !editing} onDragStart={ev => { if (!on) store.select([e.id]); ev.dataTransfer.setData('application/x-level-entity', e.id); }} onClick={ev => pick(e.id, ev)} onDoubleClick={() => e.type === 'building' ? store.enter(e.id) : store.viewport?.focus([e.id])} onMouseEnter={() => store.hover(e.id)} onMouseLeave={() => store.hover(null)} onKeyDown={ev => { if (ev.key === 'F2' && named) edit(e.id); if (ev.key === 'Enter') store.viewport?.focus([e.id]); }} onContextMenu={ev => { ev.preventDefault(); if (!on) store.select([e.id]); store.setMenu({ x: ev.clientX, y: ev.clientY, id: e.id, point: null }); }}>
    <Icon size={14}/>{editing ? <input autoFocus defaultValue={e.name} onFocus={ev => ev.target.select()} onBlur={ev => done(ev.target.value)} onKeyDown={ev => { if (ev.key === 'Enter') ev.currentTarget.blur(); if (ev.key === 'Escape') { ev.currentTarget.value = e.name; ev.currentTarget.blur(); } ev.stopPropagation(); }}/> : <span className="row-name">{e.name}</span>}
    {e.type === 'building' && <button type="button" className="mini" aria-label={`Editar o interior de ${e.name}`} data-tip="Editar interior" onClick={ev => { ev.stopPropagation(); store.enter(e.id); }}><Blocks size={13}/></button>}
  </div>;
});

// Árvore da cena: camadas com o que há em cada uma. Dentro de uma edificação mostra só o interior dela
export function SceneTree() {
  const doc = useEditor(s => s.doc), scope = useEditor(s => s.scope), selection = useEditor(s => s.selection), [query, setQuery] = useState(''), q = useDeferredValue(query).trim().toLocaleLowerCase(), [shut, setShut] = useState<Set<string>>(new Set()), [editing, setEditing] = useState<string | null>(null), [over, setOver] = useState<string | null>(null), anchor = useRef<string | null>(null);
  const sel = useMemo(() => new Set(selection), [selection]), all = useMemo(() => [...entitiesOf(doc, scope).values()] as any[], [doc, scope]), b = doc.buildings.find((x: any) => x.id === scope);
  const groups = useMemo(() => [...doc.layers].reverse().map((l: any) => ({ layer: l, list: all.filter(e => e.layer === l.id && (!q || `${e.name} ${e.kind} ${PREFABS[e.kind]?.cat || ''}`.toLocaleLowerCase().includes(q))) })).filter(g => (!scope && !q) || g.list.length || g.layer.id === doc.activeLayer && !q), [doc, all, q, scope]);
  const visible = useMemo(() => groups.filter(g => q || !shut.has(g.layer.id)).flatMap(g => g.list), [groups, shut, q]);
  // escolher na cena abre a camada em que o objeto está
  useEffect(() => { const L = new Set(all.filter(e => sel.has(e.id)).map(e => e.layer)); if ([...shut].some(id => L.has(id)) && selection.length === 1) setShut(new Set([...shut].filter(id => !L.has(id)))); }, [selection]);
  const pickRef = useRef<any>(null); pickRef.current = (id: string, ev: React.MouseEvent) => {
    if (ev.shiftKey && anchor.current) { const i = visible.findIndex(e => e.id === anchor.current), j = visible.findIndex(e => e.id === id); if (i >= 0 && j >= 0) { store.select(visible.slice(Math.min(i, j), Math.max(i, j) + 1).map(e => e.id)); return; } }
    anchor.current = id; store.select([id], ev.ctrlKey || ev.metaKey ? 'toggle' : 'set');
  };
  const pick = useMemo(() => (id: string, ev: React.MouseEvent) => pickRef.current(id, ev), []);
  const onKey = (e: React.KeyboardEvent) => { if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp' || (e.target as HTMLElement).closest('input')) return; e.preventDefault(); const i = visible.findIndex(x => x.id === selection[selection.length - 1]), n = visible[Math.max(0, Math.min(visible.length - 1, i + (e.key === 'ArrowDown' ? 1 : -1)))]; if (n) { anchor.current = n.id; store.select([n.id]); } };
  return <section className="tree">
    <div className="panel-head"><h2>{b ? b.name : 'Cena'}</h2><small>{all.length}</small><span className="grow"/><button type="button" className="mini" aria-label="Nova camada" data-tip="Nova camada" onClick={store.addLayer}><Plus size={15}/></button></div>
    <label className="search"><Search size={14}/><input type="search" placeholder="Buscar na cena" value={query} onChange={e => setQuery(e.target.value)}/>{query && <button type="button" className="mini" aria-label="Limpar busca" onClick={() => setQuery('')}><X size={13}/></button>}</label>
    <div className="tree-body" role="tree" aria-label="Cena" aria-multiselectable onKeyDown={onKey}>
      {groups.map(({ layer: l, list }) => { const open = q || !shut.has(l.id), active = l.id === doc.activeLayer; return <div key={l.id} role="group" className={'layer' + (over === l.id ? ' drop' : '')} onDragOver={e => { if (e.dataTransfer.types.includes('application/x-level-entity')) { e.preventDefault(); setOver(l.id); } }} onDragLeave={() => setOver(null)} onDrop={e => { e.preventDefault(); setOver(null); store.setLayer(l.id); }}>
        <div className={'layer-head' + (active ? ' active' : '')} onClick={() => store.activateLayer(l.id)} data-tip={active ? 'Camada ativa: objetos novos entram aqui' : undefined}>
          <button type="button" className="mini" aria-label={open ? 'Recolher' : 'Expandir'} onClick={e => { e.stopPropagation(); const n = new Set(shut); n.has(l.id) ? n.delete(l.id) : n.add(l.id); setShut(n); }}>{open ? <ChevronDown size={14}/> : <ChevronRight size={14}/>}</button><Layers size={14}/>
          {editing === l.id ? <input autoFocus defaultValue={l.name} onFocus={e => e.target.select()} onClick={e => e.stopPropagation()} onBlur={e => { setEditing(null); if (e.target.value.trim() && e.target.value !== l.name) store.patchLayer(l.id, { name: e.target.value.trim() }); }} onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') { e.currentTarget.value = l.name; e.currentTarget.blur(); } e.stopPropagation(); }}/> : <strong onDoubleClick={() => setEditing(l.id)}>{l.name}</strong>}<small>{list.length}</small>
          <span className="layer-tools" onClick={e => e.stopPropagation()}>
            <Menu label="Opções da camada" className="end bare" button={<MoreHorizontal size={14}/>}>{close => <><button className="menu-item" onClick={() => { close(); setEditing(l.id); }}><span>Renomear</span></button><button className="menu-item" disabled={!list.length} onClick={() => { close(); store.select(list.map(e => e.id)); }}><span>Selecionar conteúdo</span></button><button className="menu-item" onClick={() => { close(); store.moveLayer(l.id, 1); }}><span>Subir</span></button><button className="menu-item" onClick={() => { close(); store.moveLayer(l.id, -1); }}><span>Descer</span></button><button className="menu-item danger" disabled={doc.layers.length < 2} onClick={() => { close(); store.removeLayer(l.id); }}><span>Excluir camada (mantém os objetos)</span></button></>}</Menu>
            <button type="button" className={'mini' + (l.locked ? ' set' : '')} aria-label={l.locked ? 'Desbloquear camada' : 'Bloquear camada'} data-tip={l.locked ? 'Desbloquear' : 'Bloquear'} onClick={() => store.patchLayer(l.id, { locked: !l.locked })}>{l.locked ? <Lock size={13}/> : <LockOpen size={13}/>}</button>
            <button type="button" className={'mini' + (l.visible ? '' : ' set')} aria-label={l.visible ? 'Ocultar camada' : 'Mostrar camada'} data-tip={l.visible ? 'Ocultar' : 'Mostrar'} onClick={() => store.patchLayer(l.id, { visible: !l.visible })}>{l.visible ? <Eye size={14}/> : <EyeOff size={14}/>}</button></span></div>
        {open && list.map(e => <Row key={e.id} e={e} on={sel.has(e.id)} editing={editing === e.id} edit={setEditing} pick={pick} dim={!l.visible || l.locked}/>)}
        {open && !list.length && <p className="empty">{scope ? 'Interior vazio. Desenhe paredes (P) ou arraste objetos da biblioteca.' : 'Camada vazia.'}</p>}
      </div>; })}
      {!groups.length && <p className="empty">Nada encontrado para “{query}”.</p>}
    </div></section>;
}

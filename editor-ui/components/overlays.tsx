import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { CircleCheck, CircleX, FileJson, Info, TriangleAlert, X } from 'lucide-react';
import { entitiesOf, problems } from '/js/level-editor/document.js';
import { drawMode, labelOf, turnMode } from '/js/level-editor/prefabInfo.js';
import { key, store, useEditor } from '../editor';
import { SHORTCUTS } from '../shortcuts';

// medidas ao lado do ponteiro enquanto algo é arrastado
export function LiveReadout() { const live = useEditor(s => s.live); return live ? <div className="live" style={{ left: live.x + 18, top: live.y + 20 }}>{live.text}</div> : null; }

// o que a ferramenta atual espera
export function Hint() {
  const tool = useEditor(s => s.tool), scope = useEditor(s => s.scope); let t: [string, string][] = [];
  if (tool.type === 'place') { const draw = drawMode(tool.kind); t = [['Clique', 'colocar ' + labelOf(tool.kind).toLowerCase()], ...(draw ? [['Arraste', draw === 'line' ? 'definir o comprimento' : 'definir o tamanho'] as [string, string]] : []), ...(turnMode(tool.kind) !== 'none' ? [['R', 'girar'] as [string, string]] : []), ...(draw === 'line' && turnMode(tool.kind) === 'free' ? [['Shift', 'qualquer ângulo'] as [string, string]] : []), ['Ctrl', 'sem encaixe'], ['Esc', 'sair']]; }
  else if (tool.type === 'building') t = [['Clique', 'em dois cantos opostos, ou arraste'], ['Ctrl', 'sem encaixe'], ['Esc', 'sair']];
  else if (tool.type === 'wall') t = [['Clique', 'no começo e no fim da parede, ou arraste'], ['Esc', 'sair']];
  else if (tool.type === 'door' || tool.type === 'window') t = [['Clique', `numa parede para abrir ${tool.type === 'door' ? 'a porta' : 'a janela'}`], ['Esc', 'sair']];
  else if (scope) t = [['Esc', 'voltar ao mundo']];
  return t.length ? <div className="hint">{t.map(([k, v]) => <span key={k}><kbd>{key(k)}</kbd>{v}</span>)}</div> : null;
}

export function StatusBar() {
  const doc = useEditor(s => s.doc), scope = useEditor(s => s.scope), n = useEditor(s => s.selection.length), ref = useRef<HTMLSpanElement>(null), ready = useEditor(s => s.ready), [open, setOpen] = useState(false), list = useMemo(() => problems(doc) as any[], [doc]), total = entitiesOf(doc, scope).size, layer = doc.layers.find((l: any) => l.id === doc.activeLayer);
  useEffect(() => { if (store.viewport) store.viewport.onCursor = (p: any) => { if (ref.current) ref.current.textContent = p ? `X ${p.x.toFixed(2)}  Z ${p.z.toFixed(2)}` : ''; }; }, [ready]);
  const go = (p: any) => { setOpen(false); const st = store.get(); if (p.scope && p.scope !== st.scope) store.enter(p.scope); else if (!p.scope && st.scope) store.exit(); store.select([p.id]); store.viewport?.focus([p.id]); };
  return <footer className="status"><span>{total} {total === 1 ? 'objeto' : 'objetos'}{n ? ` · ${n} selecionado${n > 1 ? 's' : ''}` : ''}</span><span>Camada ativa: {layer?.name}</span><span className="grow"/><span className="coords" ref={ref}/>
    <div className="menu-host"><button type="button" className={'problems' + (list.length ? ' some' : '')} aria-expanded={open} onClick={() => setOpen(!open && list.length > 0)}>{list.length ? <TriangleAlert size={13}/> : <CircleCheck size={13}/>}{list.length ? `${list.length} ${list.length > 1 ? 'avisos' : 'aviso'}` : 'Sem problemas'}</button>{open && list.length > 0 && <div className="menu up">{list.slice(0, 40).map((p, i) => <button key={i} type="button" className="menu-item" onClick={() => go(p)}>{p.level === 'error' ? <CircleX size={14} className="bad"/> : <TriangleAlert size={14} className="warn"/>}<span>{p.text}</span></button>)}</div>}</div></footer>;
}

export function ContextMenu() {
  const menu = useEditor(s => s.menu), doc = useEditor(s => s.doc), scope = useEditor(s => s.scope), clip = useEditor(s => s.clipboard), ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => { const el = ref.current; if (!el || !menu) return; const r = el.getBoundingClientRect(); el.style.left = Math.max(4, Math.min(menu.x, innerWidth - r.width - 8)) + 'px'; el.style.top = Math.max(4, Math.min(menu.y, innerHeight - r.height - 8)) + 'px'; el.querySelector('button')?.focus({ preventScroll: true }); }, [menu]);
  useEffect(() => { if (!menu) return; const away = (e: Event) => { if (!ref.current?.contains(e.target as Node)) store.setMenu(null); }; addEventListener('pointerdown', away, true); return () => removeEventListener('pointerdown', away, true); }, [menu]);
  if (!menu) return null; const e = menu.id && entitiesOf(doc, scope).get(menu.id), copyable = e && ['item', 'object', 'building'].includes(e.type), p = menu.point;
  const Item = ({ label, hot, run, off, danger }: any) => <button type="button" role="menuitem" disabled={off} className={'menu-item' + (danger ? ' danger' : '')} onClick={() => { store.setMenu(null); run(); }}><span>{label}</span>{hot && <kbd>{key(hot)}</kbd>}</button>;
  return <div className="menu context" role="menu" ref={ref} onKeyDown={ev => { if (ev.key !== 'ArrowDown' && ev.key !== 'ArrowUp') return; ev.preventDefault(); const L = [...ref.current!.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')], i = L.indexOf(document.activeElement as any); L[(i + (ev.key === 'ArrowDown' ? 1 : -1) + L.length) % L.length]?.focus(); }}>
    {e?.type === 'building' && <><Item label="Editar interior" run={() => store.enter(e.id)}/><hr/></>}
    {e && <><Item label="Enquadrar" hot="F" run={() => store.viewport?.focus(store.get().selection)}/>{e.turn !== 'none' && <Item label="Girar 90°" hot="T" run={() => store.spin(90)}/>}<hr/></>}
    {copyable && <><Item label="Copiar" hot="Ctrl C" run={store.copy}/><Item label="Recortar" hot="Ctrl X" run={store.cut}/><Item label="Duplicar" hot="Ctrl D" run={() => store.duplicate()}/></>}
    {p && <Item label="Colar aqui" hot="Ctrl V" off={!clip} run={() => store.paste(p)}/>}
    {e && copyable && doc.layers.length > 1 && <><hr/><div className="menu-title">Mover para a camada</div>{doc.layers.filter((l: any) => l.id !== e.layer).slice(0, 6).map((l: any) => <Item key={l.id} label={l.name} run={() => store.setLayer(l.id)}/>)}</>}
    {p && !e && <><hr/>{!scope && <><Item label="Colocar o jogador aqui" run={() => store.setMarker('start', p)}/><Item label="Colocar a saída aqui" run={() => store.setMarker('exit', p)}/></>}</>}
    {p && <Item label="Testar a partir daqui" run={() => store.play(p)}/>}
    {e && e.id !== 'start' && <><hr/><Item label="Excluir" hot="Del" danger run={() => store.remove()}/></>}
  </div>;
}

export function Toasts() { const list = useEditor(s => s.toasts); return <div className="toasts" role="status" aria-live="polite">{list.map((t: any) => <div key={t.id} className={'toast ' + t.kind}>{t.kind === 'ok' ? <CircleCheck size={15}/> : t.kind === 'error' ? <CircleX size={15}/> : t.kind === 'warn' ? <TriangleAlert size={15}/> : <Info size={15}/>}<span>{t.text}</span><button type="button" className="mini" aria-label="Fechar" onClick={() => store.dismiss(t.id)}><X size={13}/></button></div>)}</div>; }

function Modal({ title, children, close, className = '' }: { title: string; children: React.ReactNode; close: () => void; className?: string }) {
  const ref = useRef<HTMLDialogElement>(null); useEffect(() => { ref.current?.showModal(); }, []);
  return <dialog ref={ref} className={'modal ' + className} aria-label={title} onCancel={e => { e.preventDefault(); close(); }} onMouseDown={e => { if (e.target === ref.current) close(); }}><div className="modal-in"><header><h2>{title}</h2><button type="button" className="mini" aria-label="Fechar" onClick={close}><X size={16}/></button></header>{children}</div></dialog>;
}
function OpenDialog() {
  const [files, setFiles] = useState<any[] | null>(null), [error, setError] = useState(''), [q, setQ] = useState(''), current = useEditor(s => s.fileId);
  useEffect(() => { store.listFiles().then(setFiles, (e: Error) => setError(e.message)); }, []); const list = files?.filter(f => `${f.name} ${f.id}`.toLowerCase().includes(q.toLowerCase()));
  return <Modal title="Abrir mapa" close={store.closeDialog}><input autoFocus type="search" className="input" placeholder="Buscar" value={q} onChange={e => setQ(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && list?.[0] && !list[0].invalid) store.openFile(list[0].id); }}/><div className="files">{error ? <p className="error">Não foi possível listar: {error}</p> : !list ? <p className="empty">Carregando…</p> : list.length ? list.map(f => <button key={f.id} type="button" disabled={f.invalid} onClick={() => store.openFile(f.id)}><FileJson size={16}/><strong>{f.name}</strong><span>{f.invalid ? 'arquivo com erro' : f.id === current ? 'aberto' : f.id + '.json'}</span></button>) : <p className="empty">Nenhum mapa encontrado.</p>}</div></Modal>;
}
const slug = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 80);
function SaveDialog() {
  const level = useEditor(s => s.doc.level), [name, setName] = useState(level.name || ''), [id, setId] = useState<string | null>(null), file = id ?? slug(name);
  return <Modal title="Salvar mapa" close={store.closeDialog}><form onSubmit={e => { e.preventDefault(); store.saveAs(file, name.trim() || file); }}><label className="field tall"><span>Nome</span><input autoFocus className="input" value={name} onFocus={e => e.target.select()} onChange={e => setName(e.target.value)}/></label><label className="field tall"><span>Arquivo</span><div className="file-name"><input className="input" value={file} onChange={e => setId(e.target.value)} pattern="[a-zA-Z0-9_\-]{1,80}" required title="Letras sem acento, números, hífen ou sublinhado"/><em>.json</em></div></label><footer><button type="button" className="btn" onClick={store.closeDialog}>Cancelar</button><button type="submit" className="btn primary">Salvar</button></footer></form></Modal>;
}
export function Dialogs() {
  const d = useEditor(s => s.dialog); if (!d) return null;
  if (d.type === 'open') return <OpenDialog/>; if (d.type === 'save') return <SaveDialog/>;
  if (d.type === 'help') return <Modal title="Atalhos" close={store.closeDialog} className="wide"><div className="keys">{SHORTCUTS.map(([t, L]) => <section key={t}><h3>{t}</h3>{L.map(([k, v]) => <p key={k}><span>{v}</span><kbd>{key(k)}</kbd></p>)}</section>)}</div></Modal>;
  return <Modal key={d.title} title={d.title} close={() => d.done(false)}><p className="modal-text">{d.text}</p><footer><button type="button" className="btn" onClick={() => d.done(false)}>Cancelar</button><button type="button" autoFocus className={'btn ' + (d.danger ? 'danger solid' : 'primary')} onClick={() => d.done(true)}>{d.action}</button></footer></Modal>;
}

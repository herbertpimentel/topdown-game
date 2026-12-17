import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Blocks, Box, Boxes, Building2, ChevronDown, ChevronRight, CircleHelp, DoorOpen, Expand, Eye, FilePlus2, FolderOpen, Gamepad2, Globe, Grid3x3, Magnet, Map as MapIcon, MousePointer2, Move, PanelTop, Play, Redo2, RotateCw, Save, ArrowDownToLine, Undo2, AppWindow } from 'lucide-react';
import { key, store, useEditor } from '../editor';
import { STEPS } from '../shortcuts';
import { withProject } from '/js/core/project.js';

type IconType = React.ComponentType<{ size?: number }>;
// botão de ícone com nome e atalho no aviso
export function Tool({ icon: Icon, label, hot, on, disabled, onClick, text, accent }: { icon: IconType; label: string; hot?: string; on?: boolean; disabled?: boolean; onClick: () => void; text?: string; accent?: string }) {
  return <button type="button" className={'tool' + (on ? ' on' : '') + (text ? ' wide' : '') + (accent ? ' ' + accent : '')} aria-label={label} aria-pressed={on} aria-keyshortcuts={hot} disabled={disabled} data-tip={label} data-key={hot && key(hot)} onClick={e => { onClick(); if (e.detail) e.currentTarget.blur(); }}><Icon size={17}/>{text && <span>{text}</span>}</button>;
}
const Sep = () => <i className="sep"/>;

export function Menu({ button, children, label, className = '' }: { button: React.ReactNode; children: (close: () => void) => React.ReactNode; label: string; className?: string }) {
  const [open, setOpen] = useState(false), ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return; const away = (e: Event) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); }, esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); setOpen(false); } };
    addEventListener('pointerdown', away, true); addEventListener('keydown', esc, true); return () => { removeEventListener('pointerdown', away, true); removeEventListener('keydown', esc, true); };
  }, [open]);
  return <div className={'menu-host ' + className} ref={ref}><button type="button" className={'tool wide' + (open ? ' on' : '')} aria-haspopup="menu" aria-expanded={open} aria-label={label} data-tip={open ? undefined : label} onClick={() => setOpen(!open)}>{button}<ChevronDown size={13}/></button>{open && <div className="menu" role="menu">{children(() => setOpen(false))}</div>}</div>;
}
export const Check = ({ on, label, hot, onClick }: { on: boolean; label: string; hot?: string; onClick: () => void }) => <button type="button" role="menuitemcheckbox" aria-checked={on} className="menu-item" onClick={onClick}><b className="tick">{on ? '✓' : ''}</b><span>{label}</span>{hot && <kbd>{key(hot)}</kbd>}</button>;

export function TopBar() {
  const doc = useEditor(s => s.doc), saved = useEditor(s => s.saved), file = useEditor(s => s.fileId), scope = useEditor(s => s.scope), busy = useEditor(s => s.busy), dirty = doc !== saved, b = doc.buildings.find((q: any) => q.id === scope);
  useEffect(() => { document.title = `${dirty ? '• ' : ''}${doc.level.name || doc.level.id || 'Mapa'} – Editor de níveis`; }, [dirty, doc.level.name, doc.level.id]);
  return <header className="topbar">
    <a href={withProject('/') + '#levels'} className="tool" aria-label="Voltar ao projeto" data-tip="Voltar ao projeto"><ArrowLeft size={17}/></a>
    <div className="doc-name"><strong>{doc.level.name || doc.level.id}</strong><span>{file ? `${file}.json` : 'ainda não salvo'}{dirty && file ? ' · alterado' : ''}</span></div>
    {/* o que está sendo editado: o mundo ou o interior de uma edificação, com as mesmas ferramentas */}
    <nav className="scope" aria-label="Escopo de edição">
      <button type="button" className={scope ? '' : 'on'} aria-current={!scope} onClick={store.exit}><Globe size={15}/>Mundo</button><ChevronRight size={14}/>
      <Menu label="Editar o interior de uma edificação" className={scope ? 'scope-on' : ''} button={<><Building2 size={15}/><span>{b ? b.name : 'Edificação'}</span></>}>{close => doc.buildings.length ? doc.buildings.map((q: any) => <button key={q.id} type="button" role="menuitem" className={'menu-item' + (q.id === scope ? ' current' : '')} onClick={() => { close(); store.enter(q.id); }}><Building2 size={14}/><span>{q.name}</span><small>{q.w} × {q.d} m</small></button>) : <div className="menu-empty">Nenhuma edificação neste mapa.<button type="button" className="btn" onClick={() => { close(); store.setTool('building'); }}>Desenhar a primeira</button></div>}</Menu>
    </nav>
    <span className="grow"/>
    <button type="button" className="btn" disabled={busy} onClick={store.save} data-tip="Salvar" data-key={key('Ctrl S')}><Save size={15}/>{busy ? 'Salvando…' : 'Salvar'}</button>
    <button type="button" className="btn primary" onClick={() => store.play()} data-tip="Abrir o jogo com este mapa, sem salvar" data-key="F5"><Play size={14} fill="currentColor"/>Testar</button>
  </header>;
}

export function Toolbar() {
  const tool = useEditor(s => s.tool), gizmo = useEditor(s => s.gizmo), snap = useEditor(s => s.snap), view = useEditor(s => s.view), scope = useEditor(s => s.scope), canUndo = useEditor(s => s.canUndo), canRedo = useEditor(s => s.canRedo);
  const pick = tool.type === 'select', G = (id: string, icon: IconType, label: string, hot: string) => <Tool key={id} icon={icon} label={label} hot={hot} on={pick && gizmo === id} onClick={() => store.setGizmo(id)}/>;
  const T = (id: string, icon: IconType, label: string, hot: string) => <Tool key={id} icon={icon} label={label} hot={hot} on={tool.type === id} onClick={() => store.setTool(tool.type === id ? 'select' : id)} text={label}/>;
  return <div className="toolbar" role="toolbar" aria-label="Ferramentas">
    <Tool icon={FilePlus2} label="Novo mapa" onClick={store.newFile}/><Tool icon={FolderOpen} label="Abrir" hot="Ctrl O" onClick={() => store.openDialog('open')}/><Tool icon={Save} label="Salvar" hot="Ctrl S" onClick={store.save}/><Sep/>
    <Tool icon={Undo2} label="Desfazer" hot="Ctrl Z" disabled={!canUndo} onClick={store.undo}/><Tool icon={Redo2} label="Refazer" hot="Ctrl Shift Z" disabled={!canRedo} onClick={store.redo}/><Sep/>
    <div className="group">{G('select', MousePointer2, 'Selecionar', 'Q')}{G('move', Move, 'Mover', 'V')}{G('rotate', RotateCw, 'Girar', 'E')}{G('scale', Expand, 'Tamanho', 'R')}</div><Sep/>
    {scope ? <>{T('wall', PanelTop, 'Parede', 'P')}{T('door', DoorOpen, 'Porta', 'O')}{T('window', AppWindow, 'Janela', 'J')}</> : T('building', Blocks, 'Edificação', 'B')}<Sep/>
    <div className="group snaps"><Tool icon={Magnet} label="Ímã: encosta e alinha pelas bordas dos vizinhos" hot="M" text="Ímã" on={snap.magnet} onClick={() => store.setSnap({ magnet: !snap.magnet })}/>
      <Tool icon={Grid3x3} label="Encaixar na grade" hot="G" text="Grade" on={snap.grid} onClick={() => store.setSnap({ grid: !snap.grid })}/>
      <select aria-label="Passo da grade" data-tip="Passo da grade" data-key="[ ]" value={snap.step} onChange={e => store.setSnap({ step: Number(e.target.value) })}>{STEPS.map(v => <option key={v} value={v}>{String(v).replace('.', ',')} m</option>)}</select>
      <select aria-label="Passo do giro" data-tip="Passo do giro" value={snap.angle} onChange={e => store.setSnap({ angle: Number(e.target.value) })}>{[1, 5, 15, 30, 45, 90].map(v => <option key={v} value={v}>{v}°</option>)}</select>
      <Tool icon={ArrowDownToLine} label="Apoiar em cima do que estiver embaixo" hot="N" text="Apoiar" on={snap.surface} onClick={() => store.setSnap({ surface: !snap.surface })}/></div>
    <span className="grow"/>
    <div className="group" role="group" aria-label="Câmera"><Tool icon={Box} label="Câmera livre" hot="1" on={view.camera === 'persp'} onClick={() => store.setView({ camera: 'persp' })}/><Tool icon={MapIcon} label="Vista de pássaro" hot="2" on={view.camera === 'top'} onClick={() => store.setView({ camera: 'top' })}/><Tool icon={Gamepad2} label="Câmera do jogo" hot="3" on={view.camera === 'game'} onClick={() => store.setView({ camera: 'game' })}/></div>
    <Menu label="O que mostrar" className="end" button={<><Eye size={16}/><span>Exibir</span></>}>{() => <>
      <Check label="Iluminação do jogo" on={view.lighting === 'game'} onClick={() => store.setView({ lighting: view.lighting === 'game' ? 'studio' : 'game' })}/><Check label="Grade no chão" on={view.grid} onClick={() => store.setView({ grid: !view.grid })}/>
      <Check label="Telhados" hot="H" on={view.roofs} onClick={() => store.setView({ roofs: !view.roofs })}/><Check label="Rótulos" on={view.labels} onClick={() => store.setView({ labels: !view.labels })}/><Check label="Mundo em volta do interior" on={view.context} onClick={() => store.setView({ context: !view.context })}/><hr/><label className="menu-range"><span>Sensibilidade da câmera<output>{Math.round((view.speed || 1) * 100)}%</output></span><input type="range" min={.2} max={2} step={.1} value={view.speed || 1} onChange={e => store.setView({ speed: Number(e.target.value) })}/></label></>}</Menu>
    <Tool icon={CircleHelp} label="Atalhos" hot="?" onClick={() => store.openDialog('help')}/>
  </div>;
}
export const KIND_ICON = { building: Building2, item: Box, object: Box, repeat: Boxes };

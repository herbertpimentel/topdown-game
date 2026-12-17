import { useMemo } from 'react';
import { Blocks, Copy, Crosshair, LogOut, RotateCw, Split, Trash2 } from 'lucide-react';
import { entitiesOf, hasExit } from '/js/level-editor/document.js';
import { factsFor, fieldsFor, labelOf, sizeAxes } from '/js/level-editor/prefabInfo.js';
import { PREFABS } from '/shared/prefabs.js';
import { store, useEditor } from '../editor';
import { ColorField, JsonField, NumberField, Section, SelectField, TextField, Toggle } from './fields';
import { Thumb } from './library';
import { iconOf } from './scene-tree';

const SIZE: Record<string, string> = { w: 'L', h: 'A', d: 'P' }, ALIAS: Record<string, string> = { t: 'text' };   // letreiros antigos guardam o texto em "text"
function Transform({ e }: { e: any }) {
  const pos = (a: 'x' | 'y' | 'z') => <NumberField label={a.toUpperCase()} axis={a} value={e[a]} step={.1} onChange={v => v !== undefined && store.setPosition(e.id, a, v)} disabled={['wall', 'opening'].includes(e.type)}/>;
  const axes: string[] = e.type === 'building' ? ['w', 'h', 'd'] : e.type === 'opening' ? ['w'] : ['item', 'object'].includes(e.type) ? sizeAxes(e.kind) : [];
  return <Section title="Transformação"><div className="triple"><b>Posição</b>{pos('x')}{pos('y')}{pos('z')}</div>
    {e.tilt ? <><div className="triple"><b>Giro °</b><NumberField label="X" axis="x" value={e.tilt[0]} step={1} onChange={v => v !== undefined && store.setTilt(e.id, 0, v)}/><NumberField label="Y" axis="y" value={e.heading} step={1} onChange={v => v !== undefined && store.setHeading(e.id, v)}/><NumberField label="Z" axis="z" value={e.tilt[1]} step={1} onChange={v => v !== undefined && store.setTilt(e.id, 1, v)}/></div>
      <div className="triple"><b>+90°</b>{([['X', () => store.tilt('x', 90, [e.id])], ['Y', () => store.rotate(90, [e.id])], ['Z', () => store.tilt('z', 90, [e.id])]] as [string, () => void][]).map(([a, run]) => <button type="button" key={a} className="btn small" data-tip={`Girar 90° em ${a}`} {...(a === 'Y' ? { 'data-key': 'T' } : {})} onClick={run}><RotateCw size={13}/>{a}</button>)}</div></>
    : e.turn !== 'none' && <div className="triple rot"><b>Giro</b><NumberField label="↻" value={e.heading} step={e.turn === 'quarter' ? 90 : 1} unit="°" onChange={v => v !== undefined && store.setHeading(e.id, v)}/><button type="button" className="btn small" data-tip="Girar 90°" data-key="T" onClick={() => store.rotate(90, [e.id])}><RotateCw size={13}/>90°</button></div>}
    {!!axes.length && <div className="triple"><b>Tamanho</b>{(['w', 'h', 'd'] as const).map(k => axes.includes(k) ? <NumberField key={k} label={SIZE[k]} value={e.size[k]} step={.1} min={.05} unit="m" onChange={v => v !== undefined && store.resize(e.id, { [k]: v })}/> : <i key={k}/>)}</div>}</Section>;
}
function Lock({ value, set }: { value: any; set: (v: any) => void }) {
  const mode = !value ? '' : value.flag !== undefined ? 'flag' : 'item', put = (p: any) => { const n = { ...value, ...p }; for (const k in n) if (n[k] === undefined || n[k] === '' && k === 'msg') delete n[k]; set(n); };
  return <><SelectField label="Tranca" value={mode} options={[['', 'Destrancado'], ['item', 'Precisa de um item'], ['flag', 'Precisa de um evento']]} onChange={m => set(!m ? undefined : { ...(value?.msg ? { msg: value.msg } : {}), [m]: value?.[m] || '' })}/>
    {mode && <><TextField label={mode === 'item' ? 'Item' : 'Evento'} value={value[mode]} onChange={v => put({ [mode]: v })} hint={mode === 'item' ? 'id do item de história' : 'nome do evento no capítulo'}/>{mode === 'item' && <Toggle label="Consome o item" on={!!value.take} onChange={v => put({ take: v || undefined })}/>}<TextField label="Aviso" value={value.msg} onChange={v => put({ msg: v })} hint="O que aparece para quem tenta abrir"/></>}</>;
}
function Field({ f, e }: { f: any; e: any }) {
  const o = e.options, value = o[f.key] ?? o[ALIAS[f.key]], set = (v: any) => store.patchOptions({ [f.key]: v === '' ? undefined : v, ...(ALIAS[f.key] && o[ALIAS[f.key]] !== undefined ? { [ALIAS[f.key]]: undefined } : {}) }, [e.id]);
  if (f.type === 'number') { const endless = f.infinite && (value === 'Infinity' || o.m === 'solid'); return <><div className="field"><span>{f.label}</span><NumberField label="" value={endless ? '∞' : value} placeholder={f.def === undefined ? 'padrão' : String(f.def)} step={f.step} min={f.min} onChange={set} disabled={endless}/></div>{f.infinite && <Toggle label="Indestrutível" on={endless} onChange={v => store.patchOptions({ hp: v ? 'Infinity' : undefined, ...(o.m === 'solid' && !v ? { m: undefined } : {}) }, [e.id])}/>}</>; }
  if (f.type === 'color') return <ColorField label={f.label} value={value} onChange={set}/>;
  if (f.type === 'select') return <SelectField label={f.label} value={value ?? f.def} options={f.options} onChange={set}/>;
  if (f.type === 'bool') return <Toggle label={f.label} on={!!value} onChange={v => set(v || undefined)}/>;
  if (f.type === 'tags') return <TextField label={f.label} value={[value].flat().filter(Boolean).join(', ')} hint={f.hint} onChange={v => set(v ? v.split(',').map(t => t.trim()).filter(Boolean) : undefined)}/>;
  if (f.type === 'lock') return <Lock value={value} set={set}/>;
  return <TextField label={f.label} value={value} hint={f.hint} onChange={set}/>;
}
function Repeat({ e }: { e: any }) {
  const r = e.repeat; if (!r) return <Section title="Repetição" start={false}><button type="button" className="btn block" onClick={() => store.setRepeat(e.id, { countX: 3 })}>Repetir em grade</button></Section>;
  const n = r.countX * r.countY * r.countZ;
  return <Section title="Repetição">{(['X', 'Y', 'Z'] as const).map(a => <div className="triple rep" key={a}><b>Eixo {a}</b><NumberField label="×" axis={a.toLowerCase()} value={r['count' + a]} step={1} min={1} max={Math.floor(500 / (n / r['count' + a]))} onChange={v => v && store.setRepeat(e.id, { ['count' + a]: Math.round(v) })}/><NumberField label="↔" value={r['offset' + a]} step={.1} min={.05} unit="m" onChange={v => v && store.setRepeat(e.id, { ['offset' + a]: v })}/></div>)}
    <p className="note">{n} {n > 1 ? 'cópias' : 'cópia'} no total (até 500)</p><div className="pair"><button type="button" className="btn small" onClick={() => store.explodeRepeat(e.id)}><Split size={13}/>Separar</button><button type="button" className="btn small" onClick={() => store.setRepeat(e.id, null)}>Remover</button></div></Section>;
}
function LayerField({ list }: { list: any[] }) {
  const layers = useEditor(s => s.doc.layers), same = list.every(e => e.layer === list[0].layer);
  return <SelectField label="Camada" value={same ? list[0].layer : 'várias'} options={layers.map((l: any) => [l.id, l.name])} onChange={v => store.setLayer(v)}/>;
}
function Head({ title, sub, children }: { title: React.ReactNode; sub: string; children?: React.ReactNode }) { return <div className="insp-head">{children}<div>{title}<small>{sub}</small></div></div>; }
const Actions = ({ list }: { list: any[] }) => <div className="insp-actions"><button type="button" className="btn small" data-tip="Enquadrar" data-key="F" onClick={() => store.viewport?.focus(list.map(e => e.id))}><Crosshair size={14}/></button>{list.some(e => ['item', 'object', 'building'].includes(e.type)) && <button type="button" className="btn small" data-tip="Duplicar" data-key="Ctrl D" onClick={() => store.duplicate()}><Copy size={14}/>Duplicar</button>}<button type="button" className="btn small danger" data-tip="Excluir" data-key="Del" onClick={() => store.remove()}><Trash2 size={14}/>Excluir</button></div>;

function Single({ e }: { e: any }) {
  const known = ['item', 'object'].includes(e.type), groups = useMemo(() => known ? fieldsFor(e.kind) : [], [e.kind, known]), facts = known ? factsFor(e.kind, e.options) : [], Icon = iconOf(e), nameable = known || e.type === 'building', kind = e.type === 'building' ? 'Edificação' : e.type === 'wall' ? 'Parede interna' : e.type === 'opening' ? 'Abertura' : e.type === 'marker' ? 'Marcador' : labelOf(e.kind);
  return <><Head sub={known ? `${e.name === kind ? '' : kind + ' · '}${PREFABS[e.kind]?.cat || ''} · ${e.kind}` : kind} title={nameable ? <input key={e.id + e.name} className="name" aria-label="Nome" defaultValue={e.name} onBlur={x => { if (x.target.value.trim() !== e.name) store.rename(e.id, x.target.value); }} onKeyDown={x => { if (x.key === 'Enter') x.currentTarget.blur(); }}/> : <strong>{e.name}</strong>}>{known && PREFABS[e.kind] ? <Thumb kind={e.kind}/> : <div className="thumb icon"><Icon size={22}/></div>}</Head><Actions list={[e]}/>
    {e.type === 'building' && <div className="insp-cta"><button type="button" className="btn primary block" onClick={() => store.enter(e.id)}><Blocks size={15}/>{e.src.interior ? 'Editar interior' : 'Criar interior'}</button>{!e.src.interior && <p className="note">Agora é um bloco fechado, com fachada sorteada pelo jogo. Com interior, vira um ambiente com paredes, portas e telhado.</p>}</div>}
    <Transform e={e}/>
    {e.type === 'building' && <Section title="Edificação"><NumberField label="Parede" value={e.src.thickness} step={.05} min={.1} max={1} unit="m" onChange={v => v && store.patchBuilding(e.id, { thickness: v })}/><ColorField label="Piso" value={e.src.floor} onChange={v => store.patchBuilding(e.id, { floor: v || '#8fa3a6' })}/>{e.src.interior && <Toggle label="Tem interior" on onChange={() => store.patchBuilding(e.id, { interior: false })}/>}</Section>}
    {groups.map((g: any) => <Section key={g.title} title={g.title} start={g.title !== 'História' || ['npc', 'spot', 'key_item', 'encounter'].includes(e.kind) || !!(e.options.sid || e.options.label || e.options.lock)}>{g.fields.map((f: any) => <Field key={e.id + f.key} f={f} e={e}/>)}</Section>)}
    {facts.length > 0 && <Section title={PREFABS[e.kind].parts ? 'Formado por' : 'Na partida'}><dl className="facts">{facts.map(([k, v]: any) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl></Section>}
    {known && PREFABS[e.kind] && <Repeat e={e}/>}
    {!['wall', 'opening'].includes(e.type) && <Section title="Organização"><LayerField list={[e]}/></Section>}
    {known && <Section title="Avançado (JSON)" start={false}><JsonField key={e.id} value={e.options} onChange={v => store.setOptions(e.id, v)}/></Section>}</>;
}
const WEATHER = [['clear', 'Céu limpo'], ['fog', 'Neblina'], ['wet', 'Pós-chuva'], ['rain', 'Chuva'], ['storm', 'Tempestade']];
function MapSettings() {
  const doc = useEditor(s => s.doc), L = doc.level, [h, w] = L.env || [17.5, 'clear'], B = L.bounds || { x0: -20, x1: 20, z0: -82, z1: 82 }, exit = hasExit(doc), hour = `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.round(h % 1 * 60) % 60).padStart(2, '0')}`;
  const fit = () => { const E = [...entitiesOf(doc, null).values()] as any[]; if (!E.length) return; const r = (e: any) => Math.max(e.size.w || 1, e.size.d || 1) / 2; store.patchLevel({ bounds: { x0: Math.floor(Math.min(...E.map(e => e.x - r(e)))), x1: Math.ceil(Math.max(...E.map(e => e.x + r(e)))), z0: Math.floor(Math.min(...E.map(e => e.z - r(e)))), z1: Math.ceil(Math.max(...E.map(e => e.z + r(e)))) } }); };
  return <><Head title={<strong>{L.name || L.id}</strong>} sub="Configurações do mapa"/><p className="note tip">Nada selecionado. Clique num objeto da cena ou da lista para ver as propriedades dele.</p>
    <Section title="Mapa"><TextField label="Nome" value={L.name} placeholder={L.id} onChange={v => store.patchLevel({ name: v })}/><SelectField label="Chão" value={L.floor} options={[['asphalt', 'Asfalto'], ['tile', 'Piso de galpão']]} onChange={v => store.patchLevel({ floor: v })}/></Section>
    <Section title="Ambiente"><label className="field"><span>Hora</span><div className="range"><input type="range" min={0} max={23.75} step={.25} value={h} onChange={e => { store.patchLevel({ env: [Number(e.target.value), w] }); if (store.get().view.lighting !== 'game') store.setView({ lighting: 'game' }); }}/><output>{hour}</output></div></label><SelectField label="Clima" value={w} options={WEATHER} onChange={v => store.patchLevel({ env: [h, v] })}/><LightToggle/></Section>
    <Section title="Limites"><div className="triple two"><b>Largura</b><NumberField label="X" axis="x" value={B.x0} step={1} onChange={v => v !== undefined && v < B.x1 && store.patchLevel({ bounds: { ...B, x0: v } })}/><NumberField label="até" value={B.x1} step={1} onChange={v => v !== undefined && v > B.x0 && store.patchLevel({ bounds: { ...B, x1: v } })}/></div><div className="triple two"><b>Fundo</b><NumberField label="Z" axis="z" value={B.z0} step={1} onChange={v => v !== undefined && v < B.z1 && store.patchLevel({ bounds: { ...B, z0: v } })}/><NumberField label="até" value={B.z1} step={1} onChange={v => v !== undefined && v > B.z0 && store.patchLevel({ bounds: { ...B, z1: v } })}/></div><button type="button" className="btn small block" onClick={fit}>Ajustar ao conteúdo</button></Section>
    <Section title="Partida"><div className="field"><span>Jogador</span><button type="button" className="btn small" onClick={() => { store.select(['start']); store.viewport?.focus(['start']); }}>Localizar</button></div><Toggle label="Tem saída" on={exit} onChange={v => store.patchLevel({ exit: v ? { ...(store.viewport?.center() || { x: 0, z: 0 }) } : { x: 0, z: -1e6 } })}/><SelectField label="Vida volta sozinha" value={L.autoHeal ?? ''} options={[['', 'Padrão do servidor'], [true, 'Sim'], [false, 'Não']]} onChange={v => store.patchLevel({ autoHeal: v === '' ? undefined : v })}/></Section></>;
}
function LightToggle() { const game = useEditor(s => s.view.lighting === 'game'); return <Toggle label="Ver com a luz do jogo" on={game} onChange={v => store.setView({ lighting: v ? 'game' : 'studio' })}/>; }
function Interior({ id }: { id: string }) {
  const doc = useEditor(s => s.doc), b = doc.buildings.find((q: any) => q.id === id); if (!b) return null;
  return <><Head title={<strong>{b.name}</strong>} sub={`Interior · ${b.w} × ${b.d} m`}/><div className="insp-cta"><button type="button" className="btn block" onClick={store.exit}><LogOut size={15}/>Voltar ao mundo</button></div>
    <Section title="Edificação"><NumberField label="Altura" value={b.height} step={.1} min={2} unit="m" onChange={v => v && store.patchBuilding(id, { height: v })}/><NumberField label="Parede" value={b.thickness} step={.05} min={.1} max={1} unit="m" onChange={v => v && store.patchBuilding(id, { thickness: v })}/><ColorField label="Piso" value={b.floor} onChange={v => store.patchBuilding(id, { floor: v || '#8fa3a6' })}/></Section><p className="note pad">Paredes internas: {b.walls.length} · Portas e janelas: {b.openings.length} · Objetos: {b.objects.length}</p></>;
}
export function Inspector() {
  const doc = useEditor(s => s.doc), scope = useEditor(s => s.scope), selection = useEditor(s => s.selection), E = entitiesOf(doc, scope), list = selection.map((id: string) => E.get(id)).filter(Boolean);
  return <section className="inspector" aria-label="Propriedades">{list.length === 1 ? <Single key={list[0].id} e={list[0]}/> : list.length ? <><Head title={<strong>{list.length} objetos</strong>} sub="Seleção múltipla"/><Actions list={list}/><Section title="Organização"><LayerField list={list}/></Section><p className="note pad">Mova e gire em conjunto na cena. T gira 90° em volta do centro.</p></> : scope ? <Interior id={scope}/> : <MapSettings/>}</section>;
}

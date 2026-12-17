// Um projeto aberto: visão geral, levels, classes, personagens, histórias e assets. A seção fica no endereço (#levels), e com ela o item (#stories/piloto).
import { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, BookOpen, Box, Copy, LayoutDashboard, Map as MapIcon, Pencil, Play, Plus, Shapes, Trash2, TriangleAlert, Users } from 'lucide-react';
import { projectApi, withProject } from '/js/core/project.js';
import { newDocument, toFile } from '/js/level-editor/document.js';
import { Modal, slug } from '../components/modal';
import { SelectField, TextField } from '../components/fields';
import { Characters } from './characters';
import { Classes } from './classes';
import { Objects } from './objects';
import { Stories } from './stories';
import { ago, api, ask, attempt, canLeave, count, docUrl, toast } from './core';

export type Data = { project: any; levels: any[]; stories: any[]; characters: any[]; classes: any[]; classDocs: Record<string, any>; objects: any[]; assets: any[]; engineAssets: number; play: any[] };
export type Props = { data: Data; reload: () => Promise<any>; item: string; go: (section: string, item?: string) => void };
const SECTIONS = [['geral', 'Visão geral', LayoutDashboard], ['levels', 'Levels', MapIcon], ['objects', 'Objetos', Box], ['classes', 'Classes', Shapes], ['characters', 'Personagens', Users], ['stories', 'Histórias', BookOpen], ['assets', 'Assets', Box]] as const;
const playUrl = (id?: string) => withProject('/jogo.html' + (id ? '?level=' + encodeURIComponent(id) : '')), editUrl = (id: string) => withProject('/level-editor.html?level=' + encodeURIComponent(id));

// nome na tela e nome do arquivo, que segue o primeiro até ser mexido
export function NameDialog({ title, action, taken, start = '', close, create }: { title: string; action: string; taken: string[]; start?: string; close: () => void; create: (id: string, name: string) => Promise<any> }) {
  const [name, setName] = useState(start), [id, setId] = useState<string | null>(null), [busy, setBusy] = useState(false), file = id ?? slug(name), used = taken.includes(file);
  return <Modal title={title} close={close}><form onSubmit={async e => { e.preventDefault(); setBusy(true); if (await attempt('Não foi possível criar', () => create(file, name.trim()))) close(); else setBusy(false); }}>
    <label className="field tall"><span>Nome</span><input autoFocus required maxLength={80} className="input" value={name} onFocus={e => e.target.select()} onChange={e => setName(e.target.value)}/></label>
    <label className="field tall"><span>Arquivo</span><div className="file-name"><input className="input" required pattern="[a-zA-Z0-9_\-]{1,80}" title="Letras sem acento, números, hífen ou sublinhado" value={file} onChange={e => setId(e.target.value)}/><em>.json</em></div></label>
    {used && <p className="error">Já existe um item com esse nome de arquivo neste projeto.</p>}
    <footer><button type="button" className="btn" onClick={close}>Cancelar</button><button type="submit" className="btn primary" disabled={busy || used || !name.trim()}>{action}</button></footer></form></Modal>;
}
// level e história dividem os nomes de arquivo (os dois aparecem na lista do que dá para jogar)
export const takenBy = (d: Data, kind: string) => kind === 'characters' ? d.characters.map(c => c.id) : kind === 'classes' ? d.classes.map(c => c.id) : [...d.levels, ...d.stories].map(x => x.id).concat('cidade', 'galpao');
export async function removeDoc(kind: string, id: string, name: string, text: string, reload: () => Promise<any>) {
  if (!await ask({ title: `Excluir "${name}"?`, text: text + ' O arquivo vai para projects/.lixeira.', action: 'Excluir', danger: true })) return false;
  return attempt('Não foi possível excluir', async () => { await api(docUrl(kind, id), 'DELETE'); toast('Excluído'); await reload(); });
}
export const Title = ({ title, sub, children }: { title: string; sub: string; children?: React.ReactNode }) => <div className="page-head"><div><h1>{title}</h1><p>{sub}</p></div>{children}</div>;

function Overview({ data, reload, go }: Props) {
  const P = data.project, save = (p: any) => attempt('Não foi possível salvar', async () => { await api(projectApi(), 'PATCH', p); await reload(); toast('Salvo'); }), bad = data.stories.filter(s => s.problems.length);
  const stats = [['levels', data.levels.length, 'Levels', 'Mapas do jogo'], ['classes', data.classes.length, 'Classes', count(data.classes.filter(c => c.custom).length, 'deste projeto', 'deste projeto')], ['characters', data.characters.length, 'Personagens', count(data.characters.filter(c => c.playable).length, 'jogável', 'jogáveis')], ['stories', data.stories.length, 'Histórias', bad.length ? count(bad.length, 'com aviso', 'com avisos') : 'Roteiros e missões'], ['assets', data.assets.length, 'Assets próprios', `e ${data.engineAssets} do motor`]] as const;
  const remove = async () => { if (!await ask({ title: `Excluir o projeto "${P.name}"?`, text: 'Levels, classes, personagens, histórias e assets dele vão juntos para projects/.lixeira.', action: 'Excluir projeto', danger: true })) return; await attempt('Não foi possível excluir', async () => { await api(projectApi(), 'DELETE'); location.href = '/'; }); };
  return <div className="page-in"><Title title={P.name} sub={`projects/${P.id}`}/>
    <div className="stats">{stats.map(([k, n, t, s]) => <button key={k} type="button" onClick={() => go(k)}><b>{n}</b><strong>{t}</strong><span>{s}</span></button>)}</div>
    <section className="block"><h2>Projeto</h2><TextField label="Nome" value={P.name} onChange={v => v ? save({ name: v }) : toast('O projeto precisa de um nome.', true)}/><TextField label="Descrição" value={P.description} placeholder="Sobre o que é o jogo" onChange={v => save({ description: v })}/>
      {data.play.length > 0 ? <SelectField label="Começa em" value={P.start} options={data.play.map(x => [x.id, x.name + (x.kind === 'story' ? ' (história)' : '')])} onChange={v => save({ start: v })}/> : <p className="note">Crie um level para poder jogar. Depois, escolha aqui por onde o jogo começa.</p>}</section>
    <section className="block"><h2>Excluir</h2><div className="line"><p className="note">Tira o projeto da lista. Os arquivos ficam em projects/.lixeira.</p><button type="button" className="btn danger" onClick={remove}><Trash2 size={14}/>Excluir projeto</button></div></section></div>;
}

function Levels({ data, reload }: Props) {
  const [dialog, setDialog] = useState<any>(null), P = data.project;
  const copy = async (from: string, id: string, name: string) => { const L = await api(docUrl('levels', from)); await api(docUrl('levels', id), 'PUT', { ...L, id, name }); await reload(); };
  return <div className="page-in"><Title title="Levels" sub="Mapas deste jogo, feitos no editor de níveis"><button type="button" className="btn primary" onClick={() => setDialog({})}><Plus size={15}/>Novo level</button></Title>
    {data.levels.length ? <div className="rows">{data.levels.map(l => <div key={l.id} className="item"><a className="item-main" href={editUrl(l.id)}><MapIcon size={18}/><span><strong>{l.name}{P.start === l.id && <em className="tag">início</em>}</strong><small>{l.invalid ? <span className="error">{l.error}</span> : [l.id + '.json', count(l.objects, 'objeto', 'objetos'), l.size && `${Math.round(l.size[0])} × ${Math.round(l.size[1])} m`, l.stories.length && 'história ' + l.stories.join(', '), ago(l.updated)].filter(Boolean).join(' · ')}</small></span></a>
      <div className="item-tools">{!l.invalid && <><a className="btn small" href={playUrl(l.id)} target="_blank" rel="noreferrer"><Play size={12} fill="currentColor"/>Jogar</a><a className="btn small" href={editUrl(l.id)}><Pencil size={13}/>Editar</a><button type="button" className="tool" aria-label="Duplicar" data-tip="Duplicar" onClick={() => setDialog(l)}><Copy size={15}/></button></>}<button type="button" className="tool" aria-label="Excluir" data-tip="Excluir" onClick={() => removeDoc('levels', l.id, l.name, l.stories.length ? `A história ${l.stories.join(', ')} usa este level e deixa de funcionar.` : 'O level sai do jogo.', reload)}><Trash2 size={15}/></button></div></div>)}</div>
      : <div className="blank"><MapIcon size={30}/><strong>Nenhum level ainda</strong><p>Desenhe o primeiro mapa com os objetos do motor e os assets deste projeto.</p><button type="button" className="btn primary" onClick={() => setDialog({})}><Plus size={15}/>Novo level</button></div>}
    {P.builtin.length > 0 && <p className="note">Este projeto também usa fases geradas pelo motor: {data.play.filter(x => x.kind === 'builtin').map(x => x.name).join(', ')}.</p>}
    {dialog && <NameDialog title={dialog.id ? 'Duplicar level' : 'Novo level'} action={dialog.id ? 'Duplicar' : 'Criar e abrir'} start={dialog.id ? dialog.name + ' (cópia)' : ''} taken={takenBy(data, 'levels')} close={() => setDialog(null)} create={async (id, name) => { if (dialog.id) return copy(dialog.id, id, name); await api(docUrl('levels', id), 'PUT', toFile(newDocument(id, name))); location.href = editUrl(id); }}/>}</div>;
}

function Assets({ data }: Props) {
  const lib = (n = '') => withProject('/editor.html') + (n && '#' + n);
  return <div className="page-in"><Title title="Assets" sub={`Modelos só deste jogo. Os ${data.engineAssets} do motor continuam disponíveis`}><a className="btn primary" href={lib()}><Box size={15}/>Abrir editor de modelos</a></Title>
    {data.assets.length ? <div className="rows">{data.assets.map(a => <div key={a.name} className="item"><a className="item-main" href={lib(a.name)}><Box size={18}/><span><strong>{a.name.split('/').pop()!.replaceAll('_', ' ')}<em className="tag">{a.override ? 'troca o do motor' : 'novo'}</em></strong><small>{a.name} · {ago(a.updated)}</small></span></a><div className="item-tools"><a className="btn small" href={lib(a.name)}><Pencil size={13}/>Editar</a></div></div>)}</div>
      : <div className="blank"><Box size={30}/><strong>Só modelos do motor, por enquanto</strong><p>No editor de modelos você importa um FBX novo ou muda um modelo do motor. A mudança vale só para este projeto.</p></div>}
    <p className="note">Objetos novos aparecem na categoria Projeto da biblioteca do editor de níveis. Peças em personagem/ entram nas opções dos personagens.</p></div>;
}

const read = () => { const [s, i = ''] = decodeURIComponent(location.hash.slice(1)).split('/'); return { section: SECTIONS.some(([k]) => k === s) ? s : 'geral', item: i }; };
export function Workspace() {
  const [data, setData] = useState<Data | null>(null), [error, setError] = useState(''), [at, setAt] = useState(read);
  const reload = useCallback(() => api(projectApi()).then(setData, e => setError(e.message)), []);
  useEffect(() => {
    reload(); const back = () => reload(); addEventListener('focus', back);   // o level editado em outra aba aparece ao voltar
    // voltar e avançar do navegador também passam pela pergunta de alterações não salvas
    const pop = async () => { const next = read(); if (await canLeave()) setAt(next); else setAt(a => { history.pushState(null, '', `#${a.section}${a.item ? '/' + a.item : ''}`); return a; }); };
    addEventListener('popstate', pop); return () => { removeEventListener('focus', back); removeEventListener('popstate', pop); };
  }, [reload]);
  const go = useCallback(async (section: string, item = '') => { if (!await canLeave()) return; history.pushState(null, '', `#${section}${item ? '/' + item : ''}`); setAt({ section, item }); }, []);
  useEffect(() => { if (data) document.title = `${data.project.name} – ${SECTIONS.find(([k]) => k === at.section)![1]}`; }, [data, at]);
  if (!data) return <div className="studio"><div className="blank full">{error ? <><TriangleAlert size={30}/><strong>Não foi possível abrir o projeto</strong><p>{error}</p><a className="btn" href="/">Ver projetos</a></> : <p>Carregando…</p>}</div></div>;
  const n: Record<string, number> = { levels: data.levels.length, objects: data.objects.length, classes: data.classes.length, characters: data.characters.length, stories: data.stories.length, assets: data.assets.length }, props = { data, reload, go, item: at.item };
  return <div className="studio"><header className="topbar"><a href="/" className="tool" aria-label="Projetos" data-tip="Projetos"><ArrowLeft size={17}/></a><div className="doc-name"><strong>{data.project.name}</strong><span>projects/{data.project.id}</span></div><span className="grow"/>
    {data.play.length > 0 && <a className="btn primary" href={playUrl(data.project.start)} target="_blank" rel="noreferrer"><Play size={14} fill="currentColor"/>Jogar</a>}</header>
    <div className="work"><nav className="side" aria-label="Seções do projeto">{SECTIONS.map(([k, t, Icon]) => <button key={k} type="button" className={at.section === k ? 'on' : ''} aria-current={at.section === k ? 'page' : undefined} onClick={() => go(k)}><Icon size={16}/><span>{t}</span>{n[k] !== undefined && <small>{n[k]}</small>}</button>)}</nav>
      {at.section === 'objects' ? <Objects {...props}/> : at.section === 'classes' ? <Classes {...props}/> : at.section === 'characters' ? <Characters {...props}/> : at.section === 'stories' ? <Stories {...props}/> : <main className="page" key={at.section}>{at.section === 'levels' ? <Levels {...props}/> : at.section === 'assets' ? <Assets {...props}/> : <Overview {...props}/>}</main>}</div></div>;
}

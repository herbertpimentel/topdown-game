// Histórias do projeto: dados gerais e elenco em formulário; missões, diálogos, enigmas e o resto em JSON, conferidos pelo
// validador do motor a cada gravação. O formato de cada parte está em docs/HISTORIA.md.
import { useState } from 'react';
import { BookOpen, CircleCheck, Copy, Pencil, Play, Plus, Save, Trash2, TriangleAlert, X } from 'lucide-react';
import { withProject } from '/js/core/project.js';
import { SelectField, TextField, Toggle } from '../components/fields';
import { slug } from '../components/modal';
import { api, canLeave, count, docUrl, useDoc } from './core';
import { NameDialog, removeDoc, takenBy, type Props } from './workspace';

// parte, nome, o que é, exemplo
const PARTS: [string, string, string, any][] = [
  ['quests', 'Missões', 'Cada missão tem etapas com o objetivo (t), o marcador no mapa (at) e a condição que a encerra (until).', { ajuda: { n: 'Pedido de ajuda', stages: [{ id: 'falar', t: 'Fale com Ana', at: 'npc:ana', until: 'falou' }], do: [['end']] } }],
  ['talks', 'Diálogos', 'Conversas por personagem do elenco. start escolhe por onde começa; nodes são as falas.', { ana: { start: [{ go: 'ola' }], nodes: { ola: { t: 'Você veio!', opts: [{ t: 'Vamos.', do: [['flag', 'falou']] }] } } } }],
  ['start', 'Início', 'Efeitos que rodam quando a história começa, em ordem. É aqui que a primeira missão é dada.', [['quest', 'ajuda']]],
  ['items', 'Itens', 'Itens de história: nome (n), descrição (d) e modelo (m).', { chave: { n: 'Chave', d: 'Abre a porta dos fundos.', m: 'chave' } }],
  ['docs', 'Textos', 'Bilhetes e documentos que o jogador lê: título (n) e texto (t).', { bilhete: { n: 'Bilhete', t: 'Não confie em ninguém.' } }],
  ['props', 'Objetos', 'O que acontece ao usar um objeto do level, pelo identificador (sid) dele e pela parte usada.', { mesa: { gaveta_1: { do: [['give', 'chave']] } } }],
  ['puzzles', 'Enigmas', 'Código numérico ou sequência de alavancas.', { cofre: { type: 'codigo', n: 'Cofre', code: '1234', hint: '4 números', do: [['flag', 'cofre_aberto']], fail: [['toast', 'Código errado']] } }],
  ['triggers', 'Gatilhos', 'Efeitos que disparam quando alguém entra num lugar (in) do level.', [{ in: 'lugar_1', do: [['checkpoint', 'lugar_1']] }]]
];
const size = (v: any) => Array.isArray(v) ? v.length : Object.keys(v || {}).length;

function JsonPart({ part, value, patch, block }: { part: typeof PARTS[number]; value: any; patch: (p: any) => void; block: (what: string, on: boolean) => void }) {
  const [key, name, about, sample] = part, list = Array.isArray(sample), [text, setText] = useState(() => JSON.stringify(value ?? (list ? [] : {}), null, 2)), [error, setError] = useState('');
  const edit = (t: string) => { setText(t); try { const v = JSON.parse(t); if (!v || typeof v !== 'object' || Array.isArray(v) !== list) throw new Error(`precisa ser ${list ? 'uma lista [ ]' : 'um objeto { }'}`); setError(''); block(name, false); patch({ [key]: v }); } catch (e) { setError((e as Error).message); block(name, true); } };
  return <section className="part"><div className="line"><p className="note">{about}</p>{!size(value) && <button type="button" className="btn small" onClick={() => edit(JSON.stringify(sample, null, 2))}>Inserir exemplo</button>}</div><div className="json"><textarea aria-label={name + ' em JSON'} spellCheck={false} value={text} onChange={e => edit(e.target.value)}/></div>{error && <p className="error" role="alert">JSON inválido: {error}</p>}</section>;
}

function Cast({ doc, data, patch }: { doc: any; data: Props['data']; patch: (p: any) => void }) {
  const npcs = doc.npcs || {}, set = (k: string, v: any) => patch({ npcs: { ...npcs, [k]: v } }), free = data.characters.map(c => [c.id, c.name]);
  const rename = (k: string, to: string) => { to = slug(to); if (!to || to === k || npcs[to]) return; patch({ npcs: Object.fromEntries(Object.entries(npcs).map(([a, v]) => [a === k ? to : a, v])) }); };
  const add = (c: string) => { let k = c, n = 2; while (npcs[k]) k = `${c}_${n++}`; set(k, { character: c }); };
  return <section className="part"><p className="note">O identificador é o que você põe no objeto Personagem do level e usa nos diálogos e missões.</p>
    {Object.entries<any>(npcs).map(([k, N]) => <div key={k} className="cast"><TextField label="Identificador" value={k} onChange={v => rename(k, v)}/><SelectField label="Personagem" value={N.character} options={free} onChange={v => set(k, { ...N, character: v })}/><Toggle label="Caído no chão" on={!!N.down} onChange={v => { const { down, ...rest } = N; set(k, v ? { ...rest, down: true } : rest); }}/><button type="button" className="mini" aria-label={'Tirar ' + k} title="Tirar do elenco" onClick={() => { const { [k]: _, ...rest } = npcs; patch({ npcs: rest }); }}><X size={15}/></button></div>)}
    {free.length ? <label className="field add"><span>Adicionar</span><select value="" onChange={e => add(e.target.value)}><option value="" disabled>Escolha um personagem</option>{free.map(([v, n]) => <option key={v} value={v}>{n} ({v})</option>)}</select></label> : <p className="note">Crie personagens na seção Personagens para montar o elenco.</p>}</section>;
}

function Editor({ id, data, reload, go, copy }: Props & { id: string; copy: (s: any) => void }) {
  const { doc, patch, dirty, busy, save, error, block } = useDoc('stories', id, reload), [tab, setTab] = useState('geral'), info = data.stories.find(s => s.id === id), problems: string[] = info?.problems || [];
  if (error) return <main className="page"><p className="error pad">{error}</p></main>; if (!doc) return <main className="page"/>;
  const part = PARTS.find(p => p[0] === tab);
  return <><main className="story"><div className="story-head"><div className="doc-name"><strong>{doc.name}</strong><span>{id}.json{dirty ? ' · alterado' : ''}</span></div><span className="grow"/>
      {doc.level && <a className="btn" href={withProject('/level-editor.html?level=' + encodeURIComponent(doc.level))} onClick={async e => { e.preventDefault(); const to = e.currentTarget.href; if (await canLeave()) location.href = to; }}><Pencil size={14}/>Editar level</a>}<a className="btn" href={withProject('/jogo.html?level=' + encodeURIComponent(id))} target="_blank" rel="noreferrer"><Play size={13} fill="currentColor"/>Jogar</a><button type="button" className="btn primary" disabled={!dirty || busy} onClick={save}><Save size={14}/>Salvar</button></div>
    <nav className="tabs" aria-label="Partes da história">{[['geral', 'Geral'], ['npcs', 'Elenco'], ...PARTS].map(([k, n]) => <button key={k} type="button" className={tab === k ? 'on' : ''} aria-pressed={tab === k} onClick={() => setTab(k)}>{n}{k !== 'geral' && size(doc[k]) > 0 && <small>{size(doc[k])}</small>}</button>)}</nav>
    <div className="story-body">{tab === 'geral' ? <section className="part narrow"><TextField label="Nome" value={doc.name} onChange={v => v && patch({ name: v })}/><SelectField label="Level" value={doc.level || ''} options={[['', 'Escolha um level'], ...data.levels.filter(l => !l.invalid).map(l => [l.id, l.name])]} onChange={v => patch({ level: v ?? null })}/><SelectField label="Depois vem" value={doc.next || ''} options={[['', 'Nada (recomeça)'], ...data.stories.filter(s => s.id !== id).map(s => [s.id, s.name])]} onChange={v => patch({ next: v ?? null })}/>
        <label className="field top"><span>Texto do final</span><textarea className="input area" rows={3} value={doc.ending || ''} onChange={e => patch({ ending: e.target.value })}/></label>
        <div className="line end"><button type="button" className="btn small" onClick={() => copy(doc)}><Copy size={13}/>Duplicar</button><button type="button" className="btn small danger" onClick={async () => { if (await removeDoc('stories', id, doc.name, 'O roteiro sai do jogo; o level continua.', reload)) go('stories'); }}><Trash2 size={13}/>Excluir</button></div></section>
      : tab === 'npcs' ? <Cast doc={doc} data={data} patch={patch}/> : PARTS.map(p => <div key={p[0]} hidden={p !== part}><JsonPart part={p} value={doc[p[0]]} patch={patch} block={block}/></div>)}</div></main>
    <aside className="panel panel-right"><div className="inspector"><div className="panel-head"><h2>Conferência</h2><small>{problems.length || ''}</small></div>{problems.length ? <ul className="checks">{problems.map((p, i) => <li key={i}><TriangleAlert size={14} className="warn"/><span>{p}</span></li>)}</ul> : <p className="ok-line"><CircleCheck size={15}/>Tudo que o roteiro cita existe.</p>}<p className="note pad">Atualiza ao salvar. O motor confere se cada item, missão, lugar e personagem citado existe na história e no level.</p></div></aside></>;
}

export function Stories(props: Props) {
  const { data, reload, item, go } = props, [dialog, setDialog] = useState<any>(null), list = data.stories, id = list.some(s => s.id === item) ? item : list[0]?.id;
  return <div className="trio"><aside className="panel panel-left list"><div className="panel-head"><h2>Histórias</h2><small>{list.length}</small><span className="grow"/><button type="button" className="tool" aria-label="Nova história" data-tip="Nova história" onClick={() => setDialog({})}><Plus size={16}/></button></div>
      <div className="picks">{list.map(s => <button key={s.id} type="button" className={'pick' + (s.id === id ? ' on' : '')} aria-pressed={s.id === id} onClick={() => s.id !== id && go('stories', s.id)}><BookOpen size={16}/><span><strong>{s.name}</strong><small>{s.level ? 'level ' + s.level : 'sem level'}</small></span>{s.problems.length > 0 && <TriangleAlert size={14} className="warn" aria-label={count(s.problems.length, 'aviso', 'avisos')}/>}</button>)}</div></aside>
    {id ? <Editor key={id} {...props} id={id} copy={setDialog}/> : <main className="page"><div className="blank"><BookOpen size={30}/><strong>Nenhuma história ainda</strong><p>Uma história liga um level a um elenco, com missões, diálogos e enigmas. Um projeto pode ter várias, em sequência ou separadas.</p><button type="button" className="btn primary" onClick={() => setDialog({})}><Plus size={15}/>Nova história</button></div></main>}
    {dialog && <NameDialog title={dialog.id ? 'Duplicar história' : 'Nova história'} action={dialog.id ? 'Duplicar' : 'Criar'} start={dialog.id ? dialog.name + ' (cópia)' : ''} taken={takenBy(data, 'stories')} close={() => setDialog(null)} create={async (nid, name) => { await api(docUrl('stories', nid), 'PUT', dialog.id ? { ...dialog, id: nid, name } : { name, level: data.levels.find(l => !l.invalid && !l.stories.length)?.id || null, next: null, ending: '' }); await reload(); go('stories', nid); }}/>}</div>;
}

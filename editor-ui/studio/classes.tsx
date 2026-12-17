// Classes do projeto: lista à esquerda, habilidades no meio, ficha à direita. As do motor aparecem para consulta e podem ser personalizadas.
import { useState } from 'react';
import { Copy, GitBranchPlus, Pencil, RotateCcw, Save, Shapes, Trash2 } from 'lucide-react';
import { ROLES, sideOf } from '/shared/abilities.js';
import { classOf, parentOf } from '/shared/classes.js';
import { Section, SelectField, TextField } from '../components/fields';
import { api, ask, attempt, docUrl, toast, useDoc } from './core';
import { Abilities } from './abilities';
import { NameDialog, removeDoc, takenBy, type Props } from './workspace';

const Users = ({ data, id, go }: { data: Props['data']; id: string; go: Props['go'] }) => {
  const chars = data.characters.filter(c => c.class === id), kids = data.classes.filter(c => data.classDocs[c.id]?.base === id);
  return <Section title="Quem usa">{chars.length + kids.length ? <div className="uses">{kids.map(c => <button key={c.id} type="button" onClick={() => go('classes', c.id)}>{c.name}<small>classe</small></button>)}{chars.map(c => <button key={c.id} type="button" onClick={() => go('characters', c.id)}>{c.name}<small>personagem</small></button>)}</div> : <p className="note">Nenhum personagem ou classe deste projeto.</p>}
    {sideOf(classOf(id, data.classDocs)?.role) === 'npc' && <p className="note">No mapa, use o objeto "Classe ou personagem" do editor de níveis.</p>}</Section>;
};
type EditorProps = Props & { id: string; derive: (from: any) => void };

function Engine({ id, data, reload, go, derive }: EditorProps) {
  const K = classOf(id), tune = () => attempt('Não foi possível personalizar', async () => { await api(docUrl('classes', id), 'PUT', { name: K.name, desc: K.desc, abilities: {} }); await reload(); toast(`${K.name} agora é deste projeto`); });
  return <><main className="page"><div className="page-in"><div className="page-head"><div><h1>{K.name}</h1><p>{K.desc}</p></div></div><Abilities K={K} inherited={K}/></div></main>
    <aside className="panel panel-right"><div className="inspector"><div className="insp-head"><div><strong>{K.name}</strong><small>classe do motor · {(ROLES as any)[K.role]}</small></div></div>
      <div className="insp-cta"><button type="button" className="btn primary" onClick={() => derive(K)}><GitBranchPlus size={14}/>Criar classe a partir desta</button><button type="button" className="btn" onClick={tune}><Pencil size={13}/>Personalizar neste projeto</button></div>
      <p className="note pad">Criar uma classe deixa esta como está. Personalizar muda ela mesma no projeto inteiro, inclusive em quem já a usa nos levels.</p><Users data={data} id={id} go={go}/></div></aside></>;
}
function Editor({ id, data, reload, go, derive }: EditorProps) {
  const { doc, patch, dirty, busy, save, error } = useDoc('classes', id, reload), engine = data.classes.find(c => c.id === id)!.engine; if (!doc) return <main className="page">{error && <p className="error pad">{error}</p>}</main>;
  const docs = { ...data.classDocs, [id]: { ...doc, id } }, K = classOf(id, docs), up = parentOf({ ...doc, id }, docs), from = engine ? 'classe do motor' : up?.name;
  const bases = data.classes.filter(c => c.id !== id && !classOf(id, { ...docs, [id]: { ...doc, id, base: c.id } }).broken);
  const remove = async () => {
    if (!engine) { if (await removeDoc('classes', id, doc.name, 'A classe sai do projeto.', reload)) go('classes'); return; }
    if (await ask({ title: 'Voltar à classe do motor?', text: `As mudanças de "${doc.name}" neste projeto vão para projects/.lixeira.`, action: 'Voltar ao original', danger: true })) await attempt('Não foi possível voltar', async () => { await api(docUrl('classes', id), 'DELETE'); await reload(); });
  };
  return <><main className="page"><div className="page-in"><div className="page-head"><div><h1>{doc.name}</h1><p>{doc.desc || 'Sem descrição'}</p></div></div>
      {K.broken ? <p className="error">{K.problems[0]} Escolha outra origem na ficha ao lado.</p> : <Abilities K={K} inherited={up} changes={doc.abilities} from={from} onChange={c => patch({ abilities: c })}/>}</div></main>
    <aside className="panel panel-right"><div className="inspector"><div className="insp-head"><div><strong>{doc.name}</strong><small>{id}.json · {(ROLES as any)[K.role]}{dirty ? ' · alterado' : ''}</small></div></div>
      <div className="insp-actions"><button type="button" className="btn small primary" disabled={!dirty || busy} onClick={save}><Save size={13}/>Salvar</button><button type="button" className="btn small" onClick={() => derive(K)}><Copy size={13}/>Derivar</button><button type="button" className="btn small danger" aria-label={engine ? 'Voltar à classe do motor' : 'Excluir'} title={engine ? 'Voltar à classe do motor' : 'Excluir'} onClick={remove}>{engine ? <RotateCcw size={13}/> : <Trash2 size={13}/>}</button></div>
      <Section title="Classe"><TextField label="Nome" value={doc.name} onChange={v => v && patch({ name: v })}/><TextField label="Descrição" value={doc.desc} onChange={v => patch({ desc: v || undefined })}/>
        {engine ? <p className="note">Esta é uma classe do motor personalizada: vale em todo o projeto.</p> : <><SelectField label="Parte de" value={doc.base} options={bases.map(c => [c.id, c.name])} onChange={v => patch({ base: v })}/><p className="note">O que você não mudar aqui continua acompanhando {up?.name || 'a origem'}.</p></>}</Section><Users data={data} id={id} go={go}/></div></aside></>;
}

export function Classes(props: Props) {
  const { data, reload, item, go } = props, [dialog, setDialog] = useState<any>(null), id = data.classes.some(c => c.id === item) ? item : data.classes[0].id, at = data.classes.find(c => c.id === id)!;
  const Row = ({ c }: { c: any }) => <button type="button" className={'pick' + (c.id === id ? ' on' : '')} aria-pressed={c.id === id} onClick={() => c.id !== id && go('classes', c.id)}><span className="face glyph"><Shapes size={16}/></span><span><strong>{c.name}</strong><small>{c.problems.length ? 'com problema' : c.engine ? c.custom ? 'do motor, personalizada' : 'do motor' : c.id}</small></span></button>;
  const group = (title: string, list: any[]) => list.length > 0 && <><h3>{title}</h3>{list.map(c => <Row key={c.id} c={c}/>)}</>;
  return <div className="trio"><aside className="panel panel-left list"><div className="panel-head"><h2>Classes</h2><small>{data.classes.length}</small><span className="grow"/><button type="button" className="tool" aria-label="Nova classe" data-tip="Nova classe" onClick={() => setDialog(at)}><GitBranchPlus size={16}/></button></div>
      <div className="picks">{group('De quem joga', data.classes.filter(c => c.role === 'player'))}{group('De NPC', data.classes.filter(c => c.role !== 'player'))}</div></aside>
    {at.custom ? <Editor key={id + '*'} {...props} id={id} derive={setDialog}/> : <Engine key={id} {...props} id={id} derive={setDialog}/>}
    {dialog && <NameDialog title={`Nova classe a partir de ${dialog.name}`} action="Criar" taken={takenBy(data, 'classes')} close={() => setDialog(null)} create={async (nid, name) => { await api(docUrl('classes', nid), 'PUT', { name, base: dialog.id, abilities: {} }); await reload(); go('classes', nid); }}/>}</div>;
}

// Personagens do projeto: lista à esquerda, boneco no meio, ficha à direita (a mesma divisão do editor de níveis).
import { useEffect, useRef, useState } from 'react';
import { Copy, Play, Plus, Save, Trash2, Users } from 'lucide-react';
import { ColorField, Section, SelectField, TextField, Toggle } from '../components/fields';
import { characterOf, classIdOf, classOf } from '/shared/classes.js';
import { withProject } from '/js/core/project.js';
import { Abilities } from './abilities';
import { api, docUrl, useDoc } from './core';
import { NameDialog, removeDoc, takenBy, type Props } from './workspace';

const stage = () => import('/js/studio/characterStage.js');
const PARTS = [['hair', 'Cabelo'], ['hat', 'Chapéu'], ['eyes', 'Olhos'], ['mouth', 'Boca'], ['scar', 'Cicatriz'], ['top', 'Roupa de cima'], ['pants', 'Calça'], ['extra', 'Acessório']];
const COLORS = [['skin', 'Pele'], ['hairC', 'Cabelo'], ['hatC', 'Chapéu'], ['topC', 'Roupa de cima'], ['pantsC', 'Calça'], ['shoeC', 'Calçado']];
const NAMES: Record<string, string> = { none: 'Nenhum', bun: 'Coque', buzz: 'Raspado', long: 'Comprido', mohawk: 'Moicano', mop: 'Franja', spiky: 'Espetado', bandana: 'Bandana', beanie: 'Gorro', bucket: 'Bucket', cap: 'Boné', helmet: 'Capacete', round: 'Redondos', sleepy: 'Sonolentos', wide: 'Arregalados', flat: 'Séria', open: 'Aberta', smile: 'Sorriso', teeth: 'Dentes', brow: 'Sobrancelha', cheek: 'Bochecha', hoodie: 'Moletom', tank: 'Regata', tee: 'Camiseta', vest: 'Colete', jeans: 'Jeans', cargo: 'Cargo', shorts: 'Bermuda', backpack: 'Mochila', scarf: 'Cachecol' };
const NEW_LOOK = { skin: '#c98d65', hair: 'mop', hairC: '#2b1d16', hat: 'none', eyes: 'round', mouth: 'smile', scar: 'none', top: 'tee', topC: '#3a78c8', pants: 'jeans', pantsC: '#34507a', shoeC: '#2a2a2a', extra: 'none' };

export function Face({ look }: { look: any }) {
  const [url, setUrl] = useState(''), key = JSON.stringify(look);
  useEffect(() => { let gone = false; stage().then(m => m.portrait(look)).then((u: string) => { if (!gone) setUrl(u); }, console.error); return () => { gone = true; }; }, [key]);
  return <span className="face">{url && <img src={url} alt=""/>}</span>;
}

function Editor({ id, data, reload, go, copy }: Props & { id: string; copy: (c: any) => void }) {
  const { doc, patch, dirty, busy, save, error } = useDoc('characters', id, reload), host = useRef<HTMLDivElement>(null), [kit, setKit] = useState<any>(null), [view, setView] = useState<any>(null), [mode, setMode] = useState('idle'), [fault, setFault] = useState(''), [tab, setTab] = useState('look');
  useEffect(() => { let gone = false, v: any; stage().then(async m => { v = await m.openStage(host.current); if (gone) { v.close(); return; } setKit(m); setView(v); }).catch(e => setFault(e.message)); return () => { gone = true; v?.close(); }; }, []);
  const look = doc && (kit ? kit.normSpec(doc.look) : doc.look), key = JSON.stringify(doc?.look);
  useEffect(() => { if (view && doc) view.show(doc.look); }, [view, key]); useEffect(() => { view?.mode(mode); }, [view, mode]);
  const docs = data.classDocs, K = doc && characterOf(doc, docs), up = K && classOf(classIdOf(doc), docs), hero = K?.role === 'player', made = doc ? Object.keys(doc.abilities || {}).length : 0;
  // classe de NPC não se joga; trocar para uma de jogador já deixa disponível
  const setClass = (c: string) => { const player = classOf(c, docs)?.role === 'player'; patch({ class: c, playable: player && (hero ? !!doc.playable : true) }); };
  const setLook = (k: string, v: any) => patch({ look: { ...look, [k]: v } });
  return <><main className="avatar" ref={host}>{!view && <div className="stage-loading" role="status"><strong>{fault ? 'Não foi possível abrir a cena 3D' : 'Carregando personagem'}</strong>{fault}</div>}{tab === 'abil' && K && <div className="abil-over"><div className="page-in"><p className="note">O que você mudar aqui vale só para {doc.name}. O resto vem da classe {up?.name}.</p><Abilities K={K} inherited={up?.broken || !up ? K : up} changes={doc.abilities} from={up?.name} onChange={c => patch({ abilities: Object.keys(c).length ? c : undefined })}/></div></div>}
      <div className="avatar-tabs tabs"><button type="button" className={tab === 'look' ? 'on' : ''} aria-pressed={tab === 'look'} onClick={() => setTab('look')}>Aparência</button><button type="button" className={tab === 'abil' ? 'on' : ''} aria-pressed={tab === 'abil'} onClick={() => setTab('abil')}>Habilidades{made > 0 && <small>{made}</small>}</button></div>
      {kit && tab === 'look' && <div className="avatar-bar">{Object.entries<string>(kit.MODES).map(([k, n]) => <button key={k} type="button" className={'btn small' + (k === mode ? ' on' : '')} aria-pressed={k === mode} onClick={() => setMode(k)}>{n}</button>)}</div>}</main>
    <aside className="panel panel-right"><div className="inspector">{error ? <p className="error pad">{error}</p> : doc && <><div className="insp-head"><Face look={data.characters.find(c => c.id === id)?.look || doc.look}/><div><strong>{doc.name}</strong><small>{id}.json{dirty ? ' · alterado' : ''}</small></div></div>
      <div className="insp-actions"><button type="button" className="btn small primary" disabled={!dirty || busy} onClick={save}><Save size={13}/>Salvar</button><button type="button" className="btn small" onClick={() => copy(doc)}><Copy size={13}/>Duplicar</button>{hero && doc.playable && !dirty && data.play.length > 0 && <a className="btn small" href={withProject('/jogo.html?hero=' + encodeURIComponent(id))} target="_blank" rel="noreferrer" title="Jogar com este personagem" aria-label="Jogar com este personagem"><Play size={13}/></a>}<button type="button" className="btn small danger" aria-label="Excluir" title="Excluir" onClick={async () => { if (await removeDoc('characters', id, doc.name, 'Histórias que usam este personagem ficam sem ele no elenco.', reload)) go('characters'); }}><Trash2 size={13}/></button></div>
      <Section title="Personagem"><TextField label="Nome" value={doc.name} onChange={v => v && patch({ name: v })}/><SelectField label="Classe" value={classIdOf(doc)} options={data.classes.filter(c => !c.problems.length).map(c => [c.id, c.name + (c.role === 'player' ? '' : ' (NPC)')])} onChange={setClass}/>{K.problems[0] && <p className="error">{K.problems[0]}</p>}
        {hero && <Toggle label="Jogável" on={!!doc.playable} onChange={v => patch({ playable: v })}/>}<p className="note">{hero ? doc.playable ? 'Quem entra no jogo pode escolher este personagem.' : 'Não aparece para quem joga. Continua disponível para o elenco das histórias.' : 'NPC: vai para o mapa pelo editor de níveis, e para o elenco das histórias.'}</p><SelectField label="Voz" value={doc.voice} options={[['', 'Sem voz'], ['soldado', 'Grave'], ['policia', 'Firme'], ['rebelde', 'Média'], ['mulher', 'Aguda']]} onChange={v => patch({ voice: v })}/></Section>
      {kit && <><Section title="Aparência">{PARTS.map(([k, n]) => <SelectField key={k} label={n} value={look[k]} options={kit.OPTIONS[k].map((o: string) => [o, o === 'none' && k === 'scar' ? 'Nenhuma' : NAMES[o] || o])} onChange={v => setLook(k, v)}/>)}</Section><Section title="Cores">{COLORS.map(([k, n]) => <ColorField key={k} label={n} value={look[k]} onChange={v => setLook(k, v)}/>)}</Section></>}</>}</div></aside></>;
}

export function Characters(props: Props) {
  const { data, reload, item, go } = props, [dialog, setDialog] = useState<any>(null), list = [...data.characters].sort((a, b) => +!!b.playable - +!!a.playable || a.name.localeCompare(b.name, 'pt-BR', { numeric: true })), id = list.some(c => c.id === item) ? item : list[0]?.id, play = list.filter(c => c.playable).length;
  const Row = ({ c }: { c: any }) => <button type="button" className={'pick' + (c.id === id ? ' on' : '')} aria-pressed={c.id === id} onClick={() => c.id !== id && go('characters', c.id)}><Face look={c.look}/><span><strong>{c.name}</strong><small>{c.className}</small></span></button>;
  return <div className="trio"><aside className="panel panel-left list"><div className="panel-head"><h2>Personagens</h2><small>{list.length}</small><span className="grow"/><button type="button" className="tool" aria-label="Novo personagem" data-tip="Novo personagem" onClick={() => setDialog({})}><Plus size={16}/></button></div>
      <div className="picks">{play > 0 && <h3>Jogáveis</h3>}{list.filter(c => c.playable).map(c => <Row key={c.id} c={c}/>)}{play < list.length && <h3>Elenco</h3>}{list.filter(c => !c.playable).map(c => <Row key={c.id} c={c}/>)}</div>
      {!play && <p className="note pad">Sem personagem jogável, o jogo usa as aparências padrão do motor.</p>}</aside>
    {id ? <Editor key={id} {...props} id={id} copy={setDialog}/> : <main className="page"><div className="blank"><Users size={30}/><strong>Nenhum personagem ainda</strong><p>Crie quem se joga e quem aparece nas histórias. O que cada um sabe fazer vem da classe.</p><button type="button" className="btn primary" onClick={() => setDialog({})}><Plus size={15}/>Novo personagem</button></div></main>}
    {dialog && <NameDialog title={dialog.id ? 'Duplicar personagem' : 'Novo personagem'} action={dialog.id ? 'Duplicar' : 'Criar'} start={dialog.id ? dialog.name + ' (cópia)' : ''} taken={takenBy(data, 'characters')} close={() => setDialog(null)} create={async (nid, name) => { await api(docUrl('characters', nid), 'PUT', dialog.id ? { ...dialog, id: nid, name } : { name, class: play ? 'civilian' : 'player', playable: !play, look: NEW_LOOK }); await reload(); go('characters', nid); }}/>}</div>;
}

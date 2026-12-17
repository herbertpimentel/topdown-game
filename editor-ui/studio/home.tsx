// Tela inicial da IDE: os projetos (cada um é um jogo), criar e abrir.
import { useEffect, useState } from 'react';
import { Blocks, BookOpen, Box, FolderPlus, Gamepad2, Map as MapIcon, Play, Plus, Search, TriangleAlert, Users } from 'lucide-react';
import { Modal } from '../components/modal';
import { ago, api, attempt, count } from './core';

const open = (id: string) => { location.href = '/?project=' + encodeURIComponent(id); };

function NewProject({ close }: { close: () => void }) {
  const [name, setName] = useState(''), [description, setDescription] = useState(''), [busy, setBusy] = useState(false);
  const create = async () => { setBusy(true); await attempt('Não foi possível criar', async () => open((await api('/api/projects', 'POST', { name, description })).id)); setBusy(false); };
  return <Modal title="Novo projeto" close={close}><form onSubmit={e => { e.preventDefault(); create(); }}>
    <label className="field tall"><span>Nome</span><input autoFocus required maxLength={80} className="input" value={name} onChange={e => setName(e.target.value)}/></label>
    <label className="field tall top"><span>Descrição</span><textarea className="input area" rows={3} maxLength={500} placeholder="Opcional" value={description} onChange={e => setDescription(e.target.value)}/></label>
    <p className="note">O projeto começa vazio. Jogador, inimigos, armas, veículos e física já vêm do motor.</p>
    <footer><button type="button" className="btn" onClick={close}>Cancelar</button><button type="submit" className="btn primary" disabled={busy || !name.trim()}>Criar projeto</button></footer></form></Modal>;
}

export function Home() {
  const [list, setList] = useState<any[] | null>(null), [error, setError] = useState(''), [q, setQ] = useState(''), [creating, setCreating] = useState(false);
  useEffect(() => { document.title = 'Projetos'; api('/api/projects').then(setList, e => setError(e.message)); }, []);
  const shown = list?.filter(p => `${p.name} ${p.description}`.toLocaleLowerCase().includes(q.trim().toLocaleLowerCase()));
  return <div className="studio"><header className="topbar"><Gamepad2 size={18} className="brand"/><div className="doc-name"><strong>Projetos</strong><span>Cada projeto é um jogo</span></div><span className="grow"/>
    <a className="btn" href="/editor.html" title="Modelos comuns a todos os projetos"><Blocks size={15}/>Biblioteca do motor</a><button type="button" className="btn primary" onClick={() => setCreating(true)}><Plus size={15}/>Novo projeto</button></header>
    <main className="page"><div className="page-in wide">
      {error ? <p className="error">Não foi possível listar os projetos: {error}</p> : !list ? <p className="note">Carregando…</p> : !list.length ? <div className="blank"><FolderPlus size={30}/><strong>Nenhum projeto ainda</strong><p>Crie o primeiro para começar a montar levels, personagens e histórias.</p><button type="button" className="btn primary" onClick={() => setCreating(true)}><Plus size={15}/>Novo projeto</button></div> : <>
        {list.length > 5 && <label className="search"><Search size={14}/><input type="search" placeholder="Buscar projetos" value={q} onChange={e => setQ(e.target.value)}/></label>}
        <div className="projects">{shown!.map(p => <article key={p.id} className="project"><a href={'/?project=' + p.id} className="project-open"><strong>{p.name}</strong><p>{p.error ? <span className="error"><TriangleAlert size={13}/> {p.error}</span> : p.description || 'Sem descrição'}</p></a>
          {!p.error && <div className="project-foot"><span title={count(p.counts.levels, 'level', 'levels')}><MapIcon size={14}/>{p.counts.levels}</span><span title={count(p.counts.characters, 'personagem', 'personagens')}><Users size={14}/>{p.counts.characters}</span><span title={count(p.counts.stories, 'história', 'histórias')}><BookOpen size={14}/>{p.counts.stories}</span><span title={count(p.counts.assets, 'asset próprio', 'assets próprios')}><Box size={14}/>{p.counts.assets}</span><time>{ago(p.updated)}</time>
            {p.counts.levels > 0 && <a className="btn small" href={'/jogo.html?project=' + p.id} target="_blank" rel="noreferrer"><Play size={12} fill="currentColor"/>Jogar</a>}</div>}</article>)}
          {!shown!.length && <p className="note">Nenhum projeto para “{q}”.</p>}</div></>}
    </div></main>{creating && <NewProject close={() => setCreating(false)}/>}</div>;
}

// Ficha de habilidades: a mesma para uma classe e para um personagem. Mostra tudo o que existe no registro (shared/abilityCatalog.ts),
// inclusive o que ainda não foi programado, e grava só o que difere da camada de cima (inherited).
import { useState } from 'react';
import { ChevronRight, Hourglass, RotateCcw, Search, TriangleAlert } from 'lucide-react';
import { CATEGORIES, ROLES, abilitiesFor, shownParams, sideOf, statusOf } from '/shared/abilities.js';
import { blocked } from '/shared/classes.js';
import { NumberField, SelectField } from '../components/fields';

const FILTERS = [['all', 'Todas'], ['on', 'Ligadas'], ['off', 'Desligadas'], ['changed', 'Alteradas'], ['todo', 'Pendentes']] as const;
const plain = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

// K: ficha já somada; changes: o que esta camada muda; from: nome de onde vem o resto; onChange ausente: só leitura
export function Abilities({ K, inherited, changes = {}, from, onChange }: { K: any; inherited: any; changes?: any; from?: string; onChange?: (c: any) => void }) {
  const [filter, setFilter] = useState<string>('all'), [q, setQ] = useState(''), [open, setOpen] = useState<Record<string, boolean>>({}), list: any[] = abilitiesFor(K.role), todo = (id: string) => statusOf(id, K.role) === 'pendente', on = (id: string) => !!K.abilities[id].on;
  const shows: Record<string, (id: string) => boolean> = { all: () => true, on: id => on(id) && !todo(id), off: id => !on(id) && !todo(id), changed: id => !!changes[id], todo }, find = plain(q.trim());
  const seen = list.filter(A => shows[filter](A.id) && (!find || plain(A.n + ' ' + A.d + ' ' + A.id).includes(find)));
  // igual ao herdado não é alteração: sai do arquivo
  const put = (id: string, key: string, v: any) => { const c = { ...changes[id] }, base = inherited.abilities[id]?.[key]; if (v === undefined || v === base) delete c[key]; else c[key] = v; const all = { ...changes, [id]: c }; if (!Object.keys(c).length) delete all[id]; onChange!(all); };
  const reset = (id: string) => { const all = { ...changes }; delete all[id]; onChange!(all); };
  const row = (A: any) => {
    const st = K.abilities[A.id], wait = todo(A.id), other = wait && A.ready.filter((r: string) => sideOf(r) === sideOf(K.role)), why = st.on && !wait ? blocked(K, A.id) : null, own = !!changes[A.id], params = shownParams(A.id, K.role, st), instead = params.find(([, P]: any[]) => P.off && P.options);
    const more = params.length > 0, shown = more && !!open[A.id], tuned = params.filter(([k]: any[]) => changes[A.id]?.[k] !== undefined).length, name = 'abil-' + A.id;
    const text = <><ChevronRight size={15} className={'chev' + (more ? '' : ' none')}/><span className="abil-text"><span className="abil-name"><strong id={name}>{A.n}</strong>{wait && <em className="tag wait" title={other.length ? `Já funciona para: ${other.map((r: string) => (ROLES as any)[r]).join(', ')}` : 'Ainda não foi programada'}><Hourglass size={11}/>pendente de implementação</em>}{instead && !shown && <em className="tag">{instead[1].options.find(([v]: any[]) => v === st[instead[0]])?.[1]}</em>}{tuned > 0 && !shown && !instead && <em className="tag">{tuned === 1 ? '1 ajuste' : tuned + ' ajustes'}</em>}</span>
      {A.d && <span className="abil-desc">{A.d}</span>}{why && <span className="abil-desc warn"><TriangleAlert size={13}/>Sem efeito: precisa de "{why}" ligada.</span>}{wait && st.on && <span className="abil-desc warn"><Hourglass size={13}/>Fica marcada e passa a valer quando a mecânica existir.</span>}</span></>;
    return <li key={A.id} className={'abil' + (st.on ? ' on' : '') + (wait ? ' todo' : '') + (shown ? ' open' : '')}><div className="abil-row">
      {more ? <button type="button" className="abil-main" aria-expanded={shown} title={shown ? 'Ocultar propriedades' : 'Mostrar propriedades'} onClick={() => setOpen({ ...open, [A.id]: !shown })}>{text}</button> : <div className="abil-main">{text}</div>}
      {own && onChange && <button type="button" className="mini set" title={`Voltar ao que vem de ${from}`} aria-label={`Voltar ${A.n} ao que vem de ${from}`} onClick={() => reset(A.id)}><RotateCcw size={13}/></button>}
      {!A.fixed && <input type="checkbox" role="switch" className="switch" aria-labelledby={name} checked={st.on} disabled={!onChange} onChange={e => put(A.id, 'on', e.target.checked)}/>}</div>
      {shown && <div className="abil-params">{params.map(([k, P]: [string, any]) => <div key={k} className={changes[A.id]?.[k] !== undefined ? 'changed' : ''}> {P.options ? onChange ? <SelectField label={P.n} value={st[k]} options={P.options} onChange={v => put(A.id, k, v)}/> : <div className="field"><span>{P.n}</span><b>{P.options.find(([v]: any[]) => v === st[k])?.[1]}</b></div>
        : <div className="field"><span>{P.n}</span><NumberField label="" value={st[k]} placeholder={String(inherited.abilities[A.id]?.[k] ?? P.v)} step={P.step} min={P.min} max={P.max} unit={P.unit} disabled={!onChange} onChange={v => put(A.id, k, v)}/></div>}{P.hint && <small className="abil-hint">{P.hint}</small>}</div>)}</div>}</li>;
  };
  return <div className="abils"><div className="abil-bar"><div className="tabs">{FILTERS.map(([k, n]) => <button key={k} type="button" className={filter === k ? 'on' : ''} aria-pressed={filter === k} onClick={() => setFilter(k)}>{n}<small>{list.filter(A => shows[k](A.id)).length}</small></button>)}</div>
      <label className="search"><Search size={14}/><input type="search" placeholder="Buscar habilidade" aria-label="Buscar habilidade" value={q} onChange={e => setQ(e.target.value)}/></label></div>
    {Object.entries<string>(CATEGORIES).map(([cat, n]) => { const L = seen.filter(A => A.cat === cat); return L.length > 0 && <section key={cat}><h2>{n}</h2><ul className="abil-list">{L.map(row)}</ul></section>; })}
    {!seen.length && <p className="note">{filter === 'changed' && !find ? `Nada foi alterado: tudo vem de ${from || 'origem'}.` : 'Nenhuma habilidade aqui.'}</p>}</div>;
}

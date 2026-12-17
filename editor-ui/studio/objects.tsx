import { useState } from 'react';
import { Box, Plus, Save, Trash2 } from 'lucide-react';
import { PREFABS } from '/shared/prefabs.js';
import { OBJECT_TRAITS, objectType } from '/shared/props.js';
import { MATERIAL_INFO } from '/shared/materials.js';
import { labelOf } from '/js/level-editor/prefabInfo.js';
import { JsonField, NumberField, Section, SelectField, TextField, Toggle } from '../components/fields';
import { api, docUrl, useDoc } from './core';
import { NameDialog, removeDoc, type Props } from './workspace';

const names: Record<string, string> = { destrutivel: 'Destrutível', indestrutivel: 'Indestrutível', arrastavel: 'Arrastável', carregavel: 'Carregável', explosivo: 'Explosivo', inflamavel: 'Inflamável', escalavel: 'Escalável', nao_escalavel: 'Não escalável', transparente: 'Transparente', atravessavel: 'Tiro atravessa', interagivel: 'Interagível', transitavel: 'Transitável', fantasma: 'Sem colisão', beirada: 'Beirada', sem_cobertura: 'Não serve de cobertura', topo_fino: 'Topo fino', dirigivel: 'Dirigível', tombavel: 'Tombável' };
const descriptions: Record<string, string> = {
  destrutivel: 'Recebe dano e é destruído quando sua vida chega a zero. O material determina quanto dano recebe.',
  arrastavel: 'Pode ser empurrado pelo cenário. Sua densidade e suas dimensões determinam o peso e a dificuldade de empurrar.',
  carregavel: 'Pode ser levantado e carregado se for móvel e estiver dentro dos limites de peso e tamanho do personagem.',
  explosivo: 'Ao ser destruído, provoca uma explosão com raio e dano configuráveis. Precisa poder ser destruído para explodir dessa forma.',
  inflamavel: 'Pode pegar fogo e queimar ao ser atingido por uma explosão ou pelo fogo próximo. Isso é independente de explodir.',
  escalavel: 'Permite que um personagem tente subir sobre o objeto; a altura, o espaço e as habilidades do personagem também importam.',
  transparente: 'Permite que personagens e IA enxerguem através do objeto. Isso não faz tiros atravessarem.',
  atravessavel: 'Permite que tiros atravessem o objeto. Isso não altera a colisão de personagens.',
  interagivel: 'Oferece uma interação com a tecla de uso, conforme a definição de interação do modelo.',
  transitavel: 'O objeto não bloqueia a passagem como obstáculo; pode servir como chão quando seu tipo permite.',
  fantasma: 'Não ocupa espaço como obstáculo nem como chão. Usado, por exemplo, em cabos e escadas.',
  beirada: 'Permite alcançar e subir uma borda suspensa por baixo, quando a travessia e o personagem permitem.',
  sem_cobertura: 'A IA não considera o objeto uma posição de cobertura.',
  topo_fino: 'Trata o topo como fino para colisão, impedindo a passagem automática por cima como um degrau.',
  dirigivel: 'O veículo pode participar da física de direção; também precisa de um modelo e de uma interação de assento compatíveis.',
  tombavel: 'Ao ser destruído, o objeto tomba como poste ou painel, conforme sua configuração.'
};
const bases = Object.entries<any>(PREFABS).filter(([, p]) => (!p.ent || p.ent === 'deco') && p.t !== 'asset').map(([id]) => [id, labelOf(id)]).sort((a, b) => a[1].localeCompare(b[1], 'pt-BR'));
const numeric = [['hp', 'Vida', 1], ['density', 'Densidade (kg/m³)', 1], ['ram', 'Velocidade para derrubar', .1], ['cookOff', 'Dano por fogo próximo', 1], ['ignitesBelow', 'Vida para incendiar', 1], ['burnDamage', 'Dano ao queimar', 1]] as const;

function ObjectEditor({ id, data, reload, go }: Props & { id: string }) {
  const { doc, patch, dirty, busy, save, error } = useDoc('objects', id, reload);
  if (!doc) return <main className="page"><p className="error pad">{error}</p></main>;
  const p = PREFABS[doc.base] || (doc.base?.startsWith('asset:') ? { t: 'asset' } : null), C = doc.components || {}, classes = doc.classes || [], disabled = doc.disabledClasses || [], resolved = p ? objectType(p.t, classes, C, disabled) : {};
  const simple = p && !p.ent && !p.parts;
  const material = disabled.includes('indestrutivel') ? 'wood' : classes.includes('indestrutivel') && !disabled.includes('indestrutivel') ? 'solid' : C.material ?? p?.m ?? resolved.material;
  const active = (key: string, T: any, overrides: any, off: string[]) => {
    const material = off.includes('indestrutivel') ? 'wood' : T.material === 'solid' ? 'solid' : overrides.material ?? p?.m ?? T.material, hp = off.includes('destrutivel') ? Infinity : off.includes('indestrutivel') ? 90 : overrides.hp ?? p?.hp ?? T.hp;
    const flags: any = { destrutivel: material !== 'solid' && Number.isFinite(hp), indestrutivel: material === 'solid' || hp === Infinity, arrastavel: T.density > 0, carregavel: !!T.carry, explosivo: !!T.explosive, inflamavel: !!T.flammable, escalavel: !T.noVault, nao_escalavel: !!T.noVault, transparente: !!T.seeThrough, atravessavel: !!T.shootThrough, interagivel: !!T.interactable || !!p?.use && !off.includes('interagivel'), transitavel: !!T.walkable, fantasma: !!T.ghost, beirada: !!T.ledge, sem_cobertura: T.cover === false, topo_fino: !!T.noStep, dirigivel: !!T.drivable, tombavel: !!T.falls };
    return !off.includes(key) && !!flags[key];
  };
  const toggle = (key: string, on: boolean) => {
    const opposite = key === 'destrutivel' ? 'indestrutivel' : key === 'escalavel' ? 'nao_escalavel' : '', inherited = active(key, objectType(p.t), {}, []), nextClasses = classes.filter((c: string) => c !== key && (!on || c !== opposite)), nextDisabled = disabled.filter((c: string) => c !== key && (!on || c !== opposite));
    if (on && !inherited) nextClasses.push(key); if (!on) nextDisabled.push(key);
    patch({ classes: Object.keys(OBJECT_TRAITS).filter(k => nextClasses.includes(k)), disabledClasses: nextDisabled });
  };
  const options = [...bases, ...data.assets.map(a => ['asset:' + a.name, a.name + ' (asset do projeto)'])];
  const change = (key: string, value: any) => { const c = { ...C }; if (value === undefined) delete c[key]; else c[key] = value; patch({ components: c }); };
  const explosion = (key: string, value: any) => { const e = { ...(C.explosive || {}) }; if (value === undefined) delete e[key]; else e[key] = value; change('explosive', Object.keys(e).length ? e : undefined); };
  return <><main className="page"><div className="page-in"><div className="page-head"><div><h1>{doc.name}</h1><p>Classes e características desta definição.</p></div></div>
    {simple ? <><section className="block"><h2>Classes</h2><p className="note">As classes ativas incluem as herdadas do modelo. Você pode ligá-las ou desligá-las neste objeto.</p>
      {Object.keys(OBJECT_TRAITS).filter(key => !['indestrutivel', 'nao_escalavel'].includes(key)).map(key => <div className="object-class" key={key}><Toggle label={names[key] || key} on={active(key, resolved, C, disabled)} onChange={on => toggle(key, on)}/><p className="note">{descriptions[key]}</p></div>)}
      {resolved.explosive && resolved.cookOff && !resolved.flammable && <p className="note object-example">Neste objeto, o fogo próximo causa dano por aquecimento. Se ele for destruído, explode; ele não precisa pegar fogo para isso.</p>}</section>
    <section className="block"><h2>Características</h2><p className="note">Os valores em cinza vêm do modelo e das classes. Apague um valor próprio para voltar ao padrão.</p>
      <SelectField label="Material (dano)" value={material} options={Object.entries<any>(MATERIAL_INFO).map(([id, info]) => [id, info.name])} onChange={v => change('material', v)}/>
      <p className="note">{MATERIAL_INFO[material]?.description} O material determina a reação a danos; a aparência vem do modelo.</p>
      {numeric.filter(([k]) => resolved[k] !== undefined).map(([k, label, step]) => <div className="field" key={k}><span>{label}</span><NumberField label="" value={C[k]} placeholder={String(resolved[k])} min={0} step={step} onChange={v => change(k, v)}/></div>)}
      {resolved.explosive && <Section title="Explosão">{[['r','Raio (m)',.1],['dmg','Dano',1],['scale','Escala',.1],['delay','Atraso (s)',.01]].map(([k,label,step]) => <div className="field" key={k}><span>{label}</span><NumberField label="" value={C.explosive?.[k]} placeholder={String(resolved.explosive[k])} min={0} step={step} onChange={v => explosion(k, v)}/></div>)}</Section>}
      <Section title="Outras características (JSON)" start={false}><p className="note">Ajustes individuais sobre os valores do modelo e das classes.</p><JsonField key={id} value={C} onChange={v => patch({ components: v })}/></Section>
    </section></> : <p className="note">Este modelo de decoração ou conjunto ainda não aceita classes e características físicas.</p>}</div></main><aside className="panel panel-right"><div className="inspector"><div className="insp-head"><Box size={20}/><div><strong>{doc.name}</strong><small>{id}.json{dirty ? ' · alterado' : ''}</small></div></div><div className="insp-actions"><button type="button" className="btn small primary" disabled={!dirty || busy} onClick={save}><Save size={13}/>Salvar</button><button type="button" className="btn small danger" onClick={async () => { if (await removeDoc('objects', id, doc.name, 'A definição sai do projeto.', reload)) go('objects'); }}><Trash2 size={13}/>Excluir</button></div><Section title="Objeto"><TextField label="Nome" value={doc.name} onChange={v => v && patch({ name: v })}/><SelectField label="Modelo" value={doc.base} options={options} onChange={v => patch({ base: v })}/>{simple && <Toggle label="Modelo invisível no jogo" on={!!doc.invisible} onChange={v => patch({ invisible: v || undefined })}/>}<p className="note">Encontre este objeto em Objetos do projeto na biblioteca do editor de levels.</p></Section></div></aside></>;
}

export function Objects(props: Props) {
  const { data, reload, go, item } = props, [dialog, setDialog] = useState(false), list = data.objects || [], id = list.some(o => o.id === item) ? item : list[0]?.id;
  return <div className="trio"><aside className="panel panel-left list"><div className="panel-head"><h2>Objetos</h2><small>{list.length}</small><span className="grow"/><button type="button" className="tool" aria-label="Novo objeto" onClick={() => setDialog(true)}><Plus size={16}/></button></div><div className="picks">{list.map(o => <button key={o.id} type="button" className={'pick' + (id === o.id ? ' on' : '')} onClick={() => go('objects', o.id)}><span className="face glyph"><Box size={16}/></span><span><strong>{o.name}</strong><small>{labelOf(o.base)}</small></span></button>)}</div></aside>
    {id ? <ObjectEditor key={id} {...props} id={id}/> : <main className="page"><div className="blank"><Box size={30}/><strong>Nenhum objeto ainda</strong><p>Crie uma definição para combinar classes e configurar suas características.</p><button type="button" className="btn primary" onClick={() => setDialog(true)}><Plus size={15}/>Novo objeto</button></div></main>}
    {dialog && <NameDialog title="Novo objeto" action="Criar" taken={list.map(o => o.id)} close={() => setDialog(false)} create={async (nid, name) => { await api(docUrl('objects', nid), 'PUT', { name, base: 'crate_small', classes: [], components: {} }); await reload(); go('objects', nid); }}/>}</div>;
}

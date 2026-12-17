// Classes de personagem: quais habilidades estão ligadas e com que valores. Funções puras, usadas pelo servidor e pela IDE.
//
//   classe do motor  ->  classe do projeto (projects/<id>/classes/*.json)  ->  personagem (characters/*.json)
//
// Cada camada guarda só o que muda em relação à de cima:  abilities: { saltar: { on: false }, correr: { fator: 2 } }
// Uma classe do projeto herda de outra (base) ou, com o mesmo identificador de uma do motor, a troca no projeto inteiro.
import { ABILITIES, ability, abilitiesFor, clean, paramsFor, statusOf } from './abilities.js';
import './abilityCatalog.js';
import { PACKS, npcDef, npcNames } from './npcs.js';

const get = (o, path) => path.split('.').reduce((v, k) => v?.[k], o);
function set(o, path, v) { const K = path.split('.'), last = K.pop(); for (const k of K) o = o[k] = { ...o[k] }; o[last] = v; }

/* ---------- classes do motor ---------- */
const OWN = { player: ['player', 'Jogador', 'Faz tudo o que o motor oferece a quem joga.', 100], ally: ['aliado', 'Aliado', 'Segue o jogador e atira. É o que o civil recrutado vira.', 80], civilian: ['civil', 'Civil', 'Espera ser recrutado ou conversa na história.', 80] };
const NAMES = { police: ['Policial', 'Colete, disciplina e cobertura.'], militia: ['Miliciano', 'Sem colete, aperta mais.'], rebel: ['Rebelde', 'Outra facção: flanqueia e avança.'], infected: ['Infectado', 'Vaga sozinho, persegue e morde.'] };
export const engineClasses = () => [...Object.keys(OWN), ...npcNames()];
export const isEngineClass = id => engineClasses().includes(id);
export const schedulesOf = arch => [...new Set<string>(arch.behaviors.flatMap(b => { if (!PACKS[b]) throw new Error(`pacote desconhecido em ${arch.name}: ${b}`); return PACKS[b]; }))];
// as dos NPCs saem do arquétipo (shared/npcs.js): um defineNpc novo já aparece como classe
function engineClass(id): any {
  if (!isEngineClass(id)) return null; const own = Object.hasOwn(OWN, id) ? OWN[id] : null, arch = own ? null : npcDef(id), role = own ? own[0] : arch.inf ? 'infectado' : 'soldado', agendas = arch && schedulesOf(arch), abilities: any = {};
  for (const A of abilitiesFor(role)) {
    const st: any = abilities[A.id] = { on: !A.off && A.ready.includes(role) && (!arch || (A.npcOn ? A.npcOn(arch) : A.agendas.every(a => agendas.includes(a)))) };
    for (const [k, P] of paramsFor(A.id, role)) { const v = arch && P.path ? get(arch, P.path) : undefined; st[k] = v == null ? P.v : P.scale ? Math.round(v * P.scale) : v; }
  }
  if (own) abilities.corpo.vida = own[3];
  return { id, role, root: id, name: own ? own[1] : NAMES[id]?.[0] || id, desc: own ? own[2] : NAMES[id]?.[1] || '', abilities, problems: [] };
}

/* ---------- herança ---------- */
// aplica os ajustes de uma camada; o que não existe (habilidade removida, valor inválido) é ignorado
export function layer(parent, changes) {
  const abilities = { ...parent.abilities };
  for (const [id, c] of Object.entries<any>(changes || {})) {
    if (!Object.hasOwn(abilities, id) || !c || typeof c !== 'object') continue; const st = { ...abilities[id] }; if (typeof c.on === 'boolean' && !ABILITIES[id].fixed) st.on = c.on;
    for (const [k, P] of paramsFor(id, parent.role)) { const v = clean(P, c[k]); if (v !== undefined) st[k] = v; }
    abilities[id] = st;
  }
  return { ...parent, abilities };
}
// docs: { id: classe do projeto }. Devolve { id, name, desc, role, root (classe do motor de onde vem), abilities, problems } ou null se não existe
export function classOf(id, docs = {}, seen = []) {
  const D = Object.hasOwn(docs, id) ? docs[id] : null; if (!D) return engineClass(id);
  const same = isEngineClass(id), loop = !same && (D.base === id || seen.includes(D.base)), parent = same ? engineClass(id) : loop ? null : classOf(D.base, docs, [...seen, id]), own = { id, name: D.name || id, desc: D.desc || '', custom: true, base: same ? null : D.base };
  if (!parent || parent.broken) return { ...engineClass('player'), ...own, broken: true, problems: [parent ? parent.problems[0] : loop ? 'A herança dá uma volta e chega nela mesma.' : `A classe de origem "${D.base}" não existe.`] };
  return { ...layer(parent, D.abilities), ...own };
}
// a camada de cima de uma classe do projeto: o que a IDE mostra como "herdado"
export const parentOf = (D, docs = {}) => isEngineClass(D.id) ? engineClass(D.id) : D.base === D.id ? null : classOf(D.base, docs, [D.id]);
// classe de um personagem: a escolhida ou, em ficha antiga, conforme ele é jogável ou não
export const classIdOf = C => C.class || (C.playable ? 'player' : 'civilian');
export function characterOf(C, docs = {}) {
  const id = classIdOf(C); let K = classOf(id, docs), problems = []; if (!K || K.broken) { problems = [K ? `Classe ${K.name}: ${K.problems[0]}` : `A classe "${id}" não existe.`]; K = engineClass(C.playable ? 'player' : 'civilian'); }
  return { ...layer(K, C.abilities), class: id, id: C.id, name: C.name, look: C.look, problems };
}
export const classList = (docs = {}) => [...new Set([...engineClasses(), ...Object.keys(docs)])].map(id => classOf(id, docs));

/* ---------- resultado ---------- */
// por que uma habilidade não funciona: 'pendente', 'desligada', o nome da que falta, ou null se funciona
export function blocked(K, id, seen = []) {
  if (statusOf(id, K.role) !== 'pronta') return 'pendente'; const st = K.abilities[id]; if (!st?.on) return 'desligada';
  for (const n of ABILITIES[id].needs) if (!seen.includes(n) && statusOf(n, K.role) === 'pronta' && blocked(K, n, [...seen, id])) return ability(n).n; return null;
}
// só o que está ligado, pronto e com o que precisa: é o que vai em Character.kit
export function kitOf(K) {
  const kit: any = {}; for (const [id, { on, ...params }] of Object.entries<any>(K.abilities)) if (on && !blocked(K, id)) kit[id] = params;
  // de quem não tem a habilidade, o que acontece no lugar dela
  const sem: any = {}; for (const id of Object.keys(K.abilities)) if (!kit[id]) { const P = paramsFor(id, K.role).filter(([, p]) => p.off); if (P.length) sem[id] = Object.fromEntries(P.map(([k]) => [k, K.abilities[id][k]])); }
  if (kit.corpo && Object.keys(sem).length) kit.corpo = { ...kit.corpo, sem }; return kit;
}
const SIGHT = ['range', 'sprint', 'crouch', 'prone', 'back', 'backStill', 'backSprint', 'backCrouch', 'backProne', 'combat'];
// arquétipo da IA já com o kit aplicado; sem mudanças, se comporta igual ao do motor
export function npcOf(K, kit = kitOf(K)) {
  const a = npcDef(K.root), normal = engineClass(K.root).abilities, d: any = { ...a, name: K.id, speed: { ...a.speed }, senses: { ...a.senses }, bias: { ...a.bias } }, owner = {};
  for (const A of Object.values(ABILITIES)) for (const s of A.agendas) owner[s] = A.id;
  for (const [id, params] of Object.entries<any>(kit)) {
    for (const [k, P] of paramsFor(id, K.role)) if (P.path && params[k] !== normal[id][k]) set(d, P.path, P.scale ? params[k] / P.scale : params[k]);
    if (params.preferencia) for (const s of ABILITIES[id].agendas) d.bias[s] = (d.bias[s] || 0) + params.preferencia;
  }
  if (!kit.atirar) d.arsenal = null; else if (!d.arsenal) d.arsenal = kit.atirar.arsenal;
  const eye = kit.perceber?.visao ?? 1; if (eye !== 1) for (const k of SIGHT) if (typeof d.senses[k] === 'number') d.senses[k] *= eye;
  if (d.senses.fov !== a.senses.fov) d.senses.fovAlert = Math.min(Math.PI, Math.max(d.senses.fovAlert, d.senses.fov));
  const run = kit.correr?.ritmo, B = a.body.speed; if (B) d.body = { ...d.body, speed: !kit.correr ? [a.speed.walk, a.speed.walk] : run === 1 ? B : B.map(v => v * run) }; if (a.speed.run) d.speed.run = kit.correr ? a.speed.run * run : a.speed.walk;
  d.doors = kit.abrir ? 'abre' : kit.arrombar ? 'arromba' : kit.forcar ? 'esmurra' : 'nada';
  // agendas: as do arquétipo, na mesma ordem, menos as de habilidade desligada, mais as das que foram ligadas
  d.schedules = [...new Set([...schedulesOf(a).filter(s => !owner[s] || kit[owner[s]]), ...Object.keys(kit).flatMap(id => ABILITIES[id].agendas)])];
  return d;
}
// tudo o que o jogo precisa para criar um corpo, a partir de uma classe ('police', 'minha_classe') ou de um personagem ('@id').
// { id, name, role, kit, look, npc (arquétipo já ajustado, só em soldado e infectado) } ou null se não existe ou está com defeito
export function unitOf(id, docs = {}, cast = {}) {
  if (typeof id !== 'string') return null; const C = id[0] === '@' ? Object.hasOwn(cast, id.slice(1)) && cast[id.slice(1)] : null, K = id[0] === '@' ? C && characterOf(C, docs) : classOf(id, docs); if (!K || K.broken) return null;
  const kit = kitOf(K); return { id, name: K.name, role: K.role, kit, look: C ? C.look : null, npc: ['soldado', 'infectado'].includes(K.role) ? npcOf(K, kit) : null };
}

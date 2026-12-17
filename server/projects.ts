// Projetos: cada jogo é uma pasta em projects/<id>/ com os seus levels, personagens, histórias e assets. O motor (server/, shared/,
// public/js e assets-src) é o mesmo para todos; aqui ele descobre o que o jogo tem e monta o conteúdo de uma partida.
//
//   projects/<id>/project.json        nome, descrição, por onde o jogo começa e quais fases prontas do motor ele usa (builtin)
//   projects/<id>/levels/*.json       mapas do editor de níveis
//   projects/<id>/classes/*.json      classes de personagem: habilidades ligadas e seus parâmetros (docs/HABILIDADES.md)
//   projects/<id>/characters/*.json   personagens: { name, class, playable, voice, look, abilities (o que muda em relação à classe) }
//   projects/<id>/stories/*.json      histórias: um level e o roteiro dele (docs/HISTORIA.md)
//   projects/<id>/assets/<cat>/<nome> modelos do jogo: somam aos do motor ou, com o mesmo nome, trocam (docs/ASSETS.md)
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildLevel, PREFABS } from '../shared/prefabs.js';
import { OBJECT_TRAITS, objectType } from '../shared/props.js';
import { validateAtmosphere } from '../shared/atmosphere.js';
import { genWorld } from '../shared/levels/galpao.js';
import { genProcedural } from '../shared/levels/procedural.js';
import { characterOf, classIdOf, classList, classOf, isEngineClass, kitOf, unitOf } from '../shared/classes.js';
import { scan } from '../tools/models.mjs';
import { validate } from './story/validate.js';

export const PROJECTS = process.env.PROJECTS_DIR ? resolve(process.env.PROJECTS_DIR) : join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'projects');
const TRASH = join(PROJECTS, '.lixeira');
// fases geradas por código, que um projeto liga em "builtin"
export const BUILTIN = { cidade: { name: 'Cidade procedural', make: genProcedural }, galpao: { name: 'Galpão procedural', make: genWorld } };
export const KINDS = ['levels', 'characters', 'stories', 'classes', 'objects'];

const RESERVED = /^(con|prn|aux|nul|com\d|lpt\d|__proto__|constructor|prototype)$/i;
export const validProject = id => typeof id === 'string' && /^[a-z0-9][a-z0-9_-]{0,59}$/.test(id) && !RESERVED.test(id);
const validDoc = (kind, id) => typeof id === 'string' && /^[a-zA-Z0-9_-]{1,80}$/.test(id) && !RESERVED.test(id) && !((kind === 'levels' || kind === 'stories') && Object.hasOwn(BUILTIN, id));
const fail = (status, message) => Object.assign(new Error(message), { status });
const isObject = v => !!v && typeof v === 'object' && !Array.isArray(v);
const slug = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 50).replace(/_$/, '');

/* ---------- arquivos ---------- */
export function projectDir(id) {
  if (!validProject(id)) throw fail(400, 'Identificador de projeto inválido.');
  const dir = join(PROJECTS, id); if (!existsSync(join(dir, 'project.json'))) throw fail(404, 'Projeto não encontrado.'); return dir;
}
export const assetsDir = id => join(projectDir(id), 'assets');
function docFile(project, kind, id) {
  if (!KINDS.includes(kind)) throw fail(404, 'Tipo de conteúdo desconhecido.'); if (!validDoc(kind, id)) throw fail(400, 'Identificador inválido ou reservado.');
  return join(projectDir(project), kind, id + '.json');
}
const readJson = file => { try { return JSON.parse(readFileSync(file, 'utf8').replace(/^﻿/, '')); } catch (e) { throw e.code === 'ENOENT' ? fail(404, 'Arquivo não encontrado.') : fail(400, 'JSON inválido: ' + e.message); } };
// grava num temporário e troca: uma queda no meio não deixa o arquivo pela metade
function writeJson(file, data, overwrite = true) {
  mkdirSync(dirname(file), { recursive: true }); const text = JSON.stringify(data, null, 2) + '\n';
  if (!overwrite) { try { writeFileSync(file, text, { flag: 'wx' }); } catch (e) { throw e.code === 'EEXIST' ? fail(409, 'Já existe um arquivo com esse identificador.') : e; } return; }
  const temp = `${file}.${randomUUID()}.tmp`; try { writeFileSync(temp, text, { flag: 'wx' }); renameSync(temp, file); } finally { try { unlinkSync(temp); } catch (e) { if (e.code !== 'ENOENT') throw e; } }
}
// excluir é mover para projects/.lixeira: dá para recuperar à mão
export function toTrash(path, name) { mkdirSync(TRASH, { recursive: true }); renameSync(path, join(TRASH, `${new Date().toISOString().replace(/[:.]/g, '-')}_${name.replace(/[\\/]/g, '-')}`)); }
const idsIn = (dir, kind) => existsSync(join(dir, kind)) ? readdirSync(join(dir, kind), { withFileTypes: true }).filter(e => e.isFile() && e.name.endsWith('.json') && validDoc(kind, e.name.slice(0, -5))).map(e => e.name.slice(0, -5)).sort() : [];

/* ---------- projetos ---------- */
export const readProject = id => { const P = readJson(join(projectDir(id), 'project.json')); if (!isObject(P)) throw fail(400, 'project.json inválido.'); return { name: id, description: '', start: null, ...P, objectGroups: [...new Set([...(P.objectGroups || []), 'Luzes'])], builtin: (P.builtin || []).filter(b => Object.hasOwn(BUILTIN, b)), id }; };
export const projectIds = () => existsSync(PROJECTS) ? readdirSync(PROJECTS, { withFileTypes: true }).filter(e => e.isDirectory() && validProject(e.name) && existsSync(join(PROJECTS, e.name, 'project.json'))).map(e => e.name).sort() : [];
export function listProjects() {
  return projectIds().map(id => {
    const dir = join(PROJECTS, id); let P; try { P = readProject(id); } catch (e) { return { id, name: id, description: '', error: e.message, counts: {}, updated: 0 }; }
    const files = KINDS.flatMap(k => idsIn(dir, k).map(n => join(dir, k, n + '.json'))), updated = Math.max(...[join(dir, 'project.json'), ...files].map(f => statSync(f).mtimeMs));
    return { id, name: P.name, description: P.description, start: P.start, updated, counts: { ...Object.fromEntries(KINDS.map(k => [k, idsIn(dir, k).length])), assets: scan(join(dir, 'assets')).length } };
  }).sort((a, b) => b.updated - a.updated);
}
const text = (v, max, what) => { if (typeof v !== 'string' || v.length > max) throw fail(400, `${what}: texto inválido ou longo demais.`); return v.trim(); };
export function createProject({ name, description = '' }: any = {}) {
  name = text(name, 80, 'Nome'); if (!name) throw fail(400, 'Dê um nome ao projeto.'); description = text(description, 500, 'Descrição');
  const base = validProject(slug(name)) ? slug(name) : 'projeto'; let id = base; for (let n = 2; existsSync(join(PROJECTS, id)); n++) id = `${base}_${n}`;
  writeJson(join(PROJECTS, id, 'project.json'), { id, name, description, start: null, builtin: [], created: new Date().toISOString() }, false); return readProject(id);
}
export function patchProject(id, patch) {
  const file = join(projectDir(id), 'project.json'), P = readJson(file); if (!isObject(patch)) throw fail(400, 'Dados inválidos.');
  if (patch.name !== undefined) { P.name = text(patch.name, 80, 'Nome'); if (!P.name) throw fail(400, 'Dê um nome ao projeto.'); }
  if (patch.description !== undefined) P.description = text(patch.description, 500, 'Descrição');
  if (patch.start !== undefined) P.start = patch.start === null ? null : text(patch.start, 80, 'Início');
  if (patch.objectGroups !== undefined) {
    if (!Array.isArray(patch.objectGroups) || patch.objectGroups.length > 100) throw fail(400, 'Lista de grupos inválida.');
    const groups = patch.objectGroups.map(g => text(g, 60, 'Grupo')); if (groups.some(g => !g || g === 'Sem grupo') || new Set(groups.map(g => g.toLocaleLowerCase('pt-BR'))).size !== groups.length) throw fail(400, 'Nomes de grupos inválidos ou repetidos.');
    const used = Object.values<any>(projectObjects(id)).map(o => o.group).filter(Boolean); if (used.some(g => !groups.includes(g))) throw fail(409, 'Mova os objetos antes de excluir um grupo.');
    P.objectGroups = groups;
  }
  writeJson(file, P); return readProject(id);
}
export function deleteProject(id) { toTrash(projectDir(id), id); }

/* ---------- levels, personagens, classes e histórias ---------- */
const ENGINE_OBJECTS = Object.fromEntries([['luz', 'Luz', 'point'], ['luz_direcional', 'Luz direcional', 'directional'], ['spot', 'Spot', 'spot']].map(([id, name, type]) => [id, { id, name, base: 'light', group: 'Luzes', engine: true, classes: [], components: {}, light: { type, color: '#ffe6b3', intensity: 1, range: 12, angle: 45 } }]));
export const readDoc = (project, kind, id) => { const file = docFile(project, kind, id); return kind === 'objects' && !existsSync(file) && Object.hasOwn(ENGINE_OBJECTS, id) ? structuredClone(ENGINE_OBJECTS[id]) : readJson(file); };
const revive = (key, value) => key === 'hp' && value === 'Infinity' ? Infinity : value;
// cópia nova a cada partida: o jogo altera o que recebe
export const makeLevel = (definition, seed, objects = {}) => buildLevel(JSON.parse(JSON.stringify(definition), revive), seed, null, objects);
export function validateLevel(definition, objects = {}) {
  if (!isObject(definition) || !Array.isArray(definition.place) || !definition.start || !definition.exit) throw fail(400, 'O level precisa conter place, start e exit.');
  if (!validateAtmosphere(definition.atmosphere)) throw fail(400, 'Configurações de atmosfera inválidas.');
  for (const p of [definition.start, definition.exit]) if (!Number.isFinite(p.x) || !Number.isFinite(p.z)) throw fail(400, 'Início e saída precisam de coordenadas numéricas.');
  for (const p of definition.place) if (!Array.isArray(p) || typeof p[0] !== 'string' || !Number.isFinite(p[1]) || !Number.isFinite(p[2]) || (p[3] !== undefined && !isObject(p[3]))) throw fail(400, 'Um prefab possui formato ou coordenadas inválidas.');
  try { makeLevel(definition, 1, objects); } catch (e) { throw fail(400, e.message); }
}
export const projectObjects = project => ({ ...structuredClone(ENGINE_OBJECTS), ...docs(project, projectDir(project), 'objects') });
function objectUsers(project, id, legacyOnly = false) {
  const dir = projectDir(project), contains = v => !legacyOnly && v === 'object:' + id || !!v && typeof v === 'object' && (v.object === id || Object.values(v).some(contains));
  return idsIn(dir, 'levels').filter(level => { try { return contains(readDoc(project, 'levels', level)); } catch { return false; } });
}
function validateObject(project, D) {
  const asset = typeof D.base === 'string' && /^asset:([a-z0-9_]+(?:\/[a-z0-9_]+){1,3})$/.exec(D.base);
  const p = PREFABS[D.base] || (asset ? { t: 'asset' } : null);
  if (!p || p.ent && p.ent !== 'deco') throw fail(400, 'Escolha um modelo de objeto do motor.');
  if (D.light !== undefined && (p.t !== 'light' || !isObject(D.light) || !['point', 'directional', 'spot'].includes(D.light.type) || typeof D.light.color !== 'string' || !/^#[0-9a-f]{6}$/i.test(D.light.color) || !Number.isFinite(D.light.intensity) || D.light.intensity < 0 || D.light.intensity > 10 || !Number.isFinite(D.light.range) || D.light.range < .1 || D.light.range > 100 || !Number.isFinite(D.light.angle) || D.light.angle < 5 || D.light.angle > 90)) throw fail(400, 'Configuração de luz inválida.');
  if (D.visualModel !== undefined && (typeof D.visualModel !== 'string' || !/^[a-z0-9_]+(?:\/[a-z0-9_]+){1,3}$/.test(D.visualModel) || p.ent || p.parts)) throw fail(400, 'Asset visual inválido para este objeto.');
  if (D.children !== undefined) {
    if (!Array.isArray(D.children) || D.children.length > 100) throw fail(400, 'Hierarquia de objetos inválida.');
    const all = { ...projectObjects(project), [D.id]: D }, walk = (id, path) => {
      if (path.includes(id)) throw fail(400, 'A hierarquia não pode conter ciclos.');
      const obj = all[id]; if (!obj) throw fail(400, `Objeto filho desconhecido: ${id}`);
      if (!Array.isArray(obj.children || [])) throw fail(400, 'Hierarquia de objetos inválida.');
      for (const c of obj.children || []) {
        if (!isObject(c) || (!!c.light === !!c.object) || c.object !== undefined && typeof c.object !== 'string' || ['x', 'y', 'z'].some(k => c[k] !== undefined && (typeof c[k] !== 'number' || !Number.isFinite(c[k]) || Math.abs(c[k]) > 1000)) || c.rot !== undefined && (!Number.isInteger(c.rot) || c.rot < 0 || c.rot > 3)) throw fail(400, 'Posição ou rotação de objeto filho inválida.');
        if (c.light) { const l = c.light; if (!isObject(l) || typeof l.color !== 'string' || !/^#[0-9a-f]{6}$/i.test(l.color) || !Number.isFinite(l.intensity) || l.intensity < 0 || l.intensity > 10 || !Number.isFinite(l.range) || l.range < .1 || l.range > 100) throw fail(400, 'Configuração de luz inválida.'); }
        else { if (c.lightOverride && (!all[c.object]?.light || !isObject(c.lightOverride) || !['point', 'directional', 'spot'].includes(c.lightOverride.type) || typeof c.lightOverride.color !== 'string' || !/^#[0-9a-f]{6}$/i.test(c.lightOverride.color) || !Number.isFinite(c.lightOverride.intensity) || c.lightOverride.intensity < 0 || c.lightOverride.intensity > 10 || !Number.isFinite(c.lightOverride.range) || c.lightOverride.range < .1 || c.lightOverride.range > 100 || !Number.isFinite(c.lightOverride.angle) || c.lightOverride.angle < 5 || c.lightOverride.angle > 90)) throw fail(400, 'Configuração de luz filha inválida.'); walk(c.object, [...path, id]); }
      }
    }; walk(D.id, []);
    // Uma definição usada em um level não pode tornar uma instância existente inválida.
    const affected = new Set([D.id]); let changed = true;
    while (changed) { changed = false; for (const o of Object.values<any>(all)) if (!affected.has(o.id) && o.children?.some(c => affected.has(c.object))) { affected.add(o.id); changed = true; } }
    const levels = new Set([...affected].flatMap(id => objectUsers(project, id)));
    for (const id of levels) try { validateLevel(readDoc(project, 'levels', id), all); } catch (e) { throw fail(400, `Level "${id}": ${e.message}`); }
  }
  if (!Array.isArray(D.classes) || D.classes.some(id => typeof id !== 'string' || !Object.hasOwn(OBJECT_TRAITS, id))) throw fail(400, 'Classes de objeto inválidas.');
  if (D.group !== undefined && (typeof D.group !== 'string' || !(readProject(project).objectGroups || []).includes(D.group))) throw fail(400, 'Grupo de objeto desconhecido.');
  if (D.disabledClasses !== undefined && (!Array.isArray(D.disabledClasses) || D.disabledClasses.some(id => typeof id !== 'string' || !Object.hasOwn(OBJECT_TRAITS, id)))) throw fail(400, 'Classes desligadas inválidas.');
  if (D.invisible !== undefined && typeof D.invisible !== 'boolean') throw fail(400, 'Visibilidade inválida.');
  if (!isObject(D.components)) throw fail(400, 'Características inválidas.');
  if ((p.ent || p.parts) && (D.classes.length || D.disabledClasses?.length || Object.keys(D.components).length || D.invisible)) throw fail(400, 'Este modelo ainda não aceita classes, características ou invisibilidade.');
  try { objectType(p.t, D.classes, D.components, D.disabledClasses || []); } catch (e) { throw fail(400, e.message); }
  const check = v => typeof v === 'boolean' || typeof v === 'string' || typeof v === 'number' && Number.isFinite(v) && v >= 0 || isObject(v) && Object.values(v).every(check);
  if (!Object.values(D.components).every(check)) throw fail(400, 'Valor de característica inválido.');
}
const STORY = { npcs: {}, items: {}, docs: {}, quests: {}, talks: {}, props: {}, puzzles: {}, start: [], triggers: [] };
function validateStory(S) {
  for (const [k, v] of Object.entries(STORY)) if (S[k] !== undefined && (Array.isArray(v) ? !Array.isArray(S[k]) : !isObject(S[k]))) throw fail(400, `"${k}" precisa ser ${Array.isArray(v) ? 'uma lista [ ]' : 'um objeto { }'}.`);
  for (const [k, v] of Object.entries(STORY)) if (!Array.isArray(v)) for (const [id, x] of Object.entries(S[k] || {})) if (!isObject(x)) throw fail(400, `"${k}.${id}" precisa ser um objeto { }.`);
  for (const k of ['level', 'next']) if (S[k] != null && typeof S[k] !== 'string') throw fail(400, `"${k}" precisa ser um identificador.`);
}
// o formato; o que cita habilidade ou parâmetro que não existe mais é ignorado na hora de usar, e não impede de salvar
function validateAbilities(list) {
  if (list === undefined) return; if (!isObject(list)) throw fail(400, 'As habilidades precisam ser um objeto { }.');
  for (const [id, c] of Object.entries<any>(list)) if (!isObject(c) || Object.values(c).some(v => !['boolean', 'number', 'string'].includes(typeof v))) throw fail(400, `Habilidade "${id}" em formato inválido.`);
}
function validateClass(project, D) {
  validateAbilities(D.abilities); if (isEngineClass(D.id)) return;
  if (typeof D.base !== 'string') throw fail(400, 'Escolha a classe de origem.'); const K = classOf(D.id, { ...classes(project, projectDir(project)), [D.id]: D }); if (K.broken) throw fail(400, K.problems[0]);
}
function validateCharacter(project, D) {
  validateAbilities(D.abilities); if (D.class !== undefined && typeof D.class !== 'string') throw fail(400, 'Classe inválida.'); const K = classOf(classIdOf(D), classes(project, projectDir(project))); if (!K) throw fail(400, `A classe "${D.class}" não existe neste projeto.`);
  if (D.playable && K.role !== 'player') throw fail(400, `Só personagem de classe jogável pode ser escolhido para jogar, e "${K.name}" é de NPC.`);
}
export function writeDoc(project, kind, id, data, overwrite = false) {
  const file = docFile(project, kind, id); if (!isObject(data)) throw fail(400, 'Dados inválidos.');
  if (kind === 'levels') validateLevel(data, projectObjects(project));
  else {
    if (typeof data.name !== 'string' || !data.name.trim() || data.name.length > 120) throw fail(400, 'Dê um nome.'); data = { ...data, id };
    if (kind === 'stories') validateStory(data); else if (kind === 'classes') validateClass(project, data); else if (kind === 'objects') { validateObject(project, data); if (existsSync(file) && readDoc(project, kind, id).base !== data.base) { const users = objectUsers(project, id, true); if (users.length) throw fail(409, `O modelo está em uso pelo formato anterior nos levels: ${users.join(', ')}.`); } } else { if (!isObject(data.look)) throw fail(400, 'O personagem precisa de uma aparência (look).'); validateCharacter(project, data); }
  }
  // história e level dividem os nomes na lista do que dá para jogar; só podem ser iguais quando um é o mapa do outro
  const dir = projectDir(project);
  if (kind === 'levels' && existsSync(join(dir, 'stories', id + '.json')) && readDoc(project, 'stories', id).level !== id) throw fail(400, `"${id}" já é o identificador de uma história.`);
  if (kind === 'stories' && data.level !== id && existsSync(join(dir, 'levels', id + '.json'))) throw fail(400, `"${id}" já é o identificador de um level.`);
  writeJson(file, data, overwrite);
}
export function deleteDoc(project, kind, id) { const file = docFile(project, kind, id); if (!existsSync(file)) throw fail(404, 'Arquivo não encontrado.');
  if (kind === 'objects') { const users = objectUsers(project, id); if (users.length) throw fail(409, `Objeto em uso nos levels: ${users.join(', ')}.`); }
  if (kind === 'objects') { const users = Object.values<any>(projectObjects(project)).filter(o => o.id !== id && o.children?.some(c => c.object === id)).map(o => o.name || o.id); if (users.length) throw fail(409, `Objeto em uso na hierarquia de: ${users.join(', ')}.`); }
  if (kind === 'classes' && !isEngineClass(id)) { const dir = projectDir(project), users = [...Object.values(classes(project, dir)).filter(K => K.base === id), ...Object.values(characters(project, dir)).filter(C => C.class === id)].map(u => u.name || u.id); if (users.length) throw fail(409, `Em uso por ${users.slice(0, 4).join(', ')}${users.length > 4 ? ` e mais ${users.length - 4}` : ''}. Troque a classe deles antes.`); }   // a do motor não some: volta ao original
  toTrash(file, `${project}_${kind}_${id}.json`); }

/* ---------- conteúdo de uma partida ---------- */
const docs = (project, dir, kind): Record<string, any> => Object.fromEntries(idsIn(dir, kind).flatMap(id => { try { const C = readDoc(project, kind, id); return isObject(C) ? [[id, { ...C, id }]] : []; } catch { return []; } }));
const characters = (project, dir) => docs(project, dir, 'characters'), classes = (project, dir) => docs(project, dir, 'classes');
// habilidades de quem está na história: as da classe, se for de civil; senão as de um civil (lá ninguém briga), com os ajustes do personagem
const storyKit = (C, K) => { const U = C ? characterOf(C, K) : null; return kitOf(U && U.role === 'civil' ? U : classOf('civilian', K)); };
// roteiro pronto para o motor: campos que faltam ficam vazios e o elenco recebe nome, voz e aparência do personagem do projeto
function chapterOf(project, S, cast, K, objects) {
  const npcs = Object.fromEntries(Object.entries<any>(S.npcs || {}).map(([k, N]) => { const C = cast[N?.character]; return [k, { ...(C ? { n: C.name, voice: C.voice, look: C.look } : { n: k }), ...N, kit: storyKit(C, K) }]; }));
  return { ending: '', ...structuredClone(STORY), ...S, n: S.name || S.id, npcs, levelId: S.level, level: seed => makeLevel(readDoc(project, 'levels', S.level), seed, objects) };
}
// { levels: nome -> seed -> fase, actions: fases de ação na ordem da tecla K, chapters, heroes: fichas dos jogáveis, start }
export function loadContent(project) {
  const dir = projectDir(project), P = readProject(project), cast = characters(project, dir), K = classes(project, dir), objects = projectObjects(project), levels: any = {}, actions = [], chapters: any = {};
  for (const id of idsIn(dir, 'stories')) {
    let S; try { S = { ...readDoc(project, 'stories', id), id }; validateStory(S); } catch (e) { console.error(`${project}: história ${id}: ${e.message}`); continue; }
    const C = chapters[id] = chapterOf(project, S, cast, K, objects); levels[id] = seed => ({ ...C.level(seed), mode: 'historia', chapter: id });
  }
  for (const [id, make] of [...P.builtin.map(b => [b, BUILTIN[b].make]), ...idsIn(dir, 'levels').map(id => [id, seed => makeLevel(readDoc(project, 'levels', id), seed, objects)])]) if (!Object.hasOwn(levels, id)) { levels[id] = make; actions.push(id); }
  // o que a partida pede pelo nome da classe ou '@personagem' (unitOf), guardado para não refazer a cada inimigo
  const units = new Map(), unit = id => { if (!units.has(id)) units.set(id, unitOf(id, K, cast)); return units.get(id); };
  const playables = Object.values(cast).filter(C => C.playable && isObject(C.look) && unit('@' + C.id)?.role === 'player').map(C => ({ ...unit('@' + C.id), id: C.id }));
  for (const C of Object.values<any>(chapters)) C.unit = unit;
  return { project, levels, actions, chapters, unit, playables, heroes: playables.map(C => C.look), start: Object.hasOwn(levels, P.start) ? P.start : Object.keys(levels)[0] || null };
}

/* ---------- para a IDE ---------- */
export function storyProblems(C) {
  if (!C) return ['Arquivo com erro.']; if (!C.levelId) return ['Escolha o level em que a história acontece.'];
  let L; try { L = C.level(1); } catch (e) { return [`Level "${C.levelId}": ${e.message}`]; }
  const cast = Object.entries<any>(C.npcs).filter(([, N]) => !N.look).map(([k, N]) => `elenco ${k}: ${N.character ? 'personagem desconhecido ' + N.character : 'sem personagem'}`);
  try { return [...cast, ...validate(C, L, C.unit)]; } catch (e) { return [...cast, 'Roteiro em formato inesperado: ' + e.message]; }
}
export function overview(project) {
  const dir = projectDir(project), P = readProject(project), content = loadContent(project), when = (k, id) => statSync(join(dir, k, id + '.json')).mtimeMs;
  const levels = idsIn(dir, 'levels').map(id => {
    const base = { id, name: id, updated: when('levels', id), stories: Object.values<any>(content.chapters).filter(C => C.levelId === id).map(C => C.id) };
    try { const L = readDoc(project, 'levels', id), B = L.bounds; return { ...base, name: L.name || id, objects: L.place.length, size: B ? [B.x1 - B.x0, B.z1 - B.z0] : null }; } catch (e) { return { ...base, invalid: true, error: e.message }; }
  });
  const stories = idsIn(dir, 'stories').map(id => { const C = content.chapters[id], base = { id, name: id, updated: when('stories', id), problems: storyProblems(C) }; return C ? { ...base, name: C.n, level: C.levelId || null, next: C.next || null, quests: Object.keys(C.quests).length, cast: Object.keys(C.npcs).length } : { ...base, invalid: true }; });
  const K = classes(project, dir), chars = Object.values(characters(project, dir)).map(C => { const R = characterOf(C, K); return { ...C, class: R.class, role: R.role, root: R.root, className: classOf(R.class, K)?.name || R.class, problems: R.problems, updated: when('characters', C.id) }; });
  const kinds = classList(K).map(R => ({ id: R.id, name: R.name, role: R.role, root: R.root, engine: isEngineClass(R.id), custom: !!K[R.id], problems: R.problems, updated: K[R.id] ? when('classes', R.id) : null, uses: chars.filter(C => C.class === R.id).length }));
  const base = new Set(scan().map(a => a.name)), assets = scan(join(dir, 'assets')).map(a => ({ name: a.name, override: base.has(a.name), updated: statSync(a.fbx).mtimeMs }));
  const play = [...stories.filter((s: any) => !s.invalid).map(s => ({ id: s.id, name: s.name, kind: 'story' })), ...P.builtin.map(id => ({ id, name: BUILTIN[id].name, kind: 'builtin' })), ...levels.filter((l: any) => !l.invalid && content.actions.includes(l.id)).map(l => ({ id: l.id, name: l.name, kind: 'level' }))];
  return { project: { ...P, start: content.start }, levels, stories, characters: chars, classes: kinds, classDocs: K, objects: Object.values(projectObjects(project)), playables: content.playables.map(C => ({ id: C.id, name: C.name })), assets, engineAssets: base.size, play };
}

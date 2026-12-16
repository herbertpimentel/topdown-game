import { readFileSync, readdirSync, writeFileSync, renameSync, unlinkSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { buildLevel } from '../shared/prefabs.js';

const directory = new URL('../../levels/', import.meta.url);
const validId = id => typeof id === 'string' && /^[a-zA-Z0-9_-]{1,80}$/.test(id) && !['__proto__', 'constructor', 'prototype', 'cidade', 'galpao'].includes(id);
function fileUrl(id) { if (!validId(id)) throw new Error('Identificador inválido ou reservado.'); return new URL(`${id}.json`, directory); }
const revive = (key, value) => key === 'hp' && value === 'Infinity' ? Infinity : value;
export function readLevel(id) { return JSON.parse(readFileSync(fileUrl(id), 'utf8')); }
export function listLevelFiles() {
  return readdirSync(directory, { withFileTypes: true }).filter(e => e.isFile() && e.name.endsWith('.json') && validId(e.name.slice(0, -5))).map(e => {
    const id = e.name.slice(0, -5);
    try { const level = readLevel(id); return { id, name: level.name || id }; }
    catch { return { id, name: id, invalid: true }; }
  }).sort((a,b) => a.name.localeCompare(b.name, 'pt-BR'));
}
export function validateLevel(definition) {
  if (!definition || typeof definition !== 'object' || Array.isArray(definition) || !Array.isArray(definition.place) || !definition.start || !definition.exit) throw new Error('O level precisa conter place, start e exit.');
  for (const p of [definition.start, definition.exit]) if (!Number.isFinite(p.x) || !Number.isFinite(p.z)) throw new Error('Início e saída precisam de coordenadas numéricas.');
  for (const p of definition.place) if (!Array.isArray(p) || typeof p[0] !== 'string' || !Number.isFinite(p[1]) || !Number.isFinite(p[2]) || (p[3] !== undefined && (!p[3] || typeof p[3] !== 'object' || Array.isArray(p[3])))) throw new Error('Um prefab possui formato ou coordenadas inválidas.');
  buildLevel(JSON.parse(JSON.stringify(definition), revive), 1);
}
export function writeLevel(id, definition, overwrite = false) {
  const url = fileUrl(id); validateLevel(definition);
  const data = JSON.stringify(definition, null, 2) + '\n';
  if (!overwrite) { writeFileSync(url, data, { flag: 'wx' }); return; }
  const temp = new URL(`.${id}.${randomUUID()}.tmp`, directory);
  try { writeFileSync(temp, data, { flag:'wx' }); renameSync(temp, url); }
  finally { try { unlinkSync(temp); } catch (e) { if (e.code !== 'ENOENT') throw e; } }
}
// Releitura a cada partida permite que alterações salvas no editor entrem em vigor.
export function loadLevel(id) { return seed => buildLevel(JSON.parse(JSON.stringify(readLevel(id)), revive), seed); }

import assert from 'node:assert/strict';
import { buildLevel, catalog, setProjectObjects } from '../shared/prefabs.js';
import { PROPS, OBJECT_PRESETS, propType } from '../shared/props.js';
import { readFileSync } from 'node:fs';
import { canCarry, massOf } from '../shared/carry.js';
import { seeThrough, canVault } from '../shared/physics.js';
import { propRow } from '../shared/propRow.js';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const level = options => buildLevel({ place: [['crate_small', 0, 0, options]] }, 1).obs[0];
// Os valores anteriores à migração são a referência para todos os tipos do motor.
const previous = JSON.parse(readFileSync('tests/objetos_valores.json', 'utf8').replace(/^\uFEFF/, ''));
assert.deepEqual(PROPS, previous);
assert.deepEqual(OBJECT_PRESETS.barrel.classes, ['destrutivel', 'carregavel', 'explosivo', 'sem_cobertura']);
const original = level({});
assert.equal(propType(original).density, 45);
const composed = level({ classes: ['transparente', 'explosivo', 'carregavel'], components: { density: 2, explosive: { dmg: 33 }, noVault: true } });
assert.equal(seeThrough(composed), true);
assert.equal(canVault(composed), false);
assert.equal(propType(composed).explosive.dmg, 33);
assert.equal(propType(composed).explosive.r, 4.2);
assert.equal(massOf(composed), 1.3 * 1.3 * 2);
assert.equal(canCarry(composed), true);
assert.deepEqual(propRow(composed)[26], composed.objectType);
assert.throws(() => level({ classes: ['inexistente'] }), /Classe de objeto desconhecida/);
assert.equal(propType(level({})).seeThrough, undefined);
for (const base of ['bench', 'store']) {
  const objects = { exemplo: { base, classes: [], components: {} } };
  const plain = { place: [[base, 3, 4, { rot: 1 }]] }, migrated = { place: [['object:exemplo', 3, 4, { rot: 1 }]] };
  assert.deepEqual(buildLevel(migrated, 17, null, objects), buildLevel(plain, 17));
}
const barrelDef = { tambor: { base: 'barrel', classes: [], components: {} } };
const barrelLevel = { place: [['object:tambor', 0, 0]] };
const barrel = buildLevel(barrelLevel, 1, null, barrelDef).obs[0];
assert.equal(barrel.hp, 18);
assert.equal(barrel.m, 'sheet');
assert.equal(propType(barrel).explosive.dmg, 120);
const disabledBarrel = buildLevel(barrelLevel, 1, null, { tambor: { ...barrelDef.tambor, disabledClasses: ['destrutivel', 'explosivo'] } }).obs[0];
assert.equal(disabledBarrel.hp, Infinity);
assert.equal(propType(disabledBarrel).explosive, false);
const inheritedAgain = buildLevel(barrelLevel, 1, null, barrelDef).obs[0];
assert.equal(inheritedAgain.hp, 18);
assert.equal(propType(inheritedAgain).explosive.dmg, 120);

// Uma definição salva é usada tanto no level quanto na partida; referências não ficam penduradas.
const dir = mkdtempSync(join(tmpdir(), 'objetos-projeto-'));
process.env.PROJECTS_DIR = dir;
const projects = await import('../server/projects.js');
try {
  const project = projects.createProject({ name: 'Objetos teste' }).id;
  projects.writeDoc(project, 'objects', 'caixa', { name: 'Caixa especial', base: 'crate_small', invisible: true, classes: ['explosivo'], components: { hp: 42, explosive: { dmg: 33 } } });
  const map = { id: 'teste', name: 'Teste', start: { x: 0, z: 0 }, exit: { x: 4, z: 4 }, place: [['object:caixa', 0, 0, { components: { explosive: { r: 9 } } }]] };
  projects.writeDoc(project, 'levels', 'teste', map);
  const o = projects.loadContent(project).levels.teste(1).obs[0];
  assert.equal(o.hp, 42);
  assert.equal(propType(o).explosive.dmg, 33);
  assert.equal(propType(o).explosive.r, 9);
  assert.equal(o.invisible, true);
  assert.equal(propRow(o)[27], 1);
  assert.throws(() => projects.deleteDoc(project, 'objects', 'caixa'), /em uso/);
  assert.equal(projects.overview(project).objects[0].name, 'Caixa especial');
  setProjectObjects(projects.projectObjects(project));
  assert.ok(catalog().some(p => p.n === 'object:caixa' && p.cat === 'Objetos do projeto'));
  assert.equal(buildLevel(map, 1).obs[0].hp, 42);
  projects.writeDoc(project, 'objects', 'caixa', { name: 'Caixa especial', base: 'barrel', classes: [], components: {} }, true);
  assert.equal(projects.loadContent(project).levels.teste(1).obs[0].t, 'barrel');
  setProjectObjects({});
  assert.ok(!catalog().some(p => p.n === 'object:caixa'));
} finally { rmSync(dir, { recursive: true, force: true }); }

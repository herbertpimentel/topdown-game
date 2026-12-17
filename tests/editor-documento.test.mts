import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import * as D from '../public/js/level-editor/document.js';
import { createStore } from '../public/js/level-editor/store.js';
import { magnet } from '../public/js/level-editor/snapping.js';
import { headingOf, withHeading } from '../public/js/level-editor/prefabInfo.js';
import { PREFABS, buildLevel } from '../shared/prefabs.js';

const revive = (k, v) => k === 'hp' && v === 'Infinity' ? Infinity : v;
const build = data => buildLevel(JSON.parse(JSON.stringify(data), revive), 7);

// abrir e salvar sem mexer não muda o que o jogo lê, em todos os mapas do projeto
const dir = new URL('../../projects/topdown/levels/', import.meta.url);
for (const f of readdirSync(dir).filter(n => n.endsWith('.json'))) {
  const file = JSON.parse(readFileSync(new URL(f, dir), 'utf8')), out = D.toFile(D.fromFile(file)), bare = L => L.map(([k, x, z, o]) => [k, x, z, o || {}]);
  assert.deepEqual(bare(out.place), bare(file.place), f); const { place, editor, ...meta } = file, { place: _p, editor: _e, ...back } = out; assert.deepEqual(back, meta, f);
  assert.deepEqual(D.toFile(D.fromFile(out)), out, f + ' estável');
}

// giro: o ângulo lido é o que foi pedido, em graus no sentido horário
for (const [k, deg] of [['crate', 37], ['crate', 359.5], ['fence', 270], ['gunman', 135], ['sign', 180], ['door', 90], ['road', 270]]) assert.ok(Math.abs(headingOf(k, withHeading(k, {}, deg)) - deg) < .02, `${k} ${deg}`);
assert.equal(withHeading('door', {}, 50).rot, 1);
const faced = build({ place: [['gunman', 0, 0, withHeading('gunman', {}, 90)]], start: {}, exit: {} }).enemies[0]; assert.ok(Math.sin(faced.ang) < -.99);   // +z girado 90° no horário olha para -x

// edição no mundo: dados antigos intactos, y, giro em grupo, duplicar e apagar
let doc = D.newDocument(), a, b; const empty = doc;
[doc, a] = D.addPrefab(doc, null, 'crate', { x: 1, z: 2 }); [doc, b] = D.addPrefab(doc, null, 'spot', { x: 5, z: 2 });
assert.equal(empty.items.length, 0); assert.ok(doc.items[1].options.id);
doc = D.moveBy(doc, null, [a], { x: 1, y: .5 }); assert.deepEqual([doc.items[0].x, doc.items[0].options.y], [2, .5]);
doc = D.rotateBy(doc, null, [a, b], 90, { x: 3.5, z: 2 }); assert.deepEqual([doc.items[0].x, doc.items[0].z, doc.items[0].options.rot], [3.5, .5, 1]);
const [dup, ids] = D.duplicate(doc, null, [a, b], { x: 1, z: 1 }); assert.equal(ids.length, 2); assert.notEqual(dup.items[3].options.id, dup.items[1].options.id);
assert.equal(D.remove(dup, null, ids).items.length, 2); assert.equal(D.hasExit(D.remove(dup, null, ['exit'])), false);

// interior de edificação girada: quem chama só fala em coordenadas do mundo
let w, o, house; [doc, house] = D.addBuilding(D.newDocument(), { x: 10, z: 20, w: 10, d: 8 }); doc = D.patchBuilding(doc, house, { interior: true, rot: 1 });
[doc, o] = D.addPrefab(doc, house, 'desk', { x: 9, z: 22 }); let e = D.entity(doc, house, o); assert.deepEqual([e.x, e.z, e.heading], [9, 22, 0]);
assert.ok(build(D.toFile(doc)).obs.some(q => q.t === 'furniture' && q.x === 9 && q.z === 22 && q.rot === 0));
doc = D.moveBy(doc, house, [o], { x: 1, z: -1 }); e = D.entity(doc, house, o); assert.deepEqual([e.x, e.z], [10, 21]);
assert.equal(D.addPrefab(doc, house, 'desk', { x: 40, z: 40 }), null);
[doc, w] = D.addWall(doc, house, { x: 10, z: 15 }, { x: 10.2, z: 25 }); const door = D.addOpening(doc, house, 'door', { x: 10, z: 20 }); assert.ok(door); doc = door[0];
assert.equal(D.addOpening(doc, house, 'door', { x: 10, z: 20 }), null, 'duas portas no mesmo lugar');
assert.ok(build(D.toFile(doc)).obs.some(q => q.t === 'door' && q.x === 10)); assert.equal(D.resize(doc, house, o, { w: 3 }).buildings[0].objects[0].options.w, 3);
assert.equal(D.resize(doc, null, house, { w: 3 }), doc, 'não encolhe por cima do interior'); assert.equal(D.remove(doc, house, [w]).buildings[0].openings.length, 0);
// cada peça do interior tem dono, e a soma delas é o que vai para o arquivo
const parts = [...D.entitiesOf(doc, house).values()].flatMap(x => D.rowsOf(doc, house, x)).concat(D.shellRows(doc.buildings[0])); assert.equal(parts.length, D.toFile(doc).place.length - 1);

// ímã: encosta, alinha, respeita o alcance e a borda que está sendo puxada
const box = (x, z, w, d) => ({ x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2 }), near = (p, q) => Math.abs(p - q) < 1e-9;
let m = magnet(box(2.2, .1, 2, 2), [box(0, 0, 2, 2)], .4); assert.ok(m.x && m.z && near(m.dx, -.2) && near(m.dz, -.1)); assert.equal(m.guides.length, 2);
m = magnet(box(3, 0, 2, 2), [box(0, 0, 2, 2)], .4); assert.ok(!m.x, 'longe demais'); m = magnet(box(2.2, 30, 2, 2), [box(0, 0, 2, 2)], .4); assert.ok(!m.x && !m.z);
m = magnet(box(2.9, 0, 4, 2), [box(0, 0, 2, 2)], .4, { axes: 'x', edge: { x: 'lo' } }); assert.ok(near(m.dx, .1) && !m.z);
m = magnet({ ...box(4.1, 2.1, .3, 4), wall: true }, [{ ...box(2, 0, 4, .3), wall: true }], .4); assert.ok(near(4.1 + m.dx, 4) && near(2.1 + m.dz, 2), 'parede na quina da outra');
m = magnet(box(0, .7, 2, .9), [{ ...box(0, 0, 4, .3), wall: true }], .4); assert.ok(near(.7 + m.dz, .6), 'móvel encosta na face da parede');

// store: histórico, junção de mudanças seguidas e seleção que sobrevive ao desfazer
const S = createStore(); const id = S.place('crate', { x: 0, z: 0 }, null, true); S.move({ x: 2 }); assert.equal(S.get().doc.items[0].x, 2); assert.ok(S.dirty());
S.patchOptions({ hp: 10 }); S.patchOptions({ hp: 20 }); S.undo(); assert.equal(S.get().doc.items[0].options.hp, undefined); S.undo(); assert.equal(S.get().doc.items[0].x, 0); assert.deepEqual(S.get().selection, [id]);
S.redo(); assert.equal(S.get().doc.items[0].x, 2); S.undo(); S.undo(); assert.ok(!S.dirty());
const B = S.addBuilding({ x: 0, z: 0, w: 8, d: 8 }); S.enter(B); assert.equal(S.get().scope, B); S.setTool('wall'); assert.equal(S.get().tool.type, 'wall'); S.back(); S.back(); assert.equal(S.get().scope, null); assert.deepEqual(S.get().selection, [B]);
S.setTool('wall'); assert.equal(S.get().tool.type, 'select', 'parede interna só existe dentro da edificação');
for (const k of Object.keys(PREFABS)) assert.ok(D.addPrefab(D.newDocument(), null, k, { x: 0, z: 0 }), k);
assert.ok(D.problems(D.patchLevel(D.newDocument(), { start: { x: 999, z: 0 } })).some(p => p.id === 'start'));
console.log('Documento do editor: arquivo, mundo, interior, ímã e histórico OK');

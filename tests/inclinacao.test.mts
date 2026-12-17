// Inclinação em X e Z: orientação, caixa de colisão, rede e edição.
import assert from 'node:assert/strict';
import * as THREE from 'three';
import * as D from '../public/js/level-editor/document.js';
import { buildLevel, supportsTilt } from '../shared/prefabs.js';
import { tiltAround, tiltMatrix } from '../shared/tilt.js';
import { propRow } from '../shared/propRow.js';
import { massOf, canCarry, turnProp } from '../shared/carry.js';
import { findPart, setupInteract } from '../shared/interactables.js';

const build = place => buildLevel({ place, start: {}, exit: {} } as any, 7), near = (a, b, m = '', e = 1e-6) => assert.ok(Math.abs(a - b) < e, `${m} ${a} != ${b}`), RAD = Math.PI / 180;
const quat = (yaw, [x, z]) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x * RAD, yaw * RAD, z * RAD, 'YXZ'));

// a matriz é a mesma ordem 'YXZ' do three, e girar em volta de um eixo do mundo dá a orientação certa
{ const m = new THREE.Matrix4().makeRotationFromQuaternion(quat(0, [25, -50])).elements, t = tiltMatrix([25, -50]); for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) near(t[r][c], m[c * 4 + r]); }
for (const yaw of [0, 37, -120, 180]) for (const tilt of [[0, 0], [30, 10], [90, 20], [-90, 45], [120, -70], [0, 90]]) for (const a of [0, 45, 90, 200]) for (const deg of [15, 90, -130]) {
  const axis = { x: Math.cos(a * RAD), z: Math.sin(a * RAD) }, r = tiltAround(yaw, tilt, axis, deg), want = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(axis.x, 0, axis.z), deg * RAD).multiply(quat(yaw, tilt));
  assert.ok(quat(r.yaw, r.tilt).angleTo(want) < .002, JSON.stringify([yaw, tilt, a, deg, r]));
}
assert.deepEqual(tiltAround(0, [60, 0], { x: 1, z: 0 }, 60), { yaw: 0, tilt: [120, 0] });   // passar de 90° não vira os outros eixos

// deitado, o objeto troca altura por profundidade e continua apoiado na base
let [o] = build([['crate_tall', 3, 4, { y: 1, tilt: [90, 0] }]]).obs; near(o.y0, 1); near(o.h, 3); near(o.hw * 2, 2.2); near(o.hd * 2, 2);
[o] = build([['lockers', 0, 0, { tilt: [90, 0] }]]).obs; near(o.h, .6); near(o.hd * 2, 2);
[o] = build([['lockers', 0, 0, { rot: 1, tilt: [90, 0] }]]).obs; near(o.h, .6); near(o.w, 2); near(o.d, 1.8);
[o] = build([['platform', 0, 0, { tilt: [20, 0] }]]).obs; near(o.y0, 2.7);
// a parede em pedaços gira como uma peça só: o conjunto encosta no chão e os pedaços ficam em fila para cima
for (const rot of [0, 1]) { const L = build([['wall', 5, 5, { rot, angle: 30, tilt: [0, 90] }]]).obs; assert.equal(L.length, 2); near(Math.min(...L.map(q => q.y0)), 0); near(Math.max(...L.map(q => q.h)), 4); near(L[0].x, 5); near(L[1].z, 5); }
{ const L = build([['wall', 0, 0, { tilt: [0, 30] }]]).obs.sort((a, b) => a.x - b.x); near(Math.min(...L.map(q => q.y0)), 0); near(L[1].x - L[0].x, 2 * Math.cos(30 * RAD)); near(L[1].y0 - L[0].y0, 2 * Math.sin(30 * RAD)); }

// peso, rede e quartos de volta
const up = build([['crate_small', 0, 0]]).obs[0]; [o] = build([['crate_small', 0, 0, { tilt: [45, 0] }]]).obs; near(massOf(o), massOf(up)); assert.equal(canCarry(o), massOf(up) <= 80 && 2 * Math.max(o.hw, o.hd) <= 1.45);
assert.deepEqual(propRow(o).slice(24), [0, [45, 0, 0, 1]]); assert.equal(propRow(up).length < 24, true); const yaw = o.yaw; turnProp(o, 1); near(o.yaw - yaw, Math.PI / 2);

// armário tombado abre por qualquer lado; carro tombado não se dirige, mas o porta-malas abre
[o] = build([['lockers', 0, 0, { tilt: [90, 0] }]]).obs; setupInteract(o); for (const [x, z] of [[0, 1.6], [0, -1.6], [1.5, 0]]) assert.ok(findPart({ x, z, y: 0 } as any, [o]), `${x},${z}`);
[o] = build([['fusca', 0, 0, { tilt: [0, 180] }]]).obs; setupInteract(o); const part = findPart({ x: o.hw + .5, z: 0, y: 0 } as any, [o]); assert.ok(part && !part.p.seat);

// quem não inclina
for (const k of ['door', 'stairs', 'water', 'ladder', 'building', 'rope', 'store', 'npc', 'road']) { assert.ok(!supportsTilt(k), k); assert.throws(() => build([[k, 0, 0, { tilt: [10, 0] }]]), /Inclinação/); }
assert.throws(() => build([['crate', 0, 0, { tilt: 10 }]]), /Inclinação/); build([['door', 0, 0, { tilt: [0, 0] }]]);
assert.deepEqual(build([['cone', 0, 0, { tilt: [90, 0] }]]).decos[0].tilt, [90, 0]);

// edição: no mundo, dentro de edificação girada, copiar e voltar a ficar em pé
let doc = D.newDocument(), a, b, c; [doc, a] = D.addPrefab(doc, null, 'crate', { x: 1, z: 2 }); [doc, b] = D.addPrefab(doc, null, 'road', { x: 9, z: 2 });
const flat = doc; doc = D.tiltBy(doc, null, [a, b], { x: 1, z: 0 }, 45); assert.deepEqual(doc.items[0].options.tilt, [45, 0]); assert.equal(doc.items[1], flat.items[1]);
doc = D.setHeading(doc, null, a, 30); assert.deepEqual(D.entity(doc, null, a).tilt, [45, 0]); assert.equal(D.entity(doc, null, a).heading, 30);
[doc, [c]] = D.duplicate(doc, null, [a], { x: 5, z: 0 }); assert.deepEqual(D.entity(doc, null, c).tilt, [45, 0]);
assert.ok(!('tilt' in D.setTilt(doc, null, a, [360, 0]).items[0].options)); assert.deepEqual(D.toFile(D.fromFile(D.toFile(doc))), D.toFile(doc));
let box; [doc, box] = D.addBuilding(doc, { x: 20, z: 20, w: 10, d: 10 }); doc = D.patchBuilding(doc, box, { rot: 1, interior: true }); [doc, a] = D.addPrefab(doc, box, 'desk', { x: 21, z: 20 });
const turned = D.entity(doc, box, a), h = turned.heading; doc = D.tiltBy(doc, box, [a], D.turn(1, 0, h), 60); const e = D.entity(doc, box, a); assert.deepEqual(e.tilt, [60, 0]); assert.equal(e.heading, h);
console.log('inclinação ok');

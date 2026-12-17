// Visual de objetos inclinados (shared/tilt.js): o modelo é montado em pé, como sempre, e depois gira em volta do centro.
import { S } from '../core/state.js';
import * as THREE from 'three';
import { tiltHalf } from '/shared/core.js';

const RAD = Math.PI / 180, UP = new THREE.Vector3(0, 1, 0), P = new THREE.Vector3();
export const tiltQuat = t => new THREE.Quaternion().setFromEuler(new THREE.Euler((t?.[0] || 0) * RAD, 0, (t?.[1] || 0) * RAD, 'YXZ'));
export const yawQuat = a => new THREE.Quaternion().setFromAxisAngle(UP, a);

// leva junto as luzes e fumaças que nasceram com o modelo. marks: poças de luz no chão, que só deslizam
export function moveLights(M, spots, emitters, marks = []) {
  if (spots.length) { P.copy(spots[0]).applyMatrix4(M); const dx = P.x - spots[0].x, dz = P.z - spots[0].z; for (const m of marks) { m.position.x += dx; m.position.z += dz; } }
  for (const k of [...spots, ...emitters]) { P.copy(k).applyMatrix4(M); k.x = P.x; k.y = P.y; k.z = P.z; }
}
// enfeite (sem colisão): a = giro vertical. Guarda em D.half as meias medidas em pé, que o editor usa na prévia
export function buildTilted(D, build) {
  const W = S.world.children, n = W.length, s = S.lampSpots.length, e = S.emitters.length, t = D.tilt || [0, 0], { x, y = 0, z, a = 0 } = D;
  build({ ...D, a: 0 }); const added = W.slice(n), marks = added.filter(m => m.userData.mark), list = added.filter(m => !m.userData.mark), box = new THREE.Box3();
  for (const m of list) if (!m.isSprite) box.expandByObject(m); if (box.isEmpty()) return;
  const c = box.getCenter(new THREE.Vector3()), h = box.getSize(new THREE.Vector3()).multiplyScalar(.5); D.half = [h.x, h.y, h.z];
  const M = new THREE.Matrix4().makeRotationFromQuaternion(yawQuat(a)).setPosition(x, c.y + tiltHalf(t, D.half)[1] - h.y, z)
    .multiply(new THREE.Matrix4().makeRotationFromQuaternion(tiltQuat(t)).setPosition(c.x - x, 0, c.z - z)).multiply(new THREE.Matrix4().makeTranslation(-c.x, -c.y, -c.z));
  for (const m of list) m.applyMatrix4(M); moveLights(M, S.lampSpots.slice(s), S.emitters.slice(e), marks);
}

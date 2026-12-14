// Raycast da mira, câmera e animação do mundo (portas, transparência do que fica na frente).
import { S } from '../core/state.js';
import * as THREE from 'three';
import { PI } from '/shared/core.js';
import { view } from '../net/net.js';

/* ---------- loop ---------- */
const ray = new THREE.Raycaster(), aimPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -1.2), floorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit3 = new THREE.Vector3(), ndc = new THREE.Vector2();
const camLook = new THREE.Vector3(0, 0, 76), camKick = new THREE.Vector3();
// portas girando, mezanino translúcido quando você está embaixo
function worldAnim(dt, mine) {
  for (const o of S.doorList) { if (!o.piv) continue; const tgt = o.open ? 1 : 0; o.ang += (tgt - o.ang) * Math.min(1, dt * (o.kick ? 18 : 8)); if (Math.abs(tgt - o.ang) < .01) o.kick = 0; o.piv.rotation.y = o.ang * PI / 2 * o.hinge * o.axis; }
  const py = mine ? mine.y || 0 : 0, px = mine ? mine.x : view.x, pz = mine ? mine.z : view.z;
  // o que fica entre a câmera e o personagem (paredes, mezanino em cima, caixotes altos) fica translúcido
  for (const o of S.fadeList) {
    const under = py < (o.y0 || 0) - .5 && Math.abs(px - o.x) < o.w / 2 + 2.5 && Math.abs(pz - o.z) < o.d / 2 + 4;
    const front = o.h > py + 1.7 && o.z + o.d / 2 > pz + .3 && o.z - o.d / 2 < pz + Math.max(7, 4 + (o.hv || 0)) && Math.abs(px - o.x) < o.w / 2 + 3.5;
    const tgt = under || front ? .2 : 1; if (o.op === undefined) o.op = 1; if (Math.abs(o.op - tgt) < .01) continue;
    o.op += (tgt - o.op) * Math.min(1, dt * 8); if (Math.abs(o.op - tgt) < .02) o.op = tgt;
    if (o.fade) { o.fade.opacity = o.op; o.fade.depthWrite = o.op > .9; if (o.fade2) o.fade2.opacity = o.op; }
    else for (const m0 of o.meshes) m0.traverse(m => { if (!m.material) return; if (!m.userData.own) { m.material = m.material.clone(); m.material.transparent = true; m.userData.own = 1; } m.material.transparent = o.op < .99; m.material.opacity = o.op; m.material.depthWrite = o.op > .9; m.castShadow = true; });
  }
}

export { ray, aimPlane, floorPlane, hit3, ndc, camLook, camKick, worldAnim };

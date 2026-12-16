// Raycast da mira, câmera e animação do mundo (portas, transparência do que fica na frente).
import { S } from '../core/state.js';
import * as THREE from 'three';
import { view } from '../net/net.js';
import { updateOcclusion } from './occlusion.js';
import { updateRooms } from './roofs.js';
import { updateVehicles } from './vehicles.js';
import { updateOpenables } from './openables.js';
import { updateWalls } from './walls.js';
import { updateSockets } from './sockets.js';

/* ---------- loop ---------- */
const ray = new THREE.Raycaster(), aimPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -1.2), floorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit3 = new THREE.Vector3(), ndc = new THREE.Vector2();
const camLook = new THREE.Vector3(0, 0, 76), camKick = new THREE.Vector3();
// peças que abrem (openables.js), telhados (roofs.js), transparência do que tapa o personagem (occlusion.js), carros arriando (vehicles.js)
function worldAnim(dt, mine) {
  updateOpenables(dt); updateWalls(); updateSockets(dt);
  const x = mine ? mine.x : view.x, y = mine ? mine.y || 0 : 0, z = mine ? mine.z : view.z;
  updateRooms(dt, x, y, z); updateOcclusion(dt, x, y, z); updateVehicles(dt);
}

export { ray, aimPlane, floorPlane, hit3, ndc, camLook, camKick, worldAnim };

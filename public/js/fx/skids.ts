// Rastros de pneu: faixas escuras que cada roda deixa no chão enquanto escorrega ou trava (skid, em shared/vehicle.js).
// Uma malha só para todos os carros, em anel: o trecho novo ocupa o lugar do mais velho. Eles desbotam com o tempo.
import * as THREE from 'three';
import { S } from '../core/state.js';
import { isTouch } from '../core/util.js';
import { floorAt } from '../world/worldState.js';

const MAX = isTouch ? 500 : 1600, LIFE = 45, STEP = .3, HALF = .11, DARK = .6;
const pos = new Float32Array(MAX * 18), col = new Float32Array(MAX * 24), born = new Float32Array(MAX).fill(-1e9), str = new Float32Array(MAX);
const geo = new THREE.BufferGeometry(), aPos = new THREE.BufferAttribute(pos, 3), aCol = new THREE.BufferAttribute(col, 4); geo.setAttribute('position', aPos); geo.setAttribute('color', aCol);
const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3 })); mesh.frustumCulled = false; mesh.renderOrder = 2; mesh.userData.mark = 1;
let n = 0, t = 0, fade = 0;
export function resetSkids() { pos.fill(0); col.fill(0); born.fill(-1e9); aPos.needsUpdate = aCol.needsUpdate = true; S.floors = []; }
// k: memória da roda ({} no começo); on: está marcando agora; power 0..1: quão forte
export function skid(k, x, z, on, power = 1) {
  if (!on) { k.on = false; return; }
  if (!k.on) { k.on = true; k.x = x; k.z = z; k.e = null; return; }
  const dx = x - k.x, dz = z - k.z, L = Math.hypot(dx, dz); if (L < STEP) return; if (L > 4) { k.x = x; k.z = z; k.e = null; return; }
  const nx = -dz / L * HALF, nz = dx / L * HALF, a = k.e || [k.x + nx, k.z + nz, k.x - nx, k.z - nz], b = [x + nx, z + nz, x - nx, z - nz], i = n++ % MAX, y = floorAt(x, z) + .014;   // começa onde o trecho anterior acabou: a curva sai sem falhas
  pos.set([a[0], y, a[1], a[2], y, a[3], b[0], y, b[1], b[0], y, b[1], a[2], y, a[3], b[2], y, b[3]], i * 18); born[i] = t; str[i] = DARK * power; paint(i);
  aPos.needsUpdate = aCol.needsUpdate = true; k.x = x; k.z = z; k.e = b;
}
function paint(i) { const age = (t - born[i]) / LIFE, a = age >= 1 ? 0 : str[i] * Math.min(1, (1 - age) * 2.5); for (let v = 0; v < 6; v++) col[i * 24 + v * 4 + 3] = a; }
export function updateSkids(dt) {
  t += dt; if (mesh.parent !== S.world) S.world.add(mesh);
  if ((fade -= dt) > 0) return; fade = .5; const m = Math.min(n, MAX); if (!m) return; for (let i = 0; i < m; i++) if (t - born[i] < LIFE + 1) paint(i); aCol.needsUpdate = true;
}

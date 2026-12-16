// Interpolação dos personagens remotos entre snapshots.
import { throwMesh } from '../fx/effects.js';
import { S } from '../core/state.js';
import * as THREE from 'three';
import { GR, PI, angDiff, groundAt } from '/shared/core.js';
import { spawn } from '../assets/library.js';
import { interpCars } from '../world/driving.js';
import { wAdd } from '../world/worldState.js';

function interpChars(rt) {
  if (!S.snaps.length) return;
  let a = S.snaps[0], b = S.snaps[0];
  for (let i = S.snaps.length - 1; i >= 0; i--) if (S.snaps[i].t <= rt) { a = S.snaps[i]; b = S.snaps[i + 1] || a; break; }
  const k = b === a ? 0 : Math.max(0, Math.min(1, (rt - a.t) / (b.t - a.t)));
  const last = S.snaps[S.snaps.length - 1];
  interpCars(a, b, k);
  for (const [id, L] of last.cm) {
    if (id === S.myChar && !(L[5] & 1)) continue; const c = S.charMap.get(id); if (!c) continue;
    const B = b.cm.get(id) || L, A = a.cm.get(id) || B;
    c.x = A[1] + (B[1] - A[1]) * k; c.z = A[2] + (B[2] - A[2]) * k; c.ang = A[3] + angDiff(B[3], A[3]) * k; c.y = (A[9] || 0) + ((B[9] || 0) - (A[9] || 0)) * k; c.floorY = groundAt(c.x, c.z, c.y, S.obsList);
  }
  const seenG = new Set();
  for (const [id, L] of last.gm) {
    seenG.add(id); let g = S.gMap.get(id);
    if (!g && L[4]) { const m = throwMesh(L[4] - 1); wAdd(m); const ring = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial()); ring.visible = false; wAdd(ring); g = { m, ring, t: 0, thr: 1 }; S.gMap.set(id, g); }   // pedra, garrafa ou lata: sem aviso de explosão
    if (!g) { const m = spawn('armas/granada'); wAdd(m); const ring = new THREE.Mesh(new THREE.RingGeometry(GR - .12, GR, 48), new THREE.MeshBasicMaterial({ color: 0xff3a2a, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending })); ring.rotation.x = -PI / 2; ring.position.y = .05; wAdd(ring); g = { m, ring, t: 0 }; S.gMap.set(id, g); }
    const B = b.gm.get(id) || L, A = a.gm.get(id) || B; g.m.position.set(A[1] + (B[1] - A[1]) * k, A[2] + (B[2] - A[2]) * k, A[3] + (B[3] - A[3]) * k);
    if (g.thr) { const v = Math.hypot(B[1] - A[1], B[2] - A[2]); g.m.rotation.x += v * .9; g.m.rotation.z += v * .5; }   // gira no ar e para junto com o voo
  }
  for (const [id, g] of S.gMap) if (!seenG.has(id)) { S.world.remove(g.m); S.world.remove(g.ring); S.gMap.delete(id); }
  const seenR = new Set();
  for (const [id, L] of last.rm) {
    seenR.add(id); let r = S.rMap.get(id);
    if (!r) { const m = spawn('armas/foguete'); wAdd(m); r = { m }; S.rMap.set(id, r); }
    const B = b.rm.get(id) || L, A = a.rm.get(id) || B; r.m.position.set(A[1] + (B[1] - A[1]) * k, 1.2, A[2] + (B[2] - A[2]) * k); r.m.rotation.y = B[3];
  }
  for (const [id, r] of S.rMap) if (!seenR.has(id)) { S.world.remove(r.m); S.rMap.delete(id); }
}

export { interpChars };

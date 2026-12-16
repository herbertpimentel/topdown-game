// Arco de mira da granada e detecção do que dá para usar (E).
import { S } from '../core/state.js';
import * as THREE from 'three';
import { GR, G, PI, grenadeVel, findVault, los, findPart, partLabel } from '/shared/core.js';
import { scene } from '../render/renderer.js';
import { pred } from '../net/net.js';
import { gAim, lastMv } from './input.js';

const ARC_N = 34, arcGeo = new THREE.BufferGeometry(); arcGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(ARC_N * 3), 3));
const arcPts = new THREE.Points(arcGeo, new THREE.PointsMaterial({ color: 0xffe2a0, size: .13, transparent: true, opacity: .9, depthWrite: false })); arcPts.visible = false; arcPts.frustumCulled = false; scene.add(arcPts);
const arcRing = new THREE.Mesh(new THREE.RingGeometry(GR - .1, GR, 56), new THREE.MeshBasicMaterial({ color: 0xff5a3a, transparent: true, opacity: .5, depthWrite: false }));
const arcDisc = new THREE.Mesh(new THREE.CircleGeometry(GR, 56), new THREE.MeshBasicMaterial({ color: 0xff5a3a, transparent: true, opacity: .08, depthWrite: false }));
arcRing.rotation.x = arcDisc.rotation.x = -PI / 2; arcRing.position.y = .06; arcDisc.position.y = .05; arcRing.visible = arcDisc.visible = false; scene.add(arcRing, arcDisc);
function drawArc(t) {
  const vis = !!gAim && !!S.me && !S.me[13]; arcPts.visible = arcRing.visible = arcDisc.visible = vis; if (!vis) return;
  const a = Math.atan2(t.x - pred.x, t.z - pred.z), sx = pred.x + Math.sin(a) * .4, sz = pred.z + Math.cos(a) * .4, v = grenadeVel(sx, sz, t.x, t.z), P = arcGeo.attributes.position.array;
  let x = sx, y = v.sy, z = sz, lx = t.x, lz = t.z, hit = false; const dt = v.T / (ARC_N - 1);
  for (let i = 0; i < ARC_N; i++) {
    const tt = i * dt, nx = sx + v.vx * tt, nz = sz + v.vz * tt, ny = v.sy + v.vy * tt - .5 * G * tt * tt;
    if (!hit && S.obsList.some(o => ny < o.h && Math.abs(nx - o.x) < o.w / 2 + .13 && Math.abs(nz - o.z) < o.d / 2 + .13)) { hit = true; lx = x; lz = z; }
    if (!hit) { x = nx; y = ny; z = nz; } P[i * 3] = x; P[i * 3 + 1] = Math.max(.1, y); P[i * 3 + 2] = z;
  }
  arcGeo.attributes.position.needsUpdate = true;
  const pulse = .4 + .15 * Math.sin(performance.now() / 90); arcRing.position.x = arcDisc.position.x = lx; arcRing.position.z = arcDisc.position.z = lz; arcRing.material.opacity = pulse;
}
const npc = c => S.story && S.story.npcs.get(c.id);   // personagem da história
function nearInteract() {
  if (S.ui) return null;
  if (S.me && S.me[25]) return null;   // caído não interage
  const near = (q, r) => Math.hypot(q.x - pred.x, q.z - pred.z) < r && los(pred.x, pred.z, q.x, q.z, S.obsList, pred.y || 0, q.y || 0);   // através da parede não vale (mesma regra do servidor)
  for (const c of S.charMap.values()) if (c.id !== S.myChar && c.kind !== 1 && !c.dead && !npc(c) && (c.flags & 512) && near(c, 1.9)) return { t: 'Levantar', x: c.x, z: c.z };
  for (const c of S.charMap.values()) if (c.kind === 1 && !c.dead && (c.flags & 4) && near(c, 2)) return { t: 'Abater', x: c.x, z: c.z };
  if (S.story) { const c = [...S.charMap.values()].filter(c => npc(c) && near(c, 2.1)).sort((a, b) => Math.hypot(a.x - pred.x, a.z - pred.z) - Math.hypot(b.x - pred.x, b.z - pred.z))[0]; if (c) return { t: 'Falar com ' + npc(c).n, x: c.x, z: c.z, y: c.flags & 512 ? 1 : 2 }; }
  for (const c of S.charMap.values()) if (c.kind === 2 && !npc(c) && !c.dead && !(c.flags & 512) && near(c, 2.4)) return { t: 'Recrutar', x: c.x, z: c.z };
  const k = findPart(pred, S.obsList); if (k) return { t: partLabel(k), x: k.x, z: k.z, y: (k.o.y0 || 0) + Math.min(1.6, k.o.h - (k.o.y0 || 0) + .3) };
  const m = Math.hypot(lastMv.x, lastMv.z), dx = m > .1 ? lastMv.x / m : Math.sin(S.aimAng), dz = m > .1 ? lastMv.z / m : Math.cos(S.aimAng), v = findVault(pred, dx, dz, S.obsList);
  if (v) return { t: 'Escalar', x: v.x1, z: v.z1, y: v.y1 + .6, key: 'Espaço', pad: 'B', touch: 'Rolar' };
  return null;
}

export { drawArc, nearInteract };

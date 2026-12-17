// Arco de mira da granada e detecção do que dá para usar (E).
import { S } from '../core/state.js';
import * as THREE from 'three';
import { HANDS, THROWS, BAG, throwable, MELEE, MIDS, WD, findPickup, partFirst, GR, G, PI, grenadeVel, jumpAction, findCarry, los, findPart, partLabel, inBox, carSpeed, specOf, propType, can } from '/shared/core.js';
import { scene } from '../render/renderer.js';
import { isTouch } from '../core/util.js';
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
    if (!hit && S.obsList.some(o => !propType(o).ghost && ny < o.h && inBox(o, nx, nz, .13))) { hit = true; lx = x; lz = z; }
    if (!hit) { x = nx; y = ny; z = nz; } P[i * 3] = x; P[i * 3 + 1] = Math.max(.1, y); P[i * 3 + 2] = z;
  }
  const rock = !!gAim.rock; arcRing.material.color.setHex(rock ? 0xfff0b0 : 0xff5a3a); arcDisc.material.color.setHex(rock ? 0xfff0b0 : 0xff5a3a); arcRing.scale.setScalar(rock ? THROWS[gAim.t].noise / GR : 1); arcDisc.scale.setScalar(rock ? .06 : 1); arcDisc.material.opacity = rock ? .7 : .08;   // pedra: o anel é até onde o barulho chega
  arcGeo.attributes.position.needsUpdate = true;
  const pulse = .4 + .15 * Math.sin(performance.now() / 90); arcRing.position.x = arcDisc.position.x = lx; arcRing.position.z = arcDisc.position.z = lz; arcRing.material.opacity = gAim.rock ? .14 : pulse;   // arremesso de distração: anel fixo e discreto; só a granada pulsa
}
const npc = c => S.story && S.story.npcs.get(c.id);   // personagem da história
// item do chão que a mão alcança, com a mesma regra do servidor
const PN = { med: 'kit médico', ammo: 'munição', grenade: 'granadas' }, pickName = k => WD[k] ? WD[k].n : MELEE[k] ? MELEE[k].n.toLowerCase() : throwable(k) ? throwable(k).n.toLowerCase() : PN[k] || 'item';
function nearPickup() {
  const me = S.charMap.get(S.myChar), s: any = { mel: MIDS[me && me.mel] || 'fist' }; for (const t of Object.values(BAG)) s[t.bag] = S.me[t.me] || 0; if (!can(pred, 'inventario')) s.only = HANDS[S.me[39]] || 'fist';
  return findPickup(pred, S.pickMap.values(), s, k => k.at < performance.now() && los(pred.x, pred.z, k.x, k.z, S.obsList, pred.y || 0, k.y || 0));
}
function nearInteract() {
  if (S.ui || pred.busy > 0) return null;
  if (S.drive) return isTouch || Math.abs(carSpeed(S.drive)) < 2 ? { t: 'Sair d' + (specOf(S.drive).n.endsWith('i') || specOf(S.drive).n === 'picape' ? 'a ' : 'o ') + specOf(S.drive).n, x: pred.x, z: pred.z, y: Math.max(1.9, S.drive.h + .4) } : null;   // em movimento o aviso sai da frente (E continua valendo)
  if (S.me && S.me[25]) return null;   // caído não interage
  if (pred.carry) { const o = pred.carry; return { t: isTouch ? 'Soltar' : 'Soltar · clique arremessa', x: o.vis ? o.vis.x : pred.x, z: o.vis ? o.vis.z : pred.z, y: (pred.y || 0) + 2 }; }
  // a tecla de salto: subir, agarrar ou soltar o cabo, sair da água. No cabo e nadando, é a única coisa que dá para fazer
  const m = Math.hypot(lastMv.x, lastMv.z), J = () => { const j = jumpAction(pred, m > .1 ? lastMv.x / m : Math.sin(S.faceAng), m > .1 ? lastMv.z / m : Math.cos(S.faceAng), S.obsList); return j && { ...j, key: 'Espaço', pad: 'B', touch: 'Saltar' }; };
  if (pred.zip || pred.lad || pred.swim || pred.sunk) return J();
  const near = (q, r) => Math.hypot(q.x - pred.x, q.z - pred.z) < r && los(pred.x, pred.z, q.x, q.z, S.obsList, pred.y || 0, q.y || 0);   // através da parede não vale (mesma regra do servidor)
  if (can(pred, 'levantar')) for (const c of S.charMap.values()) if (c.id !== S.myChar && c.kind !== 1 && !c.dead && !npc(c) && (c.flags & 512) && near(c, 1.9)) return { t: 'Levantar', x: c.x, z: c.z };
  if (can(pred, 'abate')) for (const c of S.charMap.values()) if (c.kind === 1 && !c.dead && (c.flags & 4) && near(c, 2)) return { t: 'Abater', x: c.x, z: c.z };
  if (S.story && can(pred, 'conversar')) { const c = [...S.charMap.values()].filter(c => npc(c)?.talks && near(c, 2.1)).sort((a, b) => Math.hypot(a.x - pred.x, a.z - pred.z) - Math.hypot(b.x - pred.x, b.z - pred.z))[0]; if (c) return { t: 'Falar com ' + npc(c).n, x: c.x, z: c.z, y: c.flags & 512 ? 1 : 2 }; }
  if (can(pred, 'recrutar')) for (const c of S.charMap.values()) if (c.kind === 2 && !npc(c) && !c.dead && !(c.flags & 512) && near(c, 2.4)) return { t: 'Recrutar', x: c.x, z: c.z };
  const k = findPart(pred, S.obsList), it = S.me && nearPickup(); if (it && !partFirst(pred, k, it)) return { t: 'Pegar ' + pickName(it.kind), x: it.x, z: it.z, y: (it.y || 0) + .7 };
  if (k) return { t: partLabel(k), x: k.x, z: k.z, y: (k.o.y0 || 0) + Math.min(1.6, k.o.h - (k.o.y0 || 0) + .3) };
  const g = findCarry(pred, S.faceAng, S.obsList); if (g) return { t: 'Pegar', x: g.x, z: g.z, y: g.h + .4 };
  return J();
}

export { drawArc, nearInteract };

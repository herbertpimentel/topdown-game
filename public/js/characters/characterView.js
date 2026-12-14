// Personagens: monta o avatar, troca a arma na mão e anima (andar, mirar, golpes, morte).
import { S } from '../core/state.js';
import * as THREE from 'three';
import { buildAvatar, poseAvatar, deadPose, specFor, avatarMaterial } from './avatar.js';
import { WIDS, PI, TAU } from '/shared/core.js';
import { R, PCOLS } from '../core/util.js';
import { GRAD, mat, blobGeo, blobMat, ringGeo } from '../render/materials.js';
import { wAdd } from '../world/worldState.js';
import { GUN_LEN, ASSETS } from '../assets/assets.js';
import { particle } from '../fx/effects.js';

const HIT_MAT = new THREE.MeshBasicMaterial({ color: 0xffffff });
function makeChar(id, kind, col) {
  const g = new THREE.Group(); g.rotation.order = 'YXZ';
  const A = buildAvatar(specFor(kind, col, id), GRAD); g.add(A.root);
  const ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: kind === 0 ? PCOLS[col % 8] : kind === 3 ? 0x6fdc8c : 0xffffff, transparent: true, opacity: kind === 0 ? .55 : kind === 3 ? .55 : kind === 2 ? .3 : 0, depthWrite: false }));
  ring.rotation.x = -PI / 2; ring.position.y = .04; g.add(ring);
  // sombra de contato: ajuda a ler a posição real quando o personagem está pulando ou no alto
  const blob = new THREE.Mesh(blobGeo, blobMat); blob.rotation.x = -PI / 2; wAdd(blob);
  wAdd(g);
  const c = { id, g, A, gunHold: A.gunHold, gun: null, ring, blob, kind, col, x: 0, z: 0, y: 0, px: 0, pz: 0, ang: 0, hp: 100, pop: 0, dead: false, wid: -1, flags: 0, act: 0 };
  S.charMap.set(id, c); return c;
}
function setKind(c, kind) {
  if (c.kind === kind) return; c.kind = kind;
  if (kind === 3) { c.ring.material.color.set(0x6fdc8c); c.ring.material.opacity = .55; c.ringBase = undefined; }
}
function setGun(c, wid) {
  if (c.wid === wid) return; c.wid = wid; const w = WIDS[wid];
  if (c.gun) c.gunHold.remove(c.gun); c.gun = null; c.gunLen = 0;
  const src = ASSETS.guns[w]; if (!src || c.kind === 2) return;
  const m = src.clone(true); m.scale.setScalar(src.userData.s || 1); m.position.z = -(src.userData.z0 || 0) - .12; c.gun = m; c.gunLen = GUN_LEN[w] || .6; c.gunHold.add(m);
}
// ações curtas (soco, chute, arremesso, usar)
const ACT = { 'attack-melee-right': ['punch', .32], 'attack-kick-right': ['kick', .45], 'interact-right': ['throw', .5] };
function playOnce(c, name) { const a = ACT[name]; if (!a || c.dead) return; c.actN = a[0]; c.actD = a[1]; c.actT = 0; }
function killChar(c, force = 1) {
  if (c.dead) return; c.dead = true; c.deathT = 0; c.ring.visible = false; c.fy = .01; c.fvy = Math.min(4, (force || 1) * .45);
  if (c.gun) { c.gunHold.remove(c.gun); S.FY = c.y || 0; particle('chunk', c.x, S.FY + 1, c.z, R(-2, 2), R(2, 4), R(-2, 2), mat('#2a2a2a'), .2); S.FY = 0; }
}
const ST = {};
function animChar(c, dt) {
  const ivx = (c.x - c.px) / Math.max(dt, 1e-4), ivz = (c.z - c.pz) / Math.max(dt, 1e-4); c.px = c.x; c.pz = c.z;
  const gy = c.y || 0;
  c.blob.position.set(c.x, (c.floorY ?? gy) + .02, c.z); c.blob.material.opacity = .3;
  if (c.dead) {
    c.deathT = Math.min(3, (c.deathT || 0) + dt);
    if (c.fy > 0 || c.fvy > 0) { c.fvy -= 20 * dt; c.fy = Math.max(0, c.fy + c.fvy * dt); if (c.fy === 0) c.fvy = 0; }
    if (c.deathT < 1) deadPose(c.A, c.deathT / .42);
    c.g.scale.set(1, 1, 1); c.g.rotation.set(0, c.ang, 0); c.g.position.set(c.x, gy + c.fy, c.z); c.blob.visible = false; return;
  }
  // velocidade suavizada: guia passos, inclinação e balanço do corpo
  const kv = 1 - Math.exp(-dt * 12); c.vx = (c.vx || 0) + (Math.max(-12, Math.min(12, ivx)) - (c.vx || 0)) * kv; c.vz = (c.vz || 0) + (Math.max(-12, Math.min(12, ivz)) - (c.vz || 0)) * kv;
  const sp = Math.hypot(c.vx, c.vz), s = Math.sin(c.ang), co = Math.cos(c.ang), fw = c.vx * s + c.vz * co, sd = c.vx * co - c.vz * s;
  c.cr = (c.cr || 0) + (((c.flags & 32) && !(c.flags & 128) ? 1 : 0) - (c.cr || 0)) * Math.min(1, dt * 12);
  const sprint = (c.flags & 256) && sp > 3, slide = c.flags & 128, shoot = (c.shotT || 0) > 0; c.shotT = (c.shotT || 0) - dt;
  if (c.actN) { c.actT += dt; if (c.actT >= c.actD) c.actN = null; }
  ST.vx = c.vx; ST.vz = c.vz; ST.aim = 0; ST.gun = c.gun ? c.gunLen : 0; ST.crouch = c.cr; ST.sprint = sprint; ST.slide = slide; ST.vault = c.flags & 64; ST.shoot = shoot;
  ST.act = c.actN; ST.actT = c.actN ? c.actT / c.actD : 1; ST.zombie = c.A.S.zombie; ST.recoil = c.recoil || 0; if (c.id !== S.myChar && c.recoil) c.recoil = Math.max(0, c.recoil - dt * 1.6); ST.dead = false;
  // a pose é calculada no espaço do personagem (que já olha para a mira): a velocidade vai para o espaço local
  const lvx = c.vx * co - c.vz * s, lvz = c.vx * s + c.vz * co; ST.vx = lvx; ST.vz = lvz;
  poseAvatar(c.A, ST, dt);
  // acerto: o corpo pisca branco por um instante (clássico dos arcades)
  if ((c.hitT || 0) > 0 || c.flashOn) {
    c.hitT = (c.hitT || 0) - dt; const on = c.hitT > .12 && !c.dead;
    if (on !== !!c.flashOn) { c.flashOn = on; if (!c.bodyMeshes) { c.bodyMeshes = []; c.A.root.traverse(m => { if (m.isMesh && m.material === avatarMaterial()) c.bodyMeshes.push(m); }); } for (const m of c.bodyMeshes) m.material = on ? HIT_MAT : avatarMaterial(); }
  }
  c.pop = Math.max(0, c.pop - dt * 1.2); const p = c.pop;
  c.g.scale.set(1 + p, 1 - p, 1 + p);
  c.lean = (c.lean || 0) + (Math.max(-.12, Math.min(.12, fw * .02)) - (c.lean || 0)) * Math.min(1, dt * 8);
  c.tilt = (c.tilt || 0) + (Math.max(-.1, Math.min(.1, -sd * .02)) - (c.tilt || 0)) * Math.min(1, dt * 8);
  c.g.position.set(c.x, gy, c.z); c.g.rotation.set(slide ? -.2 : c.lean, c.ang, c.tilt);
  if (c.flags & 2) { c.rollT = (c.rollT || 0) + dt; const k = Math.min(1, c.rollT / .34); c.g.rotation.x = k * TAU; c.g.position.y = gy + Math.sin(k * PI) * .35; c.g.scale.y = 1; } else c.rollT = 0;
  if (c.ringBase === undefined) c.ringBase = c.ring.material.color.getHex();
  c.ring.material.color.setHex((c.flags & 16) ? 0x56c8ff : c.ringBase); c.ring.position.y = .04 + ((c.floorY ?? gy) - gy);
  c.blob.visible = true; const air = Math.max(0, gy - (c.floorY ?? gy)); c.blob.scale.setScalar(Math.max(.4, 1 - air * .25));
}

export { makeChar, setKind, setGun, playOnce, killChar, animChar };

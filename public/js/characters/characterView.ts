// Personagens: monta o avatar, troca a arma na mão e anima (andar, mirar, golpes, morte).
import { S } from '../core/state.js';
import * as THREE from 'three';
import { buildAvatar, poseAvatar, deadPose, pronePose, downPose, crawlPose, specFor, baseMaterial, isBody } from './avatar.js';
import { Ragdoll, captureBlend, capturePose, applyBlend, resetRig } from './ragdoll.js';
import { kickGun, gunUp, magMesh } from './weaponPose.js';
import { hitImpulse, applyReactions, addWound } from './reactions.js';
import { HANDS, WD, npcWeapon, PI, LEG_BITS, WATER, HEAL, groundAt } from '/shared/core.js';
import { R, PCOLS } from '../core/util.js';
import { loadOf } from './load.js';
import { applyGesture } from './gestures.js';
import { applyAction, cutMove, stopMove } from './action.js';
import { holdItem, dropHeld, stepBandage } from './handheld.js';
import { travMode, travPose, travOverlay, endTrav } from './parkour.js';
import { GRAD, mat, blobGeo, blobMat, ringGeo } from '../render/materials.js';
import { wAdd } from '../world/worldState.js';
import { has, spawn, socket } from '../assets/library.js';
import { particle, decal, plopFx } from '../fx/effects.js';
import { overWater } from '../fx/waterBlood.js';
import { bloodMats, ichorMats } from '../render/textures.js';
const bloodOf = c => c.kind === 1 && c.col === 2 ? ichorMats : bloodMats;

const HIT_MAT = new THREE.MeshBasicMaterial({ color: 0xffffff });
// acerto: o corpo pisca branco por um instante (clássico dos arcades). Troca o material das peças do corpo.
// Cuidado: quem morre ou cai no meio do piscar precisa voltar ao material normal, senão fica branco para sempre.
function setFlash(c, on) {
  if (on === !!c.flashOn) return; c.flashOn = on;
  if (!c.bodyMeshes) { c.bodyMeshes = []; c.A.root.traverse(m => { if (m.isMesh && isBody(m)) c.bodyMeshes.push(m); }); }
  for (const m of c.bodyMeshes) m.material = on ? HIT_MAT : baseMaterial(m);
}
function updateFlash(c, dt) {
  if (!((c.hitT || 0) > 0) && !c.flashOn) return;
  c.hitT = (c.hitT || 0) - dt; setFlash(c, c.hitT > .12 && !c.dead);
}
function makeChar(id, kind, col) {
  const g = new THREE.Group(); g.rotation.order = 'YXZ';
  const A = buildAvatar(S.looks && S.looks.get(id) || kind === 0 && S.heroes?.length && S.heroes[(col >> 3) % S.heroes.length] || specFor(kind, col, id), GRAD); g.add(A.root);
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
// troca de arma: a antiga desce por um instante e a nova sai do coldre (ou das costas). Na primeira vez, e ao largar a arma, é na hora
const EQ = { down: .13, up: .34 };
function setGun(c, wid) {
  if (c.wid === wid) return; const had = c.wid !== -1 && (c.gun || c.item || c.melHeld) && WD[HANDS[wid]] && !c.dead && !c.downMode; c.wid = wid; c.rlT = -1;
  if (had) { c.eqT = 0; c.eqSwap = true; } else { c.eqSwap = false; c.eqT = 9; mountGun(c); }
}
function mountGun(c) {
  const w = HANDS[c.wid]; c.eqSwap = false; c.hold = w; holdItem(c, w);
  if (c.gun) c.gunHold.remove(c.gun); c.gun = null; c.gunLen = 0;
  if (!WD[w] || !has('armas/' + w) || c.kind === 2) return;
  c.gun = spawn('armas/' + w); c.gunLen = (socket('armas/' + w, 'cano')?.pos[2] ?? .5) + .12; c.gunHold.add(c.gun);   // a coronha fica 12 cm atrás da mão
}
// ponto da arma na mão do personagem, no mundo ('cano', 'ejecao'), ou null sem arma
function gunPoint(c, k, out = new THREE.Vector3()) {
  const s = c && c.gun && c.gun.visible && socket(c.gun.userData.asset, k); if (!s) return null; c.gun.updateWorldMatrix(true, false); return out.set(...s.pos).applyMatrix4(c.gun.matrixWorld);
}
// tiro: coice na arma e no corpo. Devolve a ponta do cano se a arma já está apontada (senão o clarão sai do ponto calculado)
function fireChar(c, kick) {
  if (!c || c.dead) return null; if (c.eqSwap) mountGun(c); c.eqT = 9; const act = c.mo && c.mo.w > .3; cutMove(c);
  const p = !act && !c.downMode && !c.rag && c.g.visible && c.gun && c.gun.visible && gunUp(c.A) ? gunPoint(c, 'cano') : null; kickGun(c.A, kick, c.hold); return p;
}
// recarga e saque do quadro. A recarga começa quando o servidor liga a marca 8 e dura o tempo da arma
function gunTimers(c, st, dt) {
  const on = c.flags & 8 && c.gun; if (on && !(c.rlT >= 0)) c.rlT = 0; else if (!on) c.rlT = -1;
  if (c.rlT >= 0) { const w = c.hold, d = c.kind === 1 ? npcWeapon(w).rl : WD[w]?.rl; c.rlT = c.rlP >= 0 ? c.rlP : c.rlT + dt / (d || 2.2); }
  if (c.eqT < 1) { c.eqT += dt; if (c.eqSwap && c.eqT >= EQ.down) mountGun(c); }
  st.rl = c.rlT; st.eq = c.eqT >= 1 ? 1 : c.eqSwap ? 1 - Math.min(1, c.eqT / EQ.down) : Math.min(1, Math.max(0, (c.eqT - EQ.down) / EQ.up)); st.hold = c.hold;
}
// o que a recarga solta no chão: pente vazio, cápsulas da escopeta
function gunDrops(c) {
  const E = c.A.gev; if (!E || !E.length) return; c.A.gev = null; if (!c.g.visible || !E.includes('drop') || !c.A.magM) return;
  const m = magMesh(c.hold), at = c.A.magM.getWorldPosition(new THREE.Vector3()); m.position.copy(at); c.A.magM.getWorldQuaternion(m.quaternion); S.world.add(m);
  const s = Math.sin(c.ang), co = Math.cos(c.ang); S.parts.push({ m, k: 'mag', vx: -co * R(.3, 1) + s * R(0, .5) + (c.vx || 0) * .5, vy: R(-.6, .4), vz: s * R(.3, 1) + co * R(0, .5) + (c.vz || 0) * .5, sx: R(-7, 7), sz: R(-7, 7), fl: c.floorY ?? (c.y || 0) });
}
// ações curtas (soco, chute, arremesso, usar)
const ACT = { 'attack-melee-right': ['punch', .32], 'attack-kick-right': ['kick', .45], 'interact-right': ['throw', .5] };
function playOnce(c, name) { const a = ACT[name]; if (!a || c.dead) return; c.actN = a[0]; c.actD = a[1]; c.actT = 0; }
// morte: o corpo vira ragdoll a partir da pose em que estava (de pé, correndo ou caído no chão)
// info: { dx, dz, force, zone } do evento de morte; sem info (snapshot perdido) cai com um empurrão leve
function killChar(c, force = 1, info = null) {
  if (c.dead) return; stopMove(c); endTrav(c); dropHeld(c); stepBandage(c, false, 0, 99); c.dead = true; c.hitT = 0; c.prone = false; if (c.A.magM) c.A.magM.visible = false; if (c.eqSwap) mountGun(c); setFlash(c, false); c.deathT = 0; c.ring.visible = false; c.fy = .01; c.fvy = Math.min(4, (force || 1) * .45);
  if (c.gun && c.kind === 1) c.gunHold.remove(c.gun);   // a arma do inimigo vira item no chão (evento p+)
  else if (c.gun) { c.gunHold.remove(c.gun); S.FY = c.y || 0; particle('chunk', c.x, S.FY + 1, c.z, R(-2, 2), R(2, 4), R(-2, 2), mat('#2a2a2a'), .2); S.FY = 0; }
  c.blend = null; if (info === 'static') return;   // corpo que já estava no chão quando você entrou
  // O ragdoll novo parte da pose que está na tela. Se o corpo já estava em ragdoll (caiu ferido e levou o tiro
  // final ainda desabando), os ossos estão em coordenadas do mundo com o grupo na origem: mover o grupo agora
  // levaria o corpo para longe (era o "inimigo que some" ao morrer). Só posiciona o grupo quando não há ragdoll.
  if (!c.rag) { const vo = c.vo || ZERO; c.g.position.set(c.x + vo.x, c.y || 0, c.z + vo.z); c.g.rotation.y = c.ang; }
  c.vo = null;
  c.rag = new Ragdoll(c, { dx: info ? info.dx : -Math.sin(c.ang), dz: info ? info.dz : -Math.cos(c.ang), force: info ? info.force : force, zone: info ? info.zone : null, down: false, lying: c.downMode });
}
// capacete arrancado pelo tiro: sai girando, bate no chão e some depois de um tempo, como as cápsulas
function dropHelmet(c, dx = 0, dz = 0, fly = true) {
  const m = c.A.helmet; if (!m) return; c.A.helmet = null;
  if (c.bodyMeshes) c.bodyMeshes = c.bodyMeshes.filter(q => q !== m); m.traverse(q => { if (isBody(q)) q.material = baseMaterial(q); });
  if (!fly) { m.removeFromParent(); return; }
  c.g.updateMatrixWorld(true); S.world.attach(m); m.scale.setScalar(1);
  S.parts.push({ m, k: 'helmet', vx: dx * R(2.5, 4.5) + R(-1, 1), vy: R(3.5, 5), vz: dz * R(2.5, 4.5) + R(-1, 1), sx: R(-14, 14), sz: R(-14, 14), fl: c.floorY ?? (c.y || 0) });
}
// caiu ferido (vivo): ragdoll com músculos até assentar no chão; depois mistura para a pose de caído
function downChar(c, dx, dz, force = 3) {
  if (c.dead || (c.downMode && force < 6)) return; stopMove(c); endTrav(c); c.downMode = true; c.prone = false; c.blend = null; c.lastTrail = null;
  if (c.gun) c.gun.visible = false;
  c.rag = new Ragdoll(c, { dx, dz, force, zone: c.lastZone || null, down: true });
  if (c.bled) { S.FY = c.y || 0; decal(c.x, c.z, R(.9, 1.4), true, bloodOf(c)); S.FY = 0; }
}
// tiro em personagem vivo: tranco no corpo e marca no lugar do acerto
function hitChar(c, zone, dx, dz, dmg, armor) {
  c.lastZone = zone; const s = Math.sin(c.ang), co = Math.cos(c.ang);
  if (!c.dead && !c.downMode) hitImpulse(c, zone, dx * co - dz * s, dx * s + dz * co, dmg, armor);
  if (armor === 2) c.vestOff = true; if (!armor) c.bled = true;
  if (zone && !(armor && zone === 'head')) addWound(c, zone, dx, dz, armor === 1);
}
// parado na beira de um lugar alto: direção do vazio (mundo) ou null. Confere poucas vezes por segundo
const DROP = 1.4, AROUND = [...Array(8)].map((_, i) => [Math.sin(i * PI / 4), Math.cos(i * PI / 4)]);
function edgeNear(c, gy, sp, now) {
  if (gy < DROP || sp > 1.2) return null; if (now < (c.edgeAt || 0)) return c.edge; c.edgeAt = now + 180; let x = 0, z = 0;
  for (const [a, b] of AROUND) if (groundAt(c.x + a * .6, c.z + b * .6, gy, S.obsList) < gy - DROP) { x += a; z += b; }
  const L = Math.hypot(x, z); return L > .5 ? { x: x / L, z: z / L } : null;
}
const ST = {};
function animChar(c, dt) {
  if ((c.flags & 8192) && c.A.helmet) dropHelmet(c, 0, 0, false);   // já estava sem capacete quando apareceu para você
  const ivx = (c.x - c.px) / Math.max(dt, 1e-4), ivz = (c.z - c.pz) / Math.max(dt, 1e-4); c.px = c.x; c.pz = c.z;
  const gy = c.y || 0;
  const floor = c.floorY ?? gy, seen = floor < 0 ? WATER.level : floor;   // dentro da água, o anel e a sombra ficam na superfície
  c.blob.position.set(c.x, seen + .02, c.z); c.blob.material.opacity = .3;
  updateFlash(c, dt);   // vivo de pé ou caído; morto já voltou ao material normal em killChar
  if (c.dead && c.rag) {
    c.rag.update(dt); c.rag.apply(); c.blob.visible = false;
    const pv = c.rag.pelvis, was = c.ragY; c.ragY = pv.y; if (was >= WATER.level && pv.y < WATER.level && !c.sunk && overWater(pv.x, pv.z, Math.min(0, pv.y))) { c.sunk = true; plopFx(pv.x, pv.z, .6, (was - pv.y) / Math.max(dt, 1e-3)); }   // corpo caindo na água
    if (!c.pooled && c.rag.t > 1.1) { c.pooled = true; const p = c.rag.pelvis; S.FY = c.floorY ?? gy; decal(p.x, p.z, R(1.4, 2.1), true, bloodOf(c)); S.FY = 0; }
    return;
  }
  if (c.dead) {
    c.deathT = Math.min(3, (c.deathT || 0) + dt);
    if (c.fy > 0 || c.fvy > 0) { c.fvy -= 20 * dt; c.fy = Math.max(0, c.fy + c.fvy * dt); if (c.fy === 0) c.fvy = 0; }
    if (c.deathT < 1) deadPose(c.A, c.deathT / .42);
    c.g.scale.set(1, 1, 1); c.g.rotation.set(0, c.ang, 0); c.g.position.set(c.x, gy + c.fy, c.z); c.blob.visible = false; return;
  }
  if ((c.flags & 512) && !c.downMode) { c.downMode = true; c.rigDirty = true; if (c.gun) c.gun.visible = false; }   // já estava caído (entrou agora)
  if (c.downMode) { if (c.flags & 512) return animDown(c, dt, ivx, ivz, gy); standUp(c); }
  // deitar e levantar passam pelo agachado: primeiro os joelhos, depois o corpo
  const lie = c.flags & 262144; c.lieT = lie ? (c.lieT || 0) + dt : 0;
  if (lie && !c.prone && (c.cr || 0) > .7) { c.prone = true; c.blend = capturePose(c); c.blend.k = 2.7; }
  else if (!lie && c.prone) { c.prone = false; c.cr = 1; c.blend = capturePose(c); c.blend.k = 3; }
  const tm = c.prone ? '' : travMode(c, gy), trav = tm === 'vault' || tm === 'zip' || tm === 'swim' || tm === 'sink' || tm === 'ladder', heal = !!(c.flags & 65536);   // corpo inteiro tomado pela travessia
  if (c.rigDirty || c.blend) { resetRig(c.A); c.rigDirty = false; }
  // velocidade suavizada: guia passos, inclinação e balanço do corpo
  const kv = 1 - Math.exp(-dt * 12); c.vx = (c.vx || 0) + (Math.max(-12, Math.min(12, ivx)) - (c.vx || 0)) * kv; c.vz = (c.vz || 0) + (Math.max(-12, Math.min(12, ivz)) - (c.vz || 0)) * kv;
  const sp = Math.hypot(c.vx, c.vz), s = Math.sin(c.ang), co = Math.cos(c.ang), fw = c.vx * s + c.vz * co, sd = c.vx * co - c.vz * s;
  c.cr = (c.cr || 0) + (((c.flags & 32) && !(c.flags & 128) ? 1 : 0) - (c.cr || 0)) * Math.min(1, dt * 12);
  const sprint = (c.flags & 256) && sp > 3, slide = c.flags & 128, shoot = (c.shotT || 0) > 0; c.shotT = (c.shotT || 0) - dt;
  if (c.actN) { c.actT += dt; if (c.actT >= c.actD) c.actN = null; }
  ST.vx = c.vx; ST.vz = c.vz; ST.aim = 0; ST.gun = c.gun ? c.gunLen : 0; ST.crouch = c.cr; ST.sprint = sprint; ST.slide = slide; ST.shoot = shoot;
  ST.load = trav ? null : loadOf(c, dt); ST.heaveW = c.heaveW || 0; const balance = c.flags & 4194304 && !shoot && !(c.flags & 8), hands = trav || balance || ST.load || c.flags & (131072 | 32768) || c.actN === 'heave'; if (c.gun) c.gun.visible = !hands && !(c.blend && c.blend.bare && c.blend.t < .7) && !(!shoot && (c.balK || 0) > .25);   // volta à mão só quando o braço já chegou nela
  c.healT = heal ? c.healK >= 0 ? c.healK * HEAL.T : (c.healT || 0) + dt : 0; stepBandage(c, heal, c.healT / HEAL.T, dt); if (c.item) c.item.visible = !hands && !heal && !(c.actN === 'throw' && c.actT > .16);
  if (hands) ST.gun = 0;   // mãos ocupadas: a arma some
  ST.act = c.actN; ST.actT = c.actN ? c.actT / c.actD : 1; ST.zombie = c.A.S.zombie; gunTimers(c, ST, dt); ST.dead = false; ST.limp = c.flags & 1024 ? (c.flags & 2048 ? 1 : -1) : 0;
  // a pose é calculada no espaço do personagem (que já olha para a mira): a velocidade vai para o espaço local
  const lvx = c.vx * co - c.vz * s, lvz = c.vx * s + c.vz * co; ST.vx = lvx; ST.vz = lvz;
  // inclinação do corpo: vai para dentro da pose, para os pés continuarem no chão
  c.lean = (c.lean || 0) + (Math.max(-.12, Math.min(.12, fw * .02)) - (c.lean || 0)) * Math.min(1, dt * 8);
  c.tilt = (c.tilt || 0) + (Math.max(-.1, Math.min(.1, -sd * .02)) - (c.tilt || 0)) * Math.min(1, dt * 8);
  ST.lean = slide ? 0 : c.lean; ST.tilt = c.tilt;
  c.edge = edgeNear(c, gy, sp, performance.now());
  if (trav) { travPose(c, tm, dt, gy); c.pgy = gy; } else { (c.prone ? pronePose : poseAvatar)(c.A, ST, dt); if (!c.prone) travOverlay(c, tm, dt, gy, !!ST.gun || !!ST.load || c.flags & (131072 | 32768)); }
  gunDrops(c); applyAction(c, dt, hands || slide || c.prone || tm === 'air');
  applyReactions(c, c.A, dt); applyGesture(c, dt);
  if (c.blend) { c.blend.t += dt * (c.blend.k || 3); applyBlend(c, c.blend, Math.min(1, c.blend.t)); if (c.blend.t >= 1) c.blend = null; }
  c.pop = Math.max(0, c.pop - dt * 1.2); const p = c.pop;
  c.g.scale.set(1 + p, 1 - p, 1 + p);
  const vo = settleOffset(c, dt * 3, true);   // levantou antes de terminar de escorregar: acerta rápido
  c.g.position.set(c.x + vo.x, gy, c.z + vo.z); c.g.rotation.set(slide ? -.2 : 0, c.ang, 0);
  if (c.ringBase === undefined) c.ringBase = c.ring.material.color.getHex();
  c.ring.material.color.setHex((c.flags & 16) ? 0x56c8ff : c.ringBase); c.ring.position.y = .04 + (seen - gy);
  c.blob.visible = true; const air = Math.max(0, gy - seen); c.blob.scale.setScalar(Math.max(.4, 1 - air * .25));
}

// deslocamento visual que sobrou da queda (ver animDown): diminui pela metade a cada ~0,5 s, só depois que a mistura terminou
const ZERO = { x: 0, z: 0 };
function settleOffset(c, dt, decay) {
  const vo = c.vo; if (!vo) return ZERO;
  if (decay) { const k = Math.exp(-dt * 1.4); vo.x *= k; vo.z *= k; if (Math.abs(vo.x) + Math.abs(vo.z) < .01) c.vo = null; }
  return vo;
}
// pose deitada do quadro (parte do esqueleto neutro): atirando de costas, rastejando ou derrubado
function lyingPose(c, dt) {
  resetRig(c.A); c.rigDirty = false;
  if (c.kind === 1 && c.col === 2 && !((c.gone || 0) & LEG_BITS)) { downPose(c.A, { vx: 0, vz: 0, gun: 0, rl: -1, eq: 1 }, dt); return; }   // infectado só derrubado: fica de costas até levantar
  const crawl = c.kind === 2 || c.col === 2 && c.kind === 1; DS.vx = c.vx || 0; DS.vz = c.vz || 0; DS.gun = c.gun && !crawl ? c.gunLen : 0; DS.zombie = c.A.S.zombie; DS.shoot = (c.shotT || 0) > 0; c.shotT = (c.shotT || 0) - dt; gunTimers(c, DS, dt);
  if (c.gun) c.gun.visible = !crawl && !c.blend;
  if (crawl) crawlPose(c.A, DS, dt); else downPose(c.A, DS, dt);
}
// caído: primeiro o ragdoll (o corpo desaba lutando), depois a pose deitada; civil rasteja de bruços
const DS = {};
function animDown(c, dt, ivx, ivz, gy) {
  c.blob.visible = false; c.ring.position.y = .04; c.ring.visible = !c.rag && c.kind !== 1;
  if (c.rag) {
    c.rag.update(dt); c.rag.apply(); if (!c.rag.settled) return;
    // O ragdoll é só visual e cai para onde o tiro empurrou; o servidor guarda outra posição (os pés, onde a pessoa
    // estava). Se a pose deitada fosse montada direto na posição do servidor, o corpo daria um salto de um metro ou
    // mais. Então medimos a diferença entre o quadril do ragdoll e o quadril da pose deitada e guardamos como um
    // deslocamento visual (c.vo), que vai sumindo devagar: o corpo escorrega suave até o lugar certo.
    const pr = c.rag.pelvis, par = c.g.parent;
    c.g.position.set(c.x, gy, c.z); c.g.rotation.set(0, c.ang, 0); c.g.scale.set(1, 1, 1); lyingPose(c, 0);
    c.g.updateMatrixWorld(true); const hp = par.worldToLocal(c.A.hips.getWorldPosition(new THREE.Vector3()));
    const ox = pr.x - hp.x, oz = pr.z - hp.z, L = Math.hypot(ox, oz), k = L > 2.5 ? 2.5 / L : 1;   // um salto absurdo (rede) não vira arrasto longo
    c.vo = { x: ox * k, z: oz * k };
    c.rag.apply();   // volta o esqueleto para a pose do ragdoll antes de guardá-la na mistura
    c.rag = null; c.blend = captureBlend(c, c.x + c.vo.x, gy, c.z + c.vo.z, c.ang); c.rigDirty = true;
  }
  const kv = 1 - Math.exp(-dt * 8); c.vx = (c.vx || 0) + (Math.max(-4, Math.min(4, ivx)) - (c.vx || 0)) * kv; c.vz = (c.vz || 0) + (Math.max(-4, Math.min(4, ivz)) - (c.vz || 0)) * kv;
  const vo = settleOffset(c, dt, !c.blend);
  c.g.position.set(c.x + vo.x, gy, c.z + vo.z); c.g.rotation.set(0, c.ang, 0); c.g.scale.set(1, 1, 1);
  lyingPose(c, dt);
  gunDrops(c);
  if (c.blend) { c.blend.t += dt * 2.2; applyBlend(c, c.blend, Math.min(1, c.blend.t)); if (c.blend.t >= 1) c.blend = null; }
  // rastro de sangue de quem se arrasta
  const L = c.lastTrail || (c.lastTrail = { x: c.x, z: c.z });
  if (Math.hypot(c.x - L.x, c.z - L.z) > .4) { L.x = c.x; L.z = c.z; S.FY = c.floorY ?? gy; decal(c.x + R(-.15, .15), c.z + R(-.15, .15), R(.25, .5), false, bloodOf(c)); S.FY = 0; }
}
// levantou (reanimado): mistura da pose deitada para a de pé
function standUp(c) {
  c.downMode = false; c.rag = null; c.ring.visible = true; c.blend = capturePose(c); c.rigDirty = true; if (c.gun) c.gun.visible = true; c.react = null;
}

export { makeChar, setKind, setGun, gunPoint, fireChar, playOnce, killChar, downChar, hitChar, dropHelmet, animChar };

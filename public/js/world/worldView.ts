// Monta o mundo recebido do servidor (init): piso, props, decoração, itens e corpos.
import { S } from '../core/state.js';
import * as THREE from 'three';
import { ZONES, PI, TAU } from '/shared/core.js';
import { $, R, pick } from '../core/util.js';
import { scene } from '../render/renderer.js';
import { grimeMats, puddleMats } from '../render/textures.js';
import { exitLight } from '../render/lights.js';
import { FX, SM } from '../render/particles.js';
import { planeGeo, mat, tileM, asphaltM, floor, carpetM, paintM, exitMat } from '../render/materials.js';
import { wAdd, flat, floorAt } from './worldState.js';
import { buildDeco } from './decoViews.js';
import { buildObs } from './propViews.js';
import { bake } from './place.js';
import { linkWalls, resetWalls } from './walls.js';
import { resetSockets } from './sockets.js';
import { makeChar, killChar } from '../characters/characterView.js';
import { addPickup } from '../fx/effects.js';
import { setRoster } from '../net/net.js';
import { toast } from '../ui/hud.js';
import { resetMarks } from '../fx/marks.js';
import { addOccluder } from './occlusion.js';
import { addRooms, roomOf, facadeOf } from './roofs.js';
import { setGone, resetGore } from '../characters/gore.js';
import { resetMovables, syncProps } from './movables.js';
import { resetVehicles } from './vehicles.js';
import { resetOpenables } from './openables.js';
import { KNOCK, addLoose, resetKnocked } from './knocked.js';
import { cutFloor, holed, inPool, poolsIn } from './water.js';

function initWorld(d) {
  scene.remove(S.world); S.world = new THREE.Group(); scene.add(S.world);
  for (const el of S.labels) el.el.remove(); S.labels = [];
  S.obsMap = new Map(); S.obsList = []; S.charMap = new Map(); S.pickMap = new Map(); S.fireMap = new Map(); S.gMap = new Map(); S.rMap = new Map();
  S.parts = []; S.rested = []; S.decals = []; S.grows = []; for (const q of S.stains) q.m.material.dispose(); S.stains = []; S.rings = []; S.tracers = []; S.snaps = []; S.pending = []; S.drive = null; FX.clear(); SM.clear();
  S.fadeList = []; S.rooms = []; S.decoMeshes = []; resetVehicles(); resetKnocked(); resetMovables(); resetOpenables(); resetWalls(); resetSockets(); resetGore(); S.myId = d.you; S.myChar = d.char; S.me = null; S.pools = poolsIn(d.obs);
  for (const c of d.carpets) holed(flat(c.x, c.z, c.w, c.d, carpetM, .004), 1, 1, S.pools);
  resetMarks(); const city = d.floor === 'asphalt'; S.FLOOR = city ? 'asphalt' : 'tile'; floor.material = city ? asphaltM : tileM; S.ZN = d.zones || ZONES.map(z => z.n); S.ZONEZ = d.zoneZ || ZONES;
  const BD = S.BOUNDS = d.bounds || { x0: -20, x1: 20, z0: -82, z1: 82 }; floor.scale.set((BD.x1 - BD.x0 + 20) / 60, (BD.z1 - BD.z0 + 20) / 184, 1); floor.position.x = (BD.x0 + BD.x1) / 2; floor.position.z = (BD.z0 + BD.z1) / 2; cutFloor(); S.LEVEL = d.level || 'galpao'; S.LOOK = d.look || S.LEVEL;
  if (!city) for (let i = 0; i < 8; i++) { flat(-12, -4 - i * 4.4, 6, .12, paintM, .004); flat(12, -4 - i * 4.4, 6, .12, paintM, .004); }
  S.lampLights.forEach(l => scene.remove(l)); S.lampLights = []; S.lampGlows = []; S.lampSpots = []; S.blinkers = [];
  for (let i = 0; i < 8; i++) { const pl = new THREE.PointLight(0xffc27a, 0, 14, 1.3); scene.add(pl); S.lampLights.push(pl); }
  if (city) for (let i = 0; i < Math.round((BD.z1 - BD.z0) / 5); i++) { const m = new THREE.Mesh(planeGeo, pick(puddleMats)); const s = R(1.5, 4.5); m.scale.set(s, s * R(.5, 1), 1); m.rotation.set(-PI / 2, 0, R(0, TAU)); m.position.set(R(BD.x0 + 3, BD.x1 - 3), .01, R(BD.z0, BD.z1)); m.renderOrder = 1; if (!inPool(m.position.x, m.position.z, s / 2)) wAdd(m); }
  S.maxSector = 0; S.sector = 0; if (!d.story) setTimeout(() => toast(S.LEVEL === 'cidade' ? 'Objetivo: chegar à delegacia' : 'Galpão de testes'), 600);
  setExit(d.exit);
  for (let i = 0; i < (city ? 0 : 35); i++) { const m = new THREE.Mesh(planeGeo, pick(grimeMats)); const s = R(1.2, 3.5); m.scale.set(s, s, 1); m.rotation.set(-PI / 2, 0, R(0, TAU)); m.position.set(R(-17, 17), .008, R(-79, 79)); m.receiveShadow = true; if (!inPool(m.position.x, m.position.z, s / 2)) wAdd(m); }
  addContent(d);
  for (const f of d.fires) S.fireMap.set(f[0], { x: f[1], z: f[2], s: f[3], o: f[4] });
  for (const [id, x, z, ang, kind, col, y = 0, skin = 0, bare = 0, gone = 0] of d.dead) { const c = makeChar(id, kind, kind === 0 ? col : skin); Object.assign(c, { x, z, y, px: x, pz: z, ang, flags: bare ? 8192 : 0 }); killChar(c, 0, 'static'); c.fvy = 0; c.fy = 0; setGone(c, gone); }
  syncProps(d.held);
  setRoster(d.roster); $('over').style.display = 'none';
}

// peças de uma fase ou de um setor novo (fase procedural): props, decoração (unida em malhas), pisos, baús e itens
function addContent(d) {
  const pools = poolsIn(d.obs).filter(p => !S.pools.some(q => q.x0 === p.x0 && q.z0 === p.z0)); if (pools.length) { S.pools.push(...pools); cutFloor(); }   // setor novo com água
  for (const f of d.flats || []) holed(flat(f.x, f.z, f.w, f.d, mat(f.c), .006), 1, 1, S.pools);
  addRooms(d.rooms);
  // uma peça com problema não pode impedir as outras de aparecer (senão sobra colisão invisível)
  const built = []; for (const o of d.obs) { try { built.push(buildObs(o)); } catch (e) { console.error('prop', o, e); } }
  linkWalls(built.filter(Boolean));
  // enfeite que um carro derruba ou arremessa: fica solto, com malha própria
  const free = (d.decos || []).filter(D => KNOCK[D.k]);
  for (const D of free) { const a = S.world.children.length; try { buildDeco(D); } catch (e) { console.error('deco', D, e); } const L = S.world.children.slice(a).filter(m => !m.userData.mark); addLoose(D.k, D, L); S.decoMeshes.push(...L.filter(m => !m.isSprite)); if (D.k === 'parasol') { const k = addOccluder(null, L); if (k) k.deco = L; } }
  const TALL = ['awning', 'sign'], tall = (d.decos || []).filter(D => TALL.includes(D.k));   // decoração que pode tapar o personagem: malha própria, para ficar translúcida
  for (const D of tall) { const a = S.world.children.length, L = []; try { buildDeco(D); } catch (e) { console.error('deco', D, e); } bake(S.world.children.slice(a), L); addOccluder(null, L, { roof: D.k === 'sign' && facadeOf(D) || null }); }
  const n0 = S.world.children.length; for (const D of d.decos || []) { if (tall.includes(D) || free.includes(D)) continue; try { buildDeco(D); } catch (e) { console.error('deco', D, e); } }
  const keep = new Set([...S.blinkers, ...S.lampGlows]); bake(S.world.children.slice(n0).filter(o => !keep.has(o) && !o.isInstancedMesh && !o.isSprite && !o.isLight && !(o.material && o.material.blending === THREE.AdditiveBlending)), S.decoMeshes, 40);
  for (const p of d.pickups) addPickup(...p);
  for (const o of built) if (o && o.ring) o.ring.position.y = Math.max(o.y0, floorAt(o.x, o.z, .93)) + .045;   // anel do baú: o piso só fica pronto depois dos props
  for (const o of built) {
    const room = roomOf(o); if (room) { addOccluder(o, o.meshes, { room }); if (o.ring) addOccluder(o, [o.ring], { room }); continue; }   // móvel, baú: conteúdo do ambiente
    if (!['stairs', 'water', 'cable', 'ladder', 'beam', 'post'].includes(o.t) && (o.y0 > .5 || o.h > 1.7)) for (const M of o.pieces || [o.meshes]) addOccluder(o, M);
  }
}
let exitFlat = null;
function setExit(e) {
  S.EXIT = e; if (exitFlat) { exitFlat.parent && exitFlat.parent.remove(exitFlat); exitFlat = null; }
  if (e.z < -1e5) { exitLight.intensity = 0; return; }   // fase procedural: a saída só existe quando a delegacia é montada
  exitFlat = flat(e.x, e.z, 4, 4, exitMat, .02); exitLight.position.set(e.x, 2.5, e.z); exitLight.intensity = 3;
}
function addChunk(d) { addContent(d); if (d.exit) { setExit(d.exit); toast('A delegacia está à frente'); } }

export { initWorld, addChunk };

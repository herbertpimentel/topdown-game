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
import { wAdd, flat } from './worldState.js';
import { buildDeco } from './decoViews.js';
import { buildObs } from './propViews.js';
import { bake } from './kit.js';
import { makeChar, killChar } from '../characters/characterView.js';
import { openCacheFx, addPickup } from '../fx/effects.js';
import { setRoster } from '../net/net.js';
import { toast } from '../ui/hud.js';

function initWorld(d) {
  scene.remove(S.world); S.world = new THREE.Group(); scene.add(S.world);
  for (const el of S.labels) el.el.remove(); S.labels = [];
  S.obsMap = new Map(); S.obsList = []; S.charMap = new Map(); S.pickMap = new Map(); S.fireMap = new Map(); S.gMap = new Map(); S.rMap = new Map();
  S.parts = []; S.rested = []; S.decals = []; S.grows = []; S.rings = []; S.tracers = []; S.snaps = []; S.pending = []; FX.clear(); SM.clear();
  S.EXIT = d.exit; S.myId = d.you; S.myChar = d.char; S.me = null;
  for (const c of d.carpets) flat(c.x, c.z, c.w, c.d, carpetM, .004);
  const city = d.floor === 'asphalt'; floor.material = city ? asphaltM : tileM; S.ZN = d.zones || ZONES.map(z => z.n); S.ZONEZ = d.zoneZ || ZONES;
  const BD = S.BOUNDS = d.bounds || { x0: -20, x1: 20, z0: -82, z1: 82 }; floor.scale.set((BD.x1 - BD.x0 + 20) / 60, (BD.z1 - BD.z0 + 20) / 184, 1); floor.position.x = (BD.x0 + BD.x1) / 2; floor.position.z = (BD.z0 + BD.z1) / 2; S.LEVEL = d.level || 'galpao';
  if (!city) for (let i = 0; i < 8; i++) { flat(-12, -4 - i * 4.4, 6, .12, paintM, .004); flat(12, -4 - i * 4.4, 6, .12, paintM, .004); }
  for (const f of d.flats || []) flat(f.x, f.z, f.w, f.d, mat(f.c), .006);
  S.lampLights.forEach(l => scene.remove(l)); S.lampLights = []; S.lampGlows = []; S.lampSpots = []; S.blinkers = [];
  for (let i = 0; i < 8; i++) { const pl = new THREE.PointLight(0xffc27a, 0, 14, 1.3); scene.add(pl); S.lampLights.push(pl); }
  if (city) for (let i = 0; i < Math.round((BD.z1 - BD.z0) / 5); i++) { const m = new THREE.Mesh(planeGeo, pick(puddleMats)); const s = R(1.5, 4.5); m.scale.set(s, s * R(.5, 1), 1); m.rotation.set(-PI / 2, 0, R(0, TAU)); m.position.set(R(BD.x0 + 3, BD.x1 - 3), .01, R(BD.z0, BD.z1)); m.renderOrder = 1; wAdd(m); }
  S.maxSector = 0; S.sector = 0; setTimeout(() => toast(S.LEVEL === 'cidade' ? 'Objetivo: chegar à delegacia' : 'Galpão de testes'), 600);
  flat(S.EXIT.x, S.EXIT.z, 4, 4, exitMat, .02); exitLight.position.set(S.EXIT.x, 2.5, S.EXIT.z); exitLight.intensity = 3;
  for (let i = 0; i < (city ? 0 : 35); i++) { const m = new THREE.Mesh(planeGeo, pick(grimeMats)); const s = R(1.2, 3.5); m.scale.set(s, s, 1); m.rotation.set(-PI / 2, 0, R(0, TAU)); m.position.set(R(-17, 17), .008, R(-79, 79)); m.receiveShadow = true; wAdd(m); }
  for (const o of d.obs) buildObs(o);
  // decoração não muda durante a partida: vira poucas malhas (por material, em trechos de 40 m)
  const n0 = S.world.children.length; for (const D of d.decos || []) buildDeco(D);
  const keep = new Set([...S.blinkers, ...S.lampGlows]); bake(S.world.children.slice(n0).filter(o => !keep.has(o) && !o.isSprite && !o.isLight && !(o.material && o.material.blending === THREE.AdditiveBlending)), null, null, 40);
  for (const [id, open] of d.caches) if (open) openCacheFx(id, true);
  for (const p of d.pickups) addPickup(...p);
  S.doorList = S.obsList.filter(o => o.t === 'door'); S.fadeList = S.obsList.filter(o => o.t !== 'stairs' && (o.y0 > .5 || o.h > 1.7));
  for (const f of d.fires) S.fireMap.set(f[0], { x: f[1], z: f[2], s: f[3] });
  for (const [id, x, z, ang, kind, col, y = 0, skin = 0] of d.dead) { const c = makeChar(id, kind, kind === 0 ? col : skin); Object.assign(c, { x, z, y, px: x, pz: z, ang }); killChar(c, 0); c.fvy = 0; c.fy = 0; }
  setRoster(d.roster); $('over').style.display = 'none';
}

export { initWorld };

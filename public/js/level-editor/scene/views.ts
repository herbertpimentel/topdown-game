// Transforma peças (prefabs) em objetos three.js com os mesmos construtores da partida: buildLevel monta as caixas e
// buildObs, buildDeco e addRooms criam as malhas. O que só existe como regra (lugares, encontros, pontos de IA) ganha símbolo.
import * as THREE from 'three';
import { S } from '../../core/state.js';
import { loadAssets, spawn, has, sizeOf } from '../../assets/library.js';
import { ASSETS } from '../../assets/assets.js';
import { loadStoryModels } from '../../story/models.js';
import { buildObs } from '../../world/propViews.js';
import { buildDeco } from '../../world/decoViews.js';
import { addRooms } from '../../world/roofs.js';
import { linkWalls, resetWalls } from '../../world/walls.js';
import { flat } from '../../world/worldState.js';
import { mat } from '../../render/materials.js';
import { buildAvatar, poseAvatar, specFor } from '../../characters/avatar.js';
import { unitInfo } from '../prefabInfo.js';
import { buildLevel, PREFABS, supportsTilt } from '/shared/prefabs.js';
import { propRow } from '/shared/propRow.js';
import { setupInteract } from '/shared/interactables.js';
import { rng } from '/shared/math.js';
import { WD } from '/shared/weapons.js';

export const loadLibrary = onStep => Promise.all([loadAssets(onStep), loadStoryModels()]);
const ids = { prop: 1, pickup: 1 };
export const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
// enquanto f roda, o mundo do jogo é o grupo dado e o sorteio é sempre o mesmo (o visual não muda a cada reconstrução)
function within(group, seed, f) {
  const world = S.world, random = Math.random; S.world = group; Math.random = rng(seed);
  S.fadeList = []; S.lampGlows = []; S.lampSpots = []; S.blinkers = []; S.emitters = []; S.floors = []; S.rooms = []; S.obsMap = new Map(); S.obsList = [];
  try { return f(); } finally { S.world = world; Math.random = random; }
}

/* ---------- símbolos ---------- */
const COLORS = { spot: '#4cc3ff', encounter: '#ff7a5c', ai_point: '#b58cff', room: '#c9cdd6', key: '#7fe0ff' };
const lineGeo = new THREE.BufferGeometry().setFromPoints([[-.5, -.5], [.5, -.5], [.5, .5], [-.5, .5], [-.5, -.5]].map(([x, z]) => new THREE.Vector3(x, 0, z))), planeXZ = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
function zone(group, x, y, z, w, d, color, fill = .12) {
  const m = new THREE.Mesh(planeXZ, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: fill, depthWrite: false, side: THREE.DoubleSide })); m.position.set(x, y + .05, z); m.scale.set(w, 1, d); m.renderOrder = 2; group.add(m);
  const l = new THREE.Line(lineGeo, new THREE.LineBasicMaterial({ color, transparent: true, opacity: .9 })); l.position.set(x, y + .06, z); l.scale.set(w, 1, d); l.renderOrder = 3; l.raycast = () => {}; group.add(l);
}
export function textSprite(text, color = '#ffffff') {
  const c = document.createElement('canvas'), g = c.getContext('2d'), font = '600 26px "Segoe UI", system-ui, sans-serif'; g.font = font; const w = Math.ceil(g.measureText(text).width) + 36; c.width = w; c.height = 44;
  g.font = font; g.fillStyle = 'rgba(20,21,24,.86)'; g.beginPath(); g.roundRect(0, 0, w, 44, 9); g.fill(); g.fillStyle = color; g.fillRect(0, 9, 4, 26); g.fillStyle = '#f1f2f4'; g.textBaseline = 'middle'; g.fillText(text, 18, 23);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthTest: false, sizeAttenuation: false, toneMapped: false })); s.userData.ratio = w / 44; s.center.set(.5, 0); s.renderOrder = 20; s.raycast = () => {}; s.userData.label = 1; return s;
}
function addLabel(group, text, color, x, y, z) { const s = textSprite(text, color); s.position.set(x, y, z); group.add(s); }
function figure(group, { x, y = 0, z, ang = 0 }, kind, col, seed, gun = null, look = null) {
  const A = buildAvatar(look || specFor(kind, col, seed % 1e6)), weapon = gun && spawn('armas/' + (has('armas/' + gun) ? gun : 'enemy')); if (weapon) A.gunHold.add(weapon);
  for (let i = 0; i < 12; i++) poseAvatar(A, { vx: 0, vz: 0, aim: 0, gun: weapon ? .75 : 0, hold: gun || '', rl: -1, eq: 1, crouch: 0, zombie: kind === 1 && col === 2 }, .05);
  A.root.position.set(x, y, z); A.root.rotation.y = ang; group.add(A.root);
  const arrow = new THREE.Mesh(arrowGeo, arrowMat); arrow.position.set(x, y + .04, z); arrow.rotation.y = ang; group.add(arrow);
}
const arrowGeo = (() => { const s = new THREE.Shape([[-.22, .5], [.22, .5], [0, .95]].map(p => new THREE.Vector2(...p))); return new THREE.ShapeGeometry(s).rotateX(Math.PI / 2); })(), arrowMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .75, side: THREE.DoubleSide, depthWrite: false });
const flameMat = [new THREE.MeshBasicMaterial({ color: 0xff8a1e, transparent: true, opacity: .8, depthWrite: false }), new THREE.MeshBasicMaterial({ color: 0xffd24a, transparent: true, opacity: .9, depthWrite: false })], flameGeo = new THREE.ConeGeometry(.35, 1, 9).translate(0, .5, 0);
function flame(group, f, y) { for (const [k, m] of [[1, 0], [.55, 1]]) { const q = new THREE.Mesh(flameGeo, flameMat[m]); q.position.set(f.x, y, f.z); q.scale.setScalar(f.s * k); group.add(q); } }
function pickup(group, p, options) {
  let m, y = .12; const key = p.kind.startsWith('q:') && ASSETS.kit['historia/' + p.kind.slice(2)];
  if (key) { m = key.clone(true); const q = key.userData.size; m.scale.setScalar(.5 / Math.max(q.x, q.y, q.z)); }
  else if (WD[p.kind] || has('armas/' + p.kind)) { m = spawn('armas/' + (has('armas/' + p.kind) ? p.kind : 'rifle')); m.scale.setScalar(1.25); y = .22; m.rotation.z = .25; }
  else if (p.kind === 'grenade' && has('armas/granada')) m = spawn('armas/granada');
  else if (has('itens/' + p.kind)) { m = spawn('itens/' + p.kind); y = 0; }
  else m = new THREE.Mesh(new THREE.DodecahedronGeometry(.16), mat('#d8d4c8'));
  m.position.set(p.x, y, p.z); group.add(m);
  const r = new THREE.Mesh(new THREE.RingGeometry(.42, .5, 28).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: key || p.kind.startsWith('q:') ? COLORS.key : '#b7dc7a', transparent: true, opacity: .7, depthWrite: false })); r.position.set(p.x, .05, p.z); group.add(r);
  if (p.kind.startsWith('q:')) addLabel(group, options?.id || '?', COLORS.key, p.x, .9, p.z);
}

/* ---------- montagem ---------- */
const SKIN = { police: 0, militia: 1, rebel: 3 }, revive = o => o && o.hp === 'Infinity' ? { ...o, hp: Infinity } : o || {};
// rows: [[prefab, x, z, opções]] em coordenadas do mundo. Devolve { group, roof, glows, spots, obs }
export function buildRows(rows, seed) {
  const group = new THREE.Group(), roof = new THREE.Group(), out = { group, roof, glows: [], spots: [], obs: [], half: null }; group.add(roof);
  const known = rows.filter(r => PREFABS[r[0]]), missing = rows.filter(r => !PREFABS[r[0]]);
  for (const [k, x, z] of missing) { const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat('#c04ac0')); m.position.set(x, .5, z); group.add(m); addLabel(group, k, '#c04ac0', x, 1.4, z); }
  const L = buildLevel({ place: known.map(([k, x, z, o]) => [k, x, z, revive(o)]), start: {}, exit: {} }, seed % 1e9 | 0, ids); ids.prop = L.nextObs; ids.pickup = L.nextPk;
  const safe = (what, f) => { try { f(); } catch (e) { console.error('editor:', what, e); } };
  within(group, seed, () => {
    for (const f of L.flats) flat(f.x, f.z, f.w, f.d, mat(f.c), .006);
    for (const o of L.obs) safe(o.t, () => { const q = buildObs(propRow(setupInteract(o)), true); if (q) out.obs.push(q); if (q?.ring) q.ring.raycast = () => {}; });
    for (const d of L.decos) safe(d.k, () => { buildDeco(d, supportsTilt(d.k)); out.half ||= d.half; });
    out.glows = S.lampGlows.slice(); out.spots = S.lampSpots.slice();
  });
  if (L.rooms.length) within(roof, seed, () => safe('telhado', () => addRooms(L.rooms)));
  for (const [k, x, z, o] of known) {
    const p = PREFABS[k], y = o?.y || 0;
    if (p.ent === 'room') zone(group, x, y, z, ...((o?.rot || 0) & 1 ? [o.d || 6, o.w || 6] : [o?.w || 6, o?.d || 6]), COLORS.room, .05);
    if (p.ent === 'pt') { const m = new THREE.Mesh(new THREE.ConeGeometry(.28, .6, 4).rotateX(Math.PI).translate(0, .9, 0), mat(COLORS.ai_point)); m.position.set(x, y, z); group.add(m); addLabel(group, [o?.uses].flat().filter(Boolean).join(', ') || 'ponto de IA', COLORS.ai_point, x, y + 1.5, z); }
  }
  for (const [id, s] of Object.entries(L.spots)) { zone(group, s.x, s.y || 0, s.z, s.w, s.d, COLORS.spot); addLabel(group, id, COLORS.spot, s.x, (s.y || 0) + .4, s.z); }
  for (const s of L.encounters) { zone(group, s.x, 0, s.z, s.w, s.d, COLORS.encounter, .08); addLabel(group, s.id || 'encontro', COLORS.encounter, s.x, .4, s.z); }
  L.enemies.forEach((e, i) => {
    const U = unitInfo(e.arch), inf = U ? U.role === 'infectado' : e.inf, calm = U && ['civil', 'aliado'].includes(U.role);
    figure(group, e, calm ? U.role === 'aliado' ? 3 : 2 : 1, calm ? 0 : inf ? 2 : SKIN[U?.root || e.arch] ?? 1, seed + i * 31, inf || U?.role === 'civil' ? null : [e.w].flat()[0] || 'enemy', U?.look);
  });
  for (const [k, x, z, o] of known) if (k === 'character') { const id = o?.arch || PREFABS[k].arch, U = unitInfo(id); addLabel(group, U ? U.n.replace(' (personagem)', '') : id + '?', U ? '#e8e9ec' : '#ff6b6b', x, (o?.y || 0) + 2.1, z); }
  L.neutrals.forEach((e, i) => figure(group, e, 2, 0, seed + i * 31));
  for (const e of L.npcs) { figure(group, e, 2, 0, hash(String(e.id))); addLabel(group, e.id || '?', '#ffd36b', e.x, (e.y || 0) + 2.1, e.z); }
  for (const p of L.pickups) safe('item', () => pickup(group, p, known.find(r => r[1] === p.x && r[2] === p.z)?.[3]));
  for (const f of L.fires) flame(group, f, L.obs.find(o => o.x === f.x && o.z === f.z)?.h * .6 || 0);
  group.traverse(m => { if (m.isSprite && !m.userData.label) m.raycast = () => {}; if (m.userData.mark) m.raycast = m.isInstancedMesh ? m.raycast : () => {}; });
  return out;
}
export function buildMarker(kind) {
  const group = new THREE.Group();
  if (kind === 'start') { figure(group, { x: 0, z: 0, ang: Math.PI }, 0, 0, 1); const r = new THREE.Mesh(new THREE.RingGeometry(.6, .72, 36).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#5ad1ff', transparent: true, opacity: .9, depthWrite: false })); r.position.y = .05; group.add(r); addLabel(group, 'Jogador', '#5ad1ff', 0, 2.1, 0); }
  else { zone(group, 0, 0, 0, 4, 4, '#58ff9a', .28); addLabel(group, 'Saída', '#58ff9a', 0, .5, 0); }
  return { group, roof: null, glows: [], spots: [], obs: [] };
}
// quinas e pontas entre paredes vizinhas: dependem do conjunto, então são refeitas juntas a cada mudança.
// list: [{ o, dx, dz }] com o deslocamento de quem mudou de lugar sem ser reconstruído
export function buildJoints(list) {
  const group = new THREE.Group();
  within(group, 1, () => { resetWalls(); const L = list.map(({ o, dx, dz }) => ({ ...o, x: o.x + dx, z: o.z + dz, meshes: [], occ: null })); for (const o of L) { S.obsMap.set(o.id, o); S.obsList.push(o); } linkWalls(L); });
  group.traverse(m => { m.raycast = () => {}; }); return group;
}
// geometrias de fileiras são próprias da peça; as dos modelos são divididas entre todas as cópias e ficam
export function disposeView(group) { group.traverse(m => { if (m.userData.baked) m.geometry.dispose(); if (m.userData.label) { m.material.map.dispose(); m.material.dispose(); } if (m.isInstancedMesh) m.dispose(); }); }
export { sizeOf };

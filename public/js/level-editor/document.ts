// Documento do editor: o mapa como dados imutáveis e as operações que o alteram. Cada operação devolve um documento novo
// e reaproveita as partes que não mudaram, então o histórico é só uma lista de referências e a cena sabe o que refazer.
//
// Escopo: null edita o mundo; o id de uma edificação edita o interior dela. Fora daqui, as posições são sempre do mundo:
// quem converte para o espaço da edificação são estas funções. É isso que faz as mesmas ferramentas valerem nos dois.
import { PREFABS, supportsTilt } from '../../../shared/prefabs.js';
import { tiltAround } from '../../../shared/tilt.js';
import { exportLevel, buildingEdges, buildingFloor, buildingPrefabs, objectPrefabs, wallParts } from './format.js';
import { normalizeLayers } from './layers.js';
import { repeatPlace, repeatOffsets, validRepeat, defaultRepeat } from './repeat.js';
import { defaultOptions, headingOf, labelOf, sizeOf, tiltOf, turnMode, withHeading, withTilt, NEEDS_ID } from './prefabInfo.js';

export const uid = () => globalThis.crypto.randomUUID();
const r3 = v => Math.round(v * 1000) / 1000 || 0;
export const NO_EXIT = -1e5;   // saída com z menor que isto não existe no mapa (a história ou a fase procedural decide)
export const hasExit = doc => doc.level.exit.z > NO_EXIT;

/* ---------- abrir, criar e gravar ---------- */
export function newDocument(id = 'novo_level', name = 'Novo mapa') {
  return fromEditor({ id, name, look: 'cidade', floor: 'asphalt', env: [17.5, 'clear'], zones: ['Mapa'], zoneZ: [], bounds: { x0: -30, x1: 30, z0: -30, z1: 30 }, start: { x: 0, z: 10 }, exit: { x: 0, z: -10 }, place: [] }, { basePlace: [], buildings: [] });
}
export function fromEditor(level, editor, meta = editor) {
  const e = normalizeLayers({ basePlace: structuredClone(editor.basePlace), buildings: structuredClone(editor.buildings || []) }, meta);
  const { place, editor: _, ...rest } = level;
  return {
    level: structuredClone(rest), layers: e.layers, activeLayer: e.activeLayer, markerLayers: e.markerLayers,
    items: e.basePlace.map((p, i) => ({ id: uid(), kind: p[0], x: p[1], z: p[2], options: p[3] || {}, layer: e.baseLayers[i], repeat: e.baseRepeats[i], name: e.baseNames[i] })),
    buildings: e.buildings.map(b => ({
      ...b, id: b.id || uid(), walls: (b.walls || []).map(w => ({ ...w, id: w.id || uid() })), openings: (b.openings || []).map(o => ({ ...o, id: o.id || uid() })),
      objects: (b.objects || []).map(o => ({ ...o, id: o.id || uid(), options: o.options || {} }))
    }))
  };
}
export function fromFile(data) {
  if (!Array.isArray(data?.place) || !data.start || !data.exit) throw new Error('O arquivo precisa conter place, start e exit.');
  const meta = data.editor;
  if (meta && (!Array.isArray(meta.buildings) || !Number.isInteger(meta.baseCount) || meta.baseCount < 0 || meta.baseCount > data.place.length)) throw new Error('Os metadados do editor são inválidos.');
  return fromEditor(data, { basePlace: data.place.slice(0, meta?.baseCount ?? data.place.length), buildings: meta?.buildings || [] }, meta || {});
}
// forma intermediária, a mesma do rascunho e de format.js
export function toEditor(doc) {
  return {
    basePlace: doc.items.map(i => Object.keys(i.options).length ? [i.kind, i.x, i.z, i.options] : [i.kind, i.x, i.z]),
    baseLayers: doc.items.map(i => i.layer), baseRepeats: doc.items.map(i => i.repeat || null), baseNames: doc.items.map(i => i.name || ''),
    buildings: doc.buildings, layers: doc.layers, activeLayer: doc.activeLayer, markerLayers: doc.markerLayers
  };
}
export const toFile = doc => exportLevel({ ...doc.level, place: [] }, toEditor(doc));

/* ---------- geometria ---------- */
const quarter = (x, z, r) => { for (let i = 0; i < ((r % 4) + 4) % 4; i++) [x, z] = [-z, x]; return { x, z }; };
export const toLocal = (b, x, z) => quarter(x - b.x, z - b.z, 4 - (b.rot || 0));
export const toWorld = (b, x, z) => { const q = quarter(x, z, b.rot || 0); return { x: q.x + b.x, z: q.z + b.z }; };
// vetor girado em graus, no sentido horário visto de cima
export const turn = (x, z, deg) => { const t = deg * Math.PI / 180, c = Math.cos(t), s = Math.sin(t); return { x: x * c - z * s, z: x * s + z * c }; };
const inside = (b, p, m = 1e-6) => Math.abs(p.x) <= b.w / 2 + m && Math.abs(p.z) <= b.d / 2 + m;
export const buildingOf = (doc, scope) => scope ? doc.buildings.find(b => b.id === scope) || null : null;
export const wallsOf = b => [...buildingEdges(b), ...b.walls];
const wallLength = w => Math.hypot(w.c.x - w.a.x, w.c.z - w.a.z);

/* ---------- entidades ---------- */
// descrição uniforme do que é editável no escopo. src e key dizem à cena se o visual precisa ser refeito
const memo = new WeakMap();
const nameOf = i => i.name || i.options.id || i.options.sid || labelOf(i.kind);
export function entitiesOf(doc, scope = null) {
  let by = memo.get(doc); if (!by) memo.set(doc, by = new Map());
  let map = by.get(scope); if (map) return map;
  map = new Map(); by.set(scope, map); const b = buildingOf(doc, scope), add = e => map.set(e.id, e);
  if (!b) {
    for (const i of doc.items) add({ id: i.id, type: 'item', kind: i.kind, name: nameOf(i), layer: i.layer, x: i.x, y: i.options.y || 0, z: i.z, heading: headingOf(i.kind, i.options), turn: turnMode(i.kind), tilt: supportsTilt(i.kind) ? tiltOf(i.options) : null, options: i.options, repeat: i.repeat, size: sizeOf(i.kind, i.options), src: i, key: '' });
    for (const q of doc.buildings) add({ id: q.id, type: 'building', kind: 'edificacao', name: q.name, layer: q.layer, x: q.x, y: q.elevation || 0, z: q.z, heading: (q.rot || 0) * 90, turn: 'quarter', options: {}, size: { w: q.w, h: q.height, d: q.d }, src: q, key: '' });
    for (const m of ['start', 'exit']) if (m === 'start' || hasExit(doc)) {
      const p = doc.level[m]; add({ id: m, type: 'marker', kind: m, name: m === 'start' ? 'Jogador' : 'Saída', layer: doc.markerLayers[m], x: p.x, y: p.y || 0, z: p.z, heading: 0, turn: 'none', options: {}, size: m === 'start' ? { w: .8, h: 1.8, d: .8 } : { w: 4, h: .1, d: 4 }, src: p, key: '' });
    }
    return map;
  }
  const key = [b.x, b.z, b.rot, b.elevation].join(), r = (b.rot || 0) * 90, y = b.elevation || 0, d = b.thickness || .3;
  for (const o of b.objects) {
    const p = toWorld(b, o.x, o.z);
    add({ id: o.id, type: 'object', kind: o.kind, name: nameOf(o), layer: o.layer, x: p.x, y: y + (o.options.y || 0), z: p.z, heading: (headingOf(o.kind, o.options) + r) % 360, turn: turnMode(o.kind), tilt: supportsTilt(o.kind) ? tiltOf(o.options) : null, options: o.options, repeat: o.repeat, size: sizeOf(o.kind, o.options), src: o, key });
  }
  b.walls.forEach((w, i) => {
    const p = toWorld(b, (w.a.x + w.c.x) / 2, (w.a.z + w.c.z) / 2);
    add({ id: w.id, type: 'wall', kind: 'parede', name: `Parede ${i + 1}`, layer: b.layer, x: p.x, y, z: p.z, heading: ((w.a.z === w.c.z ? 0 : 90) + r) % 360, turn: 'none', options: {}, size: { w: wallLength(w), h: b.height, d }, src: b, key: w.id });
  });
  for (const o of b.openings) {
    const w = wallsOf(b).find(q => q.id === o.wall); if (!w) continue; const k = o.at / wallLength(w), p = toWorld(b, w.a.x + (w.c.x - w.a.x) * k, w.a.z + (w.c.z - w.a.z) * k);
    add({ id: o.id, type: 'opening', kind: o.kind, name: labelOf(o.kind), layer: b.layer, x: p.x, y, z: p.z, heading: ((w.a.z === w.c.z ? 0 : 90) + r) % 360, turn: 'none', options: {}, size: { w: o.width, h: b.height, d }, src: b, key: o.id });
  }
  return map;
}
export const entity = (doc, scope, id) => entitiesOf(doc, scope).get(id) || null;

// peças (prefabs em coordenadas do mundo) que desenham uma entidade
export function rowsOf(doc, scope, e) {
  if (e.type === 'item') { const p = [e.kind, e.src.x, e.src.z, e.src.options]; return [p, ...repeatPlace(p, e.src.repeat)]; }
  if (e.type === 'building') return buildingPrefabs(e.src);
  const b = buildingOf(doc, scope); if (!b) return [];
  if (e.type === 'object') return objectPrefabs(b, e.src);
  if (e.type === 'wall') return wallParts(b, b.walls.find(w => w.id === e.id)).filter(p => !p.opening).map(p => p.prefab);
  if (e.type === 'opening') { const o = b.openings.find(q => q.id === e.id); return wallParts(b, wallsOf(b).find(w => w.id === o.wall)).filter(p => p.opening === e.id).map(p => p.prefab); }
  return [];
}
// casca da edificação aberta (contorno e piso, sem telhado): é cenário, não se seleciona
export const shellRows = b => [...buildingEdges(b).flatMap(w => wallParts(b, w).filter(p => !p.opening).map(p => p.prefab)), ...buildingFloor(b).filter(p => p[0] !== 'room')];

/* ---------- edição ---------- */
const mapBuilding = (doc, id, f) => ({ ...doc, buildings: doc.buildings.map(b => b.id === id ? f(b) : b) });
// aplica F[tipo](objeto, descrição) às entidades pedidas. A função devolve o objeto novo, o mesmo (não muda) ou null (apaga)
function edit(doc, scope, ids, F) {
  const set = new Set(ids), E = entitiesOf(doc, scope);
  const run = (list, f) => {
    if (!f) return list; let changed = false; const out = [];
    for (const q of list) { const n = set.has(q.id) ? f(q, E.get(q.id)) : q; if (n !== q) changed = true; if (n) out.push(n); }
    return changed ? out : list;
  };
  if (!scope) {
    let level = doc.level; for (const m of ['start', 'exit']) if (set.has(m) && F.marker && E.has(m)) level = { ...level, [m]: F.marker(level[m], E.get(m)) };
    const items = run(doc.items, F.item), buildings = run(doc.buildings, F.building);
    return level === doc.level && items === doc.items && buildings === doc.buildings ? doc : { ...doc, level, items, buildings };
  }
  const old = buildingOf(doc, scope); if (!old) return doc;
  const walls = run(old.walls, F.wall), gone = new Set(old.walls.filter(w => !walls.some(q => q.id === w.id)).map(w => w.id)), objects = run(old.objects, F.item);
  let openings = run(old.openings, F.opening); if (gone.size) openings = openings.filter(o => !gone.has(o.wall));
  return walls === old.walls && openings === old.openings && objects === old.objects ? doc : mapBuilding(doc, scope, b => ({ ...b, walls, openings, objects }));
}
const opts = (o, patch) => { const n = { ...o, ...patch }; for (const k in n) if (n[k] === undefined) delete n[k]; return n; };
const setY = (o, y) => opts(o, { y: r3(y) || undefined });
function fits(b, o) {
  const w = wallsOf(b).find(q => q.id === o.wall); if (!w || o.at - o.width / 2 < -1e-6 || o.at + o.width / 2 > wallLength(w) + 1e-6) return false;
  return !b.openings.some(q => q.id !== o.id && q.wall === o.wall && Math.abs(q.at - o.at) < (q.width + o.width) / 2 - 1e-6);
}
const along = (b, o, x, z) => { const w = wallsOf(b).find(q => q.id === o.wall), v = quarter(x, z, 4 - (b.rot || 0)); return r3(o.at + (v.x * (w.c.x - w.a.x) + v.z * (w.c.z - w.a.z)) / wallLength(w)); };

// desloca pelo mundo. No interior, nada sai da edificação
export function moveBy(doc, scope, ids, d) {
  const dx = d.x || 0, dy = d.y || 0, dz = d.z || 0; if (!dx && !dy && !dz) return doc;
  const b = buildingOf(doc, scope), v = b ? quarter(dx, dz, 4 - (b.rot || 0)) : { x: dx, z: dz }, clamp = (n, m) => Math.max(-m / 2, Math.min(m / 2, n));
  return edit(doc, scope, ids, {
    item: o => ({ ...o, x: r3(b ? clamp(o.x + v.x, b.w) : o.x + v.x), z: r3(b ? clamp(o.z + v.z, b.d) : o.z + v.z), options: dy ? setY(o.options, (o.options.y || 0) + dy) : o.options }),
    building: o => ({ ...o, x: r3(o.x + dx), z: r3(o.z + dz), elevation: r3((o.elevation || 0) + dy) }),
    marker: o => ({ ...o, x: r3(o.x + dx), z: r3(o.z + dz), ...(dy || o.y ? { y: r3((o.y || 0) + dy) } : {}) }),
    wall: w => { const n = { ...w, a: { x: r3(w.a.x + v.x), z: r3(w.a.z + v.z) }, c: { x: r3(w.c.x + v.x), z: r3(w.c.z + v.z) } }; return inside(b, n.a) && inside(b, n.c) ? n : w; },
    opening: o => { const n = { ...o, at: along(b, o, dx, dz) }; return fits(b, n) ? n : o; }
  });
}
// gira cada um e, com pivot, também a posição em volta dele. deg: sentido horário
export function rotateBy(doc, scope, ids, deg, pivot = null) {
  const b = buildingOf(doc, scope), at = e => { if (!pivot) return { x: e.x, z: e.z }; const q = turn(e.x - pivot.x, e.z - pivot.z, deg); return { x: pivot.x + q.x, z: pivot.z + q.z }; };
  return edit(doc, scope, ids, {
    item: (o, e) => { let p = at(e); if (b) p = toLocal(b, p.x, p.z); return { ...o, x: r3(p.x), z: r3(p.z), options: withHeading(o.kind, o.options, e.heading - (b?.rot || 0) * 90 + deg) }; },
    building: (o, e) => { const p = at(e); return { ...o, x: r3(p.x), z: r3(p.z), rot: (((o.rot || 0) + Math.round(deg / 90)) % 4 + 4) % 4 }; },
    marker: (o, e) => { const p = at(e); return { ...o, x: r3(p.x), z: r3(p.z) }; }
  });
}
export const setHeading = (doc, scope, id, deg) => { const e = entity(doc, scope, id); return e ? rotateBy(doc, scope, [id], deg - e.heading) : doc; };
// inclina cada um em volta do próprio centro. axis: eixo horizontal do mundo { x, z }; deg: regra da mão direita
export function tiltBy(doc, scope, ids, axis, deg) {
  const r = (buildingOf(doc, scope)?.rot || 0) * 90;
  return edit(doc, scope, ids, { item: (o, e) => { if (!e.tilt) return o; const n = tiltAround(-e.heading, e.tilt, axis, deg); return { ...o, options: withTilt(withHeading(o.kind, o.options, -n.yaw - r), n.tilt) }; } });
}
export const setTilt = (doc, scope, id, tilt) => edit(doc, scope, [id], { item: (o, e) => e.tilt ? { ...o, options: withTilt(o.options, tilt) } : o });
// muda medidas; shift é o deslocamento do centro no mundo (para crescer só de um lado)
export function resize(doc, scope, id, size, shift = { x: 0, z: 0 }) {
  const clean = {}; for (const k of ['w', 'h', 'd']) if (size[k] !== undefined) clean[k] = Math.max(.05, r3(size[k]));
  const b = buildingOf(doc, scope);
  return edit(doc, scope, [id], {
    item: (o, e) => { let p = { x: e.x + shift.x, z: e.z + shift.z }; if (b) p = toLocal(b, p.x, p.z); return { ...o, x: r3(p.x), z: r3(p.z), options: { ...o.options, ...clean } }; },
    building: o => { const n = { ...o, x: r3(o.x + shift.x), z: r3(o.z + shift.z), w: Math.max(1, clean.w ?? o.w), d: Math.max(1, clean.d ?? o.d), height: clean.h ?? o.height }; return interiorFits(o, n) ? n : o; },
    opening: o => { const n = { ...o, width: clean.w ?? o.width, at: along(b, o, shift.x, shift.z) }; return fits(b, n) ? n : o; }
  });
}
// ao mudar o tamanho, tudo o que já existe no interior precisa continuar dentro
function interiorFits(old, b) {
  if (!old.interior || (old.w === b.w && old.d === b.d)) return true;
  return b.objects.every(o => inside(b, o)) && b.walls.every(w => inside(b, w.a) && inside(b, w.c)) && b.openings.every(o => fits(b, o));
}
export const patchOptions = (doc, scope, ids, patch) => edit(doc, scope, ids, { item: o => ({ ...o, options: opts(o.options, patch) }) });
export const setOptions = (doc, scope, id, options) => edit(doc, scope, [id], { item: o => ({ ...o, options }) });
export const patchBuilding = (doc, id, patch) => mapBuilding(doc, id, b => ({ ...b, ...patch }));
export const patchLevel = (doc, patch) => ({ ...doc, level: { ...doc.level, ...patch } });
export const rename = (doc, scope, id, name) => edit(doc, scope, [id], { item: o => ({ ...o, name }), building: o => ({ ...o, name: name || o.name }) });
// o jogador não pode ser apagado: todo mapa precisa de um
export function remove(doc, scope, ids) {
  const out = edit(doc, scope, ids, { item: () => null, building: () => null, wall: () => null, opening: () => null });
  return !scope && ids.includes('exit') ? patchLevel(out, { exit: { x: 0, z: -1e6 } }) : out;
}

/* ---------- criar ---------- */
const takenIds = doc => new Set([...doc.items, ...doc.buildings.flatMap(b => b.objects)].map(i => i.options.id).filter(Boolean));
// cria o prefab no ponto do mundo. Devolve [documento, id], ou null se ficar fora da edificação aberta
export function addPrefab(doc, scope, kind, p, options = null) {
  if (!PREFABS[kind]) return null;
  const b = buildingOf(doc, scope), id = uid(), o = { ...defaultOptions(kind, takenIds(doc)), ...options };
  if (p.y) o.y = r3((o.y || 0) + p.y - (b?.elevation || 0)); if (!o.y) delete o.y;
  if (!b) return [{ ...doc, items: [...doc.items, { id, kind, x: r3(p.x), z: r3(p.z), options: o, layer: doc.activeLayer, repeat: null, name: '' }] }, id];
  const q = toLocal(b, p.x, p.z); if (!inside(b, q)) return null;
  const local = withHeading(kind, o, headingOf(kind, o) - (b.rot || 0) * 90);
  return [mapBuilding(doc, b.id, n => ({ ...n, objects: [...n.objects, { id, kind, x: r3(q.x), z: r3(q.z), options: local, layer: doc.activeLayer }] })), id];
}
export function addBuilding(doc, { x, z, w, d }) {
  let n = doc.buildings.length + 1; while (doc.buildings.some(b => b.name === `Edificação ${n}`)) n++;
  const b = { id: uid(), name: `Edificação ${n}`, x: r3(x), z: r3(z), w: r3(w), d: r3(d), height: 3.2, elevation: 0, thickness: .3, floor: '#8fa3a6', rot: 0, interior: false, walls: [], openings: [], objects: [], layer: doc.activeLayer };
  return [{ ...doc, buildings: [...doc.buildings, b] }, b.id];
}
// parede interna entre dois pontos do mundo, alinhada ao eixo mais comprido (coordenadas da edificação)
export function straighten(b, p, q) {
  const clamp = k => ({ x: r3(Math.max(-b.w / 2, Math.min(b.w / 2, k.x))), z: r3(Math.max(-b.d / 2, Math.min(b.d / 2, k.z))) }), a = clamp(toLocal(b, p.x, p.z)), c = clamp(toLocal(b, q.x, q.z));
  if (Math.abs(c.x - a.x) > Math.abs(c.z - a.z)) c.z = a.z; else c.x = a.x; return { a, c };
}
export function addWall(doc, scope, p, q) {
  const b = buildingOf(doc, scope), w = { id: uid(), ...straighten(b, p, q) }; if (wallLength(w) < .5) return null;
  return [mapBuilding(doc, scope, n => ({ ...n, walls: [...n.walls, w] })), w.id];
}
// parede mais próxima de um ponto do mundo e onde a abertura entraria
export function openingAt(doc, scope, kind, p, reach = 1.2) {
  const b = buildingOf(doc, scope), q = toLocal(b, p.x, p.z), width = kind === 'door' ? 1 : 2; let best = null;
  for (const w of wallsOf(b)) {
    const L = wallLength(w), dx = (w.c.x - w.a.x) / L, dz = (w.c.z - w.a.z) / L, t = Math.max(0, Math.min(L, (q.x - w.a.x) * dx + (q.z - w.a.z) * dz)), far = Math.hypot(q.x - w.a.x - dx * t, q.z - w.a.z - dz * t);
    if (far < reach && (!best || far < best.far)) best = { far, w, t, L, dx, dz };
  }
  if (!best || best.L < width) return null;
  const at = r3(Math.max(width / 2, Math.min(best.L - width / 2, Math.round(best.t * 4) / 4))), opening = { id: uid(), wall: best.w.id, at, width, kind }, c = toWorld(b, best.w.a.x + best.dx * at, best.w.a.z + best.dz * at);
  return { opening, ok: fits(b, opening), x: c.x, z: c.z, heading: ((Math.abs(best.dx) > .5 ? 0 : 90) + (b.rot || 0) * 90) % 180 };
}
export function addOpening(doc, scope, kind, p) {
  const hit = openingAt(doc, scope, kind, p); if (!hit?.ok) return null;
  return [mapBuilding(doc, scope, b => ({ ...b, openings: [...b.openings, hit.opening] })), hit.opening.id];
}

/* ---------- copiar ---------- */
export function copy(doc, scope, ids) {
  const E = entitiesOf(doc, scope), L = ids.map(id => E.get(id)).filter(e => e && ['item', 'object', 'building'].includes(e.type)); if (!L.length) return null;
  const x = r3(L.reduce((n, e) => n + e.x, 0) / L.length), z = r3(L.reduce((n, e) => n + e.z, 0) / L.length);
  return { x, z, list: L.map(e => ({ from: e.id, type: e.type === 'building' ? 'building' : 'item', dx: e.x - x, dz: e.z - z, y: e.y, heading: e.heading, layer: e.layer, data: structuredClone(e.src) })) };
}
// cola com o centro em p. Edificação só entra no mundo. Devolve [documento, ids, { original: cópia }] ou null
export function paste(doc, scope, clip, p) {
  if (!clip) return null; const b = buildingOf(doc, scope), ids = [], map = {}, valid = new Set(doc.layers.map(l => l.id)); let out = doc;
  for (const c of clip.list) {
    const x = p.x + c.dx, z = p.z + c.dz, id = uid(), layer = valid.has(c.layer) ? c.layer : doc.activeLayer, data = structuredClone(c.data);
    if (c.type === 'building') {
      if (b) continue; const name = `${data.name.replace(/ \(cópia\)$/, '')} (cópia)`; out = { ...out, buildings: [...out.buildings, { ...data, id, x: r3(x), z: r3(z), layer, name }] };
    } else {
      const q = b ? toLocal(b, x, z) : { x, z }; if (b && !inside(b, q)) continue;
      let options = withHeading(data.kind, data.options || {}, c.heading - (b?.rot || 0) * 90); if (!data.options?.rot && !options.rot) delete options.rot;
      if (NEEDS_ID.includes(data.kind)) options.id = defaultOptions(data.kind, takenIds(out)).id;
      const item = { id, kind: data.kind, x: r3(q.x), z: r3(q.z), options: setY(options, c.y - (b?.elevation || 0)), layer, name: data.name || '', repeat: data.repeat || null };
      out = b ? mapBuilding(out, b.id, n => ({ ...n, objects: [...n.objects, item] })) : { ...out, items: [...out.items, item] };
    }
    ids.push(id); map[c.from] = id;
  }
  return ids.length ? [out, ids, map] : null;
}
export function duplicate(doc, scope, ids, d = { x: 0, z: 0 }) { const c = copy(doc, scope, ids); return c && paste(doc, scope, c, { x: c.x + d.x, z: c.z + d.z }); }

/* ---------- repetição em grade ---------- */
export function setRepeat(doc, scope, id, patch) {
  const b = buildingOf(doc, scope);
  return edit(doc, scope, [id], { item: o => {
    if (patch === null) return { ...o, repeat: null };
    const repeat = { ...(o.repeat || defaultRepeat(o.kind, o.options)), ...patch }; if (!validRepeat(repeat)) return o;
    if (b && !repeatOffsets(repeat).every(f => inside(b, { x: o.x + f.x, z: o.z + f.z }))) return o;
    return { ...o, repeat };
  } });
}
// cada cópia vira um objeto independente
export function explodeRepeat(doc, scope, id) {
  const e = entity(doc, scope, id); if (!e?.repeat) return [doc, [id]];
  const o = e.src, copies = repeatPlace([o.kind, o.x, o.z, o.options], o.repeat).map(p => ({ id: uid(), kind: p[0], x: r3(p[1]), z: r3(p[2]), options: p[3] || {}, layer: o.layer, name: o.name || '', repeat: null }));
  const base = setRepeat(doc, scope, id, null), ids = [id, ...copies.map(c => c.id)];
  return [scope ? mapBuilding(base, scope, b => ({ ...b, objects: [...b.objects, ...copies] })) : { ...base, items: [...base.items, ...copies] }, ids];
}

/* ---------- camadas ---------- */
export const layerOf = (doc, id) => doc.layers.find(l => l.id === id);
export const editable = (doc, e) => { const l = layerOf(doc, e.layer); return !l || (l.visible && !l.locked); };
export function setLayer(doc, scope, ids, layer) {
  const out = edit(doc, scope, ids, { item: o => ({ ...o, layer }), building: o => ({ ...o, layer }) }), marks = scope ? [] : ids.filter(i => i === 'start' || i === 'exit');
  return marks.length ? { ...out, markerLayers: { ...out.markerLayers, ...Object.fromEntries(marks.map(m => [m, layer])) } } : out;
}
export function addLayer(doc) { const l = { id: uid(), name: `Camada ${doc.layers.length + 1}`, visible: true, locked: false }; return { ...doc, layers: [...doc.layers, l], activeLayer: l.id }; }
export const patchLayer = (doc, id, patch) => ({ ...doc, layers: doc.layers.map(l => l.id === id ? { ...l, ...patch } : l) });
export function moveLayer(doc, id, delta) { const L = [...doc.layers], i = L.findIndex(l => l.id === id), j = i + delta; if (j < 0 || j >= L.length) return doc; [L[i], L[j]] = [L[j], L[i]]; return { ...doc, layers: L }; }
// o conteúdo da camada apagada passa para a vizinha
export function removeLayer(doc, id) {
  if (doc.layers.length < 2) return doc; const i = doc.layers.findIndex(l => l.id === id), to = doc.layers[i ? i - 1 : 1].id, swap = o => o.layer === id ? { ...o, layer: to } : o;
  return {
    ...doc, layers: doc.layers.filter(l => l.id !== id), activeLayer: doc.activeLayer === id ? to : doc.activeLayer, markerLayers: Object.fromEntries(Object.entries(doc.markerLayers).map(([k, v]) => [k, v === id ? to : v])),
    items: doc.items.map(swap), buildings: doc.buildings.map(b => ({ ...swap(b), objects: b.objects.map(swap) }))
  };
}

/* ---------- conferência ---------- */
// problemas que quebrariam o mapa no jogo, ou que quase sempre são engano
export function problems(doc) {
  const out = [], L = doc.level, B = L.bounds, seen = new Set(), off = p => B && (p.x < B.x0 || p.x > B.x1 || p.z < B.z0 || p.z > B.z1);
  if (off(L.start)) out.push({ level: 'warn', scope: null, id: 'start', text: 'O jogador está fora dos limites do mapa.' });
  if (hasExit(doc) && off(L.exit)) out.push({ level: 'warn', scope: null, id: 'exit', text: 'A saída está fora dos limites do mapa.' });
  for (const [scope, list] of [[null, doc.items], ...doc.buildings.map(b => [b.id, b.objects])]) for (const i of list) {
    if (!PREFABS[i.kind]) { out.push({ level: 'error', scope, id: i.id, text: `Prefab desconhecido: ${i.kind}` }); continue; }
    if (NEEDS_ID.includes(i.kind) && !i.options.id) out.push({ level: 'error', scope, id: i.id, text: `${labelOf(i.kind)} sem identificador.` });
    for (const [k, v] of [[i.kind, NEEDS_ID.includes(i.kind) && i.kind !== 'key_item' && i.options.id], ['sid', i.options.sid]]) if (v) {
      if (seen.has(k + v)) out.push({ level: 'warn', scope, id: i.id, text: `Identificador repetido: ${v}` }); else seen.add(k + v);
    }
  }
  return out;
}

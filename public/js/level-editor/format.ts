import { repeatPlace, repeatOffsets } from './repeat.js';
import { layerMetadata, normalizeLayers } from './layers.js';
// Converte as entidades do editor em prefabs consumidos pelo jogo.
const transform = (b, x, z) => { for (let i = 0; i < (b.rot || 0); i++) [x, z] = [-z, x]; return [b.x + x, b.z + z]; };
function segment(b, a, c, kind = 'wall', extra = {}) {
  const [x, z] = transform(b, (a.x+c.x)/2, (a.z+c.z)/2), horizontal = Math.abs(a.z-c.z) < 1e-6;
  const len = Math.hypot(c.x-a.x,c.z-a.z);
  if (len < 0.001) return null;
  const rot = ((horizontal ? 0 : 1) + (b.rot || 0)) % 4;
  return [kind, x, z, { w: len, d: b.thickness || .3, h: b.height, y: b.elevation || 0, rot, ...extra }];
}
// Contorno da edificação: quatro paredes com os ids edge0 a edge3.
export function buildingEdges(b) {
  const p = [{x:-b.w/2,z:-b.d/2},{x:b.w/2,z:-b.d/2},{x:b.w/2,z:b.d/2},{x:-b.w/2,z:b.d/2}];
  return p.map((a, i) => ({ id:`edge${i}`, a, c:p[(i+1)%4] }));
}
// Trechos de uma parede: [{ opening: id da abertura ou null, prefab }]. As aberturas que não cabem são ignoradas.
export function wallParts(b, wall) {
  const result = [], add = (opening, prefab) => { if (prefab) result.push({ opening, prefab }); };
  const {a,c} = wall, len = Math.hypot(c.x-a.x,c.z-a.z), ux=(c.x-a.x)/len, uz=(c.z-a.z)/len, at = t => ({x:a.x+ux*t,z:a.z+uz*t});
  const openings = (b.openings || []).filter(o => o.wall === wall.id).sort((p,q)=>p.at-q.at);
  let pos = 0;
  for (const o of openings) {
    const left = o.at-o.width/2, right = o.at+o.width/2;
    if (left < pos - 1e-6 || right > len + 1e-6) continue;
    add(null, segment(b, at(pos), at(left), 'wall', {hp:'Infinity'}));
    add(o.id || true, segment(b, at(left), at(right), o.kind, o.kind === 'door' ? {hinge:-1} : {}));
    pos = right;
  }
  add(null, segment(b, at(pos), c, 'wall', {hp:'Infinity'}));
  return result;
}
export function buildingFloor(b) {
  const base = { w:b.w, d:b.d, y:b.elevation || 0, rot:b.rot || 0 };
  return [['room',b.x,b.z,{...base, h:b.height}], ['floor',b.x,b.z,{...base, c:b.floor || '#8fa3a6'}]];
}
// Um objeto do interior (e as cópias da repetição) em coordenadas do mundo.
export function objectPrefabs(b, o) {
  return [{x:0,y:0,z:0},...repeatOffsets(o.repeat)].map(offset => {
    const [x,z] = transform(b,o.x+offset.x,o.z+offset.z), own = offset.key ? o.repeat?.overrides?.[offset.key] : null;
    return [o.kind,x,z,{...o.options, ...own, y:(b.elevation||0)+(own?.y ?? ((o.options?.y||0)+offset.y)), rot:((own?.rot ?? o.options?.rot ?? 0)+(b.rot||0))%4}];
  });
}
export function buildingPrefabs(b) {
  if (!b.interior) return [['building', b.x, b.z, { w:b.w, d:b.d, h:b.height, y:b.elevation || 0, rot:b.rot || 0 }]];
  return [...[...buildingEdges(b), ...b.walls].flatMap(wall => wallParts(b, wall).map(p => p.prefab)), ...buildingFloor(b), ...(b.objects || []).flatMap(o => objectPrefabs(b, o))];
}
export function exportLevel(level, editor) {
  const out=structuredClone(level); out.place=[...editor.basePlace, ...editor.basePlace.flatMap((item,i)=>repeatPlace(item,editor.baseRepeats?.[i])), ...editor.buildings.flatMap(buildingPrefabs)];
  const copy=normalizeLayers(structuredClone(editor));
  out.editor={version:2,baseCount:editor.basePlace.length,buildings:structuredClone(editor.buildings),...layerMetadata(copy)};
  return out;
}

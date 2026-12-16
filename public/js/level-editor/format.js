// Converte as entidades do editor em prefabs consumidos pelo jogo.
const transform = (b, x, z) => { for (let i = 0; i < (b.rot || 0); i++) [x, z] = [-z, x]; return [b.x + x, b.z + z]; };
function segment(b, a, c, kind = 'wall', extra = {}) {
  const [x, z] = transform(b, (a.x+c.x)/2, (a.z+c.z)/2), horizontal = a.z === c.z;
  const len = Math.hypot(c.x-a.x,c.z-a.z);
  if (len < 0.001) return null;
  const rot = ((horizontal ? 0 : 1) + (b.rot || 0)) % 4;
  return [kind, x, z, { w: len, d: b.thickness || .3, h: b.height, y: b.elevation || 0, rot, ...extra }];
}
export function buildingPrefabs(b) {
  const result = [], add = v => { if (v) result.push(v); };
  if (!b.interior) {
    const [x,z] = transform(b, 0, 0);
    return [['building', x, z, { w:b.w, d:b.d, h:b.height, y:b.elevation || 0, rot:b.rot || 0 }]];
  }
  const edges = [ [{x:-b.w/2,z:-b.d/2},{x:b.w/2,z:-b.d/2}], [{x:b.w/2,z:-b.d/2},{x:b.w/2,z:b.d/2}], [{x:b.w/2,z:b.d/2},{x:-b.w/2,z:b.d/2}], [{x:-b.w/2,z:b.d/2},{x:-b.w/2,z:-b.d/2}] ];
  const walls = [...edges.map(([a,c], i) => ({id:`edge${i}`,a,c})), ...b.walls];
  for (const wall of walls) {
    const {a,c} = wall, len = Math.hypot(c.x-a.x,c.z-a.z), ux=(c.x-a.x)/len, uz=(c.z-a.z)/len;
    const openings = (b.openings || []).filter(o => o.wall === wall.id).sort((p,q)=>p.at-q.at);
    let pos = 0;
    for (const o of openings) {
      const left = o.at-o.width/2, right = o.at+o.width/2;
      if (left < pos || right > len) continue;
      add(segment(b, {x:a.x+ux*pos,z:a.z+uz*pos}, {x:a.x+ux*left,z:a.z+uz*left}, 'wall', {hp:'Infinity'}));
      add(segment(b, {x:a.x+ux*left,z:a.z+uz*left}, {x:a.x+ux*right,z:a.z+uz*right}, o.kind, o.kind === 'door' ? {hinge:-1} : {}));
      pos = right;
    }
    add(segment(b, {x:a.x+ux*pos,z:a.z+uz*pos}, c, 'wall', {hp:'Infinity'}));
  }
  result.push(['room',b.x,b.z,{w:b.w,d:b.d,h:b.height,y:b.elevation||0,rot:b.rot||0}]);
  result.push(['floor',b.x,b.z,{w:b.w,d:b.d,c:b.floor||'#8fa3a6',y:b.elevation||0,rot:b.rot||0}]);
  for (const o of b.objects || []) { const [x,z]=transform(b,o.x,o.z); result.push([o.kind,x,z,{...o.options, y:(b.elevation||0)+(o.options?.y||0), rot:((o.options?.rot||0)+(b.rot||0))%4}]); }
  return result;
}
export function exportLevel(level, editor) {
  const out=structuredClone(level); out.place=[...editor.basePlace, ...editor.buildings.flatMap(buildingPrefabs)];
  out.editor={version:1,baseCount:editor.basePlace.length,buildings:structuredClone(editor.buildings)};
  return out;
}

import { PREFABS } from '../../../shared/prefabs.js';
import { prefabBounds } from './hit.js';
import { isTilted, tiltHalf } from '../../../shared/tilt.js';
import { uprightOf } from './prefabInfo.js';

// A grade inclui o objeto original e limita o total para manter o editor responsivo.
export const MAX_REPEAT_INSTANCES = 500;
// Usa os limites no plano da grade (inclusive a rotação) e a altura do prefab.
export function defaultRepeat(kind, options = {}) {
  const bounds = prefabBounds(kind, options), def = PREFABS[kind] || {};
  const partHeights = (def.parts || []).map(([name, , , partOptions]) => {
    const part = PREFABS[name] || {}, opts = partOptions || {};
    return Number(opts.y ?? opts.y0 ?? part.y0 ?? 0) + Number(opts.h ?? part.h ?? 2);
  });
  const up = isTilted(options.tilt) && uprightOf(kind, options);
  const height = up ? 2 * tiltHalf(options.tilt, up.half)[1] : Number(options.h ?? def.h ?? (partHeights.length ? Math.max(...partHeights) : 2));
  const positive = value => Number.isFinite(value) && value > 0 ? value : 2;
  return { offsetX: positive(bounds.x1 - bounds.x0), offsetY: positive(height), offsetZ: positive(bounds.z1 - bounds.z0), countX: 1, countY: 1, countZ: 1 };
}
export function validRepeat(value) {
  if (!value || typeof value !== 'object') return false;
  return ['X','Y','Z'].every(axis => Number.isFinite(value['offset'+axis]) && value['offset'+axis] > 0 && Number.isInteger(value['count'+axis]) && value['count'+axis] >= 1) && value.countX * value.countY * value.countZ <= MAX_REPEAT_INSTANCES;
}
export function repeatOffsets(repeat) {
  if (!validRepeat(repeat)) return [];
  const offsets = [];
  for (let x=0;x<repeat.countX;x++) for (let y=0;y<repeat.countY;y++) for (let z=0;z<repeat.countZ;z++) {
    if (x || y || z) { const key=`${x},${y},${z}`; if (!repeat.excluded?.[key]) offsets.push({x:x*repeat.offsetX+(repeat.positions?.[key]?.x||0),y:y*repeat.offsetY,z:z*repeat.offsetZ+(repeat.positions?.[key]?.z||0),key}); }
  }
  return offsets;
}
export function repeatPlace(item, repeat) {
  return repeatOffsets(repeat).map(offset => [item[0],item[1]+offset.x,item[2]+offset.z,{...structuredClone(item[3] || {}), ...(offset.y ? {y:(item[3]?.y || 0)+offset.y} : {}), ...structuredClone(repeat.overrides?.[offset.key] || {})}]);
}

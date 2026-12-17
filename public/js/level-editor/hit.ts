import { PREFABS, spanOf } from '../../../shared/prefabs.js';
import { isTilted, tiltHalf } from '../../../shared/tilt.js';
// Testa a projeção no plano do mapa, inclusive as peças de prefabs compostos.
export function hitPrefab(kind, options, x, z, tolerance) {
  options ||= {};
  const r = ((options.rot || 0) % 4 + 4) % 4;
  for (let i=0; i<r; i++) [x,z]=[z,-x];
  const def = PREFABS[kind] || {};
  if (def.parts) return def.parts.some(([name,px,pz,opts]) => hitPrefab(name,opts,x-px,z-pz,tolerance));
  const area = ['spot','room','floor','encounter','building'].includes(kind);
  const w = Number(options.w ?? def.w ?? (kind === 'encounter' ? 6 : area ? 3 : 1));
  const d = Number(options.d ?? def.d ?? (kind === 'encounter' ? 6 : area ? 3 : 1));
  return Math.abs(x) <= Math.max(w/2,tolerance) && Math.abs(z) <= Math.max(d/2,tolerance);
}

// Limites em coordenadas locais para os nos interativos do React Flow.
export function prefabBounds(kind, options = {}) {
  options ||= {}; const def = PREFABS[kind] || {};
  if (def.parts?.length) {
    let x0=Infinity,z0=Infinity,x1=-Infinity,z1=-Infinity;
    for (const [name,x,z,opts] of def.parts) { const b=prefabBounds(name,opts); x0=Math.min(x0,x+b.x0);x1=Math.max(x1,x+b.x1);z0=Math.min(z0,z+b.z0);z1=Math.max(z1,z+b.z1); }
    return rotateBounds({x0,z0,x1,z1},options.rot||0,options.angle||0);
  }
  const area=['spot','room','floor','encounter','building'].includes(kind);
  let w=Number(options.w??def.w??(kind==='encounter'?6:area?3:1)),d=Number(options.d??def.d??(kind==='encounter'?6:area?3:1));
  if(isTilted(options.tilt)&&!def.ent){const [y0,h]=spanOf(kind,options),q=tiltHalf(options.tilt,[w/2,(h-y0)/2,d/2]);w=q[0]*2;d=q[2]*2;}
  return rotateBounds({x0:-w/2,z0:-d/2,x1:w/2,z1:d/2},options.rot||0,options.angle||0);
}
function rotateBounds(b,r,angle=0){let pts=[[b.x0,b.z0],[b.x1,b.z0],[b.x1,b.z1],[b.x0,b.z1]];for(let i=0;i<((r%4)+4)%4;i++)pts=pts.map(([x,z])=>[-z,x]);if(angle){const t=angle*Math.PI/180,c=Math.cos(t),s=Math.sin(t);pts=pts.map(([x,z])=>[x*c-z*s,x*s+z*c]);}return {x0:Math.min(...pts.map(p=>p[0])),x1:Math.max(...pts.map(p=>p[0])),z0:Math.min(...pts.map(p=>p[1])),z1:Math.max(...pts.map(p=>p[1]))};}

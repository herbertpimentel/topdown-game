// Visual de cada prop (obstáculo) do servidor, montado com modelos prontos.
import * as THREE from 'three';
import { S } from '../core/state.js';
import { rng, placeCar, tiltProp } from '/shared/core.js';
import { buildProp } from './propModels.js';
import { rigTurned } from './movables.js';
import { poseCar } from './vehicles.js';
import { moveLights, tiltQuat, yawQuat } from './tilted.js';
import { buildGadget, padlock } from '../story/gadgets.js';

function buildObs(a, showInvisible = false) {
  const [id, x, z, w, d, h, t, vs, y0 = 0, ax = 0, dir = 0, open = 0, hinge = 0, m = 'solid', rot = 0, on = 0, use = 0, model = 0, lock = 0, label = 0, tint = 0, yaw = null, fixed = 0, turn = 0, freeRot = 0, tilt = null] = a, r0 = rng(vs), L = [];
  const o = { id, x, z, w, d, h, t, y0, ax, dir, open: !!open, hinge, m, rot, on, use, model, lock, label, tint, fixed: !!fixed, held: 0, meshes: L }; if (turn & 1) { o.w = d; o.d = w; }
  if (a[26]) o.objectType = a[26];
  if (a[28]) o.visualModel = a[28];
  if (a[29]) o.attachmentRoot = a[29]; if (a[30]) o.parentId = a[30]; if (a[31]) o.light = a[31];
  if (tilt) { o.w = w; o.d = d; o.h = y0 + tilt[3]; }   // montado em pé; inclina no fim
  if (t === 'light' && o.light) {
    const spec = o.light, g = new THREE.Group(), light = spec.type === 'directional' ? new THREE.DirectionalLight(spec.color, spec.intensity) : spec.type === 'spot' ? new THREE.SpotLight(spec.color, spec.intensity, spec.range, (spec.angle || 45) * Math.PI / 180, .3) : new THREE.PointLight(spec.color, spec.intensity, spec.range, 1.3);
    g.position.set(o.x, o.y0, o.z); g.rotation.y = -(o.rot || 0) * Math.PI / 2; g.add(light);
    if (light.target) { light.target.position.set(0, -1, -.35); g.add(light.target); }
    if (showInvisible) { const marker = new THREE.Mesh(new THREE.SphereGeometry(.15, 12, 8), new THREE.MeshBasicMaterial({ color: spec.color, wireframe: true })); g.add(marker); }
    S.world.add(g); L.push(g);
  } else if (t === 'gadget' && !o.visualModel) buildGadget(o, L);   // peça da narrativa (public/js/story/gadgets.js)
  else buildProp(o, L, r0);
  if (yaw !== null) {
    // A rotação adicional já é refletida em yaw no servidor. Para props que
    // também foram girados ao serem carregados, rigTurned aplica esses quartos depois.
    const at = (freeRot || tilt) && !o.car ? yaw - turn * Math.PI/2 : yaw, up = (y0 + o.h) / 2;
    if (tilt) { const now = o.rot; o.rot = tilt[2]; tiltProp(o, tilt, at); o.rot = now; } else placeCar(o, x, z, at);   // o carro pode ter sido virado de frente para trás: vale o giro da fase
    if (o.car) { if (tilt) o.car.lean = { q: tiltQuat(tilt), y: (y0 + o.h) / 2, from: o.car.base.p.y - up }; poseCar(o, x, z, yaw); }
    else if (freeRot || tilt) {
      const pivot=new THREE.Group(), ring=L.filter(m=>m===o.ring);pivot.position.set(x,tilt?up:y0,z);S.world.add(pivot);pivot.updateMatrixWorld(true);
      const M=pivot.matrixWorld.clone().invert(), own=k=>k.o===o;
      for(const m of L) if(m!==o.ring) pivot.attach(m);
      pivot.quaternion.copy(yawQuat(-freeRot*Math.PI/180));
      // o modelo já nasce com os quartos de volta, e a inclinação é no espaço do objeto antes deles
      if(tilt){const Q=yawQuat(-tilt[2]*Math.PI/2);pivot.quaternion.multiply(Q).multiply(tiltQuat(tilt)).multiply(Q.invert());pivot.position.y=(y0+o.h)/2;}
      pivot.updateMatrixWorld(true);moveLights(M.premultiply(pivot.matrixWorld),S.lampSpots.filter(own),S.emitters.filter(own),o.floorGlow);
      L.splice(0,L.length,pivot,...ring);o.freeRot=freeRot;
    }
  }   // carro já dirigido: montado reto, depois girado
  if (lock) padlock(o);
  if (turn) rigTurned(o, turn);
  if (a[27] && !showInvisible) for (const mesh of L) mesh.visible = false;
  S.obsMap.set(id, o); S.obsList.push(o); return o;
}

export { buildObs };

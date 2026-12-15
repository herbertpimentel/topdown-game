// Visual de cada prop (obstáculo) do servidor, montado com modelos prontos.
import { S } from '../core/state.js';
import * as THREE from 'three';
import { PI, TAU, rng, defOf } from '/shared/core.js';
import { geoBox, cylGeo, mat, ringGeo } from '../render/materials.js';
import { wAdd, cube } from './worldState.js';
import { kayBlock, modularBlock, kitPlace, KA, STAIR_R, tileRow, tileGrid, kitFit, skyline, streetLamp } from './kit.js';
import { KIT, ASSETS } from '../assets/assets.js';
import { buildCar, settleCar, openLid } from './vehicles.js';
import { buildFurniture } from './furniture.js';
import { movePart, hinge as turnBy } from './openables.js';

S.blinkers = [];
function buildObs(a) {
  const [id, x, z, w, d, h, t, vs, y0 = 0, ax = 0, dir = 0, open = 0, hinge = 0, m = 'solid', rot = 0, on = 0, use = 0, model = 0] = a, r0 = rng(vs), RR = (lo, hi) => lo + r0() * (hi - lo), pk = arr => arr[r0() * arr.length | 0], L = [];
  const o = { id, x, z, w, d, h, t, y0, ax, dir, open: !!open, hinge, m, rot, on, use, model, meshes: L };
  const hh = h - y0, cy = y0 + hh / 2;
  const D = defOf(o);
  if (D && D.look) buildFurniture(o, D, L);   // móvel que abre (dados em shared/interactables.js)
  else if (t === 'wall' && m === 'solid') { if (!kitFit(KA('building/wall'), x, y0, z, w, hh, d, w >= d ? PI / 2 : 0, L)) cube(x, cy, z, w, hh, d, '#c9b79c', null, L); }
  else if (t === 'wall') {
    // tijolo: fiadas alternadas em dois tons, rodapé e capa de concreto
    const hz = w >= d; if (!kitFit(KA('building/wall'), x, y0, z, w, hh, d, hz ? PI / 2 : 0, L)) cube(x, cy, z, w, hh, d, '#a95a42', null, L);
  }
  else if (t === 'cwall') { if (!kitFit(KA('building/plating-wide'), x, y0, z, w, hh, d, w >= d ? PI / 2 : 0, L)) cube(x, cy, z, w, hh, d, '#bdb7ac', null, L); }
  else if (t === 'window') { tileRow('shop/wall-window', x, 0, z, w, h, Math.max(d, .3), 2, L); }
  else if (t === 'crate') {
    // caixotes do Survival Kit (Kenney) empilhados até a altura do obstáculo
    const n = Math.max(1, Math.round(hh / 1)), sh = hh / n;
    for (let k = 0; k < n; k++) { const ww = w * (k ? RR(.86, .96) : 1), dd = d * (k ? RR(.86, .96) : 1); kitFit(KA(Math.max(ww, dd) > Math.min(ww, dd) * 1.5 ? 'survival/box-large' : 'survival/box'), x + (k ? RR(-.08, .08) : 0), y0 + sh * k, z + (k ? RR(-.08, .08) : 0), ww, sh, dd, (ww > dd * 1.5 ? PI / 2 : 0) + (k ? RR(-.08, .08) : 0), L); }
  } else if (t === 'shelf') {
    // gôndolas do Mini Shop (Kenney), dos dois lados
    const along = w > d, len = along ? w : d, th = along ? d : w, n = Math.max(1, Math.round(len / 1.2)), sl = len / n;
    for (let i = 0; i < n; i++) for (const sd of [-1, 1]) { const of = -len / 2 + sl * (i + .5), px = along ? x + of : x + sd * th / 4, pz = along ? z + sd * th / 4 : z + of; kitFit(KA(pk(['shop/shelf-boxes', 'shop/shelf-bags'])), px, 0, pz, along ? sl : th / 2, hh, along ? th / 2 : sl, (along ? (sd > 0 ? 0 : PI) : (sd > 0 ? PI / 2 : -PI / 2)), L); }
  } else if (t === 'pillar') { if (!kitFit(KA('building/column-wide'), x, y0, z, w, hh, d, 0, L)) cube(x, cy, z, w, hh, d, '#d8cbb3', null, L); }
  else if (t === 'barrier' && w > 2.5 && d > 2.5) { kitFit(KA('suburban/planter'), x, 0, z, w, Math.min(hh, .8), d, 0, L); }
  else if (t === 'barrier' && m === 'wood') { tileRow('furniture/kitchenCabinet', x, 0, z, w, hh, d, .9, L, z > 0 ? PI : 0, x > 0 ? -PI / 2 : PI / 2); }
  else if (t === 'barrier' && KA('roads/construction-barrier')) { const hz = w > d, len = hz ? w : d, n = Math.max(1, Math.round(len / 1.5)); for (let i = 0; i < n; i++) { const of = -len / 2 + (i + .5) * len / n; kitFit(KA('roads/construction-barrier'), hz ? x + of : x, 0, hz ? z : z + of, hz ? len / n : w, hh, hz ? d : len / n, hz ? PI / 2 : 0, L); } }
  else if (t === 'barrier') { const hz = w > d, len = hz ? w : d, n = Math.ceil(len / 1.1); for (let i = 0; i < n; i++) { const of = -len / 2 + (i + .5) * len / n, sw = hz ? len / n - .04 : w, sd = hz ? d : len / n - .04; cube(hz ? x + of : x, hh / 2 - .02, hz ? z : z + of, sw, hh - .05, sd, '#d6d0c4', null, L); cube(hz ? x + of : x, hh - .03, hz ? z : z + of, sw * .98, .07, sd * .98, '#e0482f', null, L); } }
  else if (t === 'car' || t === 'wreck') {
    const any = pk(KIT.cars), name = model ? 'kay/' + model : any, src = ASSETS.kit[name], m = buildCar(o, src, t === 'wreck', name.slice(4)), b = new THREE.Box3().setFromObject(src), sz = b.getSize(new THREE.Vector3()), hz = w > d;
    const len = hz ? w : d, wid = hz ? d : w, k = Math.min(len / sz.z, wid / sz.x) * 1.02; m.scale.setScalar(k); m.rotation.y = -rot * PI / 2;
    m.position.set(x, -b.min.y * k, z); wAdd(m); L.push(m); if (t === 'wreck') m.traverse(q => { if (q.isMesh) q.material = mat('#2a2522'); }); settleCar(o);
  }
  else if (t === 'container') { kitFit(KA(pk(['industrial/shipping-container-a', 'industrial/shipping-container-b', 'industrial/shipping-container-c'])), x, 0, z, w, hh, d, w > d ? PI / 2 : 0, L); }
  else if (t === 'barrel') { if (!kitFit(KA('survival/barrel'), x, 0, z, w, hh, d, RR(0, TAU), L)) { const m = new THREE.Mesh(cylGeo, mat('#d23a24')); m.position.set(x, .5, z); wAdd(m); L.push(m); } }
  else if (t === 'cache') {
    const put = n => kitFit(KA(n), x, 0, z, w, n.endsWith('open') ? hh * 1.1 : hh, d, w >= d ? PI / 2 : 0, L), shut = put('survival/box-large'); let lid = null;
    movePart(o, 0, a => { if (lid) return; lid = put('survival/box-large-open'); S.world.remove(shut); L.splice(L.indexOf(shut), 1); o.ring.visible = false; });   // troca pelo modelo aberto
    o.ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0x7dffae, transparent: true, opacity: .5, depthWrite: false })); o.ring.rotation.x = -PI / 2; o.ring.scale.setScalar(1.5); o.ring.position.set(x, .03, z); wAdd(o.ring);
  }
  else if (t === 'plat') { tileGrid('building/floor', x, y0, z, w, hh, d, 2, L); }
  else if (t === 'rail') { tileRow('roads/construction-fence', x, y0, z, w, h - y0, d, 1.4, L, PI / 2, 0); }
  else if (t === 'stairs') { const along = ax === 'z'; kitFit(KA('building/stairs-closed'), x, 0, z, w, h, d, along ? (dir > 0 ? STAIR_R : STAIR_R + PI) : (dir > 0 ? STAIR_R + PI / 2 : STAIR_R - PI / 2), L); }
  else if (t === 'door') {
    // porta com dobradiça numa ponta; o painel gira 90° ao abrir
    const hz = w > d, len = hz ? w : d, piv = new THREE.Group();
    piv.position.set(hz ? x + hinge * len / 2 : x, 0, hz ? z : z + hinge * len / 2); wAdd(piv);
    const add = (px, py, pz, sw, sh, sd, c) => { const m = new THREE.Mesh(geoBox, mat(c)); m.scale.set(sw, sh, sd); m.position.set(px, py, pz); m.castShadow = m.receiveShadow = true; piv.add(m); return m; };
    const off = -hinge * len / 2, th = hz ? d : w;
    const dm = KA(pk(['building/door-rotate-square-a', 'building/door-rotate-square-b']));
    if (dm) { const pm = kitFit(dm, hz ? off : 0, 0, hz ? 0 : off, hz ? len - .04 : Math.max(th, .12), hh, hz ? Math.max(th, .12) : len - .04, hz ? PI / 2 : 0); S.world.remove(pm); piv.add(pm); }
    else add(hz ? off : 0, hh / 2, hz ? 0 : off, hz ? len - .04 : th, hh, hz ? th : len - .04, '#7c5a3a');
    piv.userData.part = 1; o.piv = piv; L.push(piv); movePart(o, 0, turnBy(piv, 'y', PI / 2 * hinge * (hz ? 1 : -1)));
  }
  else if (t === 'bldg') { if (S.LEVEL === 'cidade' && w > 3 && d > 3) kayBlock(o, L, r0); else skyline(o, L, r0); }
  else if (t === 'tree') { const src = ASSETS.kit[pk(['nature/tree_oak', 'nature/tree_default', 'nature/tree_detailed', 'suburban/tree-large'])]; kitPlace(src, x, 0, z, 4.6 / src.userData.size.y, RR(0, TAU), L); }
  else if (t === 'roadblock') { const hz = w > d; kitPlace(ASSETS.kit['roads/construction-barrier'], x, 0, z, 8.3, hz ? PI / 2 : 0, L); }
  else if (t === 'fence') { tileRow('roads/construction-fence', x, 0, z, w, h, Math.max(Math.min(w, d), .15), 2, L, PI / 2, 0); }
  else if (t === 'pump') { for (const s of [-1, 1]) kitFit(KA('survival/barrel'), x + s * w / 4, 0, z, w / 2, 1, w / 2, RR(0, TAU), L); }
  else if (t === 'dump') {
    const kay = KA('kay/dumpster'), bin = kitFit(kay || KA('roads/dumpster'), x, 0, z, w, hh, d, kay ? -rot * PI / 2 : w >= d ? PI / 2 : 0, L);
    if (!bin) cube(x, hh / 2, z, w, hh, d, '#2f6a45', null, L); else if (kay && Math.max(w, d) > 1) openLid(o, bin);   // a lixeira com fogo não tem tampa
  }
  else if (t === 'seat') { kitFit(KA('furniture/chair'), x, 0, z, w, hh, d, z > -20 ? 0 : PI, L); }
  else if (t === 'bus') { tileRow('building/plating-wide', x, 0, z, w, hh, d, 2, L, PI / 2, 0); }
  else if (t === 'lamp') { streetLamp(o, L, r0); }
  else if (t === 'lamp_old') { kitFit(KA('roads/light-square'), x, 0, z, .3, h, .8, 0, L); }
  else if (t === 'porch') { tileGrid('roads/tile-high', x, 0, z, w, h, d, 2, L); }
  S.obsMap.set(id, o); S.obsList.push(o); return o;
}

export { buildObs };

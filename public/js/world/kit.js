// Posicionamento de modelos dos kits 3D (encaixe pela caixa), quarteirões e postes.
import { S } from '../core/state.js';
import * as THREE from 'three';
import { PI } from '/shared/core.js';
import { planeGeo } from '../render/materials.js';
import { wAdd, cube } from './worldState.js';
import { KIT, ASSETS } from '../assets/assets.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/* ---------- cidade com kits 3D ---------- */
function kitPlace(src, x, y, z, k, ry, L) {
  // centraliza pelo bbox (x/z) e apoia a base no chão; k pode ser escalar ou [kx, ky, kz]
  if (!src) return null; const m = src.clone(true), K = Array.isArray(k) ? k : [k, k, k], S = src.userData.size, mn = src.userData.min; ry = ry || 0;
  m.scale.set(K[0], K[1], K[2]); m.rotation.y = ry;
  const cx = (mn.x + S.x / 2) * K[0], cz = (mn.z + S.z / 2) * K[2], c = Math.cos(ry), s = Math.sin(ry);
  m.position.set(x - (cx * c + cz * s), y - mn.y * K[1], z - (-cx * s + cz * c)); wAdd(m); if (L) L.push(m); return m;
}
// encaixa o modelo numa caixa w×h×d (já girada): base no chão, centro no meio
const KA = n => ASSETS.kit[n], STAIR_R = window.STAIR_R ?? 0;
// repete um modelo ao longo do lado comprido da caixa (paredes, cercas, gôndolas)
function tileRow(names, x, y, z, w, h, d, unit, L, rx = 0, rz = PI / 2) {
  const hz = w >= d, len = hz ? w : d, n = Math.max(1, Math.round(len / unit)), nm = [].concat(names);
  for (let i = 0; i < n; i++) { const of = -len / 2 + (i + .5) * len / n; kitFit(KA(nm[(Math.random() * nm.length) | 0]), hz ? x + of : x, y, hz ? z : z + of, hz ? len / n : w, h, hz ? d : len / n, hz ? rx : rz, L); }
}
function tileGrid(name, x, y, z, w, h, d, unit, L, ry = 0) {
  const nx = Math.max(1, Math.round(w / unit)), nz = Math.max(1, Math.round(d / unit));
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) kitFit(KA(name), x - w / 2 + (i + .5) * w / nx, y, z - d / 2 + (j + .5) * d / nz, w / nx, h, d / nz, ry, L);
}
function kitFit(src, x, y, z, w, h, d, ry, L, keep) {
  if (!src) return null; const S = src.userData.size, q = Math.abs(Math.sin(ry || 0)) > .5, W = q ? d : w, D = q ? w : d;
  let kx = W / S.x, kz = D / S.z, ky = h ? h / S.y : Math.min(kx, kz);
  if (keep) { const u = Math.min(kx, kz); kx = kz = u; if (!h) ky = u; }
  return kitPlace(src, x, y, z, [kx, ky, kz], ry, L);
}
// quarteirão: preenche a área do prédio com prédios do kit (alturas variadas); bordas finas do mapa crescem para fora
function skyline(o, L, r0) {
  let { x, z, w, d } = o; const pk = arr => arr[r0() * arr.length | 0];
  if (w < 1.6 && Math.abs(x) > 15) { x += Math.sign(x) * 4.5; w = 10; }
  if (d < 1.6 && Math.abs(z) > 70) { z += Math.sign(z) * 4.5; d = 10; }
  cube(x, .08, z, w, .16, d, '#34323a', null, L);
  const nx = Math.max(1, Math.round(w / 6)), nz = Math.max(1, Math.round(d / 6)), cw = w / nx, cd = d / nz, ind = r0() < .35;
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
    const src = ASSETS.kit[pk(ind ? KIT.ind : KIT.com)]; if (!src) continue; const S = src.userData.size;
    let k = Math.min(cw / S.x, cd / S.z) * .97; k = Math.min(k, 11 / S.y); const ry = (r0() < .5 ? 0 : PI) * (S.x > S.z * 1.2 || S.z > S.x * 1.2 ? 1 : (r0() * 4 | 0) / 2);
    kitPlace(src, x - w / 2 + cw * (i + .5), 0, z - d / 2 + cd * (j + .5), k, ry, L);
  }
}

/* ---------- prédios modulares (Kenney Modular Buildings) na escala dos personagens ---------- */
// Cada módulo do kit é um cubo de 1 x 0,63 x 1 com a fachada virada para +z. Na escala 4,8 a porta fica com 2,4 m
// e cada andar com 3 m, na proporção certa para o personagem. Só as células da borda recebem fachada; o miolo fica
// coberto pelo telhado. No fim tudo vira uma malha por material (poucas chamadas de desenho no mapa grande).
const MU = 4.8, FH = 3, MOD = n => ASSETS.kit['modular/' + n];
const GROUND = {
  loja: ['building-window-large', 'building-window-awnings', 'building-door-window', 'building-window-wide', 'building-window-large'],
  casa: ['building-door', 'building-window', 'building-windows', 'building-window-door-window', 'building-window'],
  fundos: ['building-block', 'building-window', 'building-block', 'building-door']
};
const UPPER = [['building-window', 'building-windows'], ['building-window-balcony', 'building-window-sill'], ['building-windows-sills', 'building-window-wide-sill'],
  ['building-windows-round', 'building-window'], ['building-window-left-sill', 'building-window-right-sill'], ['building-window-awnings', 'building-windows-sills']];
const TINTS = ['#ffffff', '#ffe0cc', '#f4d2ff', '#d8e6ff', '#ffe9b0', '#dff2d6', '#ffc9b8', '#e6e0d8'];
const ROOF_DETAIL = ['detail-ac-a', 'detail-ac-b', 'roof-flat-detail-a', 'roof-flat-detail-b', 'roof-flat-detail-c'];
function modPiece(name, x, y, z, along, depth, ry, out) {
  // o módulo tem a origem no centro da base: posiciona direto (sem centrar pelo bbox, que muda com toldos e sacadas)
  const src = MOD(name); if (!src) return; const m = src.clone(true);
  m.scale.set(along, FH / .63, depth); m.rotation.y = ry; m.position.set(x, y, z); wAdd(m); out.push(m);
}
// une as peças em uma malha por material (e por trecho do mapa, se chunk > 0); com tint, o material ganha uma
// cópia própria (cor do prédio e transparência ao esconder)
function bake(parts, L, tint, chunk = 0) {
  const groups = new Map();
  for (const p of parts) {
    p.updateMatrixWorld(true);
    p.traverse(m => {
      if (!m.isMesh || m.isSkinnedMesh) return;
      const geo = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone(); geo.applyMatrix4(m.matrixWorld);
      for (const k of Object.keys(geo.attributes)) if (!['position', 'normal', 'uv'].includes(k)) geo.deleteAttribute(k);
      const key = [m.material.uuid, Object.keys(geo.attributes).sort().join(), chunk ? Math.floor(m.matrixWorld.elements[14] / chunk) : 0].join('|');
      let g = groups.get(key); if (!g) groups.set(key, g = { mt: m.material, geos: [], cast: m.castShadow }); g.geos.push(geo);
    });
    S.world.remove(p);
  }
  for (const { mt, geos, cast } of groups.values()) {
    const geo = geos.length === 1 ? geos[0] : mergeGeometries(geos, false); if (!geo) continue;
    const m2 = tint ? mt.clone() : mt; if (tint) m2.color.multiply(new THREE.Color(tint)); const mesh = new THREE.Mesh(geo, m2);
    mesh.castShadow = cast; mesh.receiveShadow = true; mesh.userData.baked = 1; wAdd(mesh); if (L) L.push(mesh);
  }
}
function modularBlock(o, L, r0) {
  const { x, z, w, d } = o, pk = a => a[r0() * a.length | 0];
  const nx = Math.max(1, Math.round(w / MU)), nz = Math.max(1, Math.round(d / MU)), cw = w / nx, cd = d / nz;
  const big = nx * nz >= 6, floors = o.floors || (big ? 2 + (r0() < .3 ? 1 : 0) : 1 + (r0() < .65 ? 1 : 0)), up = pk(UPPER);
  const kind = o.style || (r0() < .55 ? 'loja' : 'casa'), parts = [], x0 = x - w / 2, z0 = z - d / 2;
  const face = (cx, cz, fx, fz, along, depth, fl) => {
    const ry = Math.atan2(fx, fz), back = fz < 0 && !o.open, list = fl === 0 ? GROUND[back ? 'fundos' : kind] : up;
    modPiece(pk(list), cx, fl * FH, cz, along, depth, ry, parts);
  };
  for (let fl = 0; fl < floors; fl++) {
    for (let i = 0; i < nx; i++) {
      const cx = x0 + cw * (i + .5);
      face(cx, z0 + d - cd / 2, 0, 1, cw, cd, fl);                 // frente (+z, lado da câmera)
      if (nz > 1) face(cx, z0 + cd / 2, 0, -1, cw, cd, fl);         // fundos (-z)
    }
    for (let j = 1; j < nz - 1; j++) {
      const cz = z0 + cd * (j + .5);
      face(x0 + cw / 2, cz, -1, 0, cd, cw, fl);                    // lado oeste
      if (nx > 1) face(x0 + w - cw / 2, cz, 1, 0, cd, cw, fl);      // lado leste
    }
  }
  // telhado único com beiral + caixas de ar e detalhes
  const roof = MOD('roof-flat-top'), top = floors * FH;
  if (roof) { const S0 = roof.userData.size, m = kitPlace(roof, x, top, z, [w * 1.04 / S0.x, 1.6, d * 1.04 / S0.z], 0); if (m) parts.push(m); }
  const nd = Math.min(4, (nx * nz / 2 | 0) + 1);
  for (let i = 0; i < nd; i++) { const src = MOD(pk(ROOF_DETAIL)); if (src) { const m = kitPlace(src, x + (r0() - .5) * (w - 3), top + .2, z + (r0() - .5) * (d - 3), 2.6, (r0() * 4 | 0) * PI / 2); if (m) parts.push(m); } }
  bake(parts, L, o.tint || pk(TINTS));
  o.hv = top + 1;
}

/* ---------- quarteirões com o KayKit City Builder Bits (prédios cartunescos de tijolo, toldos e caixas d'água) ---------- */
// Cada prédio do kit tem a fachada virada para +z e andares de 0,5 unidade: na escala 6 o andar fica com 3 m.
// O quarteirão é preenchido ao longo do lado que dá para a rua; quarteirões fundos ganham uma segunda fileira de costas.
const KS = 6, KAYB = { low: ['A', 'B'], mid: ['C', 'D', 'E', 'F', 'G'] };
const kayB = n => ASSETS.kit[`kay/building_${n}_withoutBase`];
function kayRow(cx, cz, len, dep, ry, alongX, r0, parts) {
  // enche um trecho de comprimento len com prédios do kit, esticando um pouco a largura para fechar sem frestas
  const pick = () => { const g = r0() < .7 ? KAYB.low : KAYB.mid; return kayB(g[r0() * g.length | 0]); };
  const list = []; let used = 0;
  while (used < len - 3) { const src = pick(); if (!src) break; const wd = src.userData.size.x * KS; list.push([src, wd]); used += wd; }
  if (!list.length) return 0; const k = len / used; let off = -len / 2, top = 0;
  for (const [src, wd] of list) {
    const S0 = src.userData.size, a = wd * k, c = off + a / 2; off += a;
    const sx = a / S0.x, sz = dep / S0.z, sy = KS;
    const m = kitPlace(src, alongX ? cx + c : cx, 0, alongX ? cz : cz + c, [sx, sy, sz], ry); if (m) parts.push(m);
    top = Math.max(top, S0.y * sy);
  }
  return top;
}
function kayBlock(o, L, r0) {
  const { x, z, w, d } = o, parts = [];
  // quarteirão encostado na lateral do mapa olha para o centro; o resto olha para a câmera (+z)
  const side = Math.abs(x) >= 18 && d >= w * .8, alongX = !side;
  const len = alongX ? w : d, depth = alongX ? d : w, rows = depth > 15 ? 2 : 1, dep = depth / rows;
  const front = side ? (x > 0 ? -PI / 2 : PI / 2) : 0;
  let top = 0;
  for (let r = 0; r < rows; r++) {
    // fileira 0 = a da frente; a de trás fica de costas
    const s = r === 0 ? 1 : -1, ry = r === 0 ? front : front + PI;
    const off = (depth / 2 - dep / 2) * s;
    const cx = side ? x + (x > 0 ? -off : off) : x, cz = side ? z : z + off;
    top = Math.max(top, kayRow(cx, cz, len, dep, ry, alongX, r0, parts));
  }
  // um por um, e não o quarteirão inteiro numa malha: só fica translúcido o prédio que está na frente do personagem
  o.pieces = parts.map(p => { const M = []; bake([p], M, '#ffffff'); L.push(...M); return M; });
  o.hv = top + 1;
}
// poste com braço apontando para a rua, lâmpada acesa e reflexo no chão molhado
const glowTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.4, 'rgba(255,255,255,.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
S.lampGlows = []; S.lampSpots = [];
function streetLamp(o, L, r0) {
  const dx = Math.abs(o.x) > 3 ? -Math.sign(o.x) : 0, dz = dx ? 0 : 1, kay = ASSETS.kit['kay/streetlight'];
  let tx, tz, ty;
  if (kay) {
    // poste do KayKit: o braço fica no +x local; gira para apontar para a rua e apoia o pé do poste em (o.x, o.z)
    const S0 = kay.userData.size, k = 5.6 / S0.y, arm = S0.x * k, ry = Math.atan2(-dz, dx);
    kitPlace(kay, o.x + dx * arm / 2, 0, o.z + dz * arm / 2, k, ry, L);
    tx = o.x + dx * (arm - .15); tz = o.z + dz * (arm - .15); ty = S0.y * k - .3;
  } else {
    const ry = Math.atan2(-dx, -dz), src = ASSETS.kit[r0() < .5 ? 'roads/light-curved' : 'roads/light-square'], k = 6.4; kitPlace(src, o.x, 0, o.z, k, ry, L);
    tx = o.x + dx * 1.15; tz = o.z + dz * 1.15; ty = src ? src.userData.size.y * k - .35 : 4;
  }
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(.18, 10, 8), new THREE.MeshBasicMaterial({ color: 0xfff0c8 })); bulb.position.set(tx, ty, tz); wAdd(bulb); L.push(bulb);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffc070, transparent: true, opacity: .55, blending: THREE.AdditiveBlending, depthWrite: false })); halo.scale.set(2.2, 2.2, 1); halo.position.set(tx, ty, tz); wAdd(halo); L.push(halo);
  // reflexo comprido no asfalto molhado (estica na direção da câmera)
  const ref = new THREE.Mesh(planeGeo, new THREE.MeshBasicMaterial({ map: glowTex, color: 0xffb860, transparent: true, opacity: .5, blending: THREE.AdditiveBlending, depthWrite: false })); ref.rotation.x = -PI / 2; ref.scale.set(1.6, 6.5, 1); ref.position.set(tx, .03, tz + 2.6); wAdd(ref);
  const pool = new THREE.Mesh(planeGeo, new THREE.MeshBasicMaterial({ map: glowTex, color: 0xffa850, transparent: true, opacity: .35, blending: THREE.AdditiveBlending, depthWrite: false })); pool.rotation.x = -PI / 2; pool.scale.set(7, 7, 1); pool.position.set(tx, .025, tz); wAdd(pool);
  S.lampGlows.push(halo, ref, pool); S.lampSpots.push({ x: tx, y: ty - .2, z: tz });
}
// decoração sem colisão: cones, luz de obra, arbustos, bueiro, papéis, calçada com meio-fio, toldos, letreiros e neon

export { kayBlock, modularBlock, bake, kitPlace, KA, STAIR_R, tileRow, tileGrid, kitFit, skyline, glowTex, streetLamp };

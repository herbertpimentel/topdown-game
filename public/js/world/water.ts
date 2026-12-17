// Água (piscina, canal): abre o buraco no piso, monta paredes, fundo e superfície, e faz as ondas em volta de quem está nela.
// Onde há água, o quanto se afunda e nada: WATER em shared/physics.js.
import * as THREE from 'three';
import { S } from '../core/state.js';
import { PI, WATER } from '/shared/core.js';
import { GRAD, mat, floor } from '../render/materials.js';
import { wAdd } from './worldState.js';
import { ringFx, plopFx, bubbleFx } from '../fx/effects.js';
import { strokeSfx } from '../audio/sfx.js';
import { dv, pv } from '../audio/audio.js';

S.pools = [];
export const poolOf = o => ({ x0: o.x - o.w / 2, x1: o.x + o.w / 2, z0: o.z - o.d / 2, z1: o.z + o.d / 2, y0: o.y0 });
// linhas de rede dos props (propRow) -> retângulos de água
export const poolsIn = rows => rows.filter(a => a[6] === 'water').map(a => poolOf({ x: a[1], z: a[2], w: (a[23] || 0) & 1 ? a[4] : a[3], d: (a[23] || 0) & 1 ? a[3] : a[4], y0: a[8] }));
export const inPool = (x, z, r = 0) => S.pools.some(p => x > p.x0 - r && x < p.x1 + r && z > p.z0 - r && z < p.z1 + r);

/* ---------- buraco no piso ---------- */
// plano deitado (w x d antes da escala) sem os retângulos das águas. As coordenadas de textura continuam as mesmas do plano inteiro
export function holed(m, w, d, pools) {
  const base = m.userData.whole || (m.userData.whole = m.geometry), P = m.position, K = m.scale; if (m.geometry !== base) m.geometry.dispose(); m.geometry = base;
  let R = [[-w / 2, -d / 2, w / 2, d / 2]], cut = false;
  for (const p of pools) {
    const x0 = (p.x0 - P.x) / K.x, x1 = (p.x1 - P.x) / K.x, y0 = -(p.z1 - P.z) / K.y, y1 = -(p.z0 - P.z) / K.y, out = [];
    for (const r of R) {
      const a = Math.max(r[0], x0), b = Math.min(r[2], x1), c = Math.max(r[1], y0), e = Math.min(r[3], y1); if (a >= b || c >= e) { out.push(r); continue; } cut = true;
      if (r[0] < a) out.push([r[0], r[1], a, r[3]]); if (b < r[2]) out.push([b, r[1], r[2], r[3]]); if (r[1] < c) out.push([a, r[1], b, c]); if (e < r[3]) out.push([a, e, b, r[3]]);
    }
    R = out;
  }
  if (!cut) return m; const pos = [], uv = [], nor = [], ix = [];
  for (const [a, c, b, e] of R) { const i = pos.length / 3; for (const [x, y] of [[a, c], [b, c], [b, e], [a, e]]) { pos.push(x, y, 0); nor.push(0, 0, 1); uv.push(x / w + .5, y / d + .5); } ix.push(i, i + 1, i + 2, i, i + 2, i + 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); m.geometry = g; return m;
}
export const cutFloor = (pools = S.pools) => holed(floor, 60, 184, pools);

/* ---------- visual ---------- */
const canvas = (n, f) => { const c = document.createElement('canvas'); c.width = c.height = n; f(c.getContext('2d'), n); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
let tileMat = null, skins = [];
// azulejo miúdo (1 m de textura) e a malha de luz que balança na superfície (repete sem emenda)
const tiles = () => tileMat || (tileMat = new THREE.MeshToonMaterial({ gradientMap: GRAD, map: canvas(128, (g, n) => { g.fillStyle = '#5f9aa8'; g.fillRect(0, 0, n, n); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { const l = 66 + (i * 7 + j * 5) % 4 * 3; g.fillStyle = `hsl(192 34% ${l}%)`; g.fillRect(i * 32 + 1.5, j * 32 + 1.5, 29, 29); } }) }));
const waves = () => canvas(256, (g, n) => {
  const pts = []; let s = 7; const r = () => (s = s * 16807 % 2147483647) / 2147483647; for (let i = 0; i < 20; i++) pts.push([r() * n, r() * n]); const I = g.createImageData(n, n), w = v => Math.min(Math.abs(v), n - Math.abs(v));
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { let a = 1e9, b = 1e9; for (const p of pts) { const d = Math.hypot(w(x - p[0]), w(y - p[1])); if (d < a) { b = a; a = d; } else if (d < b) b = d; } const e = Math.max(0, 1 - (b - a) / 9), k = (y * n + x) * 4; I.data[k] = I.data[k + 1] = I.data[k + 2] = 255; I.data[k + 3] = 18 + 150 * e * e; }
  g.putImageData(I, 0, 0);
});
function surfaces() {
  if (skins.length) return skins; const t = waves(), t2 = t.clone(); t2.needsUpdate = true;
  skins = [new THREE.MeshPhongMaterial({ color: 0x1f7f92, transparent: true, opacity: .62, shininess: 40, specular: 0x1c3a40, depthWrite: false }), new THREE.MeshToonMaterial({ gradientMap: GRAD, map: t, color: 0xbff2f4, transparent: true, opacity: .55, depthWrite: false }), new THREE.MeshToonMaterial({ gradientMap: GRAD, map: t2, color: 0x8fdde6, transparent: true, opacity: .4, depthWrite: false })]; return skins;
}
// retângulo com textura em metros; a, b: cantos; plano xz (y fixo) ou parede
function quad(o, p, u, v, lu, lv, m, L, k = 1) {
  const g = new THREE.BufferGeometry(), P = [p, p.map((q, i) => q + u[i] * lu), p.map((q, i) => q + u[i] * lu + v[i] * lv), p.map((q, i) => q + v[i] * lv)], n = new THREE.Vector3().crossVectors(new THREE.Vector3(...u), new THREE.Vector3(...v));
  g.setAttribute('position', new THREE.Float32BufferAttribute(P.flat(), 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute([n, n, n, n].flatMap(q => [q.x, q.y, q.z]), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, lu * k, 0, lu * k, lv * k, 0, lv * k], 2)); g.setIndex([0, 1, 2, 0, 2, 3]);
  const q = new THREE.Mesh(g, m); q.position.set(o.x, 0, o.z); q.receiveShadow = true; q.userData.baked = 1; wAdd(q); L.push(q); return q;
}
export function buildWater(o, L) {
  const w = o.w, d = o.d, b = o.y0, hw = w / 2, hd = d / 2, M = tiles(), top = WATER.level, rim = mat('#cfc7b8');
  quad(o, [-hw, b, hd], [1, 0, 0], [0, 0, -1], w, d, M, L);
  // paredes viradas para dentro. Água vizinha: a parede só vai até o fundo dela
  for (const [x, z, ux, uz, len] of [[-hw, -hd, 1, 0, w], [hw, hd, -1, 0, w], [-hw, hd, 0, -1, d], [hw, -hd, 0, 1, d]]) {
    const nx = uz, nz = -ux, cx = o.x + x + ux * len / 2 + nx * .1, cz = o.z + z + uz * len / 2 + nz * .1, near = S.pools.find(p => cx > p.x0 && cx < p.x1 && cz > p.z0 && cz < p.z1), h = (near ? near.y0 : 0) - b;
    if (h > .01) quad(o, [x, b, z], [ux, 0, uz], [0, 1, 0], len, h, M, L); if (near) continue;
    const r = new THREE.Mesh(new THREE.BoxGeometry(ux ? len + .56 : .28, .05, ux ? .28 : len), rim); r.position.set(o.x + x + ux * len / 2 + nx * .14, 0, o.z + z + uz * len / 2 + nz * .14); r.receiveShadow = true; r.userData.baked = 1; wAdd(r); L.push(r);   // borda de pedra
  }
  surfaces().forEach((m, i) => { const q = quad(o, [-hw, top + i * .004, hd], [1, 0, 0], [0, 0, -1], w, d, m, L, i ? .28 + .13 * (i - 1) : 1); q.renderOrder = 2 + i; q.userData.mark = 1; q.receiveShadow = false; });
}

/* ---------- a cada quadro ---------- */
// luz da superfície andando, e anéis em volta de quem se mexe na água
export function updateWater(dt) {
  if (!S.pools.length) return; const t = performance.now() / 1000;
  if (skins.length) { skins[1].map.offset.set(t * .022 + Math.sin(t * .5) * .03, t * .015); skins[2].map.offset.set(-t * .018, t * .02 + Math.cos(t * .4) * .03); }
  for (const c of S.charMap.values()) {
    if (c.flags & (16777216 | 33554432) && !c.dead && c.g.visible) {   // se debatendo espirra água; no fundo, sobem bolhas
      c.gasp = (c.gasp || 0) - dt; if (c.gasp <= 0) { if (c.flags & 33554432) { c.gasp = .35 + Math.random() * .5; bubbleFx(c.x, (c.y || 0) + 1.55, c.z); } else { c.gasp = .3 + Math.random() * .3; plopFx(c.x + (Math.random() - .5) * .9, c.z + (Math.random() - .5) * .9, .16, 3); } }
      if (c.flags & 33554432) continue;
    }
    const y = c.y || 0; if (!((c.floorY ?? 0) < -.1 && y < .1) || !c.g.visible || c.dead && (c.deathT || 0) > 1) continue; const sp = Math.hypot(c.vx || 0, c.vz || 0); c.wetT = (c.wetT || 0) - dt * (.5 + sp * .55); if (c.wetT > 0) continue; c.wetT = .55;
    S.FY = WATER.level - .085; ringFx(c.x, c.z, sp > 1 ? 1.5 : 1, sp > 1 ? .34 : .18, 0xbfeaf2, 1.1); S.FY = 0; if (sp > .8) strokeSfx(Math.min(1, sp / 3.5), dv(c.x, c.z), pv(c.x));
  }
}

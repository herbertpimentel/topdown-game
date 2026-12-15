// Móveis montados a partir dos dados (look e panels em shared/interactables.js): o móvel é uma casca aberta na frente e
// cada painel é uma peça que abre. Um móvel novo não precisa de código aqui, só de uma entrada nos dados.
//   look: { c (cor), trim (puxadores e bordas), inner (interior), shelves (prateleiras), goods (produtos nelas),
//           vents (frestas nas portas), wheel (volante do cofre), head (testeira, fração da altura),
//           desk (mesa: fração de x em que começa o gaveteiro), model: [modelo do kit, fração da altura onde ele se apoia] }
import * as THREE from 'three';
import { PI, rng } from '/shared/core.js';
import { geoBox, mat, cylGeo } from '../render/materials.js';
import { wAdd } from './worldState.js';
import { KA } from './kit.js';
import { movePart, hinge, slide } from './openables.js';

const GLASS = new THREE.MeshPhongMaterial({ color: 0xbfe6f5, transparent: true, opacity: .35, shininess: 120, specular: 0xffffff, depthWrite: false });
const GOODS = ['#d8452f', '#e8b23a', '#3f8f54', '#3a78c0', '#e6e2d6', '#b04a8a'];
const T = .05;   // espessura das chapas

export function buildFurniture(o, D, L) {
  const K = D.look, odd = o.rot & 1, W = odd ? o.d : o.w, Z = odd ? o.w : o.d, H = o.h - o.y0, r = rng(o.id * 7919);
  const root = new THREE.Group(); root.position.set(o.x, o.y0, o.z); root.rotation.y = -o.rot * PI / 2; wAdd(root); L.push(root);
  const box = (to, x, y, z, w, h, d, c) => { const m = new THREE.Mesh(geoBox, c.isMaterial ? c : mat(c)); m.scale.set(w, h, d); m.position.set(x, y, z); m.castShadow = !c.isMaterial; m.receiveShadow = true; to.add(m); return m; };
  const front = Z / 2 - T, top = H * (K.model ? K.model[1] : 1), head = (K.head || 0) * H, h = top - T * 2 - head, y0 = T;   // vão da frente: de y0 até y0 + h
  const X = f => f * (W / 2 - T), Y = f => y0 + f * h;

  // casca: lados, fundo, base e tampo (a mesa tem pernas de um lado e gaveteiro do outro)
  const x0 = K.desk === undefined ? -W / 2 : K.desk * (W / 2 - T) - T, cx = (x0 + W / 2) / 2, cw = W / 2 - x0;
  for (const x of [x0 + T / 2, W / 2 - T / 2]) box(root, x, top / 2, -T / 2, T, top, Z - T, K.c);
  box(root, cx, top / 2, -Z / 2 + T / 2, cw, top, T, K.inner); box(root, cx, T / 2, 0, cw, T, Z - T, K.inner);
  box(root, 0, top - T / 2, 0, W, T, Z, K.c);
  if (head) box(root, 0, top - T - head / 2, front + T / 2, W - T * 2, head, T, K.trim);
  if (K.desk !== undefined) for (const z of [-1, 1]) box(root, -W / 2 + .06, (top - T) / 2, z * (Z / 2 - .08), .08, top - T, .08, K.trim);
  for (let i = 1; i <= (K.shelves || 0); i++) {
    const y = y0 + h * i / (K.shelves + 1), q = Z * .86; box(root, 0, y, -.03, W - T * 2, .03, q, K.inner);
    if (K.goods) for (let x = -W / 2 + .16; x < W / 2 - .12; x += .17) if (r() < .85) { const gh = .16 + r() * .1; box(root, x, y + gh / 2, front - .2, .12, gh, .12, GOODS[r() * GOODS.length | 0]); }
  }
  if (K.model && KA(K.model[0])) { const src = KA(K.model[0]), m = src.clone(true), S0 = src.userData.size, mn = src.userData.min, k = Math.min(W / S0.x, Z / S0.z, (H - top) / S0.y * 1.6); m.scale.setScalar(k); m.position.set(-(mn.x + S0.x / 2) * k, top - mn.y * k, -(mn.z + S0.z / 2) * k); root.add(m); }

  // painéis: cada parte move os seus juntos
  D.parts.forEach((p, i) => {
    const poses = p.panels.map(q => {
      const [a, b, c, d] = q.box, w = X(b) - X(a) - .015, ph = Y(d) - Y(c) - .015, mx = (X(a) + X(b)) / 2, my = (Y(c) + Y(d)) / 2, g = new THREE.Group(); root.add(g);
      if (q.t === 'drawer') {
        const dp = Z - T * 3; g.position.set(mx, my, front);
        box(g, 0, 0, T / 2, w, ph, T, K.c); box(g, 0, ph * .12, T + .02, Math.min(.28, w * .4), .035, .04, K.trim);
        box(g, 0, -ph / 2 + .03, -dp / 2, w - .06, .025, dp, K.inner); box(g, 0, -.04, -dp, w - .06, ph * .75, .025, K.c); for (const s of [-1, 1]) box(g, s * (w / 2 - .04), -.04, -dp / 2, .025, ph * .75, dp, K.c);
        return slide(g, dp * .72);
      }
      // porta: dobradiça no lado indicado, abre para fora
      const s = q.side || -1; g.position.set(s < 0 ? X(a) : X(b), my, front); const ox = -s * (w / 2 + .0075);
      if (q.t === 'glass') { box(g, ox, 0, T / 2, w, ph, .02, GLASS); for (const e of [-1, 1]) { box(g, ox, e * (ph / 2 - .03), T / 2, w, .06, T, K.trim); box(g, ox + e * (w / 2 - .03), 0, T / 2, .06, ph, T, K.trim); } }
      else box(g, ox, 0, T / 2, w, ph, T, K.c);
      box(g, ox - s * (w / 2 - .08), 0, T + .02, .035, Math.min(.3, ph * .3), .04, K.trim);
      if (K.vents) for (let k = 0; k < 3; k++) box(g, ox, ph / 2 - .16 - k * .07, T + .005, w * .5, .025, .012, K.inner);
      if (K.wheel) { const m = new THREE.Mesh(cylGeo, mat(K.trim)); m.scale.set(.32, .05, .32); m.rotation.x = PI / 2; m.position.set(ox, 0, T + .04); g.add(m); }
      return hinge(g, 'y', s * 1.95);
    });
    movePart(o, i, a => { for (const f of poses) f(a); });
  });
}

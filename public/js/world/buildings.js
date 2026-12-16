// Prédios em módulos de 2 m (fachada, quina, platibanda, cobertura). O servidor só conhece a caixa do quarteirão; aqui ela
// é dividida em prédios de 6 a 10 m, cada um com altura, cor e fachada sorteadas. Cada prédio é uma peça própria, para só
// ficar translúcido o que está na frente do personagem.
import * as THREE from 'three';
import { pickTint, pickVariant } from '../assets/library.js';
import { make, fuse } from './place.js';
import { attachSockets } from './sockets.js';

const H = Math.PI / 2, FH = 3, B = n => 'predios/' + n;
export function buildBlock(o, L, r0) {
  const { x, z, w, d } = o, pk = a => a[r0() * a.length | 0];
  // quarteirão na lateral do mapa olha para o centro; o resto olha para a câmera (+z)
  const side = Math.abs(x) >= 18 && d >= w * .8, len = side ? d : w, deep = side ? w : d, rows = deep > 15 ? 2 : 1, dep = deep / rows, front = side ? (x > 0 ? -H : H) : 0;
  o.pieces = []; let top = 0;
  for (let r = 0; r < rows; r++) {
    const yaw = front + (r ? Math.PI : 0), off = (deep / 2 - dep / 2) * (r ? -1 : 1), cx = side ? x + (x > 0 ? -off : off) : x, cz = side ? z : z + off;
    const n = Math.max(1, Math.round(len / 2)), ml = len / n, units = []; for (let left = n; left > 0;) { let k = Math.min(left, 3 + (r0() * 3 | 0)); if (left - k < 3) k = left; units.push({ k, fl: r0() < .72 ? 2 : 3 }); left -= k; }
    let at = 0; units.forEach((u, i) => {
      const W = u.k * ml, c = -len / 2 + at + W / 2; at += W; const px = cx + c * Math.cos(yaw), pz = cz - c * Math.sin(yaw), M = [];
      tower(M, W, dep, u.k, u.fl, i ? units[i - 1].fl : 0, i < units.length - 1 ? units[i + 1].fl : 0, r0, pk); top = Math.max(top, u.fl * FH);
      const G = new THREE.Group(); G.position.set(px, 0, pz); G.rotation.y = yaw; for (const m of M) if (m) G.add(m); G.updateMatrixWorld(true); for (const m of G.children) attachSockets(m, o, L); const meshes = fuse([G], L, [px, 0, pz]); o.pieces.push(meshes);
    });
  }
  o.hv = top + 1;
}
// prédio na origem, frente para +z. fl: andares; west, east: andares dos vizinhos (a parede encostada neles não é feita)
function tower(out, W, D, nw, fl, west, east, r0, pk) {
  const tint = pickTint(B('terreo_liso'), r0), nd = Math.max(1, Math.round(D / 2)), mw = W / nw, md = D / nd, shop = r0() < .55, door = r0() * nw | 0, style = r0() < .35 ? 'andar_sacada' : 'andar_janela', sx = D > .6 ? .15 : 0;
  const face = (kind, px, y, pz, ry, l) => out.push(make(pickVariant(B(kind), r0()), px, y, pz, ry, Math.abs(Math.sin(ry)) > .5 ? [.3, FH, l] : [l, FH, .3], tint));
  for (let f = 0; f < fl; f++) {
    const y = f * FH;
    for (let i = 0; i < nw; i++) { const px = -W / 2 + (i + .5) * mw; face(f ? style : i === door ? 'terreo_porta' : shop ? 'terreo_vitrine' : 'terreo_janela', px, y, D / 2 - sx, 0, mw); if (D > 3) face(f ? (i % 2 ? 'andar_liso' : 'andar_janela') : r0() < .2 ? 'terreo_porta' : 'terreo_liso', px, y, -D / 2 + sx, Math.PI, mw); }
    for (let j = 0; j < nd; j++) { const pz = -D / 2 + (j + .5) * md, k = f ? (j % 2 ? 'andar_janela' : 'andar_liso') : j % 3 === 1 ? 'terreo_janela' : 'terreo_liso'; if (f >= west) face(k, -W / 2 + sx, y, pz, -H, md); if (f >= east) face(k, W / 2 - sx, y, pz, H, md); }
    for (const a of [-1, 1]) for (const b of [-1, 1]) out.push(make(B('quina'), a * (W / 2 - .18), y, b * (D / 2 - .18), 0, null, tint));
  }
  const y = fl * FH;
  for (let i = 0; i < nw; i++) for (let j = 0; j < nd; j++) out.push(make(B('cobertura_2m'), -W / 2 + (i + .5) * mw, y, -D / 2 + (j + .5) * md, 0, [mw, .1, md]));
  for (let i = 0; i < nw; i++) for (const b of [-1, 1]) out.push(make(B('platibanda'), -W / 2 + (i + .5) * mw, y, b * (D / 2 - .15), b > 0 ? 0 : Math.PI, [mw, .5, .3], tint));
  for (let j = 0; j < nd; j++) for (const a of [-1, 1]) out.push(make(B('platibanda'), a * (W / 2 - .15), y, -D / 2 + (j + .5) * md, a * H, [.3, .5, md], tint));
  if (W > 4 && D > 4) for (let i = 0, n = 1 + (r0() * 2 | 0); i < n; i++) out.push(make(r0() < .25 ? B('caixa_dagua') : pickVariant(B('ar_condicionado'), r0()), (r0() - .5) * (W - 3), y + .1, (r0() - .5) * (D - 3), (r0() * 4 | 0) * H));
}

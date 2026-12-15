// Personagem cartunesco montado por peças (cabeça grande, olhos esbugalhados, regata, calça cargo, chapéu bucket...).
// Tudo vem de uma "ficha" (spec) com escolhas de corpo, cabelo, rosto, olhos, roupas e cores: é a base do editor de personagem.
// Cada segmento do corpo é uma malha só, com as cores nos vértices; um único material serve para todos os personagens.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const PI = Math.PI, TAU = PI * 2;
export const SKINS = ['#f5d0ae', '#e8b48e', '#c98d65', '#a06a46', '#714a32', '#fbe3cf'];
export const HAIR_COLS = ['#2b1d16', '#5a3a22', '#a8652e', '#e3b35e', '#cfc8bd', '#d0402e', '#3a5fae', '#121212'];
export const OPTIONS = {
  hair: ['none', 'buzz', 'mop', 'bun', 'mohawk', 'long', 'spiky'],
  hat: ['none', 'bucket', 'cap', 'beanie', 'helmet', 'bandana'],
  top: ['tank', 'tee', 'vest', 'hoodie'],
  pants: ['cargo', 'shorts', 'jeans'],
  eyes: ['round', 'sleepy', 'wide'],
  mouth: ['smile', 'flat', 'open', 'teeth'],
  scar: ['none', 'cheek', 'brow'],
  extra: ['none', 'backpack', 'scarf']
};
// fichas prontas dos jogadores (depois o editor de personagem grava a ficha de cada um)
const PLAYER_PRESETS = [
  { skin: 1, hair: 'mop', hairC: 2, hat: 'bucket', hatC: '#e9e2d0', top: 'tank', topC: '#f2f0ea', pants: 'cargo', pantsC: '#3d4a2c', shoeC: '#3a2c22', mouth: 'smile', extra: 'backpack' },
  { skin: 3, hair: 'bun', hairC: 0, hat: 'none', top: 'tee', topC: '#3a78c8', pants: 'jeans', pantsC: '#2b3a5a', shoeC: '#e8e8e8', mouth: 'teeth', eyes: 'wide' },
  { skin: 0, hair: 'spiky', hairC: 5, hat: 'bandana', hatC: '#d03a2a', top: 'vest', topC: '#5a6040', pants: 'cargo', pantsC: '#6b5a3e', shoeC: '#2a2a2a', scar: 'cheek' },
  { skin: 4, hair: 'buzz', hairC: 7, hat: 'cap', hatC: '#2f8a4f', top: 'tank', topC: '#e0b84a', pants: 'shorts', pantsC: '#4a4a52', shoeC: '#c84a3a', mouth: 'open' },
  { skin: 2, hair: 'long', hairC: 1, hat: 'none', top: 'hoodie', topC: '#8a4ac0', pants: 'cargo', pantsC: '#2e2e34', shoeC: '#1e1e1e', eyes: 'sleepy', extra: 'scarf' },
  { skin: 5, hair: 'mohawk', hairC: 6, hat: 'none', top: 'tee', topC: '#e08a3a', pants: 'jeans', pantsC: '#34507a', shoeC: '#f0f0f0', scar: 'brow', mouth: 'teeth' },
  { skin: 1, hair: 'mop', hairC: 4, hat: 'beanie', hatC: '#c83a5a', top: 'tank', topC: '#e8e8e8', pants: 'cargo', pantsC: '#5a5a3a', shoeC: '#5a3a22' },
  { skin: 3, hair: 'buzz', hairC: 0, hat: 'bucket', hatC: '#3ae0d0', top: 'vest', topC: '#2c3a46', pants: 'shorts', pantsC: '#7a6a4a', shoeC: '#2a2a2a', extra: 'backpack' }
];
const hash = n => { n = (n ^ 61) ^ (n >>> 16); n = n + (n << 3); n ^= n >>> 4; n = Math.imul(n, 0x27d4eb2d); return (n ^ (n >>> 15)) >>> 0; };
const pickH = (arr, h, k) => arr[(hash(h + k * 7919)) % arr.length];
// ficha conforme o tipo: 0 jogador, 1 inimigo (col 0/1 atirador, 2 infectado), 2 civil, 3 aliado
export function specFor(kind, col, id) {
  if (kind === 0) return { ...PLAYER_PRESETS[col % PLAYER_PRESETS.length] };
  if (kind === 1 && col === 2) return {
    zombie: 1, skin: '#8fa58a', hair: pickH(['none', 'buzz', 'mop', 'long'], id, 1), hairC: pickH([0, 1, 4, 7], id, 2), hat: 'none',
    top: pickH(['tee', 'tank', 'hoodie'], id, 3), topC: pickH(['#6a5a4a', '#5a6a7a', '#7a4a4a', '#9a9a8a'], id, 4), pants: pickH(['jeans', 'cargo', 'shorts'], id, 5), pantsC: pickH(['#3a4250', '#4a4436', '#2e2e30'], id, 6),
    shoeC: '#2a2622', mouth: 'open', eyes: 'wide', scar: pickH(['none', 'cheek', 'brow'], id, 7), torn: 1
  };
  // col 0: policial (farda azul-marinho e colete à prova de balas no peito); col 1: miliciano de verde
  if (kind === 1 && col === 0) return { skin: pickH([0, 1, 2, 3, 4], id, 1), hair: 'buzz', hairC: 7, hat: 'helmet', hatC: '#27344c', top: 'tee', topC: '#2b3b58', pants: 'cargo', pantsC: '#1f2633', shoeC: '#111111', mouth: 'flat', eyes: 'sleepy', scar: pickH(['none', 'none', 'brow'], id, 2), armor: 1 };
  // col 3: rebelde, roupa comum com lenço vermelho (sem capacete nem farda)
  if (kind === 1 && col === 3) return { skin: pickH([0, 1, 2, 3, 4, 5], id, 1), hair: pickH(['buzz', 'mop', 'spiky'], id, 2), hairC: pickH([1, 4, 5, 7], id, 3), hat: 'bandana', hatC: '#c23a2a', top: pickH(['vest', 'hoodie', 'tee'], id, 4), topC: pickH(['#6b4a34', '#5a5348', '#7a5c3a'], id, 5), pants: pickH(['jeans', 'cargo'], id, 6), pantsC: pickH(['#3a4658', '#4a4034'], id, 7), shoeC: '#2a2420', mouth: 'flat', eyes: 'sleepy', scar: pickH(['none', 'cheek', 'brow'], id, 8) };
  if (kind === 1) return { skin: pickH([0, 1, 2, 3, 4], id, 1), hair: 'buzz', hairC: 7, hat: 'helmet', hatC: col ? '#4a5236' : '#3a3e44', top: 'vest', topC: col ? '#4f5a3a' : '#2c3036', pants: 'cargo', pantsC: col ? '#3d4430' : '#25282c', shoeC: '#1a1a1a', mouth: 'flat', eyes: 'sleepy', scar: pickH(['none', 'none', 'brow'], id, 2) };
  return {
    skin: pickH([0, 1, 2, 3, 4, 5], id, 1), hair: pickH(OPTIONS.hair.slice(1), id, 2), hairC: pickH([0, 1, 2, 3, 4], id, 3), hat: pickH(['none', 'none', 'cap', 'beanie'], id, 4), hatC: pickH(['#c84a3a', '#3a78c8', '#e0b84a'], id, 5),
    top: pickH(['tee', 'tank', 'hoodie'], id, 6), topC: pickH(['#d8d0c0', '#6a9ac8', '#c87a5a', '#7ac88a'], id, 7), pants: pickH(['jeans', 'shorts'], id, 8), pantsC: pickH(['#34507a', '#5a4a3a'], id, 9), shoeC: '#3a3a3a', mouth: pickH(['smile', 'flat'], id, 10)
  };
}

/* ---------- geometria ---------- */
const col3 = c => new THREE.Color(c);
const SPH = new THREE.SphereGeometry(1, 18, 14), HSPH = new THREE.SphereGeometry(1, 18, 9, 0, TAU, 0, PI / 2), CYL = new THREE.CylinderGeometry(1, 1, 1, 18), BOX = new THREE.BoxGeometry(1, 1, 1);
const cap = (r, l) => new THREE.CapsuleGeometry(r, l, 4, 12);
const e = new THREE.Euler(), q = new THREE.Quaternion(), m4 = new THREE.Matrix4(), v = new THREE.Vector3(), s3 = new THREE.Vector3();
// peça: geometria + cor + posição/rotação/escala, já colorida nos vértices
function P(geo, c, x = 0, y = 0, z = 0, sx = 1, sy = sx, sz = sx, rx = 0, ry = 0, rz = 0) {
  const g = geo.clone(); g.applyMatrix4(m4.compose(v.set(x, y, z), q.setFromEuler(e.set(rx, ry, rz)), s3.set(sx, sy, sz)));
  const n = g.attributes.position.count, a = new Float32Array(n * 3), cc = col3(c); for (let i = 0; i < n; i++) { a[i * 3] = cc.r; a[i * 3 + 1] = cc.g; a[i * 3 + 2] = cc.b; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g;
}
const merge = parts => { const g = mergeGeometries(parts.map(p => p.index ? p : p)); g.computeBoundingSphere(); return g; };
const geoCache = new Map();
const cached = (key, fn) => { let g = geoCache.get(key); if (!g) { g = fn(); geoCache.set(key, g); } return g; };
const shade = (c, k) => { const o = col3(c); o.multiplyScalar(k); return '#' + o.getHexString(); };

// medidas (metros): quadril a .78, cintura .82, ombros 1.22, cabeça de 1.32 a ~1.86
export const DIM = { hip: .78, thigh: .38, shin: .36, upper: .28, fore: .26, sh: [.235, .39], neck: .5, gun: [-.02, .33, .46] };

function headGeo(S) {
  const sk = S.skin, k = JSON.stringify([sk, S.hair, S.hairC, S.hat, S.hatC, S.eyes, S.mouth, S.scar, S.zombie]);
  return cached('h' + k, () => {
    const hc = S.hairC, p = [];
    p.push(P(SPH, sk, 0, .26, 0, .215, .27, .215));                                    // cabeção alto
    p.push(P(SPH, sk, -.205, .25, 0, .045, .065, .035), P(SPH, sk, .205, .25, 0, .045, .065, .035)); // orelhas
    p.push(P(SPH, shade(sk, .9), 0, .2, .205, .04, .035, .04));                        // nariz
    // olhos grandes e esbugalhados
    const ew = S.eyes === 'wide' ? .088 : .078, eh = S.eyes === 'sleepy' ? .055 : ew * 1.08, pr = S.zombie ? .022 : .036, pc = S.zombie ? '#c8281e' : '#141414';
    for (const sx of [-1, 1]) {
      p.push(P(SPH, '#fbfbf6', sx * .088, .3, .165, ew, eh, ew * .8));
      p.push(P(SPH, pc, sx * .082, .295, .165 + ew * .72, pr, pr * (S.eyes === 'sleepy' ? .8 : 1.1), pr * .5));
      p.push(P(SPH, '#ffffff', sx * .082 + .012, .31, .165 + ew * .78, pr * .32, pr * .32, pr * .2));
      if (S.eyes === 'sleepy') p.push(P(SPH, shade(sk, .92), sx * .088, .33, .17, ew * 1.04, eh * .62, ew * .84));     // pálpebra
      p.push(P(BOX, S.zombie ? '#3a3a30' : hc, sx * .09, .38 + (S.eyes === 'wide' ? .015 : 0), .19, .09, .018, .02, 0, 0, sx * (S.zombie ? .25 : -.12))); // sobrancelha
    }
    // boca
    if (S.mouth === 'open' || S.mouth === 'teeth') { p.push(P(SPH, '#4a1a1a', 0, .115, .19, .055, S.mouth === 'open' ? .035 : .028, .02)); if (S.mouth === 'teeth' || S.zombie) p.push(P(BOX, '#f4f0e0', 0, .13, .205, .07, .016, .01)); }
    else p.push(P(BOX, '#5a2a24', 0, .12, .202, S.mouth === 'smile' ? .075 : .06, .014, .012, 0, 0, 0));
    if (S.mouth === 'smile') { p.push(P(BOX, '#5a2a24', -.042, .127, .199, .022, .012, .012, 0, 0, -.6), P(BOX, '#5a2a24', .042, .127, .199, .022, .012, .012, 0, 0, .6)); }
    if (S.scar === 'cheek') p.push(P(BOX, shade(sk, .7), .13, .19, .16, .012, .07, .01, 0, .6, .3));
    if (S.scar === 'brow') p.push(P(BOX, shade(sk, .7), -.1, .36, .19, .012, .08, .01, 0, 0, .2));
    if (S.zombie) { p.push(P(SPH, '#5a6a50', .1, .42, .12, .05, .04, .03), P(SPH, '#7a2a22', -.12, .15, .16, .03, .02, .02)); }
    // cabelo
    const H = hc, hidden = S.hat === 'helmet' || S.hat === 'beanie';
    if (S.hair === 'buzz') p.push(P(HSPH, H, 0, .3, -.005, .222, .25, .222));
    if (S.hair === 'mop' || S.hair === 'long' || S.hair === 'bun' || S.hair === 'spiky') {
      p.push(P(HSPH, H, 0, .3, -.01, .232, .27, .232));
      if (!hidden) { const fy = S.hat === 'none' ? .46 : .4; for (let i = -2; i <= 2; i++) p.push(P(SPH, H, i * .07, fy - Math.abs(i) * .012, .155 + (S.hat === 'none' ? 0 : .02), .06, .05, .05, .3, 0, i * .2)); } // franja
    }
    if (S.hair === 'long') p.push(P(BOX, H, 0, .17, -.12, .4, .36, .1), P(SPH, H, 0, .04, -.12, .2, .06, .06));
    if (S.hair === 'bun' && !hidden) p.push(P(SPH, H, 0, .56, -.1, .09, .085, .09));
    if (S.hair === 'spiky' && !hidden) for (let i = 0; i < 7; i++) { const a = -1.2 + i * .4; p.push(P(cached('cone', () => new THREE.ConeGeometry(1, 1, 8)), H, Math.sin(a) * .14, .5, Math.cos(a) * .06 - .04, .055, .16, .055, -.3, 0, -a * .6)); }
    if (S.hair === 'mohawk') for (let i = 0; i < 5; i++) p.push(P(BOX, H, 0, .5 - Math.abs(i - 1.5) * .02, .14 - i * .085, .05, .12, .08));
    // chapéus
    const C = S.hatC || '#e9e2d0';
    if (S.hat === 'bucket') { p.push(P(CYL, C, 0, .47, -.005, .225, .14, .225), P(CYL, shade(C, .85), 0, .41, -.005, .36, .02, .36), P(CYL, shade(C, .75), 0, .425, -.005, .228, .035, .228), P(SPH, C, 0, .54, -.005, .225, .03, .225)); }
    if (S.hat === 'cap') { p.push(P(HSPH, C, 0, .38, -.01, .228, .2, .228), P(BOX, shade(C, .85), 0, .4, .25, .26, .025, .2)); }
    if (S.hat === 'beanie') { p.push(P(HSPH, C, 0, .33, -.01, .235, .28, .235), P(CYL, shade(C, .85), 0, .36, -.01, .238, .07, .238), P(SPH, shade(C, 1.1), 0, .62, -.01, .06)); }
    if (S.hat === 'bandana') { p.push(P(HSPH, C, 0, .32, -.01, .226, .24, .226), P(SPH, C, 0, .3, -.24, .05, .05, .04), P(BOX, C, .03, .22, -.26, .05, .14, .02, 0, 0, .3)); }
    return merge(p);
  });
}
// capacete: peça separada da cabeça, porque um tiro o arranca. Origem na borda de baixo, no centro.
const HELMET_Y = .33;
function helmetGeo(S) {
  return cached('hm' + S.hatC, () => { const C = S.hatC; return merge([P(HSPH, C, 0, .01, 0, .25, .27, .25), P(CYL, shade(C, .85), 0, .02, 0, .265, .04, .265), P(BOX, '#2a2a2a', 0, .09, .24, .2, .03, .04)]); });
}
function chestGeo(S) {
  return cached('c' + JSON.stringify([S.skin, S.top, S.topC, S.extra, S.torn, S.armor]), () => {
    const T = S.topC || '#eee', sk = S.skin, p = [];
    p.push(P(cap(.165, .16), T, 0, .2, 0, 1, 1, .78));                                 // tronco
    if (S.top === 'tank') { p.push(P(SPH, sk, 0, .37, .015, .13, .06, .1)); p.push(P(BOX, T, -.1, .36, 0, .05, .1, .2), P(BOX, T, .1, .36, 0, .05, .1, .2)); }
    if (S.top === 'vest') { p.push(P(cap(.178, .12), shade(T, .8), 0, .21, 0, 1, 1, .82)); for (const sx of [-1, 1]) p.push(P(BOX, shade(T, .65), sx * .09, .16, .14, .08, .07, .03)); p.push(P(BOX, '#2a2a2a', 0, .04, 0, .36, .04, .3)); }
    if (S.armor) {   // colete balístico: placa grossa no peito e nas costas (só o peito; a barriga fica de fora)
      p.push(P(BOX, '#1c2128', 0, .27, 0, .35, .25, .3), P(BOX, '#2a3038', 0, .27, .152, .3, .2, .02), P(BOX, '#b8a23a', 0, .33, .163, .22, .025, .01));
      for (const sx of [-1, 1]) p.push(P(BOX, '#1c2128', sx * .12, .4, 0, .07, .04, .26));
    }
    if (S.top === 'hoodie') { p.push(P(SPH, shade(T, .85), 0, .38, -.1, .14, .09, .1), P(BOX, shade(T, .85), 0, .1, .135, .18, .08, .02)); }
    if (S.torn) p.push(P(SPH, shade(sk, .9), .07, .14, .125, .05, .04, .02), P(SPH, '#6a2a22', -.06, .25, .13, .03, .04, .015));
    p.push(P(CYL, sk, 0, .39, 0, .05, .14, .05));                                      // pescoço
    if (S.extra === 'backpack') { p.push(P(BOX, '#7a5a3a', 0, .22, -.18, .26, .3, .14), P(BOX, '#5a4028', 0, .3, -.26, .2, .08, .03)); }
    if (S.extra === 'scarf') p.push(P(cached('torus', () => new THREE.TorusGeometry(1, .38, 8, 16)), '#c84a3a', 0, .36, 0, .1, .1, .1, PI / 2));
    return merge(p);
  });
}
function pelvisGeo(S) { return cached('p' + S.pantsC, () => merge([P(SPH, S.pantsC, 0, .02, 0, .165, .12, .125), P(BOX, '#2a2420', 0, .08, 0, .3, .035, .22)])); }
function thighGeo(S) {
  const shorts = S.pants === 'shorts';
  return cached('t' + JSON.stringify([S.pantsC, S.pants]), () => { const p = [P(cap(.082, .26), S.pantsC, 0, -.19, 0)]; if (S.pants === 'cargo') p.push(P(BOX, shade(S.pantsC, .85), .075, -.2, 0, .04, .12, .11)); if (shorts) p.push(P(CYL, shade(S.pantsC, .9), 0, -.32, 0, .088, .05, .088)); return merge(p); });
}
function shinGeo(S) {
  const leg = S.pants === 'shorts' ? S.skin : S.pantsC;
  return cached('s' + JSON.stringify([leg, S.shoeC, S.pants]), () => { const p = [P(cap(.068, .24), leg, 0, -.17, 0), P(SPH, S.shoeC, 0, -.37, .045, .085, .07, .14), P(BOX, shade(S.shoeC, .6), 0, -.425, .045, .15, .025, .27)]; if (S.pants === 'cargo') p.push(P(CYL, shade(S.pantsC, .85), 0, -.29, 0, .078, .05, .078)); return merge(p); });
}
function upperGeo(S) { const sl = S.top === 'tee' || S.top === 'hoodie' || S.top === 'vest' && 0; return cached('u' + JSON.stringify([S.skin, S.top, S.topC]), () => { const p = [P(cap(.058, .18), S.skin, 0, -.14, 0)]; if (sl) p.push(P(cap(.068, .08), S.topC, 0, -.07, 0)); if (S.top === 'hoodie') p.push(P(cap(.066, .16), S.topC, 0, -.13, 0)); return merge(p); }); }
function foreGeo(S) { return cached('f' + JSON.stringify([S.skin, S.top, S.topC]), () => { const p = [P(cap(.052, .16), S.skin, 0, -.12, 0), P(SPH, S.skin, 0, -.27, .01, .062, .068, .058)]; if (S.top === 'hoodie') p.push(P(cap(.06, .12), S.topC, 0, -.08, 0)); return merge(p); }); }

let MAT = null;
export function avatarMaterial(gradientMap) { return MAT || (MAT = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap })); }

// monta o boneco: root (pés no chão, olha para +z) > hips (giram com as pernas) e chest (gira com a mira)
export function normSpec(S) {
  S = { eyes: 'round', mouth: 'smile', scar: 'none', extra: 'none', hair: 'mop', hat: 'none', top: 'tank', pants: 'cargo', topC: '#eeeeee', pantsC: '#3d4a2c', shoeC: '#2a2a2a', hairC: 0, ...S };
  if (typeof S.skin === 'number') S.skin = SKINS[S.skin % SKINS.length]; if (!S.skin) S.skin = SKINS[0];
  if (typeof S.hairC === 'number') S.hairC = HAIR_COLS[S.hairC % HAIR_COLS.length];
  return S;
}
export function buildAvatar(S, gradientMap) {
  S = normSpec(S);
  const mat = avatarMaterial(gradientMap), mesh = (g, sh = true) => { const m = new THREE.Mesh(g, mat); m.castShadow = sh; m.receiveShadow = true; return m; };
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const hips = new THREE.Group(); hips.position.y = DIM.hip; body.add(hips); hips.add(mesh(pelvisGeo(S)));
  const legs = [-1, 1].map(sx => { const th = new THREE.Group(); th.position.set(sx * .095, 0, 0); hips.add(th); th.add(mesh(thighGeo(S))); const kn = new THREE.Group(); kn.position.y = -DIM.thigh; th.add(kn); kn.add(mesh(shinGeo(S))); return { th, kn }; });
  const chest = new THREE.Group(); chest.position.y = DIM.hip + .04; body.add(chest); chest.add(mesh(chestGeo(S)));
  const head = new THREE.Group(); head.position.y = DIM.neck - .04; chest.add(head); head.add(mesh(headGeo(S)));
  let helmet = null; if (S.hat === 'helmet') { helmet = mesh(helmetGeo(S)); helmet.position.set(0, HELMET_Y, -.01); head.add(helmet); }
  const arms = [-1, 1].map(sx => { const sh = new THREE.Group(); sh.position.set(sx * DIM.sh[0], DIM.sh[1], 0); chest.add(sh); sh.add(mesh(upperGeo(S))); const el = new THREE.Group(); el.position.y = -DIM.upper; sh.add(el); el.add(mesh(foreGeo(S))); return { sh, el, sx }; });
  const gunHold = new THREE.Group(); gunHold.position.set(...DIM.gun); chest.add(gunHold);
  return { root, body, hips, legs, chest, head, helmet, arms, gunHold, S, ph: 0, legYaw: 0, blink: 2 + Math.random() * 3 };
}

/* ---------- animação procedural ---------- */
const X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), Dt = new THREE.Vector3(), Pole = new THREE.Vector3(), U = new THREE.Vector3(), mm = new THREE.Matrix4();
// IK de dois ossos: aponta o braço (osso que pende em -y) para a mão alcançar o alvo; o cotovelo aponta para o "pole"
function reach(arm, tx, ty, tz, px, py, pz) {
  const L1 = DIM.upper, L2 = DIM.fore + .03, sp = arm.sh.position;
  Dt.set(tx - sp.x, ty - sp.y, tz - sp.z); let d = Dt.length(); Dt.divideScalar(d || 1); d = Math.min(Math.max(d, .12), L1 + L2 - .005);
  const a = Math.acos(Math.max(-1, Math.min(1, (L1 * L1 + d * d - L2 * L2) / (2 * L1 * d)))), b = PI - Math.acos(Math.max(-1, Math.min(1, (L1 * L1 + L2 * L2 - d * d) / (2 * L1 * L2))));
  Pole.set(px, py, pz); X.crossVectors(Dt, Pole).normalize(); U.copy(Dt).applyAxisAngle(X, a);
  Y.copy(U).negate(); Z.crossVectors(X, Y); mm.makeBasis(X, Y, Z); arm.sh.quaternion.setFromRotationMatrix(mm); arm.el.rotation.set(-b, 0, 0);
}
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const angD = (a, b) => ((a - b + PI) % TAU + TAU) % TAU - PI;
// mancando: passada assimétrica. A perna ferida (sg: -1 esquerda, 1 direita) não dobra, é arrastada por fora com o pé aberto e
// aguenta o peso só um instante; o tronco tomba para o lado dela, e a perna boa dá o passo comprido para compensar.
// Parado, o peso fica todo na perna boa e a ferida só encosta a ponta do pé.
function limpPose(A, st, k, sg, amp, moving, s, c) {
  const i = sg > 0 ? 1 : 0, H = A.legs[i], G = A.legs[1 - i], p = i ? -s : s, q = i ? -c : c, mix = (o, a, v) => { o[a] += (v - o[a]) * k; };
  if (moving) {
    const sw = Math.max(0, q), wt = Math.max(0, -q), g = Math.max(.35, amp);   // sw: perna ferida no ar (arrastando); wt: peso nela
    mix(H.th.rotation, 'x', -p * g * .55 + .06); mix(H.th.rotation, 'y', sg * .38); mix(H.th.rotation, 'z', sg * (.07 + .2 * sw)); mix(H.kn.rotation, 'x', .08 + .1 * sw);
    mix(G.th.rotation, 'x', p * g * 1.2 - .12 - .28 * wt); mix(G.kn.rotation, 'x', .18 + 1.25 * wt * g + .22 * sw);
    A.body.position.y -= (.085 * wt + .02 * sw) * k; A.body.position.x = -sg * (.045 * sw - .05 * wt) * k; A.body.rotation.z = -sg * .1 * wt * k;
    A.chest.rotation.z += -sg * (.2 * wt - .07 * sw) * k; A.chest.rotation.x += (.1 + .14 * wt) * k; A.head.rotation.z += sg * .14 * wt * k; A.head.rotation.x += .1 * wt * k;
  } else {
    const br = Math.sin(performance.now() / 420) * .02;
    mix(H.th.rotation, 'x', -.34); mix(H.th.rotation, 'y', sg * .42); mix(H.th.rotation, 'z', sg * .12); mix(H.kn.rotation, 'x', .52); mix(G.th.rotation, 'x', -.1); mix(G.kn.rotation, 'x', .2);
    A.body.position.y -= .03 * k; A.body.position.x = -sg * .06 * k; A.body.rotation.z = 0; A.chest.rotation.z += sg * .09 * k; A.chest.rotation.x += (.14 + br) * k;
  }
}
// st: { limp (-1 perna esquerda ferida, 1 direita, 0 nada), vx, vz (m/s, mundo), aim (rad), gun (0 sem arma, ou comprimento), crouch 0..1, sprint, slide, vault, shoot, act ('punch'|'kick'|'throw'|'use'), actT 0..1, zombie, dead }
export function poseAvatar(A, st, dt) {
  const sp = Math.hypot(st.vx, st.vz), moving = sp > .35, cr = st.crouch || 0;
  // pernas viram para onde você anda; andando para trás, elas viram de frente para a mira e o passo roda ao contrário
  let back = false;
  // postura militar: com arma e sem correr, o quadril fica quase de frente para a mira e o passo de lado vira passo cruzado
  const tac = st.gun && !st.sprint && !st.zombie, lim = tac ? .55 : 1.6; let moveRel = 0;
  if (moving) { let rel = angD(Math.atan2(st.vx, st.vz), st.aim); if (Math.abs(rel) > 1.95) { rel = angD(rel + PI, 0); back = true; } moveRel = rel; rel = Math.max(-lim, Math.min(lim, rel)); A.legYaw = A.legYaw + angD(rel, A.legYaw) * (1 - Math.exp(-14 * dt)); }
  else A.legYaw = damp(A.legYaw, Math.abs(A.legYaw) > .9 ? A.legYaw * .5 : A.legYaw, 4, dt);
  A.hips.rotation.y = A.legYaw; A.chest.rotation.y = -A.legYaw * .0 + (st.zombie ? Math.sin(A.ph * .5) * .08 : 0);
  // fase do passo pela distância percorrida: o pé não escorrega no chão
  const run = st.sprint || sp > 5, stride = run ? 1.15 : st.zombie ? .62 : .78;
  const sg = st.limp || A.limpS || 0, lk = A.limpK = st.slide || st.vault ? 0 : damp(A.limpK || 0, st.limp ? 1 : 0, 9, dt); A.limpS = lk > .01 ? sg : 0;
  const beat = sg && Math.cos(A.ph) * (sg > 0 ? -1 : 1) < 0 ? 1.8 : .66;   // tempo quebrado: rápido sobre a perna ferida, demorado sobre a boa
  if (moving) A.ph += (sp * dt / stride) * PI * (back ? -1 : 1) * (1 + (beat - 1) * lk); else A.ph = damp(A.ph, Math.round(A.ph / PI) * PI, 8, dt);
  const amp = moving ? Math.min(1, sp / 3) * (run ? .9 : st.zombie ? .45 : .62) * (1 - cr * .5) : 0, s = Math.sin(A.ph), c = Math.cos(A.ph);
  const L = A.legs[0], R = A.legs[1];
  if (st.slide) { L.th.rotation.set(-1.35, 0, 0); L.kn.rotation.x = .25; R.th.rotation.set(-.9, 0, 0); R.kn.rotation.x = 1.3; }
  else if (st.vault) { L.th.rotation.set(-1.2, 0, 0); L.kn.rotation.x = 1.6; R.th.rotation.set(-.6, 0, 0); R.kn.rotation.x = 1.2; }
  else {
    const kneeL = Math.max(0, c) * amp * 1.5, kneeR = Math.max(0, -c) * amp * 1.5, res = moving ? angD(moveRel, A.legYaw) : 0, fwd = Math.cos(res), side = Math.sin(res) * (back ? -1 : 1);
    const rdy = tac ? .22 * (1 - cr) : 0; // joelhos levemente dobrados, peso à frente
    L.th.rotation.set(-s * amp * fwd - cr * 1.15 - rdy, 0, -.04 + s * amp * side * .8); R.th.rotation.set(s * amp * fwd - cr * 1.15 - rdy, 0, .04 - s * amp * side * .8);
    L.kn.rotation.x = kneeL * Math.abs(fwd) + cr * 1.95 + rdy * 1.8; R.kn.rotation.x = kneeR * Math.abs(fwd) + cr * 1.95 + rdy * 1.8;
  }
  if (st.act === 'kick' && st.actT < 1) { const k = Math.sin(Math.min(1, st.actT) * PI); R.th.rotation.x = -1.6 * k; R.kn.rotation.x = .9 * (1 - k); }
  // corpo: abaixa no agachar, balança no passo, inclina na corrida
  const bob = moving ? Math.abs(c) * (run ? .07 : .04) : Math.sin(performance.now() / 600) * .006;
  A.body.position.y = (tac ? bob * .4 - .05 * (1 - cr) : bob) - cr * .3 - (st.slide ? .25 : 0);
  A.chest.rotation.x = cr * .22 + (run && !st.gun ? .22 : run ? .14 : 0) + (tac ? .13 : 0) + (st.zombie ? .32 : 0);
  A.chest.rotation.z = moving ? s * .04 : 0;
  A.head.rotation.set(st.zombie ? -.15 + Math.sin(A.ph * .7) * .1 : -cr * .15, 0, st.zombie ? Math.sin(A.ph * .5) * .25 : 0);
  A.body.position.x = 0; A.body.rotation.z = 0; if (lk > .01) limpPose(A, st, lk * (1 - cr * .6), sg, amp, moving, s, c);
  // braços
  const [AL, AR] = A.arms, g = A.gunHold.position;
  if (st.dead) return;
  if (st.zombie) {
    for (const a of A.arms) { a.sh.rotation.set(-1.35 + Math.sin(A.ph + a.sx) * .15, 0, -a.sx * .12); a.el.rotation.set(-.25, 0, 0); }
    if (st.act === 'punch' && st.actT < 1) { const k = Math.sin(st.actT * PI); AR.sh.rotation.x = -1.35 - k * .6; AL.sh.rotation.x = -1.35 - k * .6; }
  } else if (st.gun && !(st.act && st.actT < 1 && st.act !== 'kick')) {
    // segurando a arma: mão direita no cabo, esquerda na frente do cano
    const low = run && !st.shoot ? 1 : 0; A.gunBase = damp(A.gunBase || 0, low ? .65 : 0, 12, dt); A.gunHold.rotation.x = A.gunBase - (st.recoil || 0) * 1.5;   // coice: o cano sobe
    const ca = Math.cos(A.gunHold.rotation.x), sa = Math.sin(A.gunHold.rotation.x), fwd = Math.min(.36, st.gun * .55), rk = st.recoil || 0;
    reach(AR, g.x + .02, g.y - .05, g.z - .06 - rk, 1, -1.2, -.6);
    const cl = A.clutch = damp(A.clutch || 0, st.limp && !st.shoot && !run ? 1 : 0, st.shoot ? 22 : 5, dt), m = (a, b) => a + (b - a) * cl;   // mancando sem atirar: a mão de apoio aperta a coxa
    reach(AL, m(g.x, sg * .12), m(g.y - .02 - sa * fwd, -.1), m(g.z + ca * fwd - .06 - rk, .17), -1, -1.2, -.4);
    A.gunHold.position.z = DIM.gun[2] - rk; A.gunHold.position.y = damp(A.gunHold.position.y, DIM.gun[1] + (st.shoot ? .07 : 0), 14, dt); A.head.rotation.x += st.shoot ? .12 : 0; if (A.torso) A.torso.rotation.x = -(st.recoil || 0) * .5;
  } else {
    // braços soltos: balançam ao contrário das pernas; golpe, arremesso e "usar" por cima
    const swing = moving ? amp * .9 : 0;
    AL.sh.rotation.set(s * swing + (run ? -.3 : 0), 0, .12); AL.el.rotation.set(run ? -1.2 : -.25, 0, 0);
    AR.sh.rotation.set(-s * swing + (run ? -.3 : 0), 0, -.12); AR.el.rotation.set(run ? -1.2 : -.25, 0, 0);
    if (lk > .3 && !(st.act && st.actT < 1)) reach(sg > 0 ? AR : AL, sg * .15, -.12, .15, sg, -.3, -1);   // mão livre segurando a coxa ferida
    if (st.act && st.actT < 1) {
      const k = Math.sin(Math.min(1, st.actT) * PI);
      if (st.act === 'punch') { AR.sh.rotation.set(-1.55 * k - .1, 0, -.1); AR.el.rotation.set(-.2 * (1 - k) - .05, 0, 0); A.chest.rotation.y = .35 * k; }
      if (st.act === 'throw') { const t = st.actT; AR.sh.rotation.set(t < .45 ? -2.6 * t / .45 : -2.6 + (t - .45) * 3.2, 0, -.2); AR.el.rotation.set(-.6, 0, 0); }
      if (st.act === 'use') { AR.sh.rotation.set(-1.2 * k, 0, -.1); AR.el.rotation.set(-.4, 0, 0); }
    }
  }
  // piscar
  A.blink -= dt; const hd = A.head.children[0]; if (A.blink < 0) { hd.scale.y = .97; if (A.blink < -.1) { A.blink = 2 + Math.random() * 4; hd.scale.y = 1; } }
}
// pose de morto: cai de costas com braços abertos
export function deadPose(A, k) {
  const e = 1 - Math.pow(1 - Math.min(1, k), 3);
  A.body.rotation.x = -PI / 2 * e; A.body.position.y = .12 * e; A.body.position.z = -.6 * e;
  for (const a of A.arms) { a.sh.rotation.set(-.3 * e, 0, a.sx * (.3 + 1.1 * e)); a.el.rotation.set(-.3 * e, 0, 0); }
  A.legs[0].th.rotation.set(0, 0, -.25 * e); A.legs[1].th.rotation.set(-.2 * e, 0, .3 * e); A.legs[0].kn.rotation.x = .2 * e; A.legs[1].kn.rotation.x = .5 * e;
  A.head.rotation.set(-.2 * e, 0, .4 * e); A.hips.rotation.y = 0; A.chest.rotation.set(0, 0, 0);
}

/* ---------- caído (ainda vivo) ---------- */
// de costas, tronco meio erguido, pés para a mira, arma apontada; se arrasta empurrando com as pernas
export function downPose(A, st, dt) {
  const sp = Math.hypot(st.vx, st.vz); if (sp > .2) A.ph += dt * sp * 9; const s = Math.sin(A.ph), moving = sp > .2 ? 1 : 0;
  A.body.rotation.set(-1.22, 0, 0); A.body.position.set(0, -.08, .72); A.hips.rotation.set(0, 0, 0); A.hips.position.y = DIM.hip;
  const [L, R] = A.legs;
  L.th.rotation.set(-.8 - s * .35 * moving, 0, -.12); L.kn.rotation.x = 1.25 + s * .4 * moving;
  R.th.rotation.set(-.4 + s * .35 * moving, 0, .1); R.kn.rotation.x = .35 - s * .3 * moving;
  A.chest.rotation.set(.42, 0, Math.sin(performance.now() / 260) * .03); A.head.rotation.set(.45, 0, 0);
  const [AL, AR] = A.arms, g = A.gunHold.position;
  if (st.gun) {
    // braços esticados segurando a arma na linha da mira (compensa o tronco inclinado)
    A.gunHold.rotation.x = .8 - (st.recoil || 0) * 1.5; A.gunHold.position.set(DIM.gun[0], DIM.gun[1] + .02, DIM.gun[2] + .06);
    const ca = Math.cos(A.gunHold.rotation.x), sa = Math.sin(A.gunHold.rotation.x), fwd = Math.min(.36, st.gun * .55);
    reach(AR, g.x + .02, g.y - .05, g.z - .06, 1, -1.2, -.6); reach(AL, g.x, g.y - .02 - sa * fwd, g.z + ca * fwd - .06, -1, -1.2, -.4);
  } else {
    // sem arma: uma mão aperta a ferida, a outra apoia no chão
    AL.sh.rotation.set(.5, 0, .9); AL.el.rotation.set(-.4, 0, 0); AR.sh.rotation.set(-.6, 0, -.3); AR.el.rotation.set(-1.6, 0, 0);
  }
}
// rastejando de bruços, puxando o corpo com os braços e arrastando as pernas
export function crawlPose(A, st, dt) {
  const sp = Math.hypot(st.vx, st.vz); A.ph += dt * (sp > .15 ? 2.2 + sp * 4 : .4); const s = Math.sin(A.ph), c = Math.cos(A.ph);
  A.body.rotation.set(1.42, 0, s * .06); A.body.position.set(0, .1, -.74); A.hips.rotation.set(0, 0, s * .1);
  const [L, R] = A.legs; L.th.rotation.set(.05 + s * .12, 0, -.15); L.kn.rotation.x = .25 + Math.max(0, s) * .6; R.th.rotation.set(.05 - s * .12, 0, .15); R.kn.rotation.x = .25 + Math.max(0, -s) * .6;
  A.chest.rotation.set(-.32 - Math.abs(c) * .06, 0, -s * .08); A.head.rotation.set(-.75, 0, s * .1);
  const [AL, AR] = A.arms;
  AL.sh.rotation.set(-2.55 + s * .5, 0, -.35); AL.el.rotation.set(-.25 - Math.max(0, -s) * .9, 0, 0);
  AR.sh.rotation.set(-2.55 - s * .5, 0, .35); AR.el.rotation.set(-.25 - Math.max(0, s) * .9, 0, 0);
}

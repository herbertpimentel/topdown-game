// Personagem cartunesco montado por peças (cabeça grande, olhos esbugalhados, regata, calça cargo, chapéu bucket...).
// Tudo vem de uma "ficha" (spec) com escolhas de corpo, cabelo, rosto, olhos, roupas e cores: é a base do editor de personagem.
// Cada segmento do corpo é uma malha só, com as cores nos vértices; um único material serve para todos os personagens.
import * as THREE from 'three';
import { asset, has, info, mergePrims, names, toonMaterial } from '../assets/library.js';
import { gunState, poseGun } from './weaponPose.js';
export { pronePose, downPose, crawlPose } from './lying.js';

const PI = Math.PI, TAU = PI * 2;
export const SKINS = ['#f5d0ae', '#e8b48e', '#c98d65', '#a06a46', '#714a32', '#fbe3cf'];
export const HAIR_COLS = ['#2b1d16', '#5a3a22', '#a8652e', '#e3b35e', '#cfc8bd', '#d0402e', '#3a5fae', '#121212'];
// opções de cada encaixe: as peças que existem em assets-src/personagem/. Pasta nova aparece aqui sozinha
const P = 'personagem/', EMPTY = new THREE.BufferGeometry(), opts = (slot, none) => { const L = names(P + slot + '/').map(n => n.split('/').pop()).filter(n => !['base', 'zumbi', 'rasgado', 'blindagem'].includes(n)); return none ? ['none', ...L] : L; };
export const OPTIONS = {
  get hair() { return opts('cabelo', true); }, get hat() { return opts('chapeu', true); }, get top() { return opts('tronco'); }, get pants() { return ['jeans', ...opts('coxa')]; },
  get eyes() { return opts('olhos'); }, get mouth() { return opts('boca'); }, get scar() { return opts('cicatriz', true); }, get extra() { return opts('extra', true); }
};
const HAIRS = ['buzz', 'mop', 'bun', 'mohawk', 'long', 'spiky'];   // cabelos sorteados para os civis (ordem fixa: o sorteio é pelo id)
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
    skin: pickH([0, 1, 2, 3, 4, 5], id, 1), hair: pickH(HAIRS, id, 2), hairC: pickH([0, 1, 2, 3, 4], id, 3), hat: pickH(['none', 'none', 'cap', 'beanie'], id, 4), hatC: pickH(['#c84a3a', '#3a78c8', '#e0b84a'], id, 5),
    top: pickH(['tee', 'tank', 'hoodie'], id, 6), topC: pickH(['#d8d0c0', '#6a9ac8', '#c87a5a', '#7ac88a'], id, 7), pants: pickH(['jeans', 'shorts'], id, 8), pantsC: pickH(['#34507a', '#5a4a3a'], id, 9), shoeC: '#3a3a3a', mouth: pickH(['smile', 'flat'], id, 10)
  };
}

/* ---------- geometria: cada osso junta as peças de assets-src/personagem/ numa malha só ---------- */
const BASE = new WeakMap();   // geometria -> material de origem (para voltar depois do clarão branco do acerto)
export const baseMaterial = m => BASE.get(m.geometry) || avatarMaterial();
export const isBody = m => BASE.has(m.geometry);
const boneCache = new Map();
// list: [peça, cores, { hide: Set de nós escondidos, adjust: { nó: [x, y, z] }, mirror }]. Devolve [{ geo, material, solid }]
function bone(list) {
  list = list.filter(p => p && has(P + p[0])); const key = JSON.stringify(list.map(([n, t, o = {}]) => [n, t, [...(o.hide || [])], o.adjust, o.mirror])); let r = boneCache.get(key); if (r) return r;
  const prims = [];
  for (const [n, tint, { hide, adjust, mirror } = {}] of list) {
    const home = new Map();
    for (const k of asset(P + n).model.nodes) {
      const up = k.parent ? home.get(k.parent) : [0, 0, 0]; if (!up || (hide && hide.has(k.name))) { home.set(k.name, null); continue; }
      const mv = adjust && adjust[k.name], at = up.map((v, i) => v + k.pos[i] + (mv ? mv[i] : 0)); home.set(k.name, at); for (const q of k.prims) prims.push({ ...q, tint, at: mirror ? [-at[0], at[1], at[2]] : at, mirror });
    }
  }
  r = mergePrims(prims); for (const q of r) BASE.set(q.geo, q.material); boneCache.set(key, r); return r;
}
// a malha principal leva as outras (vidro, textura, brilho) como filhas
function boneMesh(list) {
  const M = bone(list).map(q => { const m = new THREE.Mesh(q.geo, q.material); m.castShadow = q.solid; m.receiveShadow = true; return m; });
  const main = M[0] || new THREE.Mesh(EMPTY, avatarMaterial()); for (const m of M.slice(1)) main.add(m); return main;
}
// o editor chama depois de trocar uma peça
export const resetAvatars = () => boneCache.clear();
// peça própria da roupa, ou a "base" quando ela não tem uma: braco/tank não existe, então vale braco/base
const orBase = (slot, k) => has(P + slot + '/' + k) ? slot + '/' + k : slot + '/base';

// medidas (metros): quadril a .78, cintura .82, ombros 1.22, cabeça de 1.32 a ~1.86
export const DIM = { hip: .78, thigh: .38, shin: .36, upper: .28, fore: .26, sh: [.235, .39], neck: .5, gun: [-.02, .33, .46] };

const skinOf = S => ({ pele: S.skin, cabelo: S.hairC });
const HAT_C = '#e9e2d0', hatTint = S => ({ ...skinOf(S), cor1: S.hatC || HAT_C });
function headParts(S) {
  const t = skinOf(S), hat = info(P + 'chapeu/' + S.hat), z = S.zombie, hide = new Set(hat.hides || []);
  return [[z ? 'cabeca/zumbi' : 'cabeca/base', t], ['olhos/' + (z ? 'zumbi' : S.eyes), t], ['boca/' + (z && S.mouth === 'open' ? 'zumbi' : S.mouth), t], S.scar !== 'none' && ['cicatriz/' + S.scar, t],
    S.hair !== 'none' && ['cabelo/' + S.hair, t, { hide, adjust: hat.adjust }], S.hat !== 'none' && !hat.loose && ['chapeu/' + S.hat, hatTint(S)]];
}
const topTint = S => ({ ...skinOf(S), cor1: S.topC || '#eeeeee' }), legTint = S => ({ ...skinOf(S), cor1: S.pantsC }), one = (slot, k, t, sx) => { const n = orBase(slot, k); return [n, t, { mirror: sx < 0 && !!info(P + n).mirror }]; };
const chestParts = S => { const t = topTint(S); return [['tronco/' + S.top, t], S.torn && ['extra/rasgado', t], S.armor && ['extra/blindagem', t], S.extra !== 'none' && ['extra/' + S.extra, t]]; };

export const avatarMaterial = () => toonMaterial();

// monta o boneco: root (pés no chão, olha para +z) > hips (giram com as pernas) e chest (gira com a mira)
export function normSpec(S) {
  S = { eyes: 'round', mouth: 'smile', scar: 'none', extra: 'none', hair: 'mop', hat: 'none', top: 'tank', pants: 'cargo', topC: '#eeeeee', pantsC: '#3d4a2c', shoeC: '#2a2a2a', hairC: 0, ...S };
  if (typeof S.skin === 'number') S.skin = SKINS[S.skin % SKINS.length]; if (!S.skin) S.skin = SKINS[0];
  if (typeof S.hairC === 'number') S.hairC = HAIR_COLS[S.hairC % HAIR_COLS.length];
  return S;
}
export function buildAvatar(S, gradientMap) {
  S = normSpec(S);
  const tt = topTint(S), lt = legTint(S), shoe = ['calcado/' + (S.shoe && has(P + 'calcado/' + S.shoe) ? S.shoe : 'base'), { ...skinOf(S), cor1: S.shoeC }];
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const hips = new THREE.Group(); hips.position.y = DIM.hip; body.add(hips); hips.add(boneMesh([one('quadril', S.pants, lt, 1)]));
  const legs = [-1, 1].map(sx => { const th = new THREE.Group(); th.position.set(sx * .095, 0, 0); hips.add(th); th.add(boneMesh([one('coxa', S.pants, lt, sx)])); const kn = new THREE.Group(); kn.position.y = -DIM.thigh; th.add(kn); kn.add(boneMesh([one('canela', S.pants, lt, sx)])); const ft = new THREE.Group(), sm = boneMesh([shoe]); ft.position.y = -DIM.shin; sm.position.y = DIM.shin; ft.add(sm); kn.add(ft); return { th, kn, ft }; });   // ft: tornozelo (a peça do calçado tem a origem no joelho)
  const chest = new THREE.Group(); chest.position.y = DIM.hip + .04; body.add(chest); chest.add(boneMesh(chestParts(S)));
  const head = new THREE.Group(); head.position.y = DIM.neck - .04; chest.add(head); head.add(boneMesh(headParts(S)));
  let helmet = null; if (info(P + 'chapeu/' + S.hat).loose) { helmet = boneMesh([['chapeu/' + S.hat, hatTint(S)]]); const o = info(P + 'chapeu/' + S.hat).seat || [0, .33, -.01]; helmet.position.set(...o); head.add(helmet); }   // peça separada: um tiro a arranca
  const arms = [-1, 1].map(sx => { const sh = new THREE.Group(); sh.position.set(sx * DIM.sh[0], DIM.sh[1], 0); chest.add(sh); sh.add(boneMesh([one('braco', S.top, tt, sx)])); const el = new THREE.Group(); el.position.y = -DIM.upper; sh.add(el); el.add(boneMesh([one('antebraco', S.top, tt, sx)])); return { sh, el, sx }; });
  const gunHold = new THREE.Group(); gunHold.position.set(...DIM.gun); chest.add(gunHold);
  return { root, body, hips, legs, chest, head, helmet, arms, gunHold, S, ph: 0, legYaw: 0, mv: 0, runK: 0, slK: 0, dx: 0, dz: 1, blink: 2 + Math.random() * 3 };
}

/* ---------- animação procedural ---------- */
const X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), Dt = new THREE.Vector3(), Pole = new THREE.Vector3(), U = new THREE.Vector3(), mm = new THREE.Matrix4();
// IK de dois ossos: aponta o braço (osso que pende em -y) para a mão alcançar o alvo; o cotovelo aponta para o "pole"
export function reach(arm, tx, ty, tz, px, py, pz) {
  const L1 = DIM.upper, L2 = DIM.fore + .03, sp = arm.sh.position;
  Dt.set(tx - sp.x, ty - sp.y, tz - sp.z); let d = Dt.length(); Dt.divideScalar(d || 1); d = Math.min(Math.max(d, .12), L1 + L2 - .005);
  const a = Math.acos(Math.max(-1, Math.min(1, (L1 * L1 + d * d - L2 * L2) / (2 * L1 * d)))), b = PI - Math.acos(Math.max(-1, Math.min(1, (L1 * L1 + L2 * L2 - d * d) / (2 * L1 * L2))));
  Pole.set(px, py, pz); X.crossVectors(Dt, Pole).normalize(); U.copy(Dt).applyAxisAngle(X, a);
  Y.copy(U).negate(); Z.crossVectors(X, Y); mm.makeBasis(X, Y, Z); arm.sh.quaternion.setFromRotationMatrix(mm); arm.el.rotation.set(-b, 0, 0);
}
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const angD = (a, b) => ((a - b + PI) % TAU + TAU) % TAU - PI;
const lerp = (a, b, k) => a + (b - a) * k, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), smooth = k => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); };

/* passada: cada pé segue uma trajetória e a perna é resolvida por IK (joelho e tornozelo saem dela).
   u 0..1 é a fase do pé. Apoio (u < D): o pé fica parado no chão enquanto o corpo passa por cima, e no fim o calcanhar sobe.
   Balanço: o calcanhar vem em direção ao quadril, o joelho passa dobrado à frente e a perna estica para pousar.
   E: quanto o corpo anda durante o apoio; H: altura do tornozelo no balanço; r: 0 andando .. 1 correndo; tip: quanto o pé sai pela ponta. Devolve em F: p (à frente), h (altura), a (inclinação do pé) */
const SOLE = .08, TOE = .185, HEEL = .095, F = { p: 0, h: 0, a: 0 };   // do tornozelo até a sola, a ponta e o calcanhar
// quanto o tornozelo sobe para o pé inclinado (a > 0: na ponta) encostar no chão sem afundar
const rise = a => { const s = Math.sin(a); return SOLE * Math.cos(a) + Math.max(TOE * s, -HEEL * s) - SOLE; };
function footPath(u, D, E, H, r, tip) {
  const f = lerp(.5, .42, r), off = lerp(.5, .8, r) * tip, p0 = -E * (1 - f), p1 = E * f;
  if (u < D) { const k = u / D; F.p = p1 - E * k; F.a = off * smooth((k - .5) / .5) - .16 * (1 - smooth(k * 6)); F.h = rise(F.a); return; }
  const k = (u - D) / (1 - D), k2 = k * k, k3 = k2 * k, m = -.45 * E;   // Hermite: sai e chega andando para trás, sem tranco no chão
  F.p = (2 * k3 - 3 * k2 + 1) * p0 + (k3 - 2 * k2 + k) * m + (3 * k2 - 2 * k3) * p1 + (k3 - k2) * m;
  F.h = rise(off) * (1 - k) * (1 - k) + H * Math.pow(Math.sin(PI * Math.pow(k, .8)), 1.3);
  F.a = k < .3 ? lerp(off, off + .45 * r, smooth(k / .3)) : lerp(off + .45 * r, -.16, smooth((k - .3) / .55));
}
// IK da perna: o tornozelo vai ao alvo (T, no espaço do quadril), o joelho dobra sempre para a frente
const T = new THREE.Vector3(), mH = new THREE.Matrix4(), qH = new THREE.Quaternion(), qF = new THREE.Quaternion(), eF = new THREE.Euler(0, 0, 0, 'YXZ'), LMAX = (DIM.thigh + DIM.shin) * .992;
function solveLeg(L) {
  const a = DIM.thigh, b = DIM.shin; T.sub(L.th.position); const d = clamp(T.length(), .2, LMAX); T.setLength(d);
  const kn = PI - Math.acos(clamp((a * a + b * b - d * d) / (2 * a * b), -1, 1)), A = a + b * Math.cos(kn), z = Math.asin(clamp(T.x / A, -.98, .98));
  let x = Math.atan2(T.z, T.y) - Math.atan2(-b * Math.sin(kn), -A * Math.cos(z)); x = ((x + PI) % TAU + TAU) % TAU - PI;
  L.th.rotation.set(x, 0, z); L.kn.rotation.set(kn, 0, 0);
}
// mãos no objeto: o alvo vem no espaço do personagem e passa para o do tronco, então elas não soltam quando o corpo inclina ou se abaixa
const mC = new THREE.Matrix4(), HP = new THREE.Vector3();
function holdLoad(A, ld, K, shake, dt) {
  A.chest.updateMatrix(); mC.multiplyMatrices(A.body.matrix, A.chest.matrix).invert(); const h = A.ldH || (A.ldH = { x: 0, y: .8, z: .25 });
  if (K < .25) { h.x = 0; h.y = .85; h.z = .25; } for (const k of ['x', 'y', 'z']) h[k] = damp(h[k], ld[k], 24, dt);
  for (const a of A.arms) { HP.set(h.x + a.sx * ld.hx + shake, h.y, h.z).applyMatrix4(mC); if (ld.push) reach(a, HP.x, HP.y, HP.z, a.sx, -.9, -.3); else reach(a, HP.x, HP.y, HP.z, a.sx * lerp(1, .45, ld.w), -1, -.5); }   // pesado: cotovelos junto ao corpo
}
// põe o pé i no ponto (x, y, z) do espaço do personagem, com a inclinação a e o giro yaw (usado deitado: lying.js)
export function footTo(A, i, x, y, z, a, yaw) {
  const g = A.legs[i]; A.body.updateMatrix(); A.hips.updateMatrix(); mH.multiplyMatrices(A.body.matrix, A.hips.matrix); qH.setFromRotationMatrix(mH).invert(); mH.invert(); T.set(x, y, z).applyMatrix4(mH); solveLeg(g);
  qF.copy(g.th.quaternion).multiply(g.kn.quaternion).invert().multiply(qH); g.ft.quaternion.setFromEuler(eF.set(a, yaw, 0)).premultiply(qF);
}
// st: { load (objeto carregado ou empurrado, ver load.js), heaveW (peso do arremesso), climb (subindo por uma beirada), limp (-1 perna esquerda ferida, 1 direita, 0 nada), vx, vz (m/s, mundo), aim (rad), gun (0 sem arma, ou comprimento), hold (nome da arma, ver HOLD em weaponPose.js), rl (recarga 0..1, ou -1), eq (saque 0..1), crouch 0..1, sprint, slide, vault, shoot, lean e tilt (inclinação do corpo em rad; os pés continuam no chão), act ('punch'|'kick'|'throw'|'use'), actT 0..1, zombie, dead }
export function poseAvatar(A, st, dt) {
  const sp = Math.hypot(st.vx, st.vz), moving = sp > .35;
  // objeto nas mãos ou sendo empurrado: lw é o peso (0..1), ck e pk quanto da pose de carregar e de empurrar já entrou (o pesado demora mais)
  const ld = st.load; if (ld) { A.ldW = ld.w; A.ldP = ld.push; } const lK = A.ldK = damp(A.ldK || 0, ld ? 1 : 0, ld ? 13 - 6 * ld.w : 11, dt), lw = A.ldW || 0, ck = A.ldP ? 0 : lK, pk = A.ldP ? lK : 0;
  const bend = A.ldB = damp(A.ldB || 0, ld ? ld.bend : 0, 16, dt), cr = Math.max(st.crouch || 0, bend * .95, ck * .16 * lw, pk * (.12 + .3 * lw));
  // pernas viram para onde você anda; andando para trás, elas viram de frente para a mira e o pé faz o caminho inverso
  // postura militar: com arma e sem correr, o quadril fica quase de frente para a mira e o passo de lado vira passo cruzado
  const tac = st.gun && !st.sprint && !st.zombie, lim = tac ? .55 + .6 * cr : 1.6;   // agachado, o quadril vira mais: anda quase de frente em vez de abrir as pernas de lado
  if (moving) { let rel = angD(Math.atan2(st.vx, st.vz), st.aim); if (Math.abs(rel) > 1.95) { rel = angD(rel + PI, 0); } rel = Math.max(-lim, Math.min(lim, rel)); A.legYaw = A.legYaw + angD(rel, A.legYaw) * (1 - Math.exp(-14 * dt)); }
  else A.legYaw = damp(A.legYaw, Math.abs(A.legYaw) > .9 ? A.legYaw * .5 : A.legYaw, 4, dt);
  A.hips.rotation.y = A.legYaw; A.chest.rotation.y = -A.legYaw * .0 + (st.zombie ? Math.sin(A.ph * .5) * .08 : 0);
  const run = st.sprint || sp > 5, fly = st.slide || st.vault || st.climb, zb = st.zombie ? 1 : 0;
  const mv = A.mv = damp(A.mv, moving ? 1 : 0, 11, dt), r = A.runK = damp(A.runK, clamp((sp - 1.5) / 5, 0, 1) * (1 - cr) * (1 - .5 * zb), 8, dt), sl = A.slK = damp(A.slK, fly ? 1 : 0, 18, dt);
  if (moving) { const k = mv < .15 ? 1 : 1 - Math.exp(-12 * dt); A.dx += (st.vx / sp - A.dx) * k; A.dz += (st.vz / sp - A.dz) * k; }
  // mancando: sg é o lado ferido (-1 esquerda, 1 direita), lk quanto manca
  const sg = st.limp || A.limpS || 0, lk = A.limpK = fly ? 0 : damp(A.limpK || 0, st.limp ? 1 : 0, 9, dt); A.limpS = lk > .01 ? sg : 0;
  // fase pela distância percorrida (uma volta = dois passos): o pé não escorrega no chão. Mais rápido = passo mais comprido
  const sdw = Math.abs(A.dx) * cr, step = (.42 + .135 * sp) * (1 - .28 * sdw) * (1 - .15 * cr) * (1 - .15 * lk) * (1 - .15 * zb) * (1 - .28 * lw * ck); if (moving) A.ph += sp * dt / step * PI;
  // quanto o passo é para a frente das pernas (1), de lado (0) ou para trás (-1)
  const fwd = A.dx * Math.sin(A.legYaw) + A.dz * Math.cos(A.legYaw), side = 1 - Math.min(1, Math.abs(fwd)), D0 = lerp(.62, .33, r) + .04 * cr + .08 * lw * lK, cy = Math.cos(A.legYaw), sy = Math.sin(A.legYaw), gun = st.gun ? 1 : 0;
  const GS = gunState(A, st, dt, run), rc = GS.rc, gk = gun * (1 - GS.gw);   // arma: corrida, recarga, saque e coice
  const now = performance.now(), P = A.feet || (A.feet = [{}, {}]);
  for (let i = 0; i < 2; i++) {
    const sx = i ? 1 : -1, o = P[i], hurt = sx === sg ? lk : 0, good = sx === sg ? 0 : lk;
    // perna ferida: apoio curto e pé baixo, aberto para fora; a boa pousa logo e segura o peso por mais tempo
    const D = Math.min(.8, D0 * (1 - .35 * hurt) * (1 + .25 * good)), u = (((A.ph / TAU + i * .5 + .12 * good) % 1) + 1) % 1;
    footPath(u, D, 2 * step * D * (1 - side * lerp(.3, .55, cr)), lerp(.11, .37, r) * (fwd > 0 ? 1 : 1 - .45 * Math.min(1, -fwd)) * (1 - .4 * side) * (1 - .5 * zb) * (1 - .5 * hurt), r * Math.max(0, fwd), 1 + Math.min(0, fwd) * .6);
    const air = u > D ? Math.sin((u - D) / (1 - D) * PI) : 0; o.wt = u < D ? Math.sin(u / D * PI) * mv : 0; if (hurt) { const q = Math.abs(((u - D / 2 + 1.5) % 1) - .5); o.hw = q < .3 ? (.5 + .5 * Math.cos(q / .3 * PI)) * mv : 0; } o.p = F.p * mv; o.u = u; o.D = D;
    // parado: pés afastados, um à frente do outro com arma; agachado, o de trás fica na ponta. Ferido: só encosta a ponta do pé
    const st0 = -sx * (.17 * pk + .03 + .06 * gun + .12 * cr) * (1 - lk) + hurt * .17, a0 = (i ? .75 * cr : 0) * (1 - lk) + hurt * .35, h0 = rise(a0);
    const w = lerp(.11 + .03 * cr, lerp(.085, .05, r) + .05 * cr, mv) + (.035 * ck + .02 * pk) * lw + hurt * (.03 + .07 * air), q = F.p * mv;
    const lat = sx * w, fr = st0 * (1 - mv) - sx * .05 * side * mv;
    const back = pk * (.27 + .36 * lw);   // empurrando, os pés ficam para trás e o corpo cai sobre o objeto
    o.x = lat * cy + fr * sy + A.dx * q; o.z = -lat * sy + fr * cy + A.dz * q - back; o.y = SOLE + lerp(h0, F.h, mv); o.a = lerp(a0, F.a, mv); o.yaw = A.legYaw + sx * (lerp(.2, .06, mv) + .12 * cr + .3 * hurt);
  }
  const [PL, PR] = P, wt = lk > .01 ? (sg > 0 ? PR : PL).hw * lk * (1 - .35 * r) || 0 : 0, gap = clamp((PR.p - PL.p) / .7, -1, 1) * (1 - sl), beat = Math.cos((PL.u - PL.D / 2) * TAU * 2) * mv * (1 - sl);   // beat: 1 no meio do apoio, -1 entre os passos
  // quadril: correndo, afunda no apoio e sobe no voo; andando, o contrário. Gira com a perna que vai à frente e cai do lado da perna no ar
  const bob = beat * lerp(-.012, .045, r) * (1 - .6 * lk), breath = Math.sin(now / 600) * .006 * (1 - mv) * (1 + 1.8 * lw * lK);
  // peso: cada passo afunda e joga o corpo para o lado do pé de apoio; parado fazendo força contra o que não anda, treme
  const dip = Math.max(PL.wt, PR.wt) * .035 * lw * lK, sway = (PR.wt - PL.wt) * .045 * lw * ck, strain = pk * (1 - mv) * (.3 + .7 * lw) * Math.sin(now / 23) * .006, surge = pk * mv * (.5 + .5 * beat) * .07 * lw;
  const lean = (st.lean || 0) * (1 - lK) - ck * (.04 + .15 * lw) * (1 - bend) + pk * (.15 + .22 * lw) + surge; A.ldSway = sway; A.ldBob = (breath * 1.5 - bob - dip) * ck;
  A.body.position.set(sway + strain + (PR.wt - PL.wt) * .025 * (1 - r * .5) - sg * .05 * lk * (1 - mv) + sg * .03 * wt, -.015 + .04 * (1 - mv) * (1 - cr) * (1 - .3 * gun) - .045 * r * (1 - sl) - .015 * (tac ? 1 : 0) * (1 - cr) + breath - bob - cr * lerp(.34, .29 - .07 * sdw, mv) - .25 * sl * (st.slide ? 1 : 0) - .06 * wt - dip - rc.z * .12, -.07 * cr * (1 - ck) + .07 * ck - pk * (.27 + .36 * lw) - rc.z * .3);
  A.body.rotation.set(lean, 0, (st.tilt || 0) - sway * .9 - sg * .09 * wt);
  const turn = -gap * lerp(.16, .3, r) * Math.max(0, fwd) * (1 - .5 * lk); A.hips.rotation.set(.12 * r * (1 - sl) + .25 * cr, A.legYaw * (1 - .2 * cr) + turn + GS.blade * .45 * (1 - mv * .5), (PR.wt - PL.wt) * lerp(.05, .08, r));
  A.body.updateMatrix(); A.hips.updateMatrix(); mH.multiplyMatrices(A.body.matrix, A.hips.matrix); qH.setFromRotationMatrix(mH).invert(); mH.invert();
  const [L, R] = A.legs;
  for (let i = 0; i < 2; i++) {
    const g = A.legs[i], o = P[i]; T.set(o.x, o.y, o.z).applyMatrix4(mH); solveLeg(g);
    qF.copy(g.th.quaternion).multiply(g.kn.quaternion).invert().multiply(qH); g.ft.quaternion.setFromEuler(eF.set(o.a, o.yaw, 0)).premultiply(qF);   // pé com a inclinação da passada, qualquer que seja a canela
  }
  if (sl > .01) {   // deslize, pulo de obstáculo e escalada: poses próprias, misturadas
    const m = (g, x, k) => { const t = g.th.rotation, f = g.ft.rotation; t.set(lerp(t.x, x, sl), 0, lerp(t.z, 0, sl)); g.kn.rotation.x = lerp(g.kn.rotation.x, k, sl); f.set(f.x * (1 - sl), f.y * (1 - sl), f.z * (1 - sl)); };
    if (fly) A.flyV = st.slide ? 0 : st.climb ? 2 : 1;
    if (A.flyV === 2) { const a = Math.sin(now / 110); m(L, -.75 - a * .5, 1.1 + a * .4); m(R, -.75 + a * .5, 1.1 - a * .4); }   // pés procurando apoio na parede
    else if (A.flyV) { m(L, -1.2, 1.6); m(R, -.6, 1.2); } else { m(L, -1.35, .25); m(R, -1.2, 1.6); }
  }
  if (st.act === 'kick' && st.actT < 1) { const k = Math.sin(Math.min(1, st.actT) * PI); R.th.rotation.x = lerp(R.th.rotation.x, -1.6, k); R.kn.rotation.x = lerp(R.kn.rotation.x, .1, k); R.ft.rotation.x = lerp(R.ft.rotation.x, -.2, k); }
  // tronco: inclina na corrida e no agachar, absorve o passo com um leve atraso; os ombros giram ao contrário do quadril
  const pitch = cr * .36 + r * (gun ? .14 : .24) + (tac ? .13 : 0) + zb * .32 + lk * (.1 + .12 * wt) + Math.sin((PL.u - PL.D / 2) * TAU * 2) * .03 * r * mv + bend * .5 + pk * (.1 + .12 * lw) + ck * .05 * lw;
  A.chest.rotation.set(pitch - rc.z * 1.3 + GS.kr * .07, (zb ? Math.sin(A.ph * .5) * .08 : 0) - turn * lerp(1, .25, gk) + GS.blade + rc.z * 1.5 * gun, (PL.wt - PR.wt) * .035 - sg * (.16 * wt - .08 * (1 - mv) * lk));
  A.head.rotation.set(zb ? -.15 + Math.sin(A.ph * .7) * .1 : -cr * .3 - r * .12 - .06 * lk, zb ? 0 : turn * lerp(.8, .25, gk) - GS.blade * (1 - .25 * GS.kr) - rc.z * .9 * gun, (zb ? Math.sin(A.ph * .5) * .25 : 0) + sg * .12 * wt - (st.shoot && GS.H.blade > .3 ? .1 : .04) * gk);   // encosta o rosto na arma
  A.head.rotation.x += rc.z * .7 - rc.p * .12 + GS.kr * .3 - pk * (.12 + .1 * lw) + (pk * (1 - mv) + ck * .4) * lw * .28;   // olha para a frente; no esforço, abaixa a cabeça
  // braços
  const [AL, AR] = A.arms;
  if (st.dead) return;
  if (st.climb) { for (const a of A.arms) { a.sh.rotation.set(-2.75, 0, a.sx * .1); a.el.rotation.set(-.35, 0, 0); } A.head.rotation.x = -.45; }   // mãos na beirada
  else if (ld) holdLoad(A, ld, lK, strain, dt);
  else if (st.act === 'heave' && st.actT < 1) {   // arremesso com os dois braços: o pesado leva o corpo junto
    const t = st.actT, k = Math.sin(Math.min(1, t * 1.5) * PI * .5) * (1 - smooth((t - .55) / .45)), w = st.heaveW || 0;
    for (const a of A.arms) { a.sh.rotation.set(-1.1 - k * .95, 0, -a.sx * .08); a.el.rotation.set(-.9 * (1 - k), 0, 0); } A.chest.rotation.x += lerp(-.18, .2 + .45 * w, smooth(t * 2.2)) * (1 - smooth((t - .6) / .4));
  }
  else if (st.zombie) {
    for (const a of A.arms) { a.sh.rotation.set(-1.35 + Math.sin(A.ph + a.sx) * .15, 0, -a.sx * .12); a.el.rotation.set(-.25, 0, 0); }
    if (st.act === 'punch' && st.actT < 1) { const k = Math.sin(st.actT * PI); AR.sh.rotation.x = -1.35 - k * .6; AL.sh.rotation.x = -1.35 - k * .6; }
  } else if (st.gun) poseGun(A, st, dt, { gap, beat, mv, r, breath, lean, lk, sg, run });   // weaponPose.js
  else {
    // braços soltos: balançam ao contrário das pernas; golpe, arremesso e "usar" por cima
    // correndo, cotovelo fechado e mão subindo na frente; andando, braço quase solto
    const arm = (a, f) => { const sw = f * mv * (1 - .4 * cr); a.sh.rotation.set(-sw * lerp(.5, .95, r) + .12 * r - .35 * cr, 0, -a.sx * (.12 + .06 * r)); a.el.rotation.set(-lerp(.28, 1.55, r) - Math.max(0, sw) * .4 - .5 * cr, 0, 0); };
    arm(AL, gap); arm(AR, -gap);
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

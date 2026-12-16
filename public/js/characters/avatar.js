// Personagem cartunesco montado por peças (cabeça grande, olhos esbugalhados, regata, calça cargo, chapéu bucket...).
// Tudo vem de uma "ficha" (spec) com escolhas de corpo, cabelo, rosto, olhos, roupas e cores: é a base do editor de personagem.
// Cada segmento do corpo é uma malha só, com as cores nos vértices; um único material serve para todos os personagens.
import * as THREE from 'three';
import { asset, has, info, mergePrims, names, toonMaterial } from '../assets/library.js';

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
  const legs = [-1, 1].map(sx => { const th = new THREE.Group(); th.position.set(sx * .095, 0, 0); hips.add(th); th.add(boneMesh([one('coxa', S.pants, lt, sx)])); const kn = new THREE.Group(); kn.position.y = -DIM.thigh; th.add(kn); kn.add(boneMesh([one('canela', S.pants, lt, sx), shoe])); return { th, kn }; });
  const chest = new THREE.Group(); chest.position.y = DIM.hip + .04; body.add(chest); chest.add(boneMesh(chestParts(S)));
  const head = new THREE.Group(); head.position.y = DIM.neck - .04; chest.add(head); head.add(boneMesh(headParts(S)));
  let helmet = null; if (info(P + 'chapeu/' + S.hat).loose) { helmet = boneMesh([['chapeu/' + S.hat, hatTint(S)]]); const o = info(P + 'chapeu/' + S.hat).seat || [0, .33, -.01]; helmet.position.set(...o); head.add(helmet); }   // peça separada: um tiro a arranca
  const arms = [-1, 1].map(sx => { const sh = new THREE.Group(); sh.position.set(sx * DIM.sh[0], DIM.sh[1], 0); chest.add(sh); sh.add(boneMesh([one('braco', S.top, tt, sx)])); const el = new THREE.Group(); el.position.y = -DIM.upper; sh.add(el); el.add(boneMesh([one('antebraco', S.top, tt, sx)])); return { sh, el, sx }; });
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

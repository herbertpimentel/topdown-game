// Biblioteca de modelos. Cada objeto do jogo é um modelo + um JSON, em assets-src/<categoria>/<nome>/:
//   dev (npm run dev)         lê o FBX direto
//   produção (npm run build)  lê o GLB gerado em dist/models
// Numa página de projeto entram também os modelos dele (projects/<id>/assets), no lugar dos do motor de mesmo nome.
// Quem usa pede pelo nome: spawn('rua/poste'). O resultado é um grupo com as peças que se mexem separadas (parts do JSON,
// vidro_*, farol_*, lanterna_* e roda_*) e todo o resto unido numa malha só, com as cores nos vértices.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { flatten, parseFbx, place } from './model.js';
import { withProject } from '../core/project.js';

const LIB = new Map(), vary = new Map();
const GRAD = (() => { const t = new THREE.DataTexture(new Uint8Array([95, 95, 95, 255, 175, 175, 175, 255, 255, 255, 255, 255]), 3, 1); t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return t; })();

/* ---------- carregar ---------- */
let loaders = null;
const getLoaders = async fmt => { loaders ||= {}; if (fmt === 'fbx') return loaders.fbx ||= (await import('three/addons/loaders/FBXLoader.js')).FBXLoader; return loaders.glb ||= new (await import('three/addons/loaders/GLTFLoader.js')).GLTFLoader(); };
export async function readModel(buf, fmt, dir = '') {
  const L = await getLoaders(fmt); if (fmt === 'fbx') return parseFbx(L, buf, dir);
  return flatten((await L.parseAsync(buf, dir)).scene);
}
export const getManifest = async () => { const r = await fetch(withProject('/models/manifest.json'), { cache: 'no-cache' }); if (!r.ok) throw new Error('lista de modelos: ' + r.status); return r.json(); };
// (re)registra um objeto: usado na carga e pelo editor a cada mudança
export function register(name, raw, json = {}) {
  const model = place(raw, json); LIB.set(name, { name, raw, json, model, cache: new Map(), sockets: { ...Object.fromEntries(Object.entries(model.points).map(([k, pos]) => [k, { pos }])), ...json.sockets } }); vary.clear();
}
export async function loadOne(name, a) { const r = await fetch(a.url); if (!r.ok) throw new Error(`${name}: ${r.status}`); return readModel(await r.arrayBuffer(), a.format, a.url.slice(0, a.url.lastIndexOf('/') + 1)); }
// want: só os nomes que interessam (a ficha de personagem não precisa dos prédios)
export async function loadAssets(onStep, want = null) {
  const M = await getManifest(), list = Object.entries(M.assets).filter(([n]) => !want || want(n)); let n = 0; const bad = [];
  await Promise.all(Array.from({ length: 12 }, async () => { for (let e; (e = list.pop());) { const [name, a] = e; try { register(name, await loadOne(name, a), a.json); } catch (err) { console.error('modelo', name, err); bad.push(name); } onStep && onStep(++n, M.count); } }));
  if (!LIB.size) throw new Error('nenhum modelo carregou'); return bad;   // um arquivo com defeito não derruba o jogo
}

/* ---------- consultar ---------- */
export const has = n => LIB.has(n);
export const asset = n => LIB.get(n) || null;
export const info = n => LIB.get(n)?.json || {};
export const names = (dir = '') => [...LIB.keys()].filter(k => k.startsWith(dir)).sort();
// variações: rua/arvore -> rua/arvore, rua/arvore_a, rua/arvore_b...
export function variants(base) { let v = vary.get(base); if (!v) { const re = new RegExp(`^${base.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(_[a-z])?$`); vary.set(base, v = names(base).filter(n => re.test(n))); } return v; }
export const pickVariant = (base, r = Math.random()) => { const v = variants(base); return v[Math.min(v.length - 1, r * v.length | 0)] || base; };
export const sizeOf = n => info(n).size || [1, 1, 1];
export const socket = (n, k) => asset(n)?.sockets[k] || null;

/* ---------- cor ---------- */
// material pele, cabelo, cor1 ou cor2 recebe a cor pedida; cor1_85 = 85% dela. Os outros ficam com a cor do arquivo
const TINT = /^(pele|cabelo|cor1|cor2)(?:_(\d+))?$/, col = new THREE.Color();
export function colorOf(mat, tint) { const m = TINT.exec(mat.name); if (!m || !tint || tint[m[1]] == null) return mat.color; col.set(tint[m[1]]); if (m[2]) col.multiplyScalar(+m[2] / 100); return [col.r, col.g, col.b]; }
// sorteia as cores de "colors" no JSON
export function pickTint(name, r = Math.random) { const C = info(name).colors; if (!C) return null; const t = {}; for (const [k, L] of Object.entries(C)) t[k] = L[r() * L.length | 0]; return t; }

/* ---------- malhas ---------- */
const MATS = new Map();
function material(kind, map, opacity) {
  const key = [kind, map ? map.uuid : '', opacity].join('|'); let m = MATS.get(key); if (m) return m;
  const o = { vertexColors: true, map: map || null, ...(opacity < 1 && { transparent: true, opacity, depthWrite: false }) };
  m = kind === 'glow' ? new THREE.MeshBasicMaterial(o) : kind === 'glass' ? new THREE.MeshPhongMaterial({ ...o, shininess: 120, specular: 0xffffff }) : new THREE.MeshToonMaterial({ ...o, gradientMap: GRAD }); MATS.set(key, m); return m;
}
export const toonMaterial = () => material('toon', null, 1);   // material comum de quase tudo
// junta pedaços [{ geo, mat, at, tint }] em malhas { geo, material, solid }, uma por tipo de material
export function mergePrims(prims, tint) {
  const G = new Map();
  for (const { geo, mat, at, mirror, tint: own } of prims) {
    const kind = mat.glow ? 'glow' : mat.opacity < 1 ? 'glass' : 'toon', key = [kind, mat.map ? mat.map.uuid : '', mat.opacity].join('|'), g = geo.clone();
    if (mirror) { g.scale(-1, 1, 1); for (const A of Object.values(g.attributes)) { const s = A.itemSize, a = A.array; for (let t = 0; t < A.count; t += 3) for (let c = 0; c < s; c++) { const i = (t + 1) * s + c, j = (t + 2) * s + c; [a[i], a[j]] = [a[j], a[i]]; } } }
    if (at) g.translate(at[0], at[1], at[2]);
    const n = g.attributes.position.count, c = new Float32Array(n * 3), k = colorOf(mat, own || tint); for (let i = 0; i < n; i++) c.set(k, i * 3); g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    let q = G.get(key); if (!q) G.set(key, q = { kind, map: mat.map, opacity: mat.opacity, L: [] }); q.L.push(g);
  }
  return [...G.values()].sort((a, b) => (a.kind !== 'toon') - (b.kind !== 'toon')).map(q => { const geo = q.L.length > 1 ? mergeGeometries(q.L) : q.L[0]; geo.computeBoundingSphere(); geo.computeBoundingBox(); return { geo, material: material(q.kind, q.map, q.opacity), solid: q.kind === 'toon' }; });
}
const FREE = /^(vidro|roda|farol|lanterna)_|^texto$/;
export const partList = (J, id) => [].concat(J.parts?.[id] || []).map(p => ({ node: id, axis: 'y', move: 'rotate', value: 0, ...p }));
export function buildTree(a, tint) {
  const J = a.json, free = new Set(Object.keys(J.parts || {}).flatMap(id => partList(J, id).map(p => p.node))), root = new THREE.Group(), by = new Map(), own = new Map([[root, []]]), home = new Map();
  for (const n of a.model.nodes) {
    const up = n.parent ? home.get(n.parent) : { g: root, at: [0, 0, 0] }, at = up.at.map((v, i) => v + n.pos[i]);
    if (free.has(n.name) || FREE.test(n.name)) { const g = new THREE.Group(); g.name = n.name; g.position.set(...at); g.userData.node = n.name; up.g.add(g); by.set(n.name, g); own.set(g, n.prims.map(p => ({ ...p }))); home.set(n.name, { g, at: [0, 0, 0] }); }
    else { own.get(up.g).push(...n.prims.map(p => ({ ...p, at }))); home.set(n.name, { g: up.g, at }); }
  }
  for (const [g, prims] of own) { const M = mergePrims(prims, tint).map(q => { const m = new THREE.Mesh(q.geo, q.material); m.castShadow = q.solid; m.receiveShadow = true; m.userData.kind = q.solid ? 'solid' : 'extra'; return m; }); if (M.length) { g.children.unshift(...M); for (const m of M) m.parent = g; } }
  return root;
}
// cópia pronta para a cena. As geometrias são divididas entre todas as cópias da mesma cor
export function spawn(name, { tint = null } = {}) {
  const a = LIB.get(name); if (!a) { console.warn('modelo ausente:', name); return null; }
  const key = tint ? JSON.stringify(tint) : ''; let t = a.cache.get(key); if (!t) a.cache.set(key, t = buildTree(a, tint));
  const g = t.clone(true); g.userData.asset = name; return g;
}
export const nodeOf = (g, name) => { let r = null; g.traverse(o => { if (!r && o.userData.node === name) r = o; }); return r; };
// função 0..1 que abre a parte id do grupo g (todas as peças dela juntas), ou null se o modelo não tem essa parte
export function partPose(g, id, sign = 1) {
  const F = partList(info(g.userData.asset), id).map(p => { const n = nodeOf(g, p.node); if (!n) return null; n.userData.part = 1; if (p.move === 'slide') { const at = n.position[p.axis]; return a => { n.position[p.axis] = at + p.value * a; }; } const v = p.value * sign * Math.PI / 180; return a => { n.rotation[p.axis] = v * a; }; }).filter(Boolean);
  return F.length ? a => { for (const f of F) f(a); } : null;
}

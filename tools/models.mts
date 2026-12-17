// Leitura dos modelos no Node (build, testes e servidor de desenvolvimento).
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, existsSync, statSync } from 'node:fs';
import { dirname, join, relative, sep, basename, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..'), SRC = join(ROOT, 'assets-src'), OUT = join(ROOT, 'dist', 'models');

// um objeto é uma pasta com <nome>.fbx (e, se houver, <nome>.json)
export function scan(root = SRC) {
  const out = []; if (!existsSync(root)) return out;
  const walk = d => { for (const e of readdirSync(d, { withFileTypes: true })) if (e.isDirectory()) { const p = join(d, e.name), f = join(p, e.name + '.fbx'); if (existsSync(f)) out.push({ name: relative(root, p).split(sep).join('/'), dir: p, fbx: f, jsonFile: join(p, e.name + '.json') }); walk(p); } };
  walk(root); return out.sort((a, b) => a.name < b.name ? -1 : 1);
}
export const readJson = a => { if (!existsSync(a.jsonFile)) return {}; try { return JSON.parse(readFileSync(a.jsonFile, 'utf8')); } catch (e) { throw new Error(`${a.name}.json inválido: ${e.message}`); } };
export function devManifest(root = SRC, url = '/models') {
  const assets = {}; for (const a of scan(root)) { let json = {}; try { json = readJson(a); } catch (e) { console.error(e.message); } assets[a.name] = { format: 'fbx', url: `${url}/${a.name}/${basename(a.fbx)}?v=${Math.round(statSync(a.fbx).mtimeMs)}`, json }; }
  return { count: Object.keys(assets).length, dev: true, assets };
}

// FBXLoader no Node: imagens viram bytes em vez de <img>
let FBX = null; const blobs = new Map();
async function loader() {
  if (FBX) return FBX; const THREE = await import('three'); let n = 0;
  globalThis.window ||= { URL: { createObjectURL: b => { const k = 'blob:' + ++n; blobs.set(k, b); return k; } }, innerWidth: 1, innerHeight: 1 };
  THREE.TextureLoader.prototype.load = function (url) { const t = new THREE.Texture(); t.userData.url = (url.startsWith('blob:') ? '' : this.path || '') + url; return t; };
  return FBX = (await import('three/examples/jsm/loaders/FBXLoader.js')).FBXLoader;
}
export async function readFbx(a) {
  const L = await loader(), { parseFbx } = await import('../public/js/assets/model.js'), b = readFileSync(a.fbx);
  return parseFbx(L, b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), a.dir + '/');
}
const MIME = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp' };
export async function imageOf(map) {
  const u = map.userData.url; if (u.startsWith('blob:')) { const b = blobs.get(u); return { mime: b.type, data: Buffer.from(await b.arrayBuffer()) }; }
  if (!existsSync(u) || !MIME[extname(u).toLowerCase()]) return null; return { mime: MIME[extname(u).toLowerCase()], data: readFileSync(u) };
}
export const hash = b => createHash('sha1').update(b).digest('hex').slice(0, 10);

// confere o JSON contra o modelo: devolve { errors, warnings }
export function validate(name, raw, J, fxNames) {
  const errors = [], warnings = [], nodes = new Set(raw.nodes.map(n => n.name)), num3 = v => Array.isArray(v) && v.length === 3 && v.every(Number.isFinite);
  if (!raw.nodes.some(n => n.prims.length)) errors.push('o FBX não tem nenhuma malha');
  for (const k of ['size', 'offset', 'rotation']) if (J[k] !== undefined && !num3(J[k])) errors.push(`${k} precisa ser uma lista de 3 números`);
  for (const [id, L] of Object.entries(J.parts || {})) for (const p of [].concat(L)) { const n = p.node || id; if (!nodes.has(n)) errors.push(`parte "${id}": o FBX não tem um objeto chamado "${n}"`); if (!['x', 'y', 'z'].includes(p.axis)) errors.push(`parte "${id}": eixo inválido`); }
  for (const [k, s] of Object.entries(J.sockets || {})) { if (!num3(s.pos)) errors.push(`ponto "${k}": pos precisa ser uma lista de 3 números`); if (s.fx && !fxNames.includes(s.fx)) errors.push(`ponto "${k}": efeito desconhecido "${s.fx}" (há: ${fxNames.join(', ')})`); }
  if (J.size && num3(J.size)) {
    const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9], at = new Map(), s = [].concat(J.scale ?? 1), o = J.offset || [0, 0, 0];
    for (const n of raw.nodes) { const p = n.parent ? at.get(n.parent).map((v, i) => v + n.pos[i]) : n.pos; at.set(n.name, p); for (const q of n.prims) { q.geo.computeBoundingBox(); const b = q.geo.boundingBox; b.min.toArray().forEach((v, i) => { lo[i] = Math.min(lo[i], v + p[i]); hi[i] = Math.max(hi[i], b.max.toArray()[i] + p[i]); }); } }
    const dim = hi.map((v, i) => (v - lo[i]) * (s[i] ?? s[0])), big = Math.max(...dim) / Math.max(...J.size); if (big > 8 || big < .12) warnings.push(`tamanho suspeito: modelo com ${dim.map(v => v.toFixed(2)).join(' x ')} m para uma caixa de ${J.size.join(' x ')} m (unidade do FBX?)`);
  }
  for (const n of raw.nodes) for (const q of n.prims) if (q.mat.map && !/\.(png|jpe?g|webp)$|^blob:/i.test(q.mat.map.userData.url || '.png')) warnings.push(`textura não suportada: ${q.mat.map.userData.url}`);
  return { errors, warnings };
}

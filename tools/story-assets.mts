// Gera os modelos da narrativa: tools/placeholders/historia.mjs -> public/assets/historia/*.glb + lista.json.
//   node tools/story-assets.mjs
// Para trocar um modelo por um feito à mão, ponha o GLB com o mesmo nome e tire a entrada de historia.mjs (o gerador só escreve o que está lá).
import { mkdirSync, writeFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import models from './placeholders/historia.mjs';
import { BOX, matDef } from './placeholders/shapes.mjs';
import { writeGlb } from './glb.mjs';

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'public', 'assets', 'historia'), mats = {}; mkdirSync(OUT, { recursive: true });
const material = n => mats[n] ||= (() => { const d = matDef(n), c = new THREE.Color(d.color); return { name: n, color: [c.r, c.g, c.b].map(v => +v.toFixed(4)), opacity: d.opacity || 1, glow: d.glow || 0 }; })();
const prim = s => { const g = (s.geo === BOX ? new THREE.BoxGeometry(1, 1, 1) : s.geo).clone(), q = g.index ? g.toNonIndexed() : g; return { mat: material(s.mat), geo: q.applyMatrix4(s.m) }; };
let bytes = 0;
for (const [name, { root }] of Object.entries(models)) {
  const nodes = [], base = name.split('/').pop(), walk = (n, parent) => { nodes.push({ name: n.n, parent, pos: n.at, prims: n.s.map(prim) }); for (const k of n.k) walk(k, n.n); };
  walk(Array.isArray(root) ? { n: base, at: [0, 0, 0], s: root, k: [] } : root, null);
  const glb = await writeGlb({ nodes, points: {} }, async () => null); writeFileSync(join(OUT, base + '.glb'), glb); bytes += glb.length;
}
const all = readdirSync(OUT).filter(f => f.endsWith('.glb')).map(f => f.slice(0, -4)).sort(); writeFileSync(join(OUT, 'lista.json'), JSON.stringify(all) + '\n');
console.log(`${Object.keys(models).length} modelos gerados, ${all.length} na lista (${(bytes / 1024).toFixed(0)} KB) em public/assets/historia`);

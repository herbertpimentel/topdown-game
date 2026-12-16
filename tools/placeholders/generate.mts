// Gera os FBX + JSON de placeholder em assets-src/. Nunca toca num arquivo que você trocou:
//   npm run placeholders            cria só o que falta
//   npm run placeholders -- --refresh [filtro]   refaz os FBX que ainda são placeholders gerados (o JSON só com --json)
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import catalog from './catalog.mjs';
import { toModel } from './shapes.mjs';
import { writeFbx, CREATOR } from './fbxWriter.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'assets-src'), argv = process.argv.slice(2), refresh = argv.includes('--refresh'), json = argv.includes('--json'), filter = argv.find(a => !a.startsWith('--'));
// JSON legível: listas curtas numa linha só
const pretty = o => JSON.stringify(o, null, 2).replace(/\[\s+((?:-?[\d.e-]+|"[^"]*")(?:,\s+(?:-?[\d.e-]+|"[^"]*"))*)\s+\]/g, (_, a) => '[' + a.replace(/\s+/g, ' ') + ']') + '\n';
const mine = f => readFileSync(f).subarray(0, 4096).includes(CREATOR);
let made = 0, kept = 0;
for (const [name, { root, json: J }] of Object.entries(catalog)) {
  if (filter && !name.includes(filter)) continue;
  const base = name.split('/').pop(), dir = join(ROOT, name), fbx = join(dir, base + '.fbx'), js = join(dir, base + '.json'); mkdirSync(dir, { recursive: true });
  if (!existsSync(fbx) || (refresh && mine(fbx))) { writeFileSync(fbx, writeFbx(toModel(base, root))); made++; } else kept++;
  if (!existsSync(js) || (refresh && json && mine(fbx))) writeFileSync(js, pretty(J));
}
console.log(`${made} FBX gerados, ${kept} mantidos, em ${ROOT}`);

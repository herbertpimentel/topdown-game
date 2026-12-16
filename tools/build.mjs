// npm run build: converte assets-src/*.fbx em dist/models/*.glb e grava o manifest. Falha se algum modelo não bate com o seu JSON.
import { mkdirSync, rmSync, writeFileSync, renameSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { scan, readJson, readFbx, imageOf, validate, hash, OUT } from './models.mjs';
import { writeGlb } from './glb.mjs';
import { FX_NAMES } from '../public/js/assets/fxPresets.js';

const TMP = OUT + '.tmp', assets = {}; let bad = 0, bytes = 0; rmSync(TMP, { recursive: true, force: true });
const list = scan(); if (!list.length) { console.error('nenhum FBX em assets-src'); process.exit(1); }
for (const a of list) {
  try {
    const J = readJson(a), raw = await readFbx(a), { errors, warnings } = validate(a.name, raw, J, FX_NAMES);
    for (const w of warnings) console.warn(`aviso  ${a.name}: ${w}`);
    if (errors.length) { bad++; for (const e of errors) console.error(`ERRO   ${a.name}: ${e}`); continue; }
    const glb = await writeGlb(raw, imageOf), f = join(TMP, a.name + '.glb'); mkdirSync(dirname(f), { recursive: true }); writeFileSync(f, glb); bytes += glb.length;
    assets[a.name] = { format: 'glb', url: `/models/${a.name}.glb?v=${hash(glb)}`, json: J };
  } catch (e) { bad++; console.error(`ERRO   ${a.name}: ${e.message}`); }
}
if (bad) { rmSync(TMP, { recursive: true, force: true }); console.error(`\n${bad} modelo(s) com problema; dist/ não foi alterado`); process.exit(1); }
writeFileSync(join(TMP, 'manifest.json'), JSON.stringify({ count: list.length, assets })); if (existsSync(OUT)) rmSync(OUT, { recursive: true }); renameSync(TMP, OUT);
console.log(`${list.length} modelos em dist/models (${(bytes / 1048576).toFixed(1)} MB)`);

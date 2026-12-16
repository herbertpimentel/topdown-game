// Modelos: cada FBX combina com o seu JSON, tudo o que o jogo pede existe, e as partes que abrem têm os ids do interagível.
import { check, done } from './helpers.mjs';
import { scan, readJson, readFbx, validate } from '../tools/models.mjs';
import { FX_PRESETS } from '../public/js/assets/fxPresets.js';
import { INTERACTABLES } from '../shared/interactables.js';
import { segments } from '../shared/props.js';
import { PREFABS, buildLevel } from '../shared/prefabs.js';
import fs from 'node:fs';
import { WIDS, WD, VEHICLES } from '../shared/core.js';

const list = scan(), J = new Map(), bad = [];
for (const a of list) { const j = readJson(a); J.set(a.name, j); try { for (const e of validate(a.name, await readFbx(a), j, Object.keys(FX_PRESETS)).errors) bad.push(`${a.name}: ${e}`); } catch (e) { bad.push(`${a.name}: ${e.message}`); } }
check('cada FBX abre e combina com o JSON', list.length > 100 && !bad.length, bad.join(' | ') || `${list.length} modelos`);
check('todo modelo tem JSON com size', list.every(a => a.name.startsWith('personagem/') || J.get(a.name).size), list.filter(a => !a.name.startsWith('personagem/') && !J.get(a.name).size).map(a => a.name).join(', '));

// ids das partes: os de shared/interactables.js
const need = { 'estrutura/porta_1m': 'door', 'estrutura/porta_2m': 'door', 'objetos/bau': 'cache', 'objetos/cacamba': 'dump' }, miss = [];
for (const n of J.keys()) { if (n.startsWith('veiculos/car_')) need[n] = 'car'; if (VEHICLES[n.slice(9)]) need[n] = n.slice(9); const k = n.startsWith('moveis/') && n.slice(7); if (k && INTERACTABLES[k]) need[n] = k; }
for (const [n, k] of Object.entries(need)) for (const p of INTERACTABLES[k].parts) if (!J.get(n)?.parts?.[p.id]) miss.push(`${n}: ${p.id}`);
check('toda parte que abre existe no modelo', !miss.length, miss.join(', '));
check('todo móvel dos prefabs tem modelo', Object.values(PREFABS).filter(p => p.t === 'furniture').every(p => J.has('moveis/' + p.use)), Object.values(PREFABS).filter(p => p.t === 'furniture' && !J.has('moveis/' + p.use)).map(p => p.use).join(', '));
check('toda arma tem modelo com o ponto "cano"', WIDS.every(w => J.get('armas/' + w)?.sockets?.cano), WIDS.filter(w => !J.get('armas/' + w)?.sockets?.cano).join(', '));
// shared/weapons.js repete o ponto do cano (o servidor não abre modelos): mão em HOLD (weaponPose.js) + ponto "cano" do JSON
{
  const src = fs.readFileSync(new URL('../../public/js/characters/weaponPose.ts', import.meta.url), 'utf8'), grip = k => (src.match(new RegExp(`^  ${k}: \\{ \\.\\.\\.LONG, g: \\[([^\\]]+)`, 'm')) || src.match(/LONG = \{ g: \[([^\]]+)/))[1].split(',').map(Number);
  const off = WIDS.filter(w => { const g = grip(w), p = J.get('armas/' + w).sockets.cano.pos, c = WD[w].cano; return Math.abs(g[0] + p[0] - c[0]) > .03 || Math.abs(g[2] + p[2] - c[1]) > .03; });
  check('o tiro sai do cano do modelo em toda arma', !off.length, off.join(', '));
}
check('todo carro pedido por prefab tem modelo', Object.values(PREFABS).filter(p => ['car', 'wreck'].includes(p.t) && p.model).every(p => J.has('veiculos/' + p.model)));

check('cada veículo tem modelo, prefab e interagível do mesmo nome, nas mesmas medidas', Object.keys(VEHICLES).every(n => INTERACTABLES[n] && PREFABS[n]?.model === n && ['w', 'h', 'd'].every((k, i) => J.get('veiculos/' + n)?.size[i] === PREFABS[n][k])));
const lamps = []; for (const a of list) if (a.name.startsWith('veiculos/car_') || VEHICLES[a.name.slice(9)]) { const N = (await readFbx(a)).nodes.map(n => n.name); for (const n of ['farol_e', 'farol_d', 'lanterna_e', 'lanterna_d']) if (!N.includes(n)) lamps.push(`${a.name}: ${n}`); }
check('todo carro tem faróis e lanternas soltos', !lamps.length, lamps.join(', '));

// módulos: a parede vira pedaços de 2 m e 1 m, sem sobra
const len = (L, o) => segments(0, 0, L, .3, o).map(s => s[2]);
check('parede de 5 m: 2 + 2 + 1', len(5).join() === '2,2,1'); check('parede em pé soma certo', Math.abs(segments(0, 0, .3, 7).reduce((s, q) => s + q[3], 0) - 7) < 1e-9);
check('comprimento quebrado é diluído', Math.abs(len(4.6).reduce((a, b) => a + b, 0) - 4.6) < 1e-9);
for (const n of ['store', 'bus', 'police_station']) {
  const W = buildLevel({ id: 't', place: [[n, 0, 0]] }, 1).obs.filter(o => ['wall', 'cwall', 'window', 'bus'].includes(o.t) || o.t === 'door'), off = W.filter(o => { const l = Math.max(o.w, o.d); return Math.abs(l - Math.round(l)) > 1e-6; });
  check(`${n}: paredes, vitrines e portas na grade de 1 m`, W.length && !off.length, off.map(o => `${o.t} ${o.w}x${o.d}`).join(', '));
}
done();

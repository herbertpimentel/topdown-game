// Cidade procedural: sorteia a sequência de setores (início, N do meio, delegacia) e monta cada setor só quando o
// grupo se aproxima. O plano (ordem, comprimentos, espelhamento e semente de cada setor) é decidido no começo,
// então os limites do mapa e os nomes dos setores já são conhecidos; o conteúdo é gerado sob demanda.
import { rng } from '../math.js';
import { buildLevel, bx } from '../prefabs.js';
import { SECTORS, MIDDLE } from './sectors.js';

export const RUN_MIDDLE = 7;                 // setores entre o posto e a delegacia (~500 m, ~20 min)
const TOP = 0;                               // z da entrada do primeiro setor

export function planRun(seed, n = RUN_MIDDLE) {
  const R = rng(seed), seq = ['posto'];
  let bag = [];
  for (let i = 0; i < n; i++) {
    if (!bag.length) bag = [...MIDDLE].sort(() => R() - .5);       // usa todos antes de repetir
    let k = bag.pop(); if (k === seq[seq.length - 1] && bag.length) { bag.unshift(k); k = bag.pop(); }
    seq.push(k);
  }
  seq.push('delegacia');
  let z = TOP; const plan = seq.map((k, i) => {
    const S = SECTORS[k], p = { k, i, n: S.n, z0: z, z1: z - S.len, mirror: !S.kind && R() < .5, seed: (R() * 1e9) | 0 };
    z -= S.len; return p;
  });
  return plan;
}

// dificuldade do setor i: vida e tamanho dos grupos crescem conforme avança
export const difficulty = i => ({ hp: 1 + .12 * i, group: 1 + .14 * i });

// etiquetas valem só dentro do setor (o mesmo molde pode sair duas vezes)
const tagged = (o, i) => { const t = v => v && `${v}@${i}`; return { ...o, ...(o.tag && { tag: t(o.tag) }), ...(o.id && { id: t(o.id) }), ...(o.squad && { squad: t(o.squad) }), ...(o.stages && { stages: o.stages.map(s => ({ ...s, roles: s.roles?.map(r => ({ ...r, ...(r.point && { point: t(r.point) }) })) })) }) }; };

// mato alto em terreno vazio: até três moitas por setor, longe de prop, piso calçado e cômodo. Sorteio à parte, para não mudar o resto
const FLOORS = new Set(['sidewalk', 'pavement', 'road']);
function wild(L, p, len) {
  const R = rng(p.seed ^ 0x6d61746f), boxes = [...L.obs, ...L.rooms, ...L.decos.filter(d => FLOORS.has(d.k) || d.k === 'tall_grass')]; let n = 0;
  for (let i = 0; i < 60 && n < 3; i++) {
    const w = 4 + R() * 3.5, d = 2.5 + R() * 2.5, x = (R() - .5) * (51 - w), z = p.z0 - 3.5 - d / 2 - R() * (len - 7 - d);
    if (boxes.some(o => Math.abs(o.x - x) < ((o.w || 1) + w) / 2 + .2 && Math.abs(o.z - z) < ((o.d || 1) + d) / 2 + .2)) continue;
    const g = { k: 'tall_grass', x, z, y: 0, w, d, a: 0 }; L.decos.push(g); boxes.push(g); n++;
  }
}

// monta um setor do plano já na posição do mundo (deslocado em z, espelhado em x se sorteado)
export function buildSector(p, ids) {
  const S = SECTORS[p.k], R = rng(p.seed), D = difficulty(p.i);
  const list = S.place(R).map(e => {
    const [n, x, z, o = {}] = e;
    if (n === 'infected') return [n, x, z, { ...o, n: Math.max(1, Math.round((o.n || 1) * D.group)), hp: Math.round(110 * D.hp) }];
    if (['gunman', 'police', 'militia', 'rebel', 'squad', 'rebel_squad'].includes(n)) return [n, x, z, { ...o, hp: Math.round((o.hp || 90) * D.hp), sq: o.sq && `${o.sq}@${p.i}` }];
    if (n === 'ai_point' || n === 'encounter') return [n, x, z, tagged(o, p.i)];
    return e;
  });
  // laterais do setor: prédios de ponta a ponta
  list.push(['building', ...bx(-30, -26, 0, -S.len)], ['building', ...bx(26, 30, 0, -S.len)]);
  const L = buildLevel({ id: p.k, place: list }, p.seed, ids);
  const m = p.mirror ? -1 : 1, dz = p.z0;
  const tp = o => { o.x *= m; o.z += dz; return o; };
  for (const o of L.obs) {
    tp(o);
    if (m < 0) { if (o.t === 'door' && o.w >= o.d) o.hinge = -o.hinge; if (o.t === 'stairs' && o.ax === 'x') o.dir = -o.dir; if (o.rot & 1) o.rot ^= 2; }
  }
  for (const d of L.decos) { tp(d); if (m < 0) d.a = -d.a; }
  for (const e of [...L.enemies, ...L.points]) { tp(e); if (m < 0) e.ang = -e.ang; }
  for (const x of L.encounters) tp(x);
  for (const k of ['pickups', 'flats', 'lamps', 'rooms', 'fires', 'neutrals']) for (const o of L[k]) tp(o);
  wild(L, p, S.len);
  const local = (q, k) => q && { x: q.x * m, z: q.z + dz };
  return { ...L, plan: p, start: local(S.start), exit: local(S.exit) };
}

// fase completa para o servidor: plano + setores gerados sob demanda (World.extend)
export function genProcedural(seed) {
  const plan = planRun(seed), last = plan[plan.length - 1];
  return {
    id: 'cidade', procedural: true, plan, seed, built: 0,
    obs: [], decos: [], flats: [], lamps: [], rooms: [], fires: [], pickups: [], enemies: [], neutrals: [], carpets: [], doors: [],
    zones: plan.map(p => p.n), zoneZ: plan.map(p => ({ n: p.n, z0: p.z0 + (p.i === 0 ? 20 : 0), z1: p.z1 })),
    bounds: { x0: -30, x1: 30, z0: last.z1, z1: TOP + 6 },
    start: { x: 0, z: -10 }, exit: { x: 0, z: -1e6 }, floor: 'asphalt', env: [20.6, 'wet'], nextObs: 1, nextPk: 1
  };
}

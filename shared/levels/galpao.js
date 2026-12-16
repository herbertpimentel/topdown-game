// Fase "galpão": área de testes gerada pela seed (mezanino, sala com porta, caixotes, carros, contêineres).
import { W, D, ZONES } from '../config.js';
import { PI, TAU, rng } from '../math.js';
import { objDefaults, segments } from '../props.js';
import { PREFABS } from '../prefabs.js';

export function genWorld(seed) {
  const R0 = rng(seed), R = (a, b) => a + R0() * (b - a), coin = () => R0() < .5;
  const obs = [], pickups = [], enemies = [], neutrals = [], carpets = [];
  let oid = 1, pid = 1;
  const add = (x, z, w, d, h, t, ex) => { const o = objDefaults({ id: oid++, x, z, w, d, h, t, vs: (R0() * 1e9) | 0, y0: 0, ...ex }); obs.push(o); return o; };
  // paredes internas viram segmentos de tijolo que quebram; as bordas são indestrutíveis
  const wall = (x, z, w, d, h = 3.2) => { let first; for (const [sx, sz, sw, sd] of segments(x, z, w, d)) { const o = add(sx, sz, sw, sd, h, 'wall'); first = first || o; } return first; };
  const edge = (x, z, w, d) => add(x, z, w, d, 3, 'wall', { m: 'solid', hp: Infinity });
  edge(0, -D / 2 - .5, W + 2, 1); edge(0, D / 2 + .5, W + 2, 1); edge(-W / 2 - .5, 0, 1, D); edge(W / 2 + .5, 0, 1, D);
  const doors = [];
  for (const z of [40, 0, -40]) {
    const gx = Math.round(R(-11, 11)), hw = 2, lw = gx - hw + 18, rw = 18 - (gx + hw);
    wall(-18 + lw / 2, z, lw, .3); wall(18 - rw / 2, z, rw, .3); doors.push({ x: gx, z });
    // porta dupla na passagem entre setores: E abre, chute arromba
    add(gx - 1, z, 2, .2, 2.6, 'door', { open: false, hinge: -1 }); add(gx + 1, z, 2, .2, 2.6, 'door', { open: false, hinge: 1 });
  }
  const exit = { x: Math.round(R(-10, 10)), z: -75 };
  const keep = [{ x: 0, z: 72, r: 8 }, { x: 10, z: 74.5, r: 4 }, { x: exit.x, z: exit.z, r: 4.5 }, ...doors.map(d => ({ x: d.x, z: d.z, r: 4 }))];
  const place = (zi, w, d, fn, margin = 1.6) => {
    const Z = ZONES[zi];
    for (let k = 0; k < 80; k++) {
      const x = R(-16 + w / 2, 16 - w / 2), z = R(Z.z1 + 2.6 + d / 2, Z.z0 - 2.6 - d / 2);
      if (keep.some(q => Math.abs(x - q.x) < w / 2 + q.r && Math.abs(z - q.z) < d / 2 + q.r)) continue;
      if (obs.some(o => Math.abs(x - o.x) < (o.w + w) / 2 + margin && Math.abs(z - o.z) < (o.d + d) / 2 + margin)) continue;
      fn(x, z); return { x, z };
    }
    return null;
  };
  const crates = (x, z) => add(x, z, 2.5, 2.2, 1.6, 'crate');
  const shelf = (w, d) => (x, z) => add(x, z, w, d, 1.9, 'shelf');
  const pillar = (x, z) => add(x, z, .9, .9, 4, 'pillar');
  const barrier = (w, d) => (x, z) => add(x, z, w, d, 1, 'barrier');
  const cooler = (x, z) => add(x, z, 2.2, 1.2, 2, 'cooler');
  const car = (w, d) => (x, z) => add(x, z, w, d, 1.4, 'car');
  // um de cada veículo da rua, para testar
  const ride = name => { const { w, d, h, hp } = PREFABS[name], t = coin(), W = t ? d : w, D = t ? w : d; place(2, W, D, (x, z) => add(x, z, W, D, h, 'car', { model: name, use: name, hp })); };
  const container = (w, d) => (x, z) => add(x, z, w, d, 2.6, 'container');
  const barrel = (x, z) => add(x, z, .68, .68, 1, 'barrel');
  const bar = zi => { const h = coin(), w = h ? 3 : .6, d = h ? .6 : 3; place(zi, w, d, barrier(w, d)); };
  const barrels = zi => { for (let i = 0; i < 5; i++) place(zi, .7, .7, barrel, 1.2); };
  // área de testes: mezanino com escada, sala com porta, pilhas de caixotes para escalar
  const MZ = 3, mz0 = 44, mz1 = 62, mx0 = 10.6;
  add((mx0 + 18) / 2, (mz0 + mz1) / 2, 18 - mx0, mz1 - mz0, MZ, 'plat', { y0: MZ - .3 });
  add(11.8, 65.5, 2, 7, MZ, 'stairs', { ax: 'z', dir: -1 });                    // sobe de z=69 (chão) até z=62 (mezanino)
  add(mx0 + .08, (mz0 + mz1) / 2, .16, mz1 - mz0, MZ + 1, 'rail', { y0: MZ });     // guarda-corpo oeste
  add((12.9 + 18) / 2, mz1 - .08, 18 - 12.9, .16, MZ + 1, 'rail', { y0: MZ });   // guarda-corpo norte (vão da escada)
  add((mx0 + 18) / 2, mz0 + .08, 18 - mx0, .16, MZ + 1, 'rail', { y0: MZ });     // guarda-corpo sul
  for (const z of [45, 53, 61]) add(mx0 + .4, z, .5, .5, MZ - .3, 'pillar');
  add(15.5, 50, 2.2, 1.8, MZ + 1.6, 'crate', { y0: MZ }); add(13.2, 56, 1.4, 1.4, MZ + 1, 'crate', { y0: MZ });
  // sala com porta
  const rx0 = -18, rx1 = -9, rz0 = 48, rz1 = 58;
  wall((rx0 + rx1) / 2, rz1, rx1 - rx0, .3, 3.2); wall((rx0 + rx1) / 2, rz0, rx1 - rx0, .3, 3.2);
  wall(rx1, (rz0 + 52) / 2, .3, 52 - rz0, 3.2); wall(rx1, (54 + rz1) / 2, .3, rz1 - 54, 3.2);
  add(rx1, 53, .2, 2, 2.6, 'door', { open: false, hinge: -1 });
  add(-14, 53, 2.4, 1.2, .9, 'barrier'); // mesa
  // degraus de caixotes: um baixo, uma pilha dupla e um caixote alto
  add(-2.5, 61, 1.3, 1.3, 1, 'crate'); add(-2.5, 59, 2.2, 2, 2, 'crate'); add(-5, 58.8, 2.2, 2.2, 1.6, 'crate');
  barrel(-7, 66); barrel(-6.2, 66.6); barrel(6, 64); car(4, 2)(3, 55);
  carpets.push({ x: R(-8, 8), z: 60, w: 2.4, d: 40 });
  for (let i = 0; i < 3; i++) place(0, 2.5, 2.2, crates); bar(0); barrels(0);
  carpets.push({ x: R(-8, 8), z: 20, w: 2.4, d: 40 });
  for (let i = 0; i < 6; i++) { const h = coin(), w = h ? 7 : 1, d = h ? 1 : 7; place(1, w, d, shelf(w, d), 2.2); }
  for (let i = 0; i < 2; i++) place(1, 2.2, 1.2, cooler); for (let i = 0; i < 2; i++) place(1, 2.5, 2.2, crates); barrels(1);
  for (let i = 0; i < 6; i++) place(2, .9, .9, pillar, 3);
  ['caminhao_bau', 'caminhao_carroceria', 'furgao', 'kombi', 'picape', 'fusca'].forEach(ride); for (let i = 0; i < 2; i++) { const h = coin(), w = h ? 4 : 2, d = h ? 2 : 4; place(2, w, d, car(w, d)); }
  for (let i = 0; i < 3; i++) bar(2); barrels(2);
  for (let i = 0; i < 4; i++) { const h = coin(), w = h ? 6 : 2.4, d = h ? 2.4 : 6; place(3, w, d, container(w, d), 2.2); }
  for (let i = 0; i < 3; i++) place(3, 2.5, 2.2, crates); for (let i = 0; i < 3; i++) bar(3); barrels(3);
  // itens
  const pk = (kind, x, z) => pickups.push({ id: pid++, kind, x, z });
  ['rifle', 'shotgun', 'sniper', 'lmg', 'rpg'].forEach((k, i) => pk(k, -6 + i * 3, 68.5)); pk('grenade', 6, 71); pk('grenade', -6, 71);
  neutrals.push({ x: 4, z: 70.5 });
  for (let zi = 0; zi < 3; zi++) { const p = place(zi, 1, 1, () => { }, 1.2); if (p) neutrals.push(p); }
  const LOOT = [[1, 1, 2], [2, 1, 2], [2, 2, 2], [3, 2, 3]];
  LOOT.forEach(([am, md, ch], zi) => {
    if (zi === 0) add(-16, 50, 1, .7, .7, 'cache');
    for (let i = 0; i < ch; i++) place(zi, 1, .7, (x, z) => add(x, z, 1, .7, .7, 'cache'), 1.4);
    for (let i = 0; i < am; i++) place(zi, .4, .4, (x, z) => pk('ammo', x, z), .5);
    for (let i = 0; i < md; i++) place(zi, .4, .4, (x, z) => pk('med', x, z), .5);
  });
  // inimigos da área de testes: um no mezanino e um dentro da sala
  enemies.push({ x: 16, z: 47, y: MZ, hp: 55, ang: PI }); enemies.push({ x: -12, z: 50, hp: 55, ang: 0 });
  const GROUPS = [1, 2, 3, 3];
  GROUPS.forEach((ng, zi) => {
    for (let g = 0; g < ng; g++) {
      let c = null; for (let t = 0; t < 6 && !c; t++) { const q = place(zi, 2.5, 2.5, () => { }, 1); if (q && Math.hypot(q.x, q.z - 76) > 20) c = q; }
      if (!c) continue;
      const n = zi < 2 ? 2 : 2 + (R0() * 2 | 0);
      for (let i = 0; i < n; i++) enemies.push({ x: c.x + R(-1.1, 1.1), z: c.z + R(-1.1, 1.1), hp: 55 + zi * 15, ang: R(0, TAU) });
    }
  });
  // perto do início: o que carregar (banco e caixote), o que empurrar (caixote grande) e o que escalar (contêiner).
  // Fica por último para não mudar o sorteio do resto da fase
  add(2.6, 74.6, .7, .7, .9, 'seat'); add(-3, 73, 1.3, 1.3, 1, 'crate'); add(-7.5, 74, 2.5, 2.2, 1.6, 'crate'); add(10, 74.5, 6, 2.4, 2.6, 'container');
  const rooms = [{ x: (rx0 + rx1) / 2, z: (rz0 + rz1) / 2, w: rx1 - rx0, d: rz1 - rz0, y: 0, h: 3.2, k: 'loja' }];   // a sala com porta
  pk('rock', 1.5, 77); pk('rock', -1.5, 77); pk('bottle', 2.7, 77.4); pk('bottle', -2.6, 77.4); pk('can', .5, 77.6); pk('can', -.5, 77.6); pk('knife', 4.2, 77); pk('bat', 5.8, 76.6); pk('pipe', -4.2, 77);
  const decos = [[-14, 73.5, 5, 7], [-5, 63.4, 4, 2.4]].map(([x, z, w, d]) => ({ k: 'tall_grass', x, z, y: 0, w, d, a: 0 }));   // mato alto para testar esconderijo
  return { seed, obs, decos, rooms, doors, exit, pickups, enemies, neutrals, carpets, nextObs: oid, nextPk: pid };
}

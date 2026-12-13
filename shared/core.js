// Código compartilhado entre servidor e cliente: geração de mundo, colisão, armas e movimento do jogador.
export const W = 36, D = 160;
export const TICK = 30;
export const PI = Math.PI, TAU = Math.PI * 2;
export const ZONES = [
  { n: 'Depósito', z0: 80, z1: 40 }, { n: 'Mercado', z0: 40, z1: 0 },
  { n: 'Garagem', z0: 0, z1: -40 }, { n: 'Doca de carga', z0: -40, z1: -80 }];
export const START = { x: 0, z: 76 };
export const GR = 4.5, G = 20;

export function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export const WD = {
  pistol: { n: 'Pistola', dmg: 30, rate: .18, mag: 12, sp: .03, pel: 1, rl: .9, snd: [.55, 2600, 1], len: .35, kick: .06, shake: .06, res: Infinity, fx: 1, noise: 12 },
  smg: { n: 'Submetralhadora', dmg: 15, rate: .055, mag: 32, sp: .09, pel: 1, rl: 1.3, snd: [.45, 3200, 1.3], len: .5, kick: .035, shake: .04, res: 128, fx: .8, noise: 14 },
  rifle: { n: 'Fuzil', dmg: 27, rate: .1, mag: 30, sp: .045, pel: 1, rl: 1.6, snd: [.7, 2200, .95], len: .85, kick: .07, shake: .07, res: 90, fx: 1.1, noise: 20 },
  shotgun: { n: 'Escopeta', dmg: 15, rate: .7, mag: 6, sp: .17, pel: 9, rl: 2, snd: [1, 1500, .7], len: .7, kick: .3, shake: .28, res: 24, fx: 1.7, knock: .12, force: 6, shell: 1, noise: 22 },
  sniper: { n: 'Rifle de precisão', dmg: 150, rate: 1, mag: 5, sp: .004, pel: 1, rl: 2.2, snd: [1, 1900, .6], len: 1.15, kick: .35, shake: .35, res: 20, fx: 1.9, pierce: 3, tr: 2.6, knock: .5, force: 8, noise: 26 },
  lmg: { n: 'Metralhadora', dmg: 22, rate: .075, mag: 80, sp: .085, pel: 1, rl: 3, snd: [.8, 2000, .85], len: 1, kick: .06, shake: .08, res: 160, fx: 1.2, slow: .72, tr: 1.5, noise: 22 },
  rpg: { n: 'Lança-foguetes', rate: 1, mag: 1, rl: 1.8, snd: [.9, 900, .5], len: .95, th: 2.2, kick: .4, shake: .35, res: 6, fx: 2, rocket: 1, noise: 20 },
  enemy: { dmg: 6, sp: .14, pel: 1, snd: [.5, 2200, 1], fx: .8, len: .75 },
  ally: { dmg: 16, sp: .07, pel: 1, snd: [.45, 2400, 1], fx: .8, noise: 16, len: .75 }
};
export const ORDER = ['pistol', 'smg', 'rifle', 'shotgun', 'sniper', 'lmg', 'rpg'];
export const WIDS = [...ORDER, 'enemy', 'ally'];

/* ---------- geometria ---------- */
export function collide(p, r, obs) {
  for (const o of obs) {
    const hx = o.w / 2, hz = o.d / 2;
    const cx = Math.max(o.x - hx, Math.min(p.x, o.x + hx)), cz = Math.max(o.z - hz, Math.min(p.z, o.z + hz));
    const dx = p.x - cx, dz = p.z - cz, d2 = dx * dx + dz * dz; if (d2 >= r * r) continue;
    if (d2 > 1e-6) { const d = Math.sqrt(d2), k = (r - d) / d; p.x += dx * k; p.z += dz * k; }
    else {
      const l = p.x - (o.x - hx), rr = o.x + hx - p.x, t = p.z - (o.z - hz), b = o.z + hz - p.z, m = Math.min(l, rr, t, b);
      if (m === l) p.x -= l + r; else if (m === rr) p.x += rr + r; else if (m === t) p.z -= t + r; else p.z += b + r;
    }
  }
}
export function rayBox(ox, oz, dx, dz, o) {
  let t0 = 0, t1 = 1e9;
  const ax = [[ox, dx, o.x - o.w / 2, o.x + o.w / 2], [oz, dz, o.z - o.d / 2, o.z + o.d / 2]];
  for (const [oo, dd, mn, mx] of ax) {
    if (Math.abs(dd) < 1e-9) { if (oo < mn || oo > mx) return Infinity; continue; }
    let a = (mn - oo) / dd, b = (mx - oo) / dd; if (a > b) [a, b] = [b, a];
    t0 = Math.max(t0, a); t1 = Math.min(t1, b); if (t0 > t1) return Infinity;
  }
  return t0;
}
export function rayCircle(ox, oz, dx, dz, cx, cz, r) {
  const fx = ox - cx, fz = oz - cz, b = fx * dx + fz * dz, c = fx * fx + fz * fz - r * r, disc = b * b - c;
  if (disc < 0) return Infinity; const t = -b - Math.sqrt(disc); return t >= 0 ? t : (c < 0 ? 0 : Infinity);
}
export function los(ax, az, bx, bz, obs) {
  const d = Math.hypot(bx - ax, bz - az); if (d < .01) return true;
  const dx = (bx - ax) / d, dz = (bz - az) / d;
  for (const o of obs) if (rayBox(ax, az, dx, dz, o) < d) return false; return true;
}
export const boxDist = (o, x, z) => Math.hypot(Math.max(Math.abs(x - o.x) - o.w / 2, 0), Math.max(Math.abs(z - o.z) - o.d / 2, 0));
export const angDiff = (a, b) => ((a - b + PI) % TAU + TAU) % TAU - PI;
export const turn = (a, b, k) => { const d = angDiff(b, a); return a + Math.max(-k, Math.min(k, d)); };
export function move(c, mx, mz, sp, dt, obs) {
  const m = Math.hypot(mx, mz); if (m > 1) { mx /= m; mz /= m; }
  c.x += mx * sp * dt; c.z += mz * sp * dt; collide(c, c.r || .42, obs);
}

/* ---------- movimento do jogador (mesma regra no cliente e no servidor) ---------- */
export const SPEED = 4.3, ROLL_T = .34, ROLL_SPEED = 11, ROLL_CD = .7, CROUCH = .5, ACC = 15, DEC = 11, SPRINT = 1.6, ROLL_COST = .22;
export function stepPlayer(p, inp, dt, obs) {
  p.rollCd = (p.rollCd || 0) - dt;
  p.crouch = !!inp.c; if (p.sta === undefined) p.sta = 1;
  // estamina: correr gasta, rolar custa um pedaço; volta depois de um respiro. Zerar deixa o personagem ofegante.
  const mv = Math.hypot(inp.mx, inp.mz) > .3;
  p.sprint = !!inp.sp && mv && !inp.f && !p.crouch && !(p.roll > 0) && !p.ex && p.sta > 0;
  if (p.sprint) { p.sta = Math.max(0, p.sta - dt / 4.5); p.staD = .9; if (p.sta === 0) p.ex = 1; }
  else { p.staD = (p.staD || 0) - dt; if (p.staD <= 0) p.sta = Math.min(1, p.sta + dt / (p.ex ? 4 : 2.8)); if (p.ex && p.sta > .35) p.ex = 0; }
  if (inp.r && p.rollCd <= 0 && !(p.roll > 0) && p.sta >= ROLL_COST * .6) {
    p.sta = Math.max(0, p.sta - ROLL_COST); p.staD = .7;
    const m = Math.hypot(inp.mx, inp.mz);
    p.rdx = m > .1 ? inp.mx / m : Math.sin(inp.a); p.rdz = m > .1 ? inp.mz / m : Math.cos(inp.a);
    p.roll = ROLL_T; p.rollCd = ROLL_CD;
  }
  if (p.roll > 0) {
    p.roll -= dt; move(p, p.rdx, p.rdz, ROLL_SPEED, dt, obs); p.vx = p.rdx * SPEED * .7; p.vz = p.rdz * SPEED * .7; p.crouch = false; return;
  }
  // aceleração e frenagem suaves: o personagem tem peso, mas responde rápido
  let mx = inp.mx, mz = inp.mz; const m = Math.hypot(mx, mz); if (m > 1) { mx /= m; mz /= m; }
  const sp = SPEED * (p.slow || 1) * (p.crouch ? CROUCH : p.sprint ? SPRINT : p.ex ? .8 : 1), k = 1 - Math.exp(-(m > .05 ? ACC : DEC) * dt);
  p.vx = (p.vx || 0) + (mx * sp - (p.vx || 0)) * k; p.vz = (p.vz || 0) + (mz * sp - (p.vz || 0)) * k;
  if (Math.abs(p.vx) < .01) p.vx = 0; if (Math.abs(p.vz) < .01) p.vz = 0;
  const ox = p.x, oz = p.z; p.x += p.vx * dt; p.z += p.vz * dt; collide(p, p.r || .42, obs);
  if (dt > 0) { const ax = (p.x - ox) / dt, az = (p.z - oz) / dt; if (Math.abs(ax) < Math.abs(p.vx) - .05) p.vx = ax; if (Math.abs(az) < Math.abs(p.vz) - .05) p.vz = az; }
}

/* ---------- cobertura ---------- */
// Obstáculos baixos: quem está de pé atira e é atingido por cima deles; agachado atrás, fica protegido.
export const isLow = o => o.h <= 1.7 && o.t !== 'wall';
export const covered = c => !!c.crouch && !(c.peek > 0) && !(c.roll > 0);
// a linha de tiro de A até B está livre? (mesma regra do servidor para balas e visão)
export function shotClear(ax, az, b, obs) {
  const dx = b.x - ax, dz = b.z - az, d = Math.hypot(dx, dz); if (d < 1e-3) return true;
  const ux = dx / d, uz = dz / d;
  for (const o of obs) {
    const t = rayBox(ax, az, ux, uz, o); if (t >= d) continue;
    if (!isLow(o)) return false;
    if (t < 1.1 && boxDist(o, ax, az) < 1.1) continue;
    if (covered(b) && boxDist(o, b.x, b.z) < 1.4) return false;
  }
  return true;
}
export function grenadeVel(sx, sz, tx, tz) { const sy = 1.4, d = Math.hypot(tx - sx, tz - sz), T = .35 + d * .05; return { sy, vx: (tx - sx) / T, vz: (tz - sz) / T, vy: (.13 - sy + .5 * G * T * T) / T, T }; }
export const GMAX = 13;

/* ---------- geração do mundo (determinística pela seed) ---------- */
export const HP = { crate: 90, shelf: 220, barrier: 260, cooler: 160, car: 320, barrel: 30 };
export function genWorld(seed) {
  const R0 = rng(seed), R = (a, b) => a + R0() * (b - a), coin = () => R0() < .5;
  const obs = [], caches = [], pickups = [], enemies = [], neutrals = [], carpets = [];
  let oid = 1, pid = 1;
  const add = (x, z, w, d, h, t) => { const o = { id: oid++, x, z, w, d, h, t, hp: HP[t] ?? Infinity, vs: (R0() * 1e9) | 0 }; obs.push(o); return o; };
  const wall = (x, z, w, d) => add(x, z, w, d, 3, 'wall');
  wall(0, -D / 2 - .5, W + 2, 1); wall(0, D / 2 + .5, W + 2, 1); wall(-W / 2 - .5, 0, 1, D); wall(W / 2 + .5, 0, 1, D);
  const doors = [];
  for (const z of [40, 0, -40]) {
    const gx = Math.round(R(-11, 11)), hw = 2.2, lw = gx - hw + 18, rw = 18 - (gx + hw);
    wall(-18 + lw / 2, z, lw, .8); wall(18 - rw / 2, z, rw, .8); doors.push({ x: gx, z });
  }
  const exit = { x: Math.round(R(-10, 10)), z: -75 };
  const keep = [{ x: 0, z: 72, r: 8 }, { x: exit.x, z: exit.z, r: 4.5 }, ...doors.map(d => ({ x: d.x, z: d.z, r: 4 }))];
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
  const container = (w, d) => (x, z) => add(x, z, w, d, 2.6, 'container');
  const barrel = (x, z) => add(x, z, .68, .68, 1, 'barrel');
  const bar = zi => { const h = coin(), w = h ? 3.3 : .6, d = h ? .6 : 3.3; place(zi, w, d, barrier(w, d)); };
  const barrels = zi => { for (let i = 0; i < 5; i++) place(zi, .7, .7, barrel, 1.2); };
  // área de testes
  barrel(-7, 64); barrel(-6.2, 64.6); barrel(7, 63); crates(-11, 60); car(4, 2)(10, 58); shelf(7, 1)(0, 56);
  carpets.push({ x: R(-8, 8), z: 60, w: 2.4, d: 40 });
  for (let i = 0; i < 6; i++) place(0, 2.5, 2.2, crates); for (let i = 0; i < 2; i++) bar(0); for (let i = 0; i < 2; i++) place(0, .9, .9, pillar); barrels(0);
  carpets.push({ x: R(-8, 8), z: 20, w: 2.4, d: 40 });
  for (let i = 0; i < 6; i++) { const h = coin(), w = h ? 7 : 1, d = h ? 1 : 7; place(1, w, d, shelf(w, d), 2.2); }
  for (let i = 0; i < 2; i++) place(1, 2.2, 1.2, cooler); for (let i = 0; i < 2; i++) place(1, 2.5, 2.2, crates); barrels(1);
  for (let i = 0; i < 6; i++) place(2, .9, .9, pillar, 3);
  for (let i = 0; i < 5; i++) { const h = coin(), w = h ? 4 : 2, d = h ? 2 : 4; place(2, w, d, car(w, d)); }
  for (let i = 0; i < 3; i++) bar(2); barrels(2);
  for (let i = 0; i < 4; i++) { const h = coin(), w = h ? 6 : 2.4, d = h ? 2.4 : 6; place(3, w, d, container(w, d), 2.2); }
  for (let i = 0; i < 3; i++) place(3, 2.5, 2.2, crates); for (let i = 0; i < 3; i++) bar(3); barrels(3);
  // itens
  const pk = (kind, x, z) => pickups.push({ id: pid++, kind, x, z });
  ['rifle', 'shotgun', 'sniper', 'lmg', 'rpg'].forEach((k, i) => pk(k, -6 + i * 3, 71)); pk('grenade', 8, 72); pk('grenade', -9, 72);
  neutrals.push({ x: 4, z: 74 });
  for (let zi = 0; zi < 3; zi++) { const p = place(zi, 1, 1, () => { }, 1.2); if (p) neutrals.push(p); }
  const LOOT = [[9, 1, 1, 2], [10, 2, 1, 2], [11, 2, 2, 2], [12, 3, 2, 3]];
  LOOT.forEach(([sc, am, md, ch], zi) => {
    for (let i = 0; i < ch; i++) place(zi, 1, .7, (x, z) => { const o = add(x, z, 1, .7, .7, 'cache'); caches.push({ id: o.id, x, z }); }, 1.4);
    for (let i = 0; i < sc; i++) place(zi, .4, .4, (x, z) => pk('scrap', x, z), .5);
    for (let i = 0; i < am; i++) place(zi, .4, .4, (x, z) => pk('ammo', x, z), .5);
    for (let i = 0; i < md; i++) place(zi, .4, .4, (x, z) => pk('med', x, z), .5);
  });
  const GROUPS = [2, 2, 3, 3];
  GROUPS.forEach((ng, zi) => {
    for (let g = 0; g < ng; g++) {
      let c = null; for (let t = 0; t < 6 && !c; t++) { const q = place(zi, 2.5, 2.5, () => { }, 1); if (q && Math.hypot(q.x, q.z - 76) > 20) c = q; }
      if (!c) continue;
      const n = zi < 2 ? 2 : 2 + (R0() * 2 | 0);
      for (let i = 0; i < n; i++) enemies.push({ x: c.x + R(-1.1, 1.1), z: c.z + R(-1.1, 1.1), hp: 55 + zi * 15, ang: R(0, TAU) });
    }
  });
  return { seed, obs, doors, exit, caches, pickups, enemies, neutrals, carpets, nextObs: oid, nextPk: pid };
}

// Código compartilhado entre servidor e cliente: geração de mundo, colisão, armas e movimento do jogador.
export const W = 36, D = 160;
export const TICK = 30;
export const PI = Math.PI, TAU = Math.PI * 2;
export const ZONES = [
  { n: 'Depósito', z0: 80, z1: 40 }, { n: 'Mercado', z0: 40, z1: 0 },
  { n: 'Garagem', z0: 0, z1: -40 }, { n: 'Doca de carga', z0: -40, z1: -80 }];
export const START = { x: 0, z: 73 };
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
// Obstáculos têm base (y0) e topo (h). Personagens têm altura (y): o que está abaixo do degrau não bloqueia, e topos viram chão.
export const STEP = .45, BODY = 1.55;
export const passable = o => o.open || o.t === 'stairs' || o.dead;
// vidro bloqueia a passagem mas deixa ver; a bala quebra (o tiro acerta o vidro, ver shotBlock)
export const seeThrough = o => o.t === 'fence' || o.t === 'window'; // cerca de alambrado: bloqueia a passagem, mas não tiros nem visão
const NOVAULT = { tree: 1, door: 1, wall: 1, cwall: 1, window: 1, rail: 1, fence: 1, bldg: 1, bus: 1, lamp: 1, pillar: 1 };
export const blocksAt = (o, y) => !passable(o) && (o.y0 || 0) < y + BODY && o.h > y + STEP;
// topo da superfície do obstáculo em (x,z); escadas sobem ao longo do eixo
export function topAt(o, x, z) {
  if (o.t !== 'stairs') return o.h;
  const k = o.ax === 'z' ? (o.dir > 0 ? (z - (o.z - o.d / 2)) / o.d : ((o.z + o.d / 2) - z) / o.d) : (o.dir > 0 ? (x - (o.x - o.w / 2)) / o.w : ((o.x + o.w / 2) - x) / o.w);
  return Math.max(0, Math.min(1, k)) * o.h;
}
export function groundAt(x, z, y, obs, m = .12) {
  let g = 0;
  for (const o of obs) {
    if (o.open || o.dead || o.t === 'door') continue;
    if (Math.abs(x - o.x) > o.w / 2 + m || Math.abs(z - o.z) > o.d / 2 + m) continue;
    const t = topAt(o, x, z); if (t <= y + STEP && t > g) g = t;
  }
  return g;
}
export function collide(p, r, obs) {
  const y = p.y || 0;
  for (const o of obs) {
    if (!blocksAt(o, y)) continue;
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
// gravidade e degraus: sobe o que cabe no passo, cai do que não tem chão embaixo
export function vstep(c, dt, obs) {
  const y = c.y || 0, g = groundAt(c.x, c.z, y, obs);
  if (y > g + .02) { c.vy = (c.vy || 0) - G * dt; c.y = y + c.vy * dt; if (c.y <= g) { c.land = -c.vy; c.y = g; c.vy = 0; } }
  else { c.y = g; c.vy = 0; }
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
export function los(ax, az, bx, bz, obs, ay = 0, by = ay) {
  const d = Math.hypot(bx - ax, bz - az); if (d < .01) return true;
  const dx = (bx - ax) / d, dz = (bz - az) / d, h0 = ay + 1.3, h1 = by + 1.3;
  for (const o of obs) { if (passable(o) || seeThrough(o)) continue; const t = rayBox(ax, az, dx, dz, o); if (t >= d) continue; const bh = h0 + (h1 - h0) * t / d; if (bh >= (o.y0 || 0) && bh <= o.h) return false; }
  return true;
}
export const boxDist = (o, x, z) => Math.hypot(Math.max(Math.abs(x - o.x) - o.w / 2, 0), Math.max(Math.abs(z - o.z) - o.d / 2, 0));
export const angDiff = (a, b) => ((a - b + PI) % TAU + TAU) % TAU - PI;
export const turn = (a, b, k) => { const d = angDiff(b, a); return a + Math.max(-k, Math.min(k, d)); };
export function move(c, mx, mz, sp, dt, obs) {
  const m = Math.hypot(mx, mz); if (m > 1) { mx /= m; mz /= m; }
  c.x += mx * sp * dt; c.z += mz * sp * dt; collide(c, c.r || .42, obs); vstep(c, dt, obs);
}

/* ---------- movimento do jogador (mesma regra no cliente e no servidor) ---------- */
export const SPEED = 4.3, ROLL_T = .34, ROLL_SPEED = 11, ROLL_CD = .7, CROUCH = .5, ACC = 30, DEC = 26, SPRINT = 1.6, ROLL_COST = .22;
export const VAULT_T = .42, SLIDE_T = .62, SLIDE_SPEED = 9.5, SLIDE_CD = 1;
// procura algo escalável à frente (caixote, barreira, carro, borda de mezanino) e devolve o ponto de pouso
export function findVault(p, dx, dz, obs) {
  const y = p.y || 0;
  for (const dist of [.5, .75, 1]) {
    const px = p.x + dx * dist, pz = p.z + dz * dist;
    for (const o of obs) {
      if (passable(o) || NOVAULT[o.t]) continue;
      if (Math.abs(px - o.x) > o.w / 2 || Math.abs(pz - o.z) > o.d / 2) continue;
      const top = topAt(o, px, pz); if (top <= y + STEP || top > y + 1.95 || (o.y0 || 0) > y + .5) continue;
      let lx = p.x + dx * (dist + .45), lz = p.z + dz * (dist + .45);
      lx = Math.max(o.x - o.w / 2 + .1, Math.min(o.x + o.w / 2 - .1, lx)); lz = Math.max(o.z - o.d / 2 + .1, Math.min(o.z + o.d / 2 - .1, lz));
      const ly = groundAt(lx, lz, top, obs);
      if (obs.some(q => q !== o && blocksAt(q, ly) && boxDist(q, lx, lz) < .3)) continue;
      return { x0: p.x, z0: p.z, y0: y, x1: lx, z1: lz, y1: ly, t: 0 };
    }
  }
  return null;
}
export function stepPlayer(p, inp, dt, obs) {
  p.rollCd = (p.rollCd || 0) - dt; p.slideCd = (p.slideCd || 0) - dt;
  p.crouch = !!inp.c; if (p.sta === undefined) p.sta = 1;
  // pulo/escalada contextual: tem algo escalável à frente? escala. Senão, rola.
  if (p.vault) {
    const v = p.vault; v.t += dt; const k = Math.min(1, v.t / VAULT_T), e = k * k * (3 - 2 * k);
    p.x = v.x0 + (v.x1 - v.x0) * e; p.z = v.z0 + (v.z1 - v.z0) * e; p.y = v.y0 + (v.y1 - v.y0) * Math.min(1, k * 1.6) + Math.sin(k * PI) * .35;
    if (k >= 1) { p.y = v.y1; p.vault = null; p.vy = 0; p.vx *= .3; p.vz *= .3; }
    return;
  }
  const onGround = (p.y || 0) <= groundAt(p.x, p.z, p.y || 0, obs) + .05;
  // estamina: correr gasta, rolar custa um pedaço; volta depois de um respiro. Zerar deixa o personagem ofegante.
  const mv = Math.hypot(inp.mx, inp.mz) > .3;
  p.sprint = !!inp.sp && mv && !inp.f && !p.crouch && !(p.roll > 0) && !(p.slide > 0) && !p.ex && p.sta > 0;
  if (p.sprint) { p.sta = Math.max(0, p.sta - dt / 4.5); p.staD = .9; if (p.sta === 0) p.ex = 1; }
  else { p.staD = (p.staD || 0) - dt; if (p.staD <= 0) p.sta = Math.min(1, p.sta + dt / (p.ex ? 4 : 2.8)); if (p.ex && p.sta > .35) p.ex = 0; }
  if (inp.r && onGround && !(p.roll > 0) && !(p.slide > 0)) {
    const m = Math.hypot(inp.mx, inp.mz), dx = m > .1 ? inp.mx / m : Math.sin(inp.a), dz = m > .1 ? inp.mz / m : Math.cos(inp.a);
    const v = findVault(p, dx, dz, obs);
    if (v) { p.vault = v; p.crouch = false; return; }
    if (p.rollCd <= 0 && p.sta >= ROLL_COST * .6) { p.sta = Math.max(0, p.sta - ROLL_COST); p.staD = .7; p.rdx = dx; p.rdz = dz; p.roll = ROLL_T; p.rollCd = ROLL_CD; }
  }
  // deslizar: agachar enquanto corre
  if (inp.sl && onGround && p.slideCd <= 0 && Math.hypot(p.vx || 0, p.vz || 0) > SPEED * 1.2 && !(p.roll > 0)) {
    const v = Math.hypot(p.vx, p.vz); p.sdx = p.vx / v; p.sdz = p.vz / v; p.slide = SLIDE_T; p.slideCd = SLIDE_CD; p.sta = Math.max(0, p.sta - .1);
  }
  if (p.roll > 0) {
    p.roll -= dt; move(p, p.rdx, p.rdz, ROLL_SPEED, dt, obs); p.vx = p.rdx * SPEED * .7; p.vz = p.rdz * SPEED * .7; p.crouch = false; return;
  }
  if (p.slide > 0) {
    p.slide -= dt; const k = Math.max(0, p.slide / SLIDE_T), sp = SPEED + (SLIDE_SPEED - SPEED) * k;
    move(p, p.sdx, p.sdz, sp, dt, obs); p.vx = p.sdx * sp; p.vz = p.sdz * sp; p.crouch = true; return;
  }
  // aceleração e frenagem suaves: o personagem tem peso, mas responde rápido
  let mx = inp.mx, mz = inp.mz; const m = Math.hypot(mx, mz); if (m > 1) { mx /= m; mz /= m; }
  const sp = SPEED * (p.slow || 1) * (p.crouch ? CROUCH : p.sprint ? SPRINT : p.ex ? .8 : 1), k = 1 - Math.exp(-(m > .05 ? ACC : DEC) * dt);
  p.vx = (p.vx || 0) + (mx * sp - (p.vx || 0)) * k; p.vz = (p.vz || 0) + (mz * sp - (p.vz || 0)) * k;
  if (Math.abs(p.vx) < .01) p.vx = 0; if (Math.abs(p.vz) < .01) p.vz = 0;
  const ox = p.x, oz = p.z; p.x += p.vx * dt; p.z += p.vz * dt; collide(p, p.r || .42, obs);
  if (dt > 0) { const ax = (p.x - ox) / dt, az = (p.z - oz) / dt; if (Math.abs(ax) < Math.abs(p.vx) - .05) p.vx = ax; if (Math.abs(az) < Math.abs(p.vz) - .05) p.vz = az; }
  vstep(p, dt, obs);
}

/* ---------- cobertura ---------- */
// Obstáculos baixos: quem está de pé atira e é atingido por cima deles; agachado atrás, fica protegido.
export const isLow = (o, y = 0) => !NOVAULT[o.t] && o.h - y <= 1.7 && o.h > y && (o.y0 || 0) <= y + .1;
export const covered = c => !!c.crouch && !(c.peek > 0) && !(c.roll > 0);
// a linha de tiro de A até B está livre? (mesma regra do servidor para balas e visão)
// a bala sai na altura do peito de A e vai até o peito de B; obstáculo só bloqueia se a bala cruza a altura dele.
// Obstáculo baixo no mesmo nível: quem está de pé atira e é atingido por cima; agachado atrás, fica protegido.
export function shotBlock(o, t, ax, az, ay, bh, target) {
  if (passable(o) || o.t === 'fence') return false;
  if (bh < (o.y0 || 0) || bh > o.h) return false;
  if (isLow(o, ay)) {
    if (t < 1.1 && boxDist(o, ax, az) < 1.1) return false;
    if (target && !(covered(target) && boxDist(o, target.x, target.z) < 1.4)) return false;
  }
  return true;
}
export function shotClear(a, b, obs) {
  const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz); if (d < 1e-3) return true;
  const ux = dx / d, uz = dz / d, h0 = (a.y || 0) + 1.2, h1 = (b.y || 0) + 1.1;
  for (const o of obs) { const t = rayBox(a.x, a.z, ux, uz, o); if (t >= d) continue; if (shotBlock(o, t, a.x, a.z, a.y || 0, h0 + (h1 - h0) * t / d, b)) return false; }
  return true;
}
export function grenadeVel(sx, sz, tx, tz) { const sy = 1.4, d = Math.hypot(tx - sx, tz - sz), T = .35 + d * .05; return { sy, vx: (tx - sx) / T, vz: (tz - sz) / T, vy: (.13 - sy + .5 * G * T * T) / T, T }; }
export const GMAX = 13;

/* ---------- geração do mundo (determinística pela seed) ---------- */
/* ---------- materiais e objetos ---------- */
// Cada material reage diferente a cada tipo de dano: bala, explosão, golpe/chute e fogo.
// solid = indestrutível (bordas do mapa, prédios, chão de mezanino).
export const MATS = {
  wood: { bullet: 1, blast: 1.3, melee: 1.2, fire: 1 },
  concrete: { bullet: .16, blast: 1, melee: .06, fire: 0 },
  brick: { bullet: .28, blast: 1.15, melee: .1, fire: 0 },
  metal: { bullet: .45, blast: .9, melee: .25, fire: .6 },
  sheet: { bullet: .9, blast: 1.2, melee: .6, fire: .6 },   // chapa fina: tambor, lixeira, banco
  glass: { bullet: 5, blast: 5, melee: 4, fire: 1 },
  chain: { bullet: 0, blast: .8, melee: .35, fire: 0 },     // alambrado: bala atravessa
  solid: {}
};
// material e vida padrão de cada tipo de objeto (os prefabs podem trocar)
export const OBJ = {
  crate: ['wood', 90], shelf: ['metal', 220], cooler: ['metal', 160], barrier: ['concrete', 240], car: ['metal', 320], barrel: ['sheet', 18],
  door: ['wood', 140], pump: ['metal', 120], pillar: ['concrete', 420], wall: ['brick', 260], cwall: ['concrete', 420], window: ['glass', 12],
  fence: ['chain', 120], dump: ['sheet', 160], seat: ['sheet', 50], lamp: ['metal', 160], bus: ['metal', 700], container: ['metal', 1400],
  rail: ['metal', 90], tree: ['wood', 260], roadblock: ['sheet', 70], awning: ['solid'], cache: ['solid'], bldg: ['solid'], plat: ['solid'], stairs: ['solid'], wreck: ['solid'], porch: ['solid']
};
export const HP = Object.fromEntries(Object.entries(OBJ).filter(([, v]) => v[1]).map(([k, v]) => [k, v[1]]));
// aplica material/vida padrão num obstáculo novo
export function objDefaults(o) { const d = OBJ[o.t] || ['solid']; if (!o.m) o.m = d[0]; if (o.hp === undefined) o.hp = o.m === 'solid' || !d[1] ? Infinity : d[1]; return o; }
export const dmgMul = (o, kind = 'bullet') => (MATS[o.m] || MATS.solid)[kind] ?? 0;
// parede longa vira segmentos (cada pedaço quebra sozinho)
export function segments(x, z, w, d, len = 2) {
  const along = w >= d, L = along ? w : d, n = Math.max(1, Math.round(L / len)), s = L / n, out = [];
  for (let i = 0; i < n; i++) { const c = -L / 2 + s * (i + .5); out.push(along ? [x + c, z, s, d] : [x, z + c, w, s]); }
  return out;
}
export function genWorld(seed) {
  const R0 = rng(seed), R = (a, b) => a + R0() * (b - a), coin = () => R0() < .5;
  const obs = [], caches = [], pickups = [], enemies = [], neutrals = [], carpets = [];
  let oid = 1, pid = 1;
  const add = (x, z, w, d, h, t, ex) => { const o = objDefaults({ id: oid++, x, z, w, d, h, t, vs: (R0() * 1e9) | 0, y0: 0, ...ex }); obs.push(o); return o; };
  // paredes internas viram segmentos de tijolo que quebram; as bordas são indestrutíveis
  const wall = (x, z, w, d, h = 3) => { let first; for (const [sx, sz, sw, sd] of segments(x, z, w, d)) { const o = add(sx, sz, sw, sd, h, 'wall'); first = first || o; } return first; };
  const edge = (x, z, w, d) => add(x, z, w, d, 3, 'wall', { m: 'solid', hp: Infinity });
  edge(0, -D / 2 - .5, W + 2, 1); edge(0, D / 2 + .5, W + 2, 1); edge(-W / 2 - .5, 0, 1, D); edge(W / 2 + .5, 0, 1, D);
  const doors = [];
  for (const z of [40, 0, -40]) {
    const gx = Math.round(R(-11, 11)), hw = 2.2, lw = gx - hw + 18, rw = 18 - (gx + hw);
    wall(-18 + lw / 2, z, lw, .8); wall(18 - rw / 2, z, rw, .8); doors.push({ x: gx, z });
    // porta dupla na passagem entre setores: E abre, chute arromba
    add(gx - 1.1, z, 2.2, .2, 2.6, 'door', { open: false, hinge: -1 }); add(gx + 1.1, z, 2.2, .2, 2.6, 'door', { open: false, hinge: 1 });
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
  const rx0 = -18, rx1 = -8.5, rz0 = 48, rz1 = 58;
  wall((rx0 + rx1) / 2, rz1, rx1 - rx0, .3, 2.8); wall((rx0 + rx1) / 2, rz0, rx1 - rx0, .3, 2.8);
  wall(rx1, (rz0 + 52) / 2, .3, 52 - rz0, 2.8); wall(rx1, (54.2 + rz1) / 2, .3, rz1 - 54.2, 2.8);
  add(rx1, 53.1, .2, 2.2, 2.6, 'door', { open: false, hinge: -1 });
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
  for (let i = 0; i < 5; i++) { const h = coin(), w = h ? 4 : 2, d = h ? 2 : 4; place(2, w, d, car(w, d)); }
  for (let i = 0; i < 3; i++) bar(2); barrels(2);
  for (let i = 0; i < 4; i++) { const h = coin(), w = h ? 6 : 2.4, d = h ? 2.4 : 6; place(3, w, d, container(w, d), 2.2); }
  for (let i = 0; i < 3; i++) place(3, 2.5, 2.2, crates); for (let i = 0; i < 3; i++) bar(3); barrels(3);
  // itens
  const pk = (kind, x, z) => pickups.push({ id: pid++, kind, x, z });
  ['rifle', 'shotgun', 'sniper', 'lmg', 'rpg'].forEach((k, i) => pk(k, -6 + i * 3, 68.5)); pk('grenade', 6, 71); pk('grenade', -6, 71);
  neutrals.push({ x: 4, z: 70.5 });
  for (let zi = 0; zi < 3; zi++) { const p = place(zi, 1, 1, () => { }, 1.2); if (p) neutrals.push(p); }
  const LOOT = [[9, 1, 1, 2], [10, 2, 1, 2], [11, 2, 2, 2], [12, 3, 2, 3]];
  LOOT.forEach(([sc, am, md, ch], zi) => {
    if (zi === 0) { const o = add(-16, 50, 1, .7, .7, 'cache'); caches.push({ id: o.id, x: o.x, z: o.z }); }
    for (let i = 0; i < ch; i++) place(zi, 1, .7, (x, z) => { const o = add(x, z, 1, .7, .7, 'cache'); caches.push({ id: o.id, x, z }); }, 1.4);
    for (let i = 0; i < sc; i++) place(zi, .4, .4, (x, z) => pk('scrap', x, z), .5);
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
  return { seed, obs, doors, exit, caches, pickups, enemies, neutrals, carpets, nextObs: oid, nextPk: pid };
}

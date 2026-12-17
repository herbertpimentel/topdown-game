// Travessias: subir em coisas (perna, apoio das mãos ou pendurado), cabo de tirolesa, escada vertical e viga estreita. Funções puras, iguais no
// servidor (autoridade) e no cliente (predição, avisos na tela e poses em public/js/characters/parkour.js).
import { PI, clamp, boxDist, rayBox, inBox, toLocal, toWorld } from './math.js';
import { LIMP } from './wounds.js';
import { propType } from './props.js';
import { can, val } from './abilities.js';
import { G } from './config.js';
import { STEP, BODY, WATER, passable, canVault, blocksAt, topAt, groundAt, waterAt } from './physics.js';

const S = k => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); }, mix = (a, b, k) => a + (b - a) * k;

/* ---------- subir ---------- */
export const VAULT_T = .5;        // tempo de subir com a perna
export const VAULT_MAX = 1.95;    // até aqui não gasta fôlego; acima, pede fôlego, pernas boas e mãos livres
export const CLIMB = { max: 3.1, cost: .3, grab: .15 };
// três jeitos de subir, pela altura: 0 sobe a perna, 1 apoia as mãos e põe o joelho, 2 pula, se pendura na beirada e se puxa. 3: do alto, vira e põe o pé na escada vertical
export const LEG_MAX = 1.15, HAND_MAX = 1.72, HANG = 1.72;   // HANG: dos pés até as mãos, pendurado de braços esticados
export const vaultKind = v => v.lad ? 3 : v.air ? 2 : v.y1 - v.y0 <= LEG_MAX ? 0 : v.y1 - v.y0 <= HAND_MAX ? 1 : 2;
const vaultTime = (kind, rise) => kind === 0 ? VAULT_T : kind === 1 ? .5 + .15 * rise : .55 + .3 * rise;
// fases de quem se pendura: agacha, pula, fica pendurado, puxa até a cintura passar da beirada, passa a perna
export const HANG_K = { crouch: .1, jump: .28, hang: .4, pull: .74 };
const OFF = .32;                  // distância do corpo até a parede
// até que altura p consegue subir agora
export const climbReach = p => { const max = val(p, 'escalar', 'altura', CLIMB.max); return p.carry || !can(p, 'escalar') ? 0 : p.ex || (p.sta ?? 1) < val(p, 'escalar', 'custo', CLIMB.cost) || (p.leg || 0) > LIMP.noSprint ? Math.min(max, VAULT_MAX) : max; };

// ponto da borda do prop mais perto de p, e para onde fica a parede vista dele (ângulo)
function edgeOf(o, p, dx, dz) {
  let x, z;
  if (o.yaw !== undefined) { const [a, b] = toLocal(o, p.x, p.z); [x, z] = toWorld(o, clamp(a, -o.hw, o.hw), clamp(b, -o.hd, o.hd)); }
  else { x = clamp(p.x, o.x - o.w / 2, o.x + o.w / 2); z = clamp(p.z, o.z - o.d / 2, o.z + o.d / 2); }
  const ex = x - p.x, ez = z - p.z; return Math.hypot(ex, ez) > .02 ? { x, z, f: Math.atan2(ex, ez) } : { x: p.x + dx * .3, z: p.z + dz * .3, f: Math.atan2(dx, dz) };
}
const begin = (p, e, x1, z1, y1, air) => { const v = { x0: p.x, z0: p.z, y0: p.y || 0, x1, z1, y1, ex: e.x, ez: e.z, f: e.f, air: air ? 1 : 0, t: 0, T: 0 }, k = vaultKind(v); v.T = vaultTime(k, Math.max(1.2 * air, y1 - v.y0)) || VAULT_T; if (air) v.t = v.T * HANG_K.jump; return v; };
// procura algo escalável à frente (caixote, barreira, carro, borda de mezanino). air: no meio de um salto, só o que dá para agarrar
export function findVault(p, dx, dz, obs, reach = VAULT_MAX, air = 0) {
  const y = p.y || 0;
  for (const dist of air ? [.5, .7] : [.5, .75, 1]) {
    const px = p.x + dx * dist, pz = p.z + dz * dist;
    for (const o of obs) {
      if (passable(o) || !canVault(o)) continue;
      if (o.drv || !inBox(o, px, pz)) continue;
      const top = topAt(o, px, pz), rise = top - y, climb = air || rise > VAULT_MAX; if (rise <= (air ? .9 : STEP) || rise > reach) continue;
      if ((o.y0 || 0) > y + .5 && !(climb && propType(o).ledge) && !p.swim) continue;
      // escalada: só colado na borda, vindo de fora dela e sem teto em cima
      if (climb && (dist > .75 || inBox(o, p.x, p.z) || obs.some(q => q !== o && !passable(q) && (q.y0 || 0) > y + 1 && (q.y0 || 0) < top + BODY && inBox(q, p.x, p.z, .2)))) continue;
      let lx = p.x + dx * (dist + .45), lz = p.z + dz * (dist + .45);
      if (o.yaw !== undefined) { const [a, b] = toLocal(o, lx, lz); [lx, lz] = toWorld(o, Math.max(.1 - o.hw, Math.min(o.hw - .1, a)), Math.max(.1 - o.hd, Math.min(o.hd - .1, b))); }
      else lx = Math.max(o.x - o.w / 2 + .1, Math.min(o.x + o.w / 2 - .1, lx)), lz = Math.max(o.z - o.d / 2 + .1, Math.min(o.z + o.d / 2 - .1, lz));
      const ly = groundAt(lx, lz, top, obs);
      if (obs.some(q => q !== o && blocksAt(q, ly) && boxDist(q, lx, lz) < .3)) continue;
      if (climb && obs.some(q => q !== o && blocksAt(q, ly) && rayBox(p.x, p.z, dx, dz, q) < dist + .45)) continue;   // guarda-corpo na beirada
      return begin(p, edgeOf(o, p, dx, dz), lx, lz, ly, air);
    }
  }
  return null;
}
// sair da água: a borda da piscina é uma beirada na altura do chão
export function findBank(p, dx, dz, obs) {
  if ((p.y || 0) > -.3) return null; let ex = p.x, ez = p.z;
  for (let t = 0; t < 1.1; t += .05) {
    const x = p.x + dx * t, z = p.z + dz * t, w = waterAt(x, z, obs); if (w) { ex = x; ez = z; continue; }
    const lx = ex + dx * .45, lz = ez + dz * .45, g = groundAt(lx, lz, 0, obs); if (g < 0 || obs.some(q => blocksAt(q, g) && boxDist(q, lx, lz) < .3)) return null;
    const o = waterAt(ex, ez, obs), sx = o.w / 2 - Math.abs(ex - o.x), sz = o.d / 2 - Math.abs(ez - o.z);   // lado da piscina em que bateu
    return begin(p, { x: ex, z: ez, f: sx < sz ? Math.atan2(Math.sign(ex - o.x), 0) : Math.atan2(0, Math.sign(ez - o.z)) }, lx, lz, g, 0);
  }
  return null;
}
// posição do corpo em k (0..1). O corpo sobe rente à parede e só passa para cima quando a cintura chega à beirada
export function vaultPos(v, k) {
  const kind = vaultKind(v), hx = v.ex - Math.sin(v.f) * OFF, hz = v.ez - Math.cos(v.f) * OFF; let x, z, y;
  if (kind === 0) { const e = S((k - .12) / .88); x = mix(v.x0, v.x1, e); z = mix(v.z0, v.z1, e); y = mix(v.y0, v.y1, S((k - .22) / .6)); return [x, y, z]; }
  if (kind === 3) { const e = S(k / .6); return [mix(v.x0, v.x1, e), mix(v.y0, v.y1, S((k - .35) / .65)), mix(v.z0, v.z1, e)]; }
  const K = HANG_K, near = kind === 1 ? S(k / .3) : v.air ? S((k - K.jump) / .12) : S(k / K.jump), over = kind === 1 ? S((k - .52) / .48) : S((k - K.pull + .04) / (1 - K.pull - .04));
  x = mix(mix(v.x0, hx, near), v.x1, over); z = mix(mix(v.z0, hz, near), v.z1, over);
  if (kind === 1) y = mix(mix(v.y0, v.y1 - .62, S((k - .12) / .42)), v.y1, S((k - .5) / .4));
  else {
    const hang = v.air ? v.y1 - HANG : Math.max(v.y0, v.y1 - HANG), up = v.air ? S((k - K.jump) / (K.hang - K.jump)) : Math.sin(clamp((k - K.crouch) / (K.jump - K.crouch), 0, 1) * PI / 2);
    y = mix(mix(mix(v.y0, hang, up), v.y1 - .72, S((k - K.hang) / (K.pull - K.hang))), v.y1, S((k - K.pull) / (1 - K.pull) * 1.15));
  }
  return [x, y, z];
}

/* ---------- cabo ---------- */
export const ZIP = { hang: 1.94, reach: .95, low: 1.35, high: 2.45, hand: 1.5, up: .9, max: 10, end: .62 };   // dos pés ao cabo, alcance de lado e em altura, velocidade na mão (e subindo), máxima e folga nas pontas
// pontas do cabo, da mais alta para a mais baixa, e o comprimento no chão
export function cableEnds(o) {
  let a, b; const s = o.dir < 0 ? -1 : 1;
  if (o.yaw !== undefined) { a = toWorld(o, o.hw * s, 0); b = toWorld(o, -o.hw * s, 0); }
  else if (o.w >= o.d) { a = [o.x + o.w / 2 * s, o.z]; b = [o.x - o.w / 2 * s, o.z]; } else { a = [o.x, o.z + o.d / 2 * s]; b = [o.x, o.z - o.d / 2 * s]; }
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return { ax: a[0], az: a[1], ay: o.h, bx: b[0], bz: b[1], by: o.y0 || 0, L, dx: (b[0] - a[0]) / L, dz: (b[1] - a[1]) / L };
}
// altura do cabo a s metros da ponta alta, com a barriga que ele faz
export const cableY = (E, s) => { const t = clamp(s / E.L, 0, 1); return mix(E.ay, E.by, t) - Math.min(.35, E.L * .012) * 4 * t * (1 - t); };
// cabo ao alcance das mãos: { o, s, x, y, z } ou null
export function findCable(p, obs) {
  if (p.carry || p.down || !can(p, 'tirolesa')) return null; const y = p.y || 0;
  for (const o of obs) {
    if (o.t !== 'cable') continue; const E = cableEnds(o), s = clamp((p.x - E.ax) * E.dx + (p.z - E.az) * E.dz, ZIP.end, E.L - ZIP.end), x = E.ax + E.dx * s, z = E.az + E.dz * s, h = cableY(E, s);
    if (Math.hypot(x - p.x, z - p.z) < ZIP.reach && h - y > ZIP.low && h - y < ZIP.high) return { o, E, s, x, y: h, z };
  }
  return null;
}
// um passo no cabo. Inclinado, desce sozinho (para cima, freia e depois volta na mão); reto, vai uma mão depois da outra.
// false: soltou (fim do cabo, chão ou parede no caminho)
export function stepZip(p, mx, mz, dt, obs) {
  const q = p.zip, o = obs.find(k => k.id === q.id && k.t === 'cable' && !k.dead); if (!o) return false;
  const E = cableEnds(o), slope = (E.ay - E.by) / E.L, along = mx * E.dx + mz * E.dz;
  if (slope < .04) q.v += (along * ZIP.hand - q.v) * (1 - Math.exp(-7 * dt));
  else if (along < -.3 && q.v < 1.2) q.v += (-ZIP.up * Math.min(1, .25 / slope) - q.v) * (1 - Math.exp(-6 * dt));
  else q.v = Math.min(val(p, 'tirolesa', 'velocidade', ZIP.max), q.v + (G * slope * 1.15 - q.v * .12 - (along < -.3 ? 9 : 0)) * dt);
  if (Math.abs(q.v) > .25) q.f = q.v > 0 ? 1 : -1;
  const s = clamp(q.s + q.v * dt, ZIP.end, E.L - ZIP.end), x = E.ax + E.dx * s, z = E.az + E.dz * s, feet = cableY(E, s) - ZIP.hang, g = groundAt(x, z, feet, obs), y = Math.max(feet, g);
  if (obs.some(k => k !== o && blocksAt(k, y) && boxDist(k, x, z) < .25)) { q.v *= -.2; return Math.abs(q.v) < .4 ? null : true; }   // algo no caminho: para ali
  const at = q.s; q.s = s; q.far = (q.far || 0) + Math.abs(s - at); const e = q.in < .22 ? dt / Math.max(dt, .22 - q.in) : 1; q.in = (q.in || 0) + dt;   // ao agarrar, o corpo é levado até o cabo em vez de saltar para ele
  p.x += (x - p.x) * e; p.z += (z - p.z) * e; p.y = (p.y || 0) + (y - (p.y || 0)) * e; p.vx = E.dx * q.v; p.vz = E.dz * q.v; p.vy = 0;
  if (slope >= .04 && s >= E.L - ZIP.end - .01 && q.v > 0) return false;
  return !(q.far > .8 && y > feet + .12);   // os pés alcançaram o chão
}
export const zipFace = (p, obs) => { const o = obs.find(k => k.id === p.zip.id); if (!o) return null; const E = cableEnds(o), f = p.zip.f || 1; return Math.atan2(E.dx * f, E.dz * f); };

/* ---------- escada vertical ---------- */
// off: do meio da escada ao corpo; up, down: m/s; fast: correndo, sobe mais depressa; slide: correndo para baixo, escorrega; top: de quanto abaixo do alto se passa a perna; reach: quanto para o lado do eixo ainda agarra
export const LADDER = { off: .38, up: 1.7, down: 2, fast: 1.5, slide: 4.2, top: 1, rung: .3, reach: .95, mount: .7 };
// onde o corpo fica (x, z), para onde olha (f) e de que lado se sobe (fx, fz)
export function ladderFrame(o) { const s = o.dir < 0 ? -1 : 1, fx = o.ax === 'x' ? s : 0, fz = o.ax === 'x' ? 0 : s; return { fx, fz, x: o.x + fx * LADDER.off, z: o.z + fz * LADDER.off, f: Math.atan2(-fx, -fz), y0: o.y0 || 0 }; }
// piso no alto, atrás da escada: { x, y, z }, ou null se não há onde pisar (vazio, guarda-corpo)
function ladderTop(o, F, obs) {
  const x = o.x - F.fx * .6, z = o.z - F.fz * .6, y = groundAt(x, z, o.h, obs, 0); return y < o.h - .5 || obs.some(q => blocksAt(q, y) && boxDist(q, x, z) < .3) ? null : { x, y, z };
}
// escada ao alcance: { o, F, top (1: pelo alto) } ou null
export function findLadder(p, obs) {
  if (p.carry || p.down || !can(p, 'escada')) return null; const y = p.y || 0; let best = null, bd = Infinity;
  for (const o of obs) {
    if (o.t !== 'ladder' || o.dead) continue; const F = ladderFrame(o), dx = p.x - o.x, dz = p.z - o.z, a = dx * F.fx + dz * F.fz, side = Math.abs(dx * F.fz - dz * F.fx), d = Math.hypot(a, side); if (side > LADDER.reach || d >= bd) continue;
    const top = Math.abs(y - o.h) < .5 && a < .3 && a > -1.2 && ladderTop(o, F, obs); if (!top && !(a > 0 && a < 1.05 && y > F.y0 - 1.6 && y < o.h - .4)) continue;
    bd = d; best = { o, F, top: top ? 1 : 0 };
  }
  return best;
}
// do alto: vira de costas para o vazio e desce até os pés acharem o degrau
export const mountLadder = (p, q) => ({ x0: p.x, z0: p.z, y0: p.y || 0, x1: q.F.x, z1: q.F.z, y1: q.o.h - LADDER.top, ex: q.o.x, ez: q.o.z, f: q.F.f, air: 0, t: 0, T: LADDER.mount, lad: q.o.id });
// um passo na escada: andar contra ela sobe, para longe desce. Devolve false (soltou), a subida final (igual à de uma beirada) ou true
export function stepLadder(p, mx, mz, fast, dt, obs) {
  const q = p.lad, o = obs.find(k => k.id === q.id && k.t === 'ladder' && !k.dead); if (!o) return false;
  const up = val(p, 'escada', 'velocidade', LADDER.up), k = up / LADDER.up, F = ladderFrame(o), a = -(mx * F.fx + mz * F.fz), want = a > .3 ? up * (fast && !p.ex ? LADDER.fast : 1) * (1 - LIMP.slow * (p.leg || 0)) : a < -.3 ? -(fast ? LADDER.slide : LADDER.down) * k : 0;
  q.v += (want - q.v) * (1 - Math.exp(-14 * dt)); if (Math.abs(q.v) < .01) q.v = 0;
  const e = q.in < .18 ? dt / Math.max(dt, .18 - q.in) : 1; q.in += dt; p.x += (F.x - p.x) * e; p.z += (F.z - p.z) * e; p.vx = p.vz = p.vy = 0;
  const y0 = p.y || 0, g = groundAt(F.x, F.z, y0, obs), top = Math.max(g, o.h - LADDER.top); let y = y0 + q.v * dt;
  if (y >= top) { y = Math.max(top, Math.min(y, y0)); if (a > .3 && e === 1) { const T = ladderTop(o, F, obs); if (T) return { x0: p.x, z0: p.z, y0: y, x1: T.x, z1: T.z, y1: T.y, ex: o.x, ez: o.z, f: F.f, air: 0, t: 0, T: VAULT_T }; } q.v = Math.min(0, q.v); }
  if (q.v && obs.some(k => k !== o && blocksAt(k, y) && boxDist(k, F.x, F.z) < .2)) { y = y0; q.v = 0; }   // algo no caminho
  if (y <= g) { p.y = g; q.v = Math.max(0, q.v); return !(a < -.3); }
  p.y = y; return !(a < -.3 && (y < F.y0 - .3 || g < WATER.level - WATER.deep && y <= WATER.level - WATER.float));   // a escada acabou antes do chão, ou já está na água
}

/* ---------- viga ---------- */
export const BEAM = { wide: .7, drop: 1.2, speed: .5 };   // até que largura, quanto de vazio dos lados e velocidade
// p está em cima de algo estreito e alto? { ax, az (direção do comprimento), off (quanto está fora do meio) } ou null
export function beamAt(p, obs) {
  const y = p.y || 0; if (y < BEAM.drop) return null; let on = null;
  for (const o of obs) {
    if (passable(o) || Math.abs(o.h - y) > .06 || !inBox(o, p.x, p.z, .12)) continue;
    const w = o.yaw !== undefined ? o.hw * 2 : o.w, d = o.yaw !== undefined ? o.hd * 2 : o.d; if (Math.min(w, d) > BEAM.wide || Math.max(w, d) < 1.2) return null;
    let ax = w >= d ? 1 : 0, az = w >= d ? 0 : 1; if (o.yaw !== undefined) { const [x, z] = toWorld(o, ax, az); ax = x - o.x; az = z - o.z; }
    on = { ax, az, off: (p.x - o.x) * az - (p.z - o.z) * ax, half: Math.min(w, d) / 2 };
  }
  if (!on) return null;
  for (const k of [-1, 1]) { const r = (on.half + .35) * k; if (groundAt(p.x - on.az * (on.off - r), p.z + on.ax * (on.off - r), y, obs, 0) > y - BEAM.drop) return null; }
  return on;
}

/* ---------- para onde o corpo olha ---------- */
// ângulo obrigatório enquanto sobe, desliza no cabo, está na escada ou nada; undefined = livre (a mira manda), null = continua como está
export function faceLock(p, obs) {
  if (p.vault) return p.vault.f; if (p.zip) return zipFace(p, obs); if (p.lad) { const o = obs.find(k => k.id === p.lad.id); return o ? ladderFrame(o).f : null; }
  if (p.swim || p.sunk) return Math.hypot(p.vx || 0, p.vz || 0) > .5 ? Math.atan2(p.vx, p.vz) : null;
  return undefined;
}
// mãos ocupadas com a travessia: não atira, não bate, não arremessa
export const handsFull = p => !!(p.vault || p.zip || p.swim || p.sunk || p.lad);

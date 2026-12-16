// Matemática e geometria pura, sem estado: usada pelo servidor e pelo cliente.
export const PI = Math.PI, TAU = Math.PI * 2;

// gerador pseudoaleatório determinístico (mulberry32): mesma seed, mesmo mundo no servidor e no cliente
export function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export const rand = (a, b) => a + Math.random() * (b - a);
export const pick = arr => arr[Math.random() * arr.length | 0];
export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const round2 = v => Math.round(v * 100) / 100;

// diferença entre ângulos em (-π, π] e giro limitado (para mirar aos poucos)
export const angDiff = (a, b) => ((a - b + PI) % TAU + TAU) % TAU - PI;
export const turn = (a, b, k) => { const d = angDiff(b, a); return a + Math.max(-k, Math.min(k, d)); };

// Caixa girada: um prop com "yaw" (carro que já foi dirigido, ver vehicle.js) tem meias medidas hw x hd no próprio eixo; a frente é
// (sen yaw, cos yaw). w e d continuam sendo a caixa alinhada que o contém, e servem de filtro rápido.
export function toLocal(o, x, z) { const s = Math.sin(o.yaw), c = Math.cos(o.yaw), dx = x - o.x, dz = z - o.z; return [dx * c - dz * s, dx * s + dz * c]; }
export function toWorld(o, lx, lz) { const s = Math.sin(o.yaw), c = Math.cos(o.yaw); return [o.x + lx * c + lz * s, o.z - lx * s + lz * c]; }
// um ponto está na projeção do prop (com folga m)?
export function inBox(o, x, z, m = 0) {
  if (Math.abs(x - o.x) > o.w / 2 + m || Math.abs(z - o.z) > o.d / 2 + m) return false; if (o.yaw === undefined) return true;
  const [lx, lz] = toLocal(o, x, z); return Math.abs(lx) <= o.hw + m && Math.abs(lz) <= o.hd + m;
}
// distância de um ponto até a caixa (x, z, w, d) no plano
export const boxDist = (o, x, z) => {
  if (o.yaw !== undefined) { const [lx, lz] = toLocal(o, x, z); return Math.hypot(Math.max(Math.abs(lx) - o.hw, 0), Math.max(Math.abs(lz) - o.hd, 0)); }
  return boxDistA(o, x, z);
};
const boxDistA = (o, x, z) => Math.hypot(Math.max(Math.abs(x - o.x) - o.w / 2, 0), Math.max(Math.abs(z - o.z) - o.d / 2, 0));

// raio x caixa alinhada aos eixos: devolve a distância até a entrada (ou Infinity)
export function rayBox(ox, oz, dx, dz, o) { return raySpan(ox, oz, dx, dz, o)[0]; }
// o mesmo, com entrada e saída: [t0, t1]
const MISS = [Infinity, Infinity];
export function raySpan(ox, oz, dx, dz, o) {
  if (o.yaw !== undefined) { const s = Math.sin(o.yaw), c = Math.cos(o.yaw), [lx, lz] = toLocal(o, ox, oz); return raySpan(lx, lz, dx * c - dz * s, dx * s + dz * c, { x: 0, z: 0, w: o.hw * 2, d: o.hd * 2 }); }
  let t0 = 0, t1 = 1e9;
  const ax = [[ox, dx, o.x - o.w / 2, o.x + o.w / 2], [oz, dz, o.z - o.d / 2, o.z + o.d / 2]];
  for (const [oo, dd, mn, mx] of ax) {
    if (Math.abs(dd) < 1e-9) { if (oo < mn || oo > mx) return MISS; continue; }
    let a = (mn - oo) / dd, b = (mx - oo) / dd; if (a > b) [a, b] = [b, a];
    t0 = Math.max(t0, a); t1 = Math.min(t1, b); if (t0 > t1) return MISS;
  }
  return [t0, t1];
}
// raio x círculo (personagem)
export function rayCircle(ox, oz, dx, dz, cx, cz, r) {
  const fx = ox - cx, fz = oz - cz, b = fx * dx + fz * dz, c = fx * fx + fz * fz - r * r, disc = b * b - c;
  if (disc < 0) return Infinity; const t = -b - Math.sqrt(disc); return t >= 0 ? t : (c < 0 ? 0 : Infinity);
}

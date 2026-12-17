// Estado privado do jogador no snapshot ("me", montado em server/net/Protocol.js): como o cliente o devolve para o corpo
// previsto antes de refazer as entradas pendentes. Fica em shared para o teste conferir que nada do movimento se perde na rede.
export function applyMe(p, m, carried = null) {
  Object.assign(p, { down: m[25], leg: m[26], x: m[1], z: m[2], jump: m[3], jumpCd: m[4], gy: m[5], swim: !!(m[6] & 1), wade: !!(m[6] & 2), sunk: !!(m[6] & 4), vx: m[15], vz: m[16], sta: m[17], staD: m[18], ex: m[19], y: m[20], vy: m[21], slideCd: m[24], fell: 0, splash: 0 });
  const v = m[22]; p.vault = v ? { t: v[0], x0: v[1], z0: v[2], y0: v[3], x1: v[4], z1: v[5], y1: v[6], T: v[7], ex: v[8], ez: v[9], f: v[10], air: v[11], lad: v[12] || 0 } : null;
  const z = m[37]; p.zip = z ? { id: z[0], s: z[1], v: z[2], f: z[3], far: z[4], in: z[5] } : null;
  const l = m[41]; p.lad = l ? { id: l[0], v: l[1], in: l[2] } : null;
  const s = m[23]; if (s) { p.slide = s[0]; p.sdx = s[1]; p.sdz = s[2]; } else p.slide = 0;
  p.carry = carried; p.lift = m[30]; p.busy = m[34] || 0; p.push = m[29] ? m[29][0] : 0; p.pushT = m[29] ? m[29][1] : 0; return p;
}

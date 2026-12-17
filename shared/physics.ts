// Física do mundo: colisão com props, chão (escadas, mezaninos, caixotes), linha de visão e linha de tiro.
// Props têm base (y0) e topo (h). Personagens têm altura (y): o que está abaixo do degrau não bloqueia e topos viram chão.
import { low } from './wounds.js';
import { can, lack, val } from './abilities.js';
import { G } from './config.js';
import { raySpan, boxDist, inBox, toLocal, toWorld } from './math.js';
import { PROPS, propType } from './props.js';

export const STEP = .45, BODY = 1.55;   // altura do degrau e do corpo
// held: nas mãos de alguém ou no ar (carry.js)
export const passable = o => o.open || o.dead || !!o.held || !!propType(o).walkable;
export const seeThrough = o => !!propType(o).seeThrough;
export const canVault = o => !propType(o).noVault;
// noStep: topo fino (muro, cerca); de um caixote não se passa andando por cima, mesmo a menos de um degrau
export const blocksAt = (o, y) => !passable(o) && (o.y0 || 0) < y + BODY && o.h > y + (propType(o).noStep ? .05 : STEP);

// topo da superfície do prop em (x, z); escadas sobem ao longo do eixo
export function topAt(o, x, z) {
  if (o.t !== 'stairs') return o.h;
  const k = o.ax === 'z' ? (o.dir > 0 ? (z - (o.z - o.d / 2)) / o.d : ((o.z + o.d / 2) - z) / o.d) : (o.dir > 0 ? (x - (o.x - o.w / 2)) / o.w : ((o.x + o.w / 2) - x) / o.w);
  return Math.max(0, Math.min(1, k)) * o.h;
}
// água: superfície um pouco abaixo do chão. float: quanto o corpo afunda nadando (a cabeça fica de fora); deep: a partir
// daqui não dá pé. low: quem está ferido ou deitado boia
// head: altura da boca em pé; sink: velocidade de quem afunda; drift: de quem não sabe nadar, na superfície ou no fundo
export const WATER = { level: -.15, float: 1.2, low: .25, deep: 1.1, drag: .6, head: 1.5, sink: 1.4, drift: .7 };
// o que a água funda faz com ele: 'nada', 'boia', 'afoga' ou 'afunda' (habilidade nadar)
export const inDeep = c => can(c, 'nadar') ? 'nada' : lack(c, 'nadar', 'agua', 'boia');
export const headUnder = c => (c.y || 0) + (low(c) ? .4 : WATER.head) < WATER.level;
// está sem respirar? Quem se debate engole água mesmo com a cabeça de fora
export function drowning(c, obs) {
  if ((c.y || 0) > -.5 || c.dead || c.car || c.vault || c.zip) return false; const m = inDeep(c); if (m !== 'afoga' && m !== 'afunda') return false;
  return isDeep(waterAt(c.x, c.z, obs)) && (headUnder(c) || m === 'afoga' && !c.lad);
}
// direção da margem mais próxima, para o NPC sair da água
export function shore(c, obs) {
  const o = waterAt(c.x, c.z, obs); if (!o) return null; const S = [[-1, 0, c.x - o.x + o.w / 2], [1, 0, o.x + o.w / 2 - c.x], [0, -1, c.z - o.z + o.d / 2], [0, 1, o.z + o.d / 2 - c.z]].sort((a, b) => a[2] - b[2]);
  return S.find(([x, z, d]) => !isDeep(waterAt(c.x + x * (d + .6), c.z + z * (d + .6), obs))) || S[0];
}
export const waterAt = (x, z, obs) => obs.find(o => o.t === 'water' && inBox(o, x, z)) || null;
export const isDeep = o => !!o && WATER.level - o.y0 > WATER.deep;
// 0 no seco; dentro da água (sem nada embaixo dos pés) devolve o fundo, que é negativo
export function groundAt(x, z, y, obs, m = .12) {
  let g = 0, wet = 0;
  for (const o of obs) {
    if (o.open || o.dead || o.held || o.t === 'door' || propType(o).ghost) continue;
    if (o.t === 'water') { if (inBox(o, x, z)) wet = o.y0; continue; }
    if (!inBox(o, x, z, m)) continue;
    const t = topAt(o, x, z); if (t <= y + STEP && t > g) g = t;
  }
  return g || wet;
}
// o ponto (x, z) na altura y: 0 no seco (ou em cima de algo que cobre a água), 1 na superfície, 2 submerso
export function wetAt(x, z, y, obs) {
  if (y > 1 || !waterAt(x, z, obs) || groundAt(x, z, y, obs, 0) >= 0) return 0;
  return y < WATER.level - .3 ? 2 : 1;
}
// empurra um círculo (personagem) para fora dos props
export function collide(p, r, obs) {
  const y = p.y || 0;
  for (const o of obs) {
    if (!blocksAt(o, y)) continue;
    if (o.yaw !== undefined) {   // caixa girada: resolve no eixo dela e volta para o mundo
      if (!inBox(o, p.x, p.z, r)) continue; const [x, z] = toLocal(o, p.x, p.z), q = { x, z, y }; collide(q, r, [{ ...o, x: 0, z: 0, w: o.hw * 2, d: o.hd * 2, yaw: undefined }]); [p.x, p.z] = toWorld(o, q.x, q.z); continue;
    }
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
// borda da água: abaixo do nível do chão não se atravessa o barranco. Devolve true se segurou
export function bank(c, r, obs) {
  const y = c.y || 0; if (y > -.1) return false;
  let w = null, bd = Infinity; const W = obs.filter(o => o.t === 'water'), wet = (x, z) => W.some(o => inBox(o, x, z));
  for (const o of W) { const d = boxDist(o, c.x, c.z); if (d < bd) { bd = d; w = o; } } if (!w) return false;
  // a folga cresce com a profundidade: quem cai rente à borda é afastado aos poucos, sem salto
  r *= Math.min(1, (-y - .1) / .7); const x0 = w.x - w.w / 2, x1 = w.x + w.w / 2, z0 = w.z - w.d / 2, z1 = w.z + w.d / 2, ox = c.x, oz = c.z, cx = Math.max(x0 + .01, Math.min(x1 - .01, ox)), cz = Math.max(z0 + .01, Math.min(z1 - .01, oz));
  if (ox < x0 + r && !wet(x0 - .05, cz)) c.x = x0 + r; else if (ox > x1 - r && !wet(x1 + .05, cz)) c.x = x1 - r;
  if (oz < z0 + r && !wet(cx, z0 - .05)) c.z = z0 + r; else if (oz > z1 - r && !wet(cx, z1 + .05)) c.z = z1 - r;
  return c.x !== ox || c.z !== oz;
}
// gravidade e degraus: sobe o que cabe no passo, cai do que não tem chão embaixo. Deixa no personagem:
//   gy    altura do último chão em que pisou       fell   ao pousar, quantos metros caiu (quem chama zera)
//   sunk  afundou: anda devagar no fundo
//   swim  boiando em água funda                   wade   com água pela cintura ou menos, com os pés no fundo
export function vstep(c, dt, obs) {
  const y = c.y || 0, g = groundAt(c.x, c.z, y, obs), deep = g < WATER.level - WATER.deep; c.swim = c.wade = c.sunk = false;
  if (c.gy === undefined) c.gy = y;
  if (deep && !c.dead && y <= WATER.level && inDeep(c) === 'afunda') {
    if (c.gy > -.5) c.splash = Math.max(0, -(c.vy || 0)); c.gy = g; c.vy = (c.vy || 0) + (-WATER.sink - (c.vy || 0)) * Math.min(1, 5 * dt); c.y = y + c.vy * dt; if (c.y <= g + .01) { c.y = g; c.vy = 0; }
    c.sunk = c.y < WATER.level - .4; return;
  }
  if (deep && !c.dead && inDeep(c) !== 'afunda') {
    const f = WATER.level - (low(c) ? WATER.low : WATER.float), up = Math.max(-1.1, f);
    if (y <= f + .02 || c.vy < 0 && y + c.vy * dt <= f) {   // empuxo: afunda com o embalo da queda e volta à tona balançando
      if (c.gy > -.5) c.splash = Math.max(0, -(c.vy || 0)); c.gy = f;
      c.vy = (c.vy || 0) + ((f - y) * 26 - c.vy * 6) * dt; c.y = Math.max(g + .1, y + c.vy * dt); if (Math.abs(c.vy) < .02 && Math.abs(f - c.y) < .01) { c.y = f; c.vy = 0; }
      c.swim = !low(c) && c.y < up + .6; return;
    }
  }
  if (y > g + .02) { c.vy = (c.vy || 0) - G * dt; c.y = y + c.vy * dt; if (c.y <= g) { c.fell = Math.max(0, c.gy - g); c.y = g; c.vy = 0; c.gy = g; } }
  else { if (c.vy < -1) c.fell = Math.max(0, c.gy - g); c.y = g; c.vy = 0; c.gy = g; }   // o passo anterior parou a menos de 2 cm do chão: também é pouso
  c.wade = g < -.2 && c.y < g + .05;
}
// movimento simples (NPCs): direção normalizada x velocidade, com colisão e gravidade
export function move(c, mx, mz, sp, dt, obs) {
  const m = Math.hypot(mx, mz); if (m > 1) { mx /= m; mz /= m; }
  const x0 = c.x, z0 = c.z, wet = c.swim || c.sunk, deep = (x, z) => isDeep(waterAt(x, z, obs)) && groundAt(x, z, c.y || 0, obs) < 0; if (wet) sp = can(c, 'nadar') ? sp * val(c, 'nadar', 'ritmo', 1) : Math.min(sp, WATER.drift);
  c.x += mx * sp * dt; c.z += mz * sp * dt; collide(c, c.r || .42, obs);
  if (c.kit && !wet && !can(c, 'nadar') && (c.y || 0) > -.1 && (c.y || 0) < 1 && deep(c.x, c.z) && !deep(x0, z0)) { if (!deep(c.x, z0)) c.z = z0; else if (!deep(x0, c.z)) c.x = x0; else { c.x = x0; c.z = z0; } }   // quem não sabe nadar não entra andando
  const x = c.x, z = c.z; if (bank(c, c.r || .42, obs) && m > .1 && !(c.sunk && headUnder(c))) { c.x = x + mx * .5; c.z = z + mz * .5; c.y = 0; c.vy = 0; }   // NPC que caiu na água sobe sozinho quando chega à borda
  vstep(c, dt, obs);
}
// linha de visão na altura dos olhos
export function los(ax, az, bx, bz, obs, ay = 0, by = ay, eye = 1.3, eyeB = eye) {
  const d = Math.hypot(bx - ax, bz - az); if (d < .01) return true;
  const dx = (bx - ax) / d, dz = (bz - az) / d, h0 = ay + eye, h1 = by + eyeB, m = (h1 - h0) / d;
  for (const o of obs) {
    if (passable(o) || seeThrough(o) || o.drv) continue;   // carro com motorista: dá para ver quem está dentro, e ele vê para fora
    const [t, t1] = raySpan(ax, az, dx, dz, o); if (t >= d) continue;
    const bh = h0 + m * t; if (bh >= (o.y0 || 0) && bh <= o.h) return false;
    if (slabCross(o, t, Math.min(t1, d), h0, m) < d) return false;   // de cima para baixo (ou de baixo para cima) atravessando o piso
  }
  return true;
}
// Uma linha que entra na projeção de um prop por cima (ou por baixo) pode atravessar o tampo (ou a base) sem
// bater em nenhuma parede lateral: é o caso de quem atira do alto de um telhado ou mezanino para baixo.
// Devolve a distância em que a linha (altura h0 + m·t) cruza o tampo ou a base dentro de [t0, t1], ou Infinity.
export function slabCross(o, t0, t1, h0, m) {
  if (Math.abs(m) < 1e-6 || t1 <= t0) return Infinity;
  const a = h0 + m * t0, top = o.h, base = o.y0 || 0;
  if (m < 0 && a >= top) { const t = (top - h0) / m; if (t > t0 && t < t1) return t; }       // descendo: bate no tampo
  if (m > 0 && a <= base && base > 0) { const t = (base - h0) / m; if (t > t0 && t < t1) return t; }   // subindo: bate embaixo do piso
  return Infinity;
}

/* ---------- cobertura e linha de tiro ---------- */
// Prop baixo: quem está de pé atira e é atingido por cima dele; agachado atrás, fica protegido.
export const isLow = (o, y = 0) => canVault(o) && o.h - y <= 1.7 && o.h > y && (o.y0 || 0) <= y + .1;
export const covered = c => !!c.crouch && !(c.peek > 0) && !(c.jump > 0);
// a bala sai do peito de A e vai até o peito de B; o prop só bloqueia se a bala cruza a altura dele.
// As facilidades de abrigo baixo não valem para quem atira rente ao chão ou mira no próprio prop (fromLow)
// nem para tiro mirado abaixo da cintura (atLow): aí vale a geometria.
export function shotBlock(o, t, ax, az, ay, bh, target, fromLow = false, atLow = false) {
  if (passable(o) || propType(o).shootThrough) return false;
  if (bh < (o.y0 || 0) || bh > o.h) return false;
  if (isLow(o, ay)) {
    if (!fromLow && t < 1.1 && boxDist(o, ax, az) < 1.1) return false;
    if (target && !atLow && !((covered(target) || low(target)) && boxDist(o, target.x, target.z) < 1.4)) return false;
  }
  return true;
}
export function shotClear(a, b, obs) {
  const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz); if (d < 1e-3) return true;
  const ux = dx / d, uz = dz / d, h0 = (a.y || 0) + (low(a) ? .45 : 1.2), h1 = (b.y || 0) + (low(b) ? .3 : 1.1);
  for (const o of obs) {
    if (o.drv && o.drv === b.id) continue;   // o carro do próprio alvo não protege de ser mirado
    const [t, t1] = raySpan(a.x, a.z, ux, uz, o); if (t >= d) continue;
    if (shotBlock(o, t, a.x, a.z, a.y || 0, h0 + (h1 - h0) * t / d, b, low(a))) return false;
    if (!passable(o) && !propType(o).shootThrough && slabCross(o, t, Math.min(t1, d), h0, (h1 - h0) / d) < d) return false;   // o piso do alto entre os dois
  }
  return true;
}

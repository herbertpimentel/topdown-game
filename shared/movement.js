// Movimento do jogador: a MESMA função roda no servidor (autoridade) e no cliente (predição).
// Inércia, corrida com estamina, rolamento, escalada contextual e deslizar.
import { PI, clamp } from './math.js';
import { boxDist, rayBox, inBox, toLocal, toWorld } from './math.js';
import { LIMP, DOWN } from './wounds.js';
import { propType } from './props.js';
import { stepPush, stopPush, carrySlow } from './carry.js';
import { STEP, passable, canVault, BODY, blocksAt, topAt, groundAt, collide, vstep, move } from './physics.js';

export const SPEED = 4.3, ROLL_T = .34, ROLL_SPEED = 11, ROLL_CD = .7, CROUCH = .5, PRONE = .3, ACC = 30, DEC = 26, SPRINT = 1.6, ROLL_COST = .22;
export const VAULT_T = .42, SLIDE_T = .62, SLIDE_SPEED = 9.5, SLIDE_CD = 1;

export const VAULT_MAX = 1.95;   // até aqui é um pulo rápido; acima, escalada com as mãos na beirada
export const CLIMB = { max: 3.1, cost: .3, time: h => .4 + .27 * h };
// até que altura p consegue subir agora: escalar pede fôlego, pernas boas e mãos livres
export const climbReach = p => p.carry ? 0 : p.ex || (p.sta ?? 1) < CLIMB.cost || (p.leg || 0) > LIMP.noSprint ? VAULT_MAX : CLIMB.max;

// procura algo escalável à frente (caixote, barreira, carro, borda de mezanino) e devolve o ponto de pouso
export function findVault(p, dx, dz, obs, reach = VAULT_MAX) {
  const y = p.y || 0;
  for (const dist of [.5, .75, 1]) {
    const px = p.x + dx * dist, pz = p.z + dz * dist;
    for (const o of obs) {
      if (passable(o) || !canVault(o)) continue;
      if (o.drv || !inBox(o, px, pz)) continue;
      const top = topAt(o, px, pz); const rise = top - y, climb = rise > VAULT_MAX; if (rise <= STEP || rise > reach) continue;
      if ((o.y0 || 0) > y + .5 && !(climb && propType(o).ledge)) continue;
      // escalada: só colado na borda, vindo de fora dela e sem teto em cima
      if (climb && (dist > .75 || inBox(o, p.x, p.z) || obs.some(q => q !== o && !passable(q) && (q.y0 || 0) > y + 1 && (q.y0 || 0) < top + BODY && inBox(q, p.x, p.z, .2)))) continue;
      let lx = p.x + dx * (dist + .45), lz = p.z + dz * (dist + .45);
      if (o.yaw !== undefined) { const [a, b] = toLocal(o, lx, lz); [lx, lz] = toWorld(o, Math.max(.1 - o.hw, Math.min(o.hw - .1, a)), Math.max(.1 - o.hd, Math.min(o.hd - .1, b))); }
      else lx = Math.max(o.x - o.w / 2 + .1, Math.min(o.x + o.w / 2 - .1, lx)), lz = Math.max(o.z - o.d / 2 + .1, Math.min(o.z + o.d / 2 - .1, lz));
      const ly = groundAt(lx, lz, top, obs);
      if (obs.some(q => q !== o && blocksAt(q, ly) && boxDist(q, lx, lz) < .3)) continue;
      if (climb && obs.some(q => q !== o && blocksAt(q, ly) && rayBox(p.x, p.z, dx, dz, q) < dist + .45)) continue;   // guarda-corpo na beirada
      return { x0: p.x, z0: p.z, y0: y, x1: lx, z1: lz, y1: ly, t: 0, T: climb ? CLIMB.time(rise) : VAULT_T };
    }
  }
  return null;
}

// inp: { mx, mz (direção -1..1), a (mira), f (atirando), r (rolar/escalar), c (agachar), pr (deitar e rastejar; vem junto com c), sp (correr), sl (deslizar) }
// obs: props (empurrar muda a posição deles); bodies: personagens que seguram o que é empurrado; p.carry: prop nas mãos
export function stepPlayer(p, inp, dt, obs, bodies = []) {
  p.pushed = null;
  // caído: só se arrasta (sem correr, rolar, escalar, deslizar ou agachar). Perna ferida: sem correr.
  if (p.down) inp = { ...inp, sp: false, r: false, sl: false, c: false, pr: false };
  else if ((p.leg || 0) > LIMP.noSprint) inp = { ...inp, sp: false };
  if (p.carry) inp = { ...inp, sp: false, r: false, sl: false, pr: false };   // mãos ocupadas
  if (p.lift > 0) { p.lift = p.carry ? p.lift - dt : 0; inp = { ...inp, mx: 0, mz: 0 }; }   // tirando algo pesado do chão: não sai do lugar
  if (p.busy > 0) { p.busy -= dt; inp = { ...inp, mx: 0, mz: 0, sp: false, r: false, sl: false }; }   // no meio de um gesto que prende: abate, pegar do chão
  p.rollCd = (p.rollCd || 0) - dt; p.slideCd = (p.slideCd || 0) - dt;
  p.prone = !!(inp.c && inp.pr); p.crouch = !!inp.c; if (p.sta === undefined) p.sta = 1;
  // pulo/escalada contextual: tem algo escalável à frente? escala. Senão, rola.
  if (p.vault) {
    const v = p.vault; v.t += dt; const k = Math.min(1, v.t / (v.T || VAULT_T)), S = k => k * k * (3 - 2 * k), e = S(k); stopPush(p);
    if ((v.T || 0) > VAULT_T) {   // escalada: sobe rente à parede e só no fim passa a beirada
      const f = S(clamp((k - .62) / .38, 0, 1)); p.x = v.x0 + (v.x1 - v.x0) * f; p.z = v.z0 + (v.z1 - v.z0) * f; p.y = v.y0 + (v.y1 - v.y0) * S(Math.min(1, k / .72));
    } else { p.x = v.x0 + (v.x1 - v.x0) * e; p.z = v.z0 + (v.z1 - v.z0) * e; p.y = v.y0 + (v.y1 - v.y0) * Math.min(1, k * 1.6) + Math.sin(k * PI) * .35; }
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
    const v = findVault(p, dx, dz, obs, climbReach(p));
    if (v) { if (v.T > VAULT_T) { p.sta = Math.max(0, p.sta - CLIMB.cost); p.staD = .9; } p.vault = v; stopPush(p); p.crouch = p.prone = false; return; }
    if (p.rollCd <= 0 && p.sta >= ROLL_COST * .6) { p.sta = Math.max(0, p.sta - ROLL_COST); p.staD = .7; p.rdx = dx; p.rdz = dz; p.roll = ROLL_T; p.rollCd = ROLL_CD; }
  }
  // deslizar: agachar enquanto corre
  if (inp.sl && onGround && p.slideCd <= 0 && Math.hypot(p.vx || 0, p.vz || 0) > SPEED * 1.2 && !(p.roll > 0)) {
    const v = Math.hypot(p.vx, p.vz); p.sdx = p.vx / v; p.sdz = p.vz / v; p.slide = SLIDE_T; p.slideCd = SLIDE_CD; p.sta = Math.max(0, p.sta - .1);
  }
  if (p.roll > 0 || p.slide > 0) stopPush(p);
  if (p.roll > 0) {
    p.roll -= dt; move(p, p.rdx, p.rdz, ROLL_SPEED, dt, obs); p.vx = p.rdx * SPEED * .7; p.vz = p.rdz * SPEED * .7; p.crouch = p.prone = false; return;
  }
  if (p.slide > 0) {
    p.slide -= dt; const k = Math.max(0, p.slide / SLIDE_T), sp = SPEED + (SLIDE_SPEED - SPEED) * k;
    move(p, p.sdx, p.sdz, sp, dt, obs); p.vx = p.sdx * sp; p.vz = p.sdz * sp; p.crouch = true; p.prone = false; return;
  }
  // aceleração e frenagem suaves: o personagem tem peso, mas responde rápido
  let mx = inp.mx, mz = inp.mz; const m = Math.hypot(mx, mz); if (m > 1) { mx /= m; mz /= m; }
  const sp = SPEED * (p.slow || 1) * (p.carry ? carrySlow(p.carry) : 1) * (p.down ? DOWN.speed.player : 1 - LIMP.slow * (p.leg || 0)) * (p.prone ? PRONE : p.crouch ? CROUCH : p.sprint ? SPRINT : p.ex ? .8 : 1), k = 1 - Math.exp(-(m > .05 ? ACC : DEC) * dt);
  p.vx = (p.vx || 0) + (mx * sp - (p.vx || 0)) * k; p.vz = (p.vz || 0) + (mz * sp - (p.vz || 0)) * k;
  if (Math.abs(p.vx) < .01) p.vx = 0; if (Math.abs(p.vz) < .01) p.vz = 0;
  // andar contra um objeto solto empurra. Agachado não: assim a cobertura fica no lugar
  if (m > .5 && onGround && !p.down && !p.crouch && !p.carry && !inp.f) stepPush(p, mx, mz, dt, obs, bodies); else stopPush(p);
  const ox = p.x, oz = p.z; p.x += p.vx * dt; p.z += p.vz * dt; collide(p, p.r || .42, obs);
  if (dt > 0) { const ax = (p.x - ox) / dt, az = (p.z - oz) / dt; if (Math.abs(ax) < Math.abs(p.vx) - .05) p.vx = ax; if (Math.abs(az) < Math.abs(p.vz) - .05) p.vz = az; }
  vstep(p, dt, obs);
}

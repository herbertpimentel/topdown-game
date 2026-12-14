// Movimento do jogador: a MESMA função roda no servidor (autoridade) e no cliente (predição).
// Inércia, corrida com estamina, rolamento, escalada contextual e deslizar.
//
// Por que a MESMA função nos dois lados? O servidor é a autoridade (evita trapaça), mas esperar a resposta dele
// para mover o próprio personagem deixaria o controle com o atraso da internet (50 a 200 ms). Então o cliente
// aplica a entrada na hora (predição) e guarda cada entrada numerada. Quando chega a posição oficial do servidor,
// o cliente parte dela e reaplica as entradas que o servidor ainda não processou (reconciliação, em net.js).
// Isso só funciona se as duas simulações forem idênticas: mesma função, mesmos dados, mesmo dt.
import { PI } from './math.js';
import { boxDist } from './math.js';
import { LIMP, DOWN } from './wounds.js';
import { STEP, passable, canVault, blocksAt, topAt, groundAt, collide, vstep, move } from './physics.js';

// velocidades em m/s, tempos em s. ACC/DEC: "rigidez" da aceleração e da frenagem (ver o lerp exponencial abaixo)
export const SPEED = 4.3, ROLL_T = .34, ROLL_SPEED = 11, ROLL_CD = .7, CROUCH = .5, ACC = 30, DEC = 26, SPRINT = 1.6, ROLL_COST = .22;
export const VAULT_T = .42, SLIDE_T = .62, SLIDE_SPEED = 9.5, SLIDE_CD = 1;

// procura algo escalável à frente (caixote, barreira, carro, borda de mezanino) e devolve o ponto de pouso
export function findVault(p, dx, dz, obs) {
  const y = p.y || 0;
  for (const dist of [.5, .75, 1]) {
    const px = p.x + dx * dist, pz = p.z + dz * dist;
    for (const o of obs) {
      if (passable(o) || !canVault(o)) continue;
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

// inp: { mx, mz (direção -1..1), a (mira), f (atirando), r (rolar/escalar), c (agachar), sp (correr), sl (deslizar) }
export function stepPlayer(p, inp, dt, obs) {
  // caído: só se arrasta (sem correr, rolar, escalar, deslizar ou agachar). Perna ferida: sem correr.
  if (p.down) inp = { ...inp, sp: false, r: false, sl: false, c: false };
  else if ((p.leg || 0) > LIMP.noSprint) inp = { ...inp, sp: false };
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
  // Aceleração e frenagem suaves: o personagem tem peso, mas responde rápido.
  // v += (alvo − v) × k, com k = 1 − e^(−taxa·dt): é um "lerp exponencial". A cada quadro a velocidade percorre uma
  // fração fixa do caminho até o alvo, e usar e^(−taxa·dt) em vez de uma fração constante faz o resultado ser o mesmo
  // com 30 ou 144 quadros por segundo (duas etapas de dt/2 dão exatamente uma etapa de dt).
  let mx = inp.mx, mz = inp.mz; const m = Math.hypot(mx, mz); if (m > 1) { mx /= m; mz /= m; }
  const sp = SPEED * (p.slow || 1) * (p.down ? DOWN.speed.player : 1 - LIMP.slow * (p.leg || 0)) * (p.crouch ? CROUCH : p.sprint ? SPRINT : p.ex ? .8 : 1), k = 1 - Math.exp(-(m > .05 ? ACC : DEC) * dt);
  p.vx = (p.vx || 0) + (mx * sp - (p.vx || 0)) * k; p.vz = (p.vz || 0) + (mz * sp - (p.vz || 0)) * k;
  if (Math.abs(p.vx) < .01) p.vx = 0; if (Math.abs(p.vz) < .01) p.vz = 0;
  const ox = p.x, oz = p.z; p.x += p.vx * dt; p.z += p.vz * dt; collide(p, p.r || .42, obs);
  // se a parede segurou o personagem, a velocidade guardada vira a que de fato aconteceu (senão ele "acumula" empurrão)
  if (dt > 0) { const ax = (p.x - ox) / dt, az = (p.z - oz) / dt; if (Math.abs(ax) < Math.abs(p.vx) - .05) p.vx = ax; if (Math.abs(az) < Math.abs(p.vz) - .05) p.vz = az; }
  vstep(p, dt, obs);
}

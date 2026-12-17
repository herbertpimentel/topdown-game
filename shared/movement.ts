// Movimento do jogador: a MESMA função roda no servidor (autoridade) e no cliente (predição).
// Inércia, corrida com estamina, salto, escalada contextual, deslizar, cabo, escada, viga e nado (o que é de cada travessia está em traverse.js).
import { clamp } from './math.js';
import { can, val } from './abilities.js';
import { LIMP, DOWN } from './wounds.js';
import { stepPush, stopPush, carrySlow } from './carry.js';
import { groundAt, collide, vstep, bank, move, headUnder, STEP, WATER } from './physics.js';
import { VAULT_T, VAULT_MAX, CLIMB, ZIP, BEAM, climbReach, findVault, findBank, vaultPos, findCable, stepZip, findLadder, mountLadder, stepLadder, faceLock, beamAt } from './traverse.js';

export const SPEED = 4.3, CROUCH = .5, PRONE = .3, ACC = 30, DEC = 26, SPRINT = 1.6, TIRE = 4.5;   // TIRE: segundos correndo com o fôlego cheio
export const SLIDE_T = .62, SLIDE_SPEED = 9.5, SLIDE_CD = 1;
// salto: impulso para cima e velocidade no ar (parado com direção, andando, correndo), quanto dá para corrigir no ar, pausa ao pousar e fôlego.
// Correndo, cobre uns 4 m de vão; passando perto de uma beirada, as mãos a agarram sozinhas
export const JUMP = { up: 5.7, still: 2.6, walk: 4.4, run: 7, air: 2.2, cd: .22, cost: .14 };
export const SWIM = { speed: 1.9, sprint: 3.3, acc: 3.5, tire: 9 };   // tire: segundos de nado rápido com o fôlego cheio
export const DROWN = { air: 12, dmg: 20, back: 3 };   // sem saber nadar: segundos sem ar, vida por segundo depois disso e tempo para recuperar o ar
// pouso: queda a partir da qual o corpo amortece e para um instante, e quanto
const LAND = { from: 1.5, stun: .22, hard: 2.8, hardStun: .6 };

// O que o corpo sabe fazer e com que valores vem de p.kit (abilities.js); as constantes daqui são o padrão.
// inp: { mx, mz (direção -1..1), a (mira), f (atirando), r (saltar, subir, agarrar ou soltar o cabo e a escada), c (agachar), pr (deitar e rastejar; vem junto com c), sp (correr), sl (deslizar) }
// obs: props (empurrar muda a posição deles); bodies: personagens que seguram o que é empurrado; p.carry: prop nas mãos
export function stepPlayer(p, inp, dt, obs, bodies = []) {
  p.pushed = null; p.fell = p.splash = 0;
  // caído: só se arrasta (sem correr, saltar, escalar, deslizar ou agachar). Perna ferida: sem correr.
  if (p.down) inp = { ...inp, sp: false, r: false, sl: false, c: false, pr: false };
  else if ((p.leg || 0) > LIMP.noSprint) inp = { ...inp, sp: false };
  if (p.carry) inp = { ...inp, sp: false, r: false, sl: false, pr: false };   // mãos ocupadas
  if (p.lift > 0) { p.lift = p.carry ? p.lift - dt : 0; inp = { ...inp, mx: 0, mz: 0 }; }   // tirando algo pesado do chão: não sai do lugar
  if (p.busy > 0) { p.busy -= dt; inp = { ...inp, mx: 0, mz: 0, sp: false, r: false, sl: false }; }   // no meio de um gesto que prende: abate, pegar do chão, pouso pesado
  // habilidades desligadas na classe: a tecla não faz nada
  if (p.kit) inp = { ...inp, c: inp.c && (can(p, 'agachar') || inp.pr && can(p, 'deitar')), pr: inp.pr && can(p, 'deitar'), sp: inp.sp && can(p, 'correr'), sl: inp.sl && can(p, 'deslizar') };
  const SP = val(p, 'andar', 'velocidade', SPEED), RUN = val(p, 'correr', 'fator', SPRINT), quick = SP * Math.min(1.2, (1 + RUN) / 2);   // quick: daí para cima, vinha correndo
  p.jumpCd = Math.max(0, (p.jumpCd || 0) - dt); p.slideCd = (p.slideCd || 0) - dt; p.bal = false;
  p.prone = !!(inp.c && inp.pr); p.crouch = !!inp.c; if (p.sta === undefined) p.sta = 1;
  if (p.vault || p.zip || p.lad) p.sunk = false;
  if (p.vault) {
    const v = p.vault; v.t += dt; const k = Math.min(1, v.t / (v.T || VAULT_T)); stopPush(p); [p.x, p.y, p.z] = vaultPos(v, k); p.crouch = p.prone = p.sprint = p.swim = p.wade = false; p.vy = 0;
    if (k >= 1) { p.y = p.gy = v.y1; p.vault = null; p.vx *= .3; p.vz *= .3; if (v.lad) p.lad = { id: v.lad, v: 0, in: 1 }; }
    return;
  }
  const m0 = Math.hypot(inp.mx, inp.mz), mv = m0 > .3, dx = m0 > .1 ? inp.mx / m0 : Math.sin(inp.a), dz = m0 > .1 ? inp.mz / m0 : Math.cos(inp.a);
  if (p.zip) {
    stopPush(p); p.crouch = p.prone = p.sprint = false; const on = p.down ? false : stepZip(p, inp.mx, inp.mz, dt, obs); p.gy = p.y;
    if (on === false || inp.r) { const hop = inp.r && Math.abs(p.zip.v) < 2; p.zip = null; p.jump = .01; p.vy = hop ? 2.2 : 0; if (hop) { p.vx = dx * JUMP.still; p.vz = dz * JUMP.still; } }   // solta com o embalo que tinha
    return;
  }
  const start = v => { if (v.y1 - v.y0 > VAULT_MAX || v.air) { p.sta = Math.max(0, p.sta - (v.air ? CLIMB.grab : val(p, 'escalar', 'custo', CLIMB.cost))); p.staD = .9; } p.vault = v; p.sunk = false; p.jump = p.slide = 0; stopPush(p); p.crouch = p.prone = p.sprint = p.swim = false; p.vx = p.vz = 0; };
  const hold = () => { const q = inp.r && findCable(p, obs); if (!q) return false; const E = q.E, v = (p.vx || 0) * E.dx + (p.vz || 0) * E.dz; p.zip = { id: q.o.id, s: q.s, v, f: E.ay - E.by > .04 * E.L || v >= 0 ? 1 : -1, far: 0, in: 0 }; p.jump = p.slide = 0; p.crouch = p.prone = p.sprint = p.swim = false; stopPush(p); return true; };
  if (p.lad) {
    stopPush(p); p.crouch = p.prone = p.swim = p.wade = false; p.jump = p.slide = 0; const fast = !!inp.sp && p.sta > 0, on = p.down ? false : stepLadder(p, inp.mx, inp.mz, fast, dt, obs);
    p.sprint = fast && !p.ex && p.lad.v > .5; tire(p, dt, val(p, 'correr', 'folego', TIRE)); p.gy = p.y;
    if (typeof on === 'object') { p.lad = null; return start(on); }
    if (!on || inp.r) { const f = faceLock(p, obs); p.lad = null; if (inp.r && f != null) { p.jump = .01; p.vy = 2.2; p.vx = -Math.sin(f) * JUMP.still; p.vz = -Math.cos(f) * JUMP.still; } }   // Espaço pula para trás
    return;
  }
  const rungs = inp.r && findLadder(p, obs); if (rungs) { p.jump = 0; if (rungs.top) return start(mountLadder(p, rungs)); p.lad = { id: rungs.o.id, v: 0, in: 0 }; p.sunk = false; p.slide = 0; p.crouch = p.prone = p.sprint = p.swim = p.wade = false; p.vx = p.vz = p.vy = 0; stopPush(p); return; }
  if (p.swim) return swim(p, inp, dt, obs, mv, dx, dz, start);
  if (p.sunk) return sink(p, inp, dt, obs, dx, dz, start);
  if (p.kit && !p.down && !can(p, 'andar')) inp = { ...inp, mx: 0, mz: 0, sp: false };
  const beam = beamAt(p, obs), slip = !!beam && !can(p, 'viga'), onGround = !!p.down || !(p.jump > 0 && p.vy > 0) && (p.vy || 0) > (p.jump > 0 ? -99 : -3) && (p.y || 0) <= groundAt(p.x, p.z, p.y || 0, obs) + (p.jump > 0 ? .05 : .35);   // .35: degrau e escada abaixo não contam como queda
  p.bal = !!beam && !slip && onGround;
  if (p.bal || p.wade) inp = { ...inp, sp: false, sl: false };
  // estamina: correr gasta, saltar custa um pedaço; volta depois de um respiro. Zerar deixa o personagem ofegante.
  p.sprint = !!inp.sp && mv && !inp.f && !p.crouch && !(p.slide > 0) && !p.ex && p.sta > 0 && onGround;
  tire(p, dt, val(p, 'correr', 'folego', TIRE));
  if (p.jump > 0 && onGround) { p.jump = 0; p.jumpCd = JUMP.cd; }
  if (hold()) return;
  if (inp.r && onGround && !(p.slide > 0) && !p.prone) {
    const v = p.wade && findBank(p, dx, dz, obs) || findVault(p, dx, dz, obs, climbReach(p)); if (v) return start(v);
    if (p.jumpCd <= 0 && !p.wade && can(p, 'saltar')) {   // salto: o corpo sai na direção do comando, com a velocidade que já tinha
      const v0 = Math.hypot(p.vx || 0, p.vz || 0), lame = 1 - LIMP.slow * (p.leg || 0), sp = (m0 > .1 ? v0 > quick ? val(p, 'saltar', 'corrida', JUMP.run) : v0 > 2 ? JUMP.walk : JUMP.still : 0) * lame, cost = val(p, 'saltar', 'custo', JUMP.cost), weak = p.sta < cost || p.ex ? .8 : 1;
      p.sta = Math.max(0, p.sta - cost); p.staD = .7; p.jump = .01; p.vx = dx * sp * weak; p.vz = dz * sp * weak; p.vy = val(p, 'saltar', 'impulso', JUMP.up) * weak * Math.sqrt(lame); p.y = (p.y || 0) + .03; stopPush(p);
    }
  }
  if (!onGround || p.jump > 0) return fly(p, inp, dt, obs, mv, dx, dz, start);
  // deslizar: agachar enquanto corre
  const slideT = val(p, 'deslizar', 'duracao', SLIDE_T);
  if (inp.sl && p.slideCd <= 0 && Math.hypot(p.vx || 0, p.vz || 0) > quick) {
    const v = Math.hypot(p.vx, p.vz); p.sdx = p.vx / v; p.sdz = p.vz / v; p.slide = slideT; p.slideCd = val(p, 'deslizar', 'espera', SLIDE_CD); p.sta = Math.max(0, p.sta - .1);
  }
  if (p.slide > 0) {
    stopPush(p); p.slide -= dt; const k = Math.max(0, p.slide / slideT), sp = SP + (val(p, 'deslizar', 'velocidade', SLIDE_SPEED) - SP) * k;
    move(p, p.sdx, p.sdz, sp, dt, obs); p.vx = p.sdx * sp; p.vz = p.sdz * sp; p.crouch = true; p.prone = false; return land(p);
  }
  // aceleração e frenagem suaves: o personagem tem peso, mas responde rápido
  let mx = inp.mx, mz = inp.mz; const m = m0; if (m > 1) { mx /= m; mz /= m; }
  const sp = SP * (p.slow || 1) * (p.carry ? carrySlow(p.carry) : 1) * (p.wade ? WATER.drag : 1) * (p.down ? DOWN.speed.player : 1 - LIMP.slow * (p.leg || 0)) * (p.prone ? val(p, 'deitar', 'fator', PRONE) : p.crouch ? val(p, 'agachar', 'fator', CROUCH) : p.sprint ? RUN : p.ex ? .8 : 1), k = 1 - Math.exp(-(m > .05 ? ACC : DEC) * dt);
  let tx = mx * sp, tz = mz * sp;
  if (p.bal) {   // na viga: pé ante pé, e o corpo procura o meio. Só cai de lado quem insiste em andar para o lado
    const a = mx * beam.ax + mz * beam.az, l = mx * beam.az - mz * beam.ax, side = Math.abs(l) > .87 * Math.max(m, .1) && m > .3 ? l * sp * .3 : -clamp(beam.off, -.3, .3) * 5, v = a * sp * val(p, 'viga', 'fator', BEAM.speed); tx = beam.ax * v + beam.az * side; tz = beam.az * v - beam.ax * side;
  } else if (slip) { const out = (beam.off < 0 ? -1 : 1) * 1.6; tx = tx * .5 + beam.az * out; tz = tz * .5 - beam.ax * out; }   // não sabe se equilibrar: escorrega para o lado
  p.vx = (p.vx || 0) + (tx - (p.vx || 0)) * k; p.vz = (p.vz || 0) + (tz - (p.vz || 0)) * k;
  if (Math.abs(p.vx) < .01) p.vx = 0; if (Math.abs(p.vz) < .01) p.vz = 0;
  // andar contra um objeto solto empurra. Agachado não: assim a cobertura fica no lugar
  if (m > .5 && !p.down && !p.crouch && !p.carry && !inp.f && !p.bal) stepPush(p, mx, mz, dt, obs, bodies); else stopPush(p);
  advance(p, dt, obs); vstep(p, dt, obs); land(p);
}
// gasta fôlego correndo (ou nadando depressa) e recupera depois
function tire(p, dt, secs) {
  if (p.sprint) { p.sta = Math.max(0, p.sta - dt / secs); p.staD = .9; if (p.sta === 0) p.ex = 1; }
  else { p.staD = (p.staD || 0) - dt; if (p.staD <= 0) p.sta = Math.min(1, p.sta + dt / (p.ex ? 4 : 2.8)); if (p.ex && p.sta > .35) p.ex = 0; }
}
// anda com a velocidade atual; o que bloqueia o caminho também tira a velocidade
function advance(p, dt, obs) {
  const ox = p.x, oz = p.z; p.x += p.vx * dt; p.z += p.vz * dt; collide(p, p.r || .42, obs); bank(p, p.r || .42, obs);
  if (dt > 0) { const ax = (p.x - ox) / dt, az = (p.z - oz) / dt; if (Math.abs(ax) < Math.abs(p.vx) - .05) p.vx = ax; if (Math.abs(az) < Math.abs(p.vz) - .05) p.vz = az; }
}
// no ar (salto ou queda): mantém o embalo, corrige pouco e agarra a beirada que passar ao alcance das mãos
function fly(p, inp, dt, obs, mv, dx, dz, start) {
  stopPush(p); p.slide = 0; p.sprint = p.prone = false; if (p.jump > 0) { p.jump += dt; p.crouch = false; }
  if (mv && !p.down) { const k = 1 - Math.exp(-JUMP.air * dt), sp = Math.max(JUMP.still, Math.hypot(p.vx || 0, p.vz || 0)); p.vx = (p.vx || 0) + (dx * sp - (p.vx || 0)) * k; p.vz = (p.vz || 0) + (dz * sp - (p.vz || 0)) * k; }
  if (mv && !p.down && !p.carry && p.vy < 3 && p.vy > -11 && p.sta > .05 && !p.ex && can(p, 'escalar')) { const v = findVault(p, dx, dz, obs, 2.05, 1); if (v) return start(v); }
  advance(p, dt, obs); vstep(p, dt, obs); land(p); if (p.swim || p.sunk) p.jump = 0;
}
// pouso pesado: dobra os joelhos e para um instante. O dano é do servidor (DamageSystem.fall)
function land(p) { if (p.fell > LAND.from) { p.busy = Math.max(p.busy || 0, p.fell > LAND.hard ? LAND.hardStun : LAND.stun); p.vx *= .25; p.vz *= .25; } }
function swim(p, inp, dt, obs, mv, dx, dz, start) {
  stopPush(p); p.crouch = p.prone = false; p.jump = p.slide = 0;
  const able = can(p, 'nadar'); p.sprint = able && !!inp.sp && mv && !p.ex && p.sta > 0; tire(p, dt, val(p, 'nadar', 'folego', SWIM.tire));
  if (inp.r) { const v = findBank(p, dx, dz, obs) || can(p, 'escalar') && findVault(p, dx, dz, obs, VAULT_MAX); if (v) return start(v); }
  const m = Math.min(1, Math.hypot(inp.mx, inp.mz)), sp = m > .05 ? (!able ? WATER.drift : p.sprint ? val(p, 'nadar', 'rapido', SWIM.sprint) : val(p, 'nadar', 'velocidade', SWIM.speed) * (p.ex ? .75 : 1)) * (1 - .3 * (p.leg || 0)) * m : 0, k = 1 - Math.exp(-SWIM.acc * dt);
  p.vx = (p.vx || 0) + (dx * sp - (p.vx || 0)) * k; p.vz = (p.vz || 0) + (dz * sp - (p.vz || 0)) * k;
  advance(p, dt, obs); vstep(p, dt, obs);
}
// no fundo, sem saber nadar: anda devagar e só sobe o que cabe num passo. Sai onde a cabeça fica de fora, ou por uma escada
function sink(p, inp, dt, obs, dx, dz, start) {
  stopPush(p); p.crouch = p.prone = p.sprint = false; p.jump = p.slide = 0; tire(p, dt, SWIM.tire);
  if (inp.r && !headUnder(p)) { const v = findBank(p, dx, dz, obs); if (v) return start(v); }
  const sp = Math.min(1, Math.hypot(inp.mx, inp.mz)) * WATER.drift * (1 - .3 * (p.leg || 0)), k = 1 - Math.exp(-SWIM.acc * dt), ox = p.x, oz = p.z; p.vx = (p.vx || 0) + (dx * sp - (p.vx || 0)) * k; p.vz = (p.vz || 0) + (dz * sp - (p.vz || 0)) * k;
  advance(p, dt, obs); const wall = (x, z) => groundAt(x, z, p.y, obs) > p.y + STEP; if (wall(p.x, p.z)) { if (!wall(p.x, oz)) { p.z = oz; p.vz = 0; } else if (!wall(ox, p.z)) { p.x = ox; p.vx = 0; } else { p.x = ox; p.z = oz; p.vx = p.vz = 0; } }
  vstep(p, dt, obs);
}
// avisos na tela: o que a tecla de salto faria agora, sem fazer
export function jumpAction(p, dx, dz, obs) {
  if (p.vault || p.down || p.carry) return null; if (p.zip) return { t: 'Soltar o cabo', x: p.x, y: (p.y || 0) + ZIP.hang + .5, z: p.z }; if (p.lad) return { t: 'Soltar a escada', x: p.x, y: (p.y || 0) + 2.2, z: p.z };
  const r = findLadder(p, obs); if (r) return { t: r.top ? 'Descer a escada' : 'Subir a escada', x: r.o.x, y: r.top ? r.o.h + .9 : (p.y || 0) + 2, z: r.o.z };
  const q = findCable(p, obs); if (q) return { t: 'Agarrar o cabo', x: q.x, y: q.y + .25, z: q.z };
  const b = (p.swim || p.wade || p.sunk && !headUnder(p)) && findBank(p, dx, dz, obs); if (b) return { t: 'Sair da água', x: b.x1, y: b.y1 + .6, z: b.z1 };
  const v = p.jump > 0 ? null : findVault(p, dx, dz, obs, climbReach(p)); return v && { t: 'Escalar', x: v.x1, y: v.y1 + .6, z: v.z1 };
}

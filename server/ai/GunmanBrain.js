// Atirador: parado até perceber (Perception). Em combate, máquina de estados:
//   seek  -> escolhe abrigo (ou flanco, um em cada três)
//   move  -> corre até o abrigo atirando
//   flank -> contorna o alvo
//   hold  -> no abrigo, alterna esconder (hide) e espiar atirando (peek)
//   push  -> sem abrigo: avança trocando tiro e andando de lado
// Foge de granada, lança granada em quem se esconde e recarrega avisando o grupo.
import { rand, angDiff, turn } from '../../shared/math.js';
import { GR } from '../../shared/config.js';
import { WD } from '../../shared/weapons.js';
import { shotClear, isLow, covered } from '../../shared/physics.js';
import { HostileBrain } from './Brain.js';
import { perceive } from './Perception.js';
import { findCover, flankPoint, coverValid } from './Tactics.js';

export class GunmanBrain extends HostileBrain {
  think(e, dt) {
    const ai = e.ai, G = this.game, W = this.W;
    if (ai.idle) return perceive(G, e, dt);
    this.pickTarget(e, dt);
    if (e.down) return this.downed(e, dt);
    const tg = ai.tg; if (!tg) { e.crouch = false; return [0, 0]; }
    if (ai.vis) { ai.kx = tg.x; ai.kz = tg.z; ai.lost = 0; } else ai.lost = (ai.lost || 0) + dt;
    // posição conhecida do alvo (a última vista)
    const kx = ai.kx ?? tg.x, kz = ai.kz ?? tg.z, bd = Math.hypot(kx - e.x, kz - e.z), dx = (kx - e.x) / (bd || 1), dz = (kz - e.z) / (bd || 1), ta = Math.atan2(dx, dz);
    const ctx = { tg, kx, kz, bd, dx, dz, ta };
    // fugir de granada sempre tem prioridade
    for (const g of W.grenades) { const d = Math.hypot(g.x - e.x, g.z - e.z); if (g.src.team !== 'e' && d < GR + .8) { e.crouch = false; const mx = (e.x - g.x) / (d || 1), mz = (e.z - g.z) / (d || 1); e.ang = turn(e.ang, Math.atan2(mx, mz), dt * 8); ai.st = 'seek'; return [mx, mz, 4.2]; } }
    ai.stT = (ai.stT || 0) + dt;
    if (ai.st === 'seek') this.seek(e, ctx);
    if (ai.st === 'move') { const r = this.moveToCover(e, dt, ctx); if (r) return r; }
    if (ai.st === 'flank') { const r = this.flank(e, dt, ctx); if (r) return r; }
    if (ai.st === 'hold') return this.hold(e, dt, ctx);
    return this.push(e, dt, ctx);
  }
  // alvo: o jogador mais próximo visível; senão, o mais próximo conhecido
  pickTarget(e, dt) {
    const ai = e.ai; ai.losT = (ai.losT || 0) - dt;
    if (ai.losT > 0 && ai.tg && !ai.tg.dead) return;
    ai.losT = .2; let tg = null, bd = 1e9, vis = false;
    for (const c of this.W.chars) {
      if (c.team !== 'p' || c.dead) continue; const d = Math.hypot(c.x - e.x, c.z - e.z), v = d < 22 && shotClear(e, c, this.W.obs);
      const sc = d - (v ? 8 : 0); if (sc < bd) { bd = sc; tg = c; vis = v; }
    }
    ai.tg = tg; ai.vis = vis;
  }
  shoot(e, dt, { ta }, extra = 0) {
    const ai = e.ai; if (!ai.vis || e.rl > 0) return; e.ang = turn(e.ang, ta, dt * 6);
    if (ai.cd === undefined) ai.cd = rand(.4, 1); ai.cd -= dt;
    if (ai.cd > 0 || Math.abs(angDiff(e.ang, ta)) >= .25) return;
    this.game.combat.fire(e, WD.enemy, 'enemy', extra); if (ai.burst === undefined) ai.burst = 2 + (Math.random() * 4 | 0); ai.burst--;
    if (--e.mag <= 0) { e.rl = 2.2; ai.burst = undefined; ai.cd = rand(.6, 1); if (Math.random() < .6) this.game.bark(e, 'Recarregando!', 4); if (ai.st === 'hold') ai.ph = 'hide', ai.phT = 2.3; return; }
    if (ai.burst <= 0) { ai.burst = undefined; ai.cd = rand(.8, 1.6); } else ai.cd = .14;
  }
  grenade(e, dt, { tg, kx, kz, bd, ta }) {
    const ai = e.ai; ai.gcd = (ai.gcd ?? rand(5, 10)) - dt;
    if (ai.gcd <= 0 && bd > 5 && bd < 13 && (ai.lost > 1.5 || covered(tg))) { ai.gcd = rand(10, 18); e.ang = ta; this.game.explosions.throwGrenade(e, kx + rand(-1.2, 1.2), kz + rand(-1.2, 1.2)); this.game.bark(e, 'Granada!', 2); }
  }
  // caído de costas: continua atirando no alvo e se arrasta para longe dele
  downed(e, dt) {
    const ai = e.ai, tg = ai.tg; e.crouch = false; if (!tg) return [0, 0];
    const d = Math.hypot(tg.x - e.x, tg.z - e.z) || 1, dx = (tg.x - e.x) / d, dz = (tg.z - e.z) / d;
    if (ai.vis) this.shoot(e, dt, { ta: Math.atan2(dx, dz) }, .12); else e.ang = turn(e.ang, Math.atan2(dx, dz), dt * 3);
    return d < 9 ? [-dx, -dz] : [0, 0];
  }
  walk(e, x, z, sp, dt) { return this.goTo(e, x, z, sp, dt, { face: !e.ai.vis }); }

  seek(e, { kx, kz }) {
    const ai = e.ai; e.crouch = false; ai.stT = 0;
    const fp = ai.role === 'flank' && !ai.flanked ? flankPoint(this.W, e, kx, kz) : null;
    if (fp) { ai.fp = fp; ai.st = 'flank'; ai.flanked = true; this.game.bark(e, 'Vou pelo flanco!', 3); return; }
    const cv = findCover(this.W, e, kx, kz);
    if (cv) { ai.cov = cv; ai.st = 'move'; if (Math.random() < .35) this.game.bark(e, 'Cobertura!', 5); } else ai.st = 'push';
  }
  moveToCover(e, dt, ctx) {
    const ai = e.ai, cv = ai.cov; e.crouch = false;
    if (Math.hypot(cv.x - e.x, cv.z - e.z) < .35 || ai.stT > 5) { ai.st = ai.stT > 5 ? 'push' : 'hold'; ai.stT = 0; ai.ph = 'hide'; ai.phT = rand(.5, 1.2); ai.peekN = 0; return null; }
    this.shoot(e, dt, ctx, .1); return this.walk(e, cv.x, cv.z, 3.7, dt);
  }
  flank(e, dt, ctx) {
    const ai = e.ai, f = ai.fp; e.crouch = false;
    if (Math.hypot(f.x - e.x, f.z - e.z) < .6 || ai.stT > 7 || (ai.vis && ctx.bd < 8 && ai.stT > 1.5)) { ai.st = 'push'; ai.stT = 0; ai.range = rand(4, 6); return null; }
    this.shoot(e, dt, ctx, .12); return this.walk(e, f.x, f.z, 3.5, dt);
  }
  hold(e, dt, ctx) {
    const ai = e.ai, cv = ai.cov, { kx, kz, dx, dz, ta } = ctx; ai.vT = (ai.vT || 0) - dt;
    if (ai.vT <= 0) { ai.vT = .8; if (!coverValid(cv.o, cv.x, cv.z, kx, kz) || !this.W.obs.includes(cv.o)) { ai.st = 'seek'; return [0, 0]; } }
    if (ai.lost > 5) { ai.st = 'push'; ai.stT = 0; this.game.bark(e, 'Perdi ele!', 6); return [0, 0]; }
    ai.phT -= dt;
    if (ai.ph === 'hide') {
      e.crouch = true; e.ang = turn(e.ang, ta, dt * 4); this.grenade(e, dt, ctx);
      const back = Math.hypot(cv.x - e.x, cv.z - e.z) > .3 ? this.walk(e, cv.x, cv.z, 2.4, dt) : [0, 0];
      if (ai.phT <= 0 && !(ai.sup > 0) && !(e.rl > 0)) { ai.ph = 'peek'; ai.phT = rand(1, 2); ai.peekN++; }
      return back;
    }
    // espiar: em cobertura baixa levanta; em cobertura alta dá um passo para o lado
    e.crouch = false; this.shoot(e, dt, ctx);
    if (ai.phT <= 0 || (ai.sup > .9 && Math.random() < .03)) { ai.ph = 'hide'; ai.phT = rand(1, 2.2); if (ai.peekN > 3 && Math.random() < .4) ai.st = 'seek'; return [0, 0]; }
    if (!isLow(cv.o) && !ai.vis) {
      const s = cv.side || (cv.side = Math.random() < .5 ? -1 : 1), px = cv.x - dz * s * 1.2, pz = cv.z + dx * s * 1.2;
      if (Math.hypot(px - e.x, pz - e.z) > .2) return this.walk(e, px, pz, 2.6, dt);
    }
    return [0, 0];
  }
  push(e, dt, ctx) {
    const ai = e.ai, { kx, kz, bd, dx, dz } = ctx; e.crouch = false;
    if (ai.stT > 1.5 && (ai.sup > 0 || Math.random() < dt * .6)) { ai.st = 'seek'; return [0, 0]; }
    if (!ai.vis) return this.walk(e, kx, kz, 3, dt);
    const want = ai.range || (ai.range = rand(6, 10)); let mx = 0, mz = 0;
    if (bd > want) { mx = dx; mz = dz; } else if (bd < want - 2) { mx = -dx * .6; mz = -dz * .6; }
    if (ai.str === undefined) ai.str = Math.random() < .5 ? -1 : 1; ai.strT = (ai.strT || 0) - dt; if (ai.strT <= 0) { ai.str *= -1; ai.strT = rand(1, 2.5); }
    mx += -dz * ai.str * .6; mz += dx * ai.str * .6; this.shoot(e, dt, ctx, .05); this.grenade(e, dt, ctx);
    return [mx, mz, 2.6];
  }
}

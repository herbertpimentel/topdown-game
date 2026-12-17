// Veículos: entrar, dirigir, sair, bater e atropelar. A física do carro é a de shared/vehicle.js (a mesma da predição no
// cliente); aqui ficam as consequências. Estado: Character.car é o carro que ele dirige, e prop.drv o id de quem dirige.
import { boxDist, round2 as r2 } from '../../shared/math.js';
import { collide } from '../../shared/physics.js';
import { massOf, canPush, boxHit } from '../../shared/carry.js';
import { defOf, isOpen, partIndex } from '../../shared/interactables.js';
import { FRIENDLY_FIRE } from '../../shared/config.js';
import { DRIVE, specOf, placeCar, carYaw, stepCar, rammed, ramKeep, crashK, shove, jammed, exitSpot } from '../../shared/vehicle.js';

const IDLE = { th: 0, st: 0, hb: false };

export class VehicleSystem {
  constructor(game) { this.game = game; }
  get W() { return this.game.world; }

  enter(p, o, part) {
    const W = this.W, G = this.game, c = p.char; if (o.drv || o.dead || c.car || c.down) return false;
    if (o.lock && !G.mode.unlock(p, o)) return false;
    placeCar(o, o.x, o.z, carYaw(o)); if (!W.cars.includes(o)) W.cars.push(o);
    o.drv = c.id; c.car = o; c.jump = c.slide = 0; c.vault = c.zip = c.lad = null; c.swim = c.bal = false; c.crouch = c.prone = c.sprint = false; p.firing = false; c.act = 0; this.pin(c);
    defOf(o).parts.forEach((q, i) => { if (isOpen(o, i)) G.interaction.setPart(o, i, false, { story: true }); });   // capô e portas não ficam balançando
    this.swing(o, part.id); G.mode.partUsed(p, o, part, true); return true;
  }
  // o jogador pede para sair: precisa de espaço ao lado
  exit(p) { const o = p.char.car, spot = exitSpot(o, this.W.obs); if (!spot) { p.toast('Sem espaço para sair'); return false; } this.release(o, spot); this.swing(o, 'porta_fe'); return true; }
  // solta o motorista (saiu, caiu, morreu, desconectou ou o carro explodiu)
  release(o, spot = exitSpot(o, this.W.obs)) {
    const c = this.W.chars.find(q => q.id === o.drv); o.drv = 0; if (!c || c.car !== o) return; c.car = null;
    if (spot) { c.x = spot.x; c.z = spot.z; } c.y = c.gy = 0; c.vx = c.vz = c.vy = 0;
  }
  // porta que abre e bate sozinha
  swing(o, id) { const i = partIndex(o, id), set = open => this.game.interaction.setPart(o, i, open, { story: true }); if (i >= 0) { set(true); this.W.later(.45, () => set(false)); } }
  // o motorista fica no banco: na frente da caixa, em furgão e caminhão
  pin(c) { const o = c.car, k = specOf(o).seat; c.x = o.x + Math.sin(o.yaw) * k; c.z = o.z + Math.cos(o.yaw) * k; c.y = 0; c.ang = o.yaw; c.vx = o.vx; c.vz = o.vz; c.vy = 0; }

  // uma entrada do motorista
  drive(c, inp, dt) { const o = c.car; stepCar(o, inp, dt, this.W.obs, (...h) => this.hit(o, c, ...h), this.push); if (c.car) this.pin(c); }

  // outro carro levou a pancada: sai do lugar e roda até parar
  push = (q, dvx, dvz, dw) => {
    if (Math.hypot(dvx, dvz) < .15) return; if (q.yaw === undefined) placeCar(q, q.x, q.z, carYaw(q)); if (!this.W.cars.includes(q)) this.W.cars.push(q);
    q.vx += dvx; q.vz += dvz; q.w2 = Math.max(-5, Math.min(5, q.w2 + dw));
  };
  // bateu num prop com velocidade v contra ele. Devolve o que sobra da velocidade (0 = o prop segurou o carro)
  hit(o, c, q, v, x, z) {
    const W = this.W, D = this.game.damage, L = Math.hypot(o.vx, o.vz) || 1, dx = o.vx / L, dz = o.vz / L, soft = crashK(o), s = shove(o, q, v, x, z, W.obs);
    if (s) {   // objeto solto: sai voando com o que estiver em cima
      this.game.carry.topple(q); q.by = c; this.game.carry.fling(q, { x: q.x, z: q.z, y: q.y0 || 0 }, s.vx, s.vy, s.vz);
      if (v > 2) { const k = Math.min(1, .2 + massOf(q) / 350); this.crash(o, v * k, x, z); D.damageProp(o, massOf(q) * v * .004 * soft, dx, dz, 'ram'); D.damageProp(q, (v - 7) * 5, dx, dz, 'blast'); }
      return s.keep;
    }
    if (rammed(q, v, o)) { if (v > 0) this.crash(o, v * .6, x, z); D.destroyProp(q, dx, dz, v); D.damageProp(o, 6 * soft, dx, dz, 'ram'); return ramKeep(o); }
    if (v < DRIVE.crash || W.t < (o.crashT || 0)) return 0; o.crashT = W.t + .3;
    this.crash(o, v, x, z); D.damageProp(q, v * 9, dx, dz, 'blast'); D.damageProp(o, (v - 4) * 6 * soft, -dx, -dz, 'ram');
    if (c && c.car === o && v > 10) D.hurt(c, (v - 9) * 4 * soft, -dx, -dz, null, c.x, c.z, 0, 2);
    return 0;
  }
  crash(o, v, x, z) { this.W.emit('cr', r2(x), r2(z), r2(v), o.id); this.game.awareness.noise(o.x, o.z, 8 + v, null, 'impacto'); }

  // objeto solto que o carro alcançou (o chão freia o objeto, o carro não): continua empurrando. Sem saída, ele para e segura o carro
  shovel(o, sp) {
    const W = this.W, ux = o.vx / sp, uz = o.vz / sp;
    for (const q of W.loose) {
      if (q.dead || q.held > 0 || (q.y0 || 0) > o.h || !canPush({ ...q, held: 0 }) || !boxHit(q, o, -.05)) continue;
      const ahead = (q.x - o.x) * ux + (q.z - o.z) * uz; if (ahead <= 0) continue;
      if (jammed(o, q, ux, uz, W.obs)) { if ((q.y0 || 0) < .1) this.game.carry.rest(q); continue; }
      const v = q.vx * ux + q.vz * uz, side = Math.sign((q.x - o.x) * uz - (q.z - o.z) * ux) * .15, need = sp * 1.06 - v; if (need > 0) { q.vx += (ux + uz * side) * need; q.vz += (uz - ux * side) * need; }
    }
  }
  // quem está na frente: em velocidade é atropelado, devagar só é empurrado
  runOver(o, driver) {
    const W = this.W, D = this.game.damage, sp = Math.hypot(o.vx, o.vz), ux = o.vx / (sp || 1), uz = o.vz / (sp || 1);
    for (const e of [...W.chars]) {
      if (e.dead || e.car || (e.y || 0) > 1 || boxDist(o, e.x, e.z) >= e.r) continue;
      const ex = e.x - o.x, ez = e.z - o.z, ahead = ex * ux + ez * uz > 0;
      if (sp < DRIVE.runOver || !ahead || W.t < (e.carT || 0)) { if (!e.down) collide(e, e.r, [o]); continue; }
      const side = Math.sign(ex * uz - ez * ux) * .5, l = Math.hypot(1, side), dx = (ux + uz * side) / l, dz = (uz - ux * side) / l;   // joga para a frente e para o lado em que ele estava
      e.carT = W.t + .6; const mate = driver && e.faction === driver.faction;
      D.hurt(e, sp * 9 * (mate ? FRIENDLY_FIRE[driver.team] : 1), dx, dz, driver, e.x, e.z, .3, Math.min(9, sp * .7));
      if (!e.dead) D.knockdown(e, dx, dz, driver, Math.min(8, sp * .6));
      const k = 1 - .07 * crashK(o); o.vx *= k; o.vz *= k; W.emit('cr', r2(e.x), r2(e.z), 0, o.id);
    }
  }
  update(dt) {
    const W = this.W; W.cars = W.cars.filter(o => !o.dead);
    for (const o of [...W.cars]) {
      let c = o.drv ? W.chars.find(q => q.id === o.drv) : null;
      if (o.drv && (!c || c.dead || c.down)) { this.release(o); c = null; }
      const sp = Math.hypot(o.vx, o.vz);
      if (!c) { if (sp > .05 || Math.abs(o.w2) > .05) stepCar(o, IDLE, dt, W.obs, (...h) => this.hit(o, null, ...h), this.push); else o.vx = o.vz = o.w2 = o.brk = o.skid = 0; }   // sem motorista, roda até parar
      if (o.dead) continue;
      if (sp > .3) this.shovel(o, sp);
      if (sp > .3 || c) this.runOver(o, c);
      if (c && c.car) { this.pin(c); if ((o.noiseT = (o.noiseT || 0) - dt) <= 0) { o.noiseT = .6; this.game.awareness.noise(o.x, o.z, 10 + sp, c, 'impacto'); } }   // motor ligado atrai gente
    }
    for (const f of W.fires) if (f.o && f.o.yaw !== undefined) { f.x = f.o.x; f.z = f.o.z; }   // o fogo anda com o carro
  }
}

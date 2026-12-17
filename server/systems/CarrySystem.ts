// Objetos que saem do lugar: pegar, soltar, arremessar, empurrar e cair. As regras de quem pode o quê, e onde cabe, são as de
// shared/carry.js (as mesmas da predição no cliente); aqui ficam as consequências: voo, queda, batida, barulho e dano.
// Estado: Character.carry é o prop nas mãos; prop.held é o id de quem carrega, ou -1 enquanto está solto no ar.
import { boxDist, round2 as r2 } from '../../shared/math.js';
import { G, FRIENDLY_FIRE } from '../../shared/config.js';
import { collide } from '../../shared/physics.js';
import { liftLock, massOf, canPush, throwVel, setBase, blocker, support, resting, boxHit, holdSpot, dropSpot, quarters, turnProp } from '../../shared/carry.js';

const DRAG = 7, HURT = 3.5;   // freio no chão (m/s²) e velocidade a partir da qual machuca

export class CarrySystem {
  constructor(game) { this.game = game; }
  get W() { return this.game.world; }

  grab(p, o) {
    const W = this.W, c = p.char; if (c.carry || o.held) return false;
    o.held = c.id; o.moved = 1; c.carry = o; c.grabA = c.ang; c.lift = liftLock(o); c.crouch = c.prone = c.sprint = false; p.inventory.reloadT = 0; p.heal = 0; this.place(c); W.moved.add(o); return true;
  }
  // gira o objeto para o quarto de volta mais perto de como ele está nas mãos
  align(c, o) { turnProp(o, quarters(c.ang, c.grabA)); }
  // E com as mãos ocupadas: põe à frente, no chão ou em cima de algo
  put(p) {
    const c = p.char, o = c.carry, w = o.w, d = o.d, t = o.turn; if (c.lift > 0) return false; this.align(c, o); const s = dropSpot(c, c.ang, o, this.W.obs, this.W.chars);
    if (!s) { o.w = w; o.d = d; o.turn = t; p.toast('Sem espaço para soltar'); return false; }
    c.carry = null; this.fling(o, s); this.game.awareness.noise(s.x, s.z, 4, c, 'golpe'); return true;
  }
  throw(p) {
    const c = p.char, o = c.carry, h = holdSpot(c, c.ang, o), { v, up } = throwVel(o), s = Math.sin(c.ang), co = Math.cos(c.ang), w = o.w, d = o.d, t = o.turn; this.align(c, o);
    // com uma parede logo à frente o objeto nasceria do outro lado dela: precisa caber, e o caminho até lá estar livre
    const mid = { x: (c.x + h.x) / 2, z: (c.z + h.z) / 2 }; if (blocker(o, h.x, h.z, h.y, this.W.obs) || blocker({ ...o, w: .2, d: .2 }, mid.x, mid.z, h.y, this.W.obs)) { o.w = w; o.d = d; o.turn = t; p.toast('Sem espaço para arremessar'); return false; }
    c.carry = null; o.by = c; this.fling(o, h, s * v + (c.vx || 0) * .4, up, co * v + (c.vz || 0) * .4); c.act = 1; c.actT = .3; this.W.emit('g', c.id); return true;
  }
  // larga sem escolher (caiu, morreu, saiu da partida)
  release(c) {
    const o = c.carry; if (!o) return; c.carry = null; if (o.dead) return; this.align(c, o);
    this.fling(o, dropSpot(c, c.ang, o, this.W.obs, this.W.chars) || { x: c.x, z: c.z, y: c.y || 0 });
  }
  // solta o objeto no ar com uma velocidade; update cuida do voo até ele parar
  fling(o, at, vx = 0, vy = 0, vz = 0) { o.x = at.x; o.z = at.z; setBase(o, at.y); o.vx = vx; o.vy = vy; o.vz = vz; o.held = -1; o.moved = 1; this.W.loose.add(o); this.W.moved.add(o); }
  // perdeu o apoio (o que estava embaixo quebrou)
  topple(o) { for (const q of resting(o, this.W.obs)) if (canPush(q)) this.fling(q, { x: q.x, z: q.z, y: q.y0 || 0 }); }
  place(c) { const o = c.carry, h = holdSpot(c, c.ang, o); o.x = h.x; o.z = h.z; setBase(o, h.y); }

  // c empurrou o (a posição já mudou em stepPlayer)
  pushed(c, o) {
    const W = this.W, y = o.y0 || 0; o.moved = 1; W.moved.add(o);
    if (W.t >= (o.scrapeT || 0)) { o.scrapeT = W.t + .6; this.game.awareness.noise(o.x, o.z, 7, c, 'passo'); }   // arrastar faz barulho
    // passou da beirada: escorrega o que falta para se soltar dela e cai
    if (support(o, o.x, o.z, y, W.obs, true) < y - .1) { const v = Math.sqrt(2 * DRAG * ((c.pnx ? o.w : o.d) / 2 + .25)); o.by = c; this.fling(o, { x: o.x, z: o.z, y }, c.pnx * v, 0, c.pnz * v); }
  }

  update(dt) {
    const W = this.W;
    for (const c of W.chars) if (c.carry) { if (c.carry.dead) c.carry = null; else if (c.dead || c.down || c.car || c.swim || c.sunk) this.release(c); else this.place(c); }
    for (const o of [...W.loose]) { if (o.dead) { W.loose.delete(o); continue; } W.moved.add(o); this.fly(o, dt); }
    for (const f of W.fires) if (f.o) { f.x = f.o.x; f.z = f.o.z; }   // o fogo anda com o objeto
  }
  fly(o, dt) {
    const W = this.W, n = Math.max(1, Math.ceil(Math.hypot(o.vx, o.vy, o.vz) * dt / .18)), h = dt / n;
    for (let i = 0; i < n && !o.dead; i++) {
      this.strike(o); if (o.dead) return;
      // um eixo de cada vez: bate na parede e continua ao longo dela
      for (const [k, v] of [['x', 'vx'], ['z', 'vz']]) {
        if (!o[v]) continue; const x = k === 'x' ? o.x + o.vx * h : o.x, z = k === 'z' ? o.z + o.vz * h : o.z, q = blocker(o, x, z, o.y0 || 0, W.obs);
        if (!q || (boxHit(o, q) && (q[k] - o[k]) * o[v] < 0)) { o.x = x; o.z = z; continue; }   // já estava encostado: pode sair
        const hit = Math.abs(o[v]); o[v] *= -.15; this.impact(o, hit, q); if (o.dead) return;
      }
      const y = o.y0 || 0, g = support(o, o.x, o.z, y, W.obs); o.vy -= G * h; const ny = y + o.vy * h;
      if (ny > g) { setBase(o, ny); continue; }
      const hit = -o.vy; setBase(o, g); o.vy = 0; if (hit > 1.5) { this.impact(o, hit); if (o.dead) return; }
      const sp = Math.hypot(o.vx, o.vz), k = Math.max(0, sp - DRAG * h) / (sp || 1); o.vx *= k; o.vz *= k;
      if (sp * k < .1) return this.rest(o);
    }
  }
  rest(o) {
    const W = this.W; W.loose.delete(o); o.held = 0; o.vx = o.vy = o.vz = 0; o.by = null; o.struck = null;
    for (const c of W.chars) if (!c.dead && !c.car) collide(c, c.r, [o]);   // quem estava ali sai para o lado
  }
  // bateu em algo (ou no chão) com velocidade v: barulho e estrago nos dois. Tambor estoura
  impact(o, v, q = null) {
    const W = this.W, D = this.game.damage, L = Math.hypot(o.vx, o.vz) || 1; if (v < 1.5) return;
    W.emit('bp', o.id, r2(o.x), r2(o.z), r2(v), r2(o.y0 || 0)); this.game.awareness.noise(o.x, o.z, 5 + v, null, 'impacto');
    if (v < 4) return; if (q) D.damageProp(q, massOf(o) * v * .05, o.vx / L, o.vz / L, 'melee'); D.damageProp(o, (v - 3) * 5, 0, 0, 'blast');
  }
  // gente no caminho de um objeto em movimento
  strike(o) {
    const W = this.W, D = this.game.damage, v = Math.hypot(o.vx, o.vy, o.vz); if (v < HURT) return;
    for (const e of [...W.chars]) {
      if (e.dead || e.car || e === o.by || (e.y || 0) >= o.h || (e.y || 0) + (e.down || e.prone ? .5 : 1.7) <= (o.y0 || 0) || boxDist(o, e.x, e.z) >= e.r || (o.struck || (o.struck = new Set())).has(e)) continue;
      o.struck.add(e); const s = Math.hypot(o.vx, o.vz), dx = s > .5 ? o.vx / s : 0, dz = s > .5 ? o.vz / s : 1, mate = o.by && e.faction === o.by.faction;
      D.hurt(e, Math.min(80, 10 + massOf(o) * v * .09) * (mate ? FRIENDLY_FIRE[o.by.team] : 1), dx, dz, o.by || null, e.x, e.z, .3, 5);
      if (!e.dead) D.knockdown(e, dx, dz, o.by || null, 3.5);
      o.vx *= .3; o.vz *= .3; this.impact(o, v); if (o.dead) return;
    }
  }
}

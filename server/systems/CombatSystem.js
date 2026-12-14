// Combate: disparo (balas com perfuração e supressão), raycast contra personagens e props, golpe e chute.
import { rayBox, rayCircle, angDiff, round2 as r2 } from '../../shared/math.js';
import { WIDS, falloff } from '../../shared/weapons.js';
import { shotBlock } from '../../shared/physics.js';
import { boxDist } from '../../shared/math.js';

export class CombatSystem {
  constructor(game) { this.game = game; }
  get W() { return this.game.world; }

  // raio da bala: primeiro personagem hostil e depois o prop mais próximo que bloqueia nessa altura
  cast(ox, oz, dx, dz, max, sh, skip, oy = (sh.y || 0)) {
    let t = max, hc = null;
    for (const c of this.W.chars) {
      if (c.dead || !sh.isHostileTo(c) || (skip && skip.has(c))) continue;
      const tt = rayCircle(ox, oz, dx, dz, c.x, c.z, c.r); if (tt < t) { t = tt; hc = c; }
    }
    // a bala vai do peito de quem atira até o peito do alvo (mira vertical automática); sem alvo, segue reta
    const h0 = oy + 1.2, h1 = hc ? (hc.y || 0) + 1.1 : h0;
    let to = t, ho = null;
    for (const o of this.W.obs) {
      const tt = rayBox(ox, oz, dx, dz, o); if (tt >= to) continue;
      if (shotBlock(o, tt, ox, oz, oy, h0 + (h1 - h0) * tt / Math.max(t, 1e-3), hc)) { to = tt; ho = o; }
    }
    return ho ? { t: to, c: null, o: ho } : { t, c: hc, o: null };
  }
  fire(c, wd, wid, extra = 0) {
    const W = this.W, G = this.game; c.peek = .5;
    const a = c.ang, s = Math.sin(a), co = Math.cos(a), gl = wd.len || .75, mx = c.x + .1 * co + (.2 + gl) * s, mz = c.z - .1 * s + (.2 + gl) * co;
    W.emit('f', c.id, WIDS.indexOf(wid), r2(mx), r2(mz), r2(a), r2(c.y || 0));
    if (wd.rocket) G.explosions.fireRocket(c, mx, mz, s, co);
    else for (let i = 0; i < wd.pel; i++) {
      const aa = a + (Math.random() - .5) * 2 * (wd.sp + extra + (c.bloom || 0)), dx = Math.sin(aa), dz = Math.cos(aa);
      let ox = c.x, oz = c.z, left = wd.pierce || 1, trav = 0, ex = ox, ez = oz, hit = 0; const skip = new Set();
      for (; ;) {
        const h = this.cast(ox, oz, dx, dz, (wd.range || 42) - trav, c, skip, c.y || 0); ex = ox + dx * h.t; ez = oz + dz * h.t;
        if (h.c) { hit = 1; const dmg = Math.round(wd.dmg * falloff(wd, trav + h.t)); G.damage.hurt(h.c, dmg, dx, dz, c, ex, ez, wd.knock || .05, wd.force || 2.5); if (wd.stun && h.c.team === 'e' && !h.c.dead) h.c.ai.stun = Math.max(h.c.ai.stun || 0, wd.stun); skip.add(h.c); if (--left > 0) { trav += h.t; ox = ex; oz = ez; continue; } }
        else if (h.o) { hit = h.o.m || 'solid'; G.damage.damageProp(h.o, wd.dmg, dx, dz, 'bullet'); }
        break;
      }
      W.emit('s', r2(mx), r2(mz), r2(ex), r2(ez), wd.tr || 1, hit, r2(dx), r2(dz), r2(c.y || 0));
      this.suppress(c, mx, mz, ex, ez, dx, dz);
    }
    if (wd.bloom) c.bloom = Math.min(wd.bloomMax, (c.bloom || 0) + wd.bloom);
    if (c.team === 'p') G.awareness.noise(c.x, c.z, wd.noise || 16);
  }
  // supressão: balas passando perto deixam o inimigo acuado
  suppress(c, mx, mz, ex, ez, dx, dz) {
    const L = Math.hypot(ex - mx, ez - mz);
    for (const e of this.W.chars) {
      if (e.dead || e.team === c.team || e.team !== 'e') continue;
      const t = (e.x - mx) * dx + (e.z - mz) * dz; if (t < 0 || t > L) continue;
      if (Math.abs((e.x - mx) * dz - (e.z - mz) * dx) < 1.6) { if (e.ai.idle) this.game.awareness.alert(e); e.ai.sup = 1.4; }
    }
  }
  // soco (ou chute): acerta quem está à frente; inimigo desprevenido cai com um golpe; chute arromba porta
  melee(p, kick) {
    const W = this.W, G = this.game, c = p.char; if (p.melCd > 0 || c.roll > 0 || c.vault) return;
    p.melCd = kick ? .8 : .55; c.act = kick ? 2 : 1; c.actT = .45;
    const s = Math.sin(c.ang), co = Math.cos(c.ang); let hit = 0;
    for (const e of W.chars) {
      if (e.dead || !c.isHostileTo(e)) continue;
      const dx = e.x - c.x, dz = e.z - c.z, d = Math.hypot(dx, dz); if (d > 1.9 || Math.abs((e.y || 0) - c.y) > 1) continue;
      if (Math.abs(angDiff(Math.atan2(dx, dz), c.ang)) > 1.1) continue;
      const ux = dx / (d || 1), uz = dz / (d || 1); hit = 1;
      if (!kick && e.team === 'e' && e.ai.idle) { W.emit('tk', c.id, e.id); G.damage.kill(e, ux, uz, c, 1.2); continue; }
      G.damage.hurt(e, kick ? 20 : 45, ux, uz, c, e.x, e.z, kick ? 1.4 : .35, kick ? 7 : 4); if (e.team === 'e') { G.awareness.alert(e); e.ai.stun = kick ? 1.3 : .6; }
    }
    for (const o of [...W.obs]) {
      if (boxDist(o, c.x + s * .8, c.z + co * .8) > .6 || (o.y0 || 0) > c.y + 1 || o.h < c.y + .3) continue;
      if (o.t === 'door' && !o.open) {
        if (kick || o.hp < 60) { G.interaction.setDoor(o, true, true); hit = 2; for (const e of W.chars) if (!e.dead && e !== c && boxDist(o, e.x, e.z) < 1.6 && e.team !== c.team) { G.damage.hurt(e, 15, s, co, c, e.x, e.z, 1, 6); if (e.team === 'e') e.ai.stun = 1.5; } }
        else { G.damage.damageProp(o, 25, s, co, 'melee'); hit = 2; }
      } else if (o.hp !== Infinity && !o.open) { G.damage.damageProp(o, kick ? 30 : 20, s, co, 'melee'); hit = 2; }
      break;
    }
    W.emit('ml', c.id, kick ? 1 : 0, hit); G.awareness.noise(c.x, c.z, hit ? 6 : 3);
  }
}

// Combate: disparo (balas com perfuração e supressão), raycast contra personagens e props, golpe e chute.
import { raySpan, rayCircle, angDiff, rand, clamp, round2 as r2 } from '../../shared/math.js';
import { hitZone, bodyTop, muzzleY, lyingParts, closeBlast, CROUCH_K, KNOCK, AIM_DEFAULT } from '../../shared/wounds.js';
import { FRIENDLY_FIRE } from '../../shared/config.js';
import { WIDS, falloff } from '../../shared/weapons.js';
import { shotBlock, passable, slabCross } from '../../shared/physics.js';
import { propType } from '../../shared/props.js';
import { boxDist } from '../../shared/math.js';

export class CombatSystem {
  constructor(game) { this.game = game; }
  get W() { return this.game.world; }

  // Trajetória de uma bala em 3D. Devolve o que ela acertou: { t, y (altura absoluta), c + zone | o | floor }.
  //   h0   altura absoluta de onde ela sai
  //   aim  { h: altura mirada no corpo (medida em pé), nv: desvio vertical em rad, free: { h, d } ponto mirado no cenário }
  // Com alguém no caminho, a bala vai até a altura mirada no corpo dele (a subida ou descida é automática, para não
  // travar a luta em desníveis). Sem ninguém, vai ao ponto do cenário sob o cursor, ou reta. Pode passar por cima da
  // cabeça, bater no tampo de um caixote ou no chão. Quem estiver no caminho leva o tiro: civil e colega também (fogo amigo).
  cast(ox, oz, dx, dz, max, sh, skip, oy, h0, aim) {
    const hits = [];
    for (const c of this.W.chars) {
      if (c.dead || c === sh || (c.faction === sh.faction && !FRIENDLY_FIRE[sh.team]) || (skip && skip.has(c))) continue;
      const b = this.bodyHit(c, ox, oz, dx, dz, hitZone(aim.h)); if (b && b.t < max) hits.push(b);
    }
    hits.sort((a, b) => a.t - b.t);
    let hc = null, hh = 0;
    for (const b of hits) {
      const drift = clamp(aim.nv * b.t, -.5, .5), h = (b.c.down ? .25 : aim.h * (b.c.crouch ? CROUCH_K : 1)) + drift;
      if (h > bodyTop(b.c)) continue;   // passou por cima
      hc = b; hh = Math.max(.06, h); break;
    }
    const free = hc ? null : aim.free, T = hc ? hc.t : max;
    const m = hc ? ((hc.c.y || 0) + hh - h0) / Math.max(hc.t, 1e-3) : (free ? (oy + free.h - h0) / free.d : 0) + aim.nv, at = t => h0 + m * t;
    let to = T, ho = null, floor = false;
    for (const o of this.W.obs) {
      const [t0, t1] = raySpan(ox, oz, dx, dz, o); if (t0 >= to) continue;
      if (shotBlock(o, t0, ox, oz, oy, at(t0), hc && hc.c, sh.down || !!free, !!hc && !hc.c.down && hh < .95 * (hc.c.crouch ? CROUCH_K : 1))) { to = t0; ho = o; continue; }
      // entrou na projeção do prop por cima (ou por baixo): bate no tampo (ou no piso) em vez de atravessar.
      // Vale com ou sem alvo: quem está num telhado não acerta, através do telhado, quem está embaixo.
      if (passable(o) || propType(o).shootThrough) continue;
      const tt = slabCross(o, t0, Math.min(t1, to), h0, m); if (tt < to) { to = tt; ho = o; }
    }
    if (!hc && m < 0 && -h0 / m < to) { to = -h0 / m; ho = null; floor = true; }
    if (ho || floor) return { t: to, c: null, o: ho, floor, y: floor ? 0 : at(to) };
    return hc ? { t: hc.t, c: hc.c, zone: hc.zone || hitZone(hh, hc.c.crouch), h: hh, y: (hc.c.y || 0) + hh } : { t: max, c: null, o: null, y: at(max) };
  }
  // raio x corpo: de pé é um círculo; caído são três partes ao longo do chão (vale a mirada, se a bala passa nela)
  bodyHit(c, ox, oz, dx, dz, want) {
    if (!c.down) { const t = rayCircle(ox, oz, dx, dz, c.x, c.z, c.r); return t < Infinity ? { t, c } : null; }
    let best = null;
    for (const [x, z, r, zone] of lyingParts(c.x, c.z, c.ang, c.kind === 'civ' || c.crawl)) {
      const t = rayCircle(ox, oz, dx, dz, x, z, r); if (t === Infinity) continue;
      if (zone === want) return { t, c, zone }; if (!best || t < best.t) best = { t, c, zone };
    }
    return best;
  }
  // altura da mira: o jogador escolhe (cursor no corpo ou mira alta/baixa); NPCs miram no tronco, às vezes na perna ou na cabeça
  aimHeight(c) { return c.pid ? (c.aimH ?? AIM_DEFAULT) : AIM_DEFAULT + rand(-.42, .34); }
  fire(c, wd, wid, extra = 0) {
    const W = this.W, G = this.game, oy = c.y || 0; c.peek = .5;
    const a = c.ang, s = Math.sin(a), co = Math.cos(a), gl = wd.len || .75, mx = c.x + .1 * co + (.2 + gl) * s, mz = c.z - .1 * s + (.2 + gl) * co;
    if (c.down) extra += .1;   // atirando deitado: menos preciso
    W.emit('f', c.id, WIDS.indexOf(wid), r2(mx), r2(mz), r2(a), r2(oy));
    const blast = new Map();   // quantos chumbos cada um levou de perto
    if (wd.rocket) G.explosions.fireRocket(c, mx, mz, s, co);
    else for (let i = 0; i < wd.pel; i++) {
      const spr = wd.sp + extra + (c.bloom || 0), aa = a + (Math.random() - .5) * 2 * spr, dx = Math.sin(aa), dz = Math.cos(aa);
      const aim = { h: this.lastAimH = this.aimHeight(c), nv: (Math.random() - .5) * 2 * (.004 + spr * .6), free: c.pid ? c.aimP : null }, y0 = oy + muzzleY(c);
      let ox = c.x, oz = c.z, oh = y0, left = wd.pierce || 1, trav = 0, ex = ox, ez = oz, hit = 0, ey = y0; const skip = new Set();
      for (; ;) {
        const h = this.cast(ox, oz, dx, dz, (wd.range || 42) - trav, c, skip, oy, oh, aim); ex = ox + dx * h.t; ez = oz + dz * h.t; ey = h.y;
        if (h.c) {
          hit = 1; const dist = trav + h.t, dmg = wd.dmg * falloff(wd, dist) * (h.c.faction === c.faction ? FRIENDLY_FIRE[c.team] : h.c.inf && c.team === 'e' ? 1.7 : 1);   // a pontaria fraca dos NPCs é para poupar o jogador, não o infectado
          if (wd.pel > 1 && dist < KNOCK.dist) { const b = blast.get(h.c) || { n: 0, dist }; b.n++; blast.set(h.c, b); }
          G.damage.hurt(h.c, dmg, dx, dz, c, ex, ez, wd.knock || .05, wd.force || 2.5, { zone: h.zone, h: h.h, wd, dist });
          if (wd.stun && h.c.team === 'e' && !h.c.dead) h.c.ai.stun = Math.max(h.c.ai.stun || 0, wd.stun);
          skip.add(h.c); if (--left > 0) { trav += h.t; ox = ex; oz = ez; oh = ey; continue; }
        }
        else if (h.o) { hit = h.o.t === 'wreck' ? 'metal' : h.o.m || 'solid'; G.damage.damageProp(h.o, wd.dmg, dx, dz, 'bullet'); }
        else if (h.floor) hit = 'floor';
        break;
      }
      W.emit('s', r2(mx), r2(mz), r2(ex), r2(ez), wd.tr || 1, hit, r2(dx), r2(dz), r2(oy), r2(ey), r2(y0));
      this.suppress(c, mx, mz, ex, ez, dx, dz);
    }
    // escopeta à queima-roupa: quem sobrou vivo (colete, muita vida) também voa
    for (const [t, b] of blast) if (b.n >= KNOCK.pellets) G.damage.knockdown(t, s, co, c, (wd.force || 6) * closeBlast(wd, b.dist) * .7);
    for (const [t, b] of blast) if (t.dead && b.n >= 3) G.damage.tear(t, hitZone(this.lastAimH), s, co, wd.force || 6);   // ...e de perto o chumbo arranca pedaço
    if (wd.bloom) c.bloom = Math.min(wd.bloomMax, (c.bloom || 0) + wd.bloom);
    G.awareness.noise(c.x, c.z, (wd.noise || 16) * (c.team === 'p' ? 1 : .6), c);
  }
  // tem alguém do mesmo lado (ou civil) na linha de tiro, antes do alvo? Os NPCs esperam ou saem de lado
  friendAhead(c, tg) {
    const dx = tg.x - c.x, dz = tg.z - c.z, d = Math.hypot(dx, dz); if (d < .8) return false;
    for (const o of this.W.chars) {
      if (o === c || o === tg || o.dead || o.down || c.isHostileTo(o)) continue;
      const t = ((o.x - c.x) * dx + (o.z - c.z) * dz) / d; if (t < .2 || t > d - .2) continue;
      if (Math.abs((o.x - c.x) * dz - (o.z - c.z) * dx) / d < o.r + .15) return true;
    }
    return false;
  }
  // supressão: balas passando perto deixam o inimigo acuado
  suppress(c, mx, mz, ex, ez, dx, dz) {
    const L = Math.hypot(ex - mx, ez - mz);
    for (const e of this.W.chars) {
      if (e.dead || e.team === c.team || e.team !== 'e') continue;
      const t = (e.x - mx) * dx + (e.z - mz) * dz; if (t < 0 || t > L) continue;
      if (Math.abs((e.x - mx) * dz - (e.z - mz) * dx) < 1.6) { if (e.ai.idle) this.game.awareness.alert(e, false, c); e.ai.sup = 1.4; }
    }
  }
  // soco (ou chute): acerta quem está à frente; inimigo desprevenido cai com um golpe; chute arromba porta
  melee(p, kick) {
    const W = this.W, G = this.game, c = p.char; if (p.melCd > 0 || c.roll > 0 || c.vault || c.down) return;
    p.melCd = kick ? .8 : .55; c.act = kick ? 2 : 1; c.actT = .45;
    const s = Math.sin(c.ang), co = Math.cos(c.ang); let hit = 0;
    for (const e of W.chars) {
      if (e.dead || !c.isHostileTo(e)) continue;
      const dx = e.x - c.x, dz = e.z - c.z, d = Math.hypot(dx, dz); if (d > 1.9 || Math.abs((e.y || 0) - c.y) > 1) continue;
      if (Math.abs(angDiff(Math.atan2(dx, dz), c.ang)) > 1.1) continue;
      const ux = dx / (d || 1), uz = dz / (d || 1); hit = 1;
      if (!kick && e.team === 'e' && e.ai.idle) { W.emit('tk', c.id, e.id); G.damage.kill(e, ux, uz, c, 1.2); continue; }
      G.damage.hurt(e, kick ? 20 : 45, ux, uz, c, e.x, e.z, kick ? 1.4 : .35, kick ? 7 : 4); if (e.team === 'e') { G.awareness.alert(e, false, c); e.ai.stun = kick ? 1.3 : .6; }
    }
    for (const o of [...W.obs]) {
      if (boxDist(o, c.x + s * .8, c.z + co * .8) > .6 || (o.y0 || 0) > c.y + 1 || o.h < c.y + .3) continue;
      if (o.t === 'door' && !o.open) {
        if (kick || o.hp < 60) { G.interaction.setDoor(o, true, true); hit = 2; for (const e of W.chars) if (!e.dead && e !== c && boxDist(o, e.x, e.z) < 1.6 && e.team !== c.team) { G.damage.hurt(e, 15, s, co, c, e.x, e.z, 1, 6); if (e.team === 'e') e.ai.stun = 1.5; } }
        else { G.damage.damageProp(o, 25, s, co, 'melee'); hit = 2; }
      } else if (o.hp !== Infinity && !o.open) { G.damage.damageProp(o, kick ? 30 : 20, s, co, 'melee'); hit = 2; }
      break;
    }
    W.emit('ml', c.id, kick ? 1 : 0, hit); G.awareness.noise(c.x, c.z, hit ? 6 : 3, c, 'golpe');
  }
}

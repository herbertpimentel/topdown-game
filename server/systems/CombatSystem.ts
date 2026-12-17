// Combate: disparo (balas com perfuração e supressão), raycast contra personagens e props, golpe e chute.
import { handsFull } from '../../shared/traverse.js';
import { raySpan, rayCircle, angDiff, rand, clamp, round2 as r2 } from '../../shared/math.js';
import { hitZone, low, bodyTop, muzzleY, lyingParts, closeBlast, CROUCH_K, KNOCK, AIM_DEFAULT } from '../../shared/wounds.js';
import { FRIENDLY_FIRE } from '../../shared/config.js';
import { WIDS, falloff, muzzleAt } from '../../shared/weapons.js';
import { shotBlock, passable, slabCross, los, collide } from '../../shared/physics.js';
import { MELEE, KICK, MIDS, COMBO, GRAB } from '../../shared/melee.js';
import { DRIVE } from '../../shared/vehicle.js';
import { propType } from '../../shared/props.js';
import { boxDist } from '../../shared/math.js';
import { can, val } from '../../shared/abilities.js';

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
      const drift = clamp(aim.nv * b.t, -.5, .5), h = (low(b.c) ? .25 : aim.h * (b.c.crouch ? CROUCH_K : 1)) + drift;
      if (h > bodyTop(b.c)) continue;   // passou por cima
      hc = b; hh = Math.max(.06, h); break;
    }
    const free = hc ? null : aim.free, T = hc ? hc.t : max;
    const m = hc ? ((hc.c.y || 0) + hh - h0) / Math.max(hc.t, 1e-3) : (free ? (oy + free.h - h0) / free.d : 0) + aim.nv, at = t => h0 + m * t;
    let to = T, ho = null, floor = false;
    for (const o of this.W.obs) {
      if (hc && hc.c.car === o) continue;   // o próprio carro do alvo: quem decide se a lataria segura é fire (DRIVE.cover)
      const [t0, t1] = raySpan(ox, oz, dx, dz, o); if (t0 >= to) continue;
      if (shotBlock(o, t0, ox, oz, oy, at(t0), hc && hc.c, low(sh) || !!free, !!hc && !low(hc.c) && hh < .95 * (hc.c.crouch ? CROUCH_K : 1))) { to = t0; ho = o; continue; }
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
    if (!low(c)) { const t = rayCircle(ox, oz, dx, dz, c.x, c.z, c.r); return t < Infinity ? { t, c } : null; }
    let best = null;
    for (const [x, z, r, zone] of lyingParts(c.x, c.z, c.ang, c.kind === 'civ' || c.crawl || c.prone)) {
      const t = rayCircle(ox, oz, dx, dz, x, z, r); if (t === Infinity) continue;
      if (zone === want) return { t, c, zone }; if (!best || t < best.t) best = { t, c, zone };
    }
    return best;
  }
  // altura da mira: o jogador escolhe com o cursor no corpo (sem cursor, peito); NPCs miram no tronco, às vezes na perna ou na cabeça
  aimHeight(c) { return c.pid ? (can(c, 'mirar') && c.aimH || AIM_DEFAULT) : AIM_DEFAULT + rand(-.42, .34); }
  fire(c, wd, wid, extra = 0) {
    const W = this.W, G = this.game, oy = c.y || 0; c.peek = .5;
    const a = c.ang, s = Math.sin(a), co = Math.cos(a), [mx, mz] = muzzleAt(c.x, c.z, a, wd);
    const power = val(c, 'atirar', 'dano', 1), steady = val(c, 'atirar', 'dispersao', 1);
    if (c.down) extra += .1;   // ferido no chão: menos preciso
    const firm = c.prone ? .55 : 1;   // deitado de propósito, com os cotovelos apoiados: mais firme
    W.emit('f', c.id, WIDS.indexOf(wid), r2(mx), r2(mz), r2(a), r2(oy));
    const blast = new Map();   // quantos chumbos cada um levou de perto
    if (wd.rocket) {   // cano encostado na parede: o foguete sai antes dela, não do outro lado
      const L = Math.hypot(mx - c.x, mz - c.z), y = oy + 1.2, t = Math.min(L, ...W.obs.filter(o => !passable(o) && y >= (o.y0 || 0) && y <= o.h).map(o => raySpan(c.x, c.z, s, co, o)[0] - .05)), k = Math.max(0, t) / L;
      G.explosions.fireRocket(c, c.x + (mx - c.x) * k, c.z + (mz - c.z) * k, s, co);
    }
    else for (let i = 0; i < wd.pel; i++) {
      const spr = steady * (wd.sp + extra + (c.bloom || 0)) * (wd.pel > 1 ? 1 : firm), aa = a + (Math.random() - .5) * 2 * spr, dx = Math.sin(aa), dz = Math.cos(aa);
      const aim = { h: this.lastAimH = this.aimHeight(c), nv: (Math.random() - .5) * 2 * (.004 + spr * .6), free: c.pid ? c.aimP : null }, y0 = oy + muzzleY(c);
      let ox = c.x, oz = c.z, oh = y0, left = wd.pierce || 1, trav = 0, ex = ox, ez = oz, hit = 0, ey = y0; const skip = new Set();
      for (; ;) {
        const h = this.cast(ox, oz, dx, dz, (wd.range || 42) - trav, c, skip, oy, oh, aim); ex = ox + dx * h.t; ez = oz + dz * h.t; ey = h.y;
        if (h.c && h.c.car && Math.random() < DRIVE.cover) {   // a lataria segurou: a bala para onde entrou no carro (porta, vidro, farol)
          const t0 = Math.min(h.t, raySpan(ox, oz, dx, dz, h.c.car)[0]); ex = ox + dx * t0; ez = oz + dz * t0; ey = Math.min(oh + (h.y - oh) * t0 / Math.max(h.t, 1e-3), h.c.car.h - .05); hit = 'metal'; G.damage.damageProp(h.c.car, wd.dmg * power, dx, dz, 'bullet'); break;
        }
        if (h.c) {
          hit = 1; const dist = trav + h.t, dmg = wd.dmg * power * falloff(wd, dist) * (h.c.faction === c.faction ? FRIENDLY_FIRE[c.team] : h.c.inf && c.team === 'e' ? 1.7 : 1);   // a pontaria fraca dos NPCs é para poupar o jogador, não o infectado
          if (wd.pel > 1 && dist < KNOCK.dist) { const b = blast.get(h.c) || { n: 0, dist }; b.n++; blast.set(h.c, b); }
          G.damage.hurt(h.c, dmg, dx, dz, c, ex, ez, wd.knock || .05, wd.force || 2.5, { zone: h.zone, h: h.h, wd, dist });
          if (wd.stun && h.c.team === 'e' && !h.c.dead) h.c.ai.stun = Math.max(h.c.ai.stun || 0, wd.stun);
          skip.add(h.c); if (--left > 0) { trav += h.t; ox = ex; oz = ez; oh = ey; continue; }
        }
        else if (h.o) { hit = h.o.t === 'wreck' ? 'metal' : h.o.m || 'solid'; G.damage.damageProp(h.o, wd.dmg * power, dx, dz, 'bullet'); }
        else if (h.floor) hit = 'floor';
        break;
      }
      W.emit('s', r2(mx), r2(mz), r2(ex), r2(ez), wd.tr || 1, hit, r2(dx), r2(dz), r2(oy), r2(ey), r2(y0));
      if (hit) G.awareness.impact(c, ex, ez, ey, hit === 1 ? 'flesh' : hit, dx, dz);
      this.suppress(c, mx, mz, ex, ez, dx, dz);
    }
    // escopeta à queima-roupa: quem sobrou vivo (colete, muita vida) também voa
    for (const [t, b] of blast) if (b.n >= KNOCK.pellets) G.damage.knockdown(t, s, co, c, (wd.force || 6) * closeBlast(wd, b.dist) * .7);
    for (const [t, b] of blast) if (t.dead && b.n >= 3) G.damage.tear(t, hitZone(this.lastAimH), s, co, wd.force || 6, c);   // ...e de perto o chumbo arranca pedaço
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
  // arma branca só conta se estiver equipada; senão, os punhos
  inHand(p) { return MELEE[p.inventory.hand] ? p.inventory.hand : 'fist'; }
  // golpe com o que está na mão (punhos, faca, taco, cano) ou chute. Três golpes emendam numa sequência, e o último é o forte;
  // inimigo desprevenido é agarrado (abate); chute arromba porta (arrombar) e os outros golpes a desgastam (forcar)
  melee(p, kick) {
    const W = this.W, G = this.game, c = p.char; if (p.melCd > 0 || c.busy > 0 || c.jump > 0 || handsFull(c) || low(c)) return;
    const mel = this.inHand(p), skill = kick ? 'chute' : mel === 'fist' ? 'soco' : 'arma_branca', power = val(c, skill, 'dano', 1), s = Math.sin(c.ang), co = Math.cos(c.ang), M = MELEE[mel], K = kick ? KICK : M, front = e => { const dx = e.x - c.x, dz = e.z - c.z; return Math.hypot(dx, dz) <= K.reach && Math.abs((e.y || 0) - c.y) <= 1 && Math.abs(angDiff(Math.atan2(dx, dz), c.ang)) <= K.arc; };
    if (!kick && can(c, 'abate')) { const e = W.chars.find(e => e.team === 'e' && !e.dead && e.ai.idle && !e.grabbed && c.isHostileTo(e) && front(e) && los(c.x, c.z, e.x, e.z, W.obs, c.y, e.y || 0)); if (e) return this.takedown(p, e); }
    if (!can(c, skill)) return;
    const n = kick ? 0 : p.comboN = W.t - (p.comboT ?? -9) < COMBO ? ((p.comboN || 0) + 1) % 3 : 0, heavy = n === 2; p.melCd = kick ? K.cd : M.cd[n]; p.comboT = W.t + p.melCd; c.cd = Math.max(c.cd, p.melCd * .8); c.act = kick ? 2 : 1; c.actT = .45; let hit = 0;
    for (const e of [...W.chars]) {
      if (e.dead || !c.isHostileTo(e) || !front(e) || !los(c.x, c.z, e.x, e.z, W.obs, c.y, e.y || 0)) continue;
      const dx = e.x - c.x, dz = e.z - c.z, d = Math.hypot(dx, dz) || 1, ux = dx / d, uz = dz / d; hit = 1;
      G.damage.hurt(e, (kick ? K.dmg : M.dmg[n]) * power, ux, uz, c, e.x, e.z, kick ? K.push : M.push * (heavy ? 1.8 : 1), kick ? 7 : heavy ? 6 : 4);
      if (e.team === 'e' && !e.dead) { G.awareness.alert(e, false, c); e.ai.stun = Math.max(e.ai.stun || 0, kick ? K.stun : M.stun[n]); if (heavy && M.down && !e.down) G.damage.knockdown(e, ux, uz, c, M.down); }
      if (mel === 'fist' && !kick) break;   // o punho acerta um de cada vez
    }
    for (const o of [...W.obs]) {
      if (boxDist(o, c.x + s * .8, c.z + co * .8) > .6 || (o.y0 || 0) > c.y + 1 || o.h < c.y + .3) continue;
      if (o.t === 'door' && !o.open) {
        const force = can(c, 'forcar'); hit = 2;   // sem nenhuma das duas, só o barulho: a porta não cede
        if (kick && can(c, 'arrombar') || force && o.hp < 60) { G.interaction.setDoor(o, true, true, c); for (const e of W.chars) if (!e.dead && e !== c && boxDist(o, e.x, e.z) < 1.6 && e.team !== c.team) { G.damage.hurt(e, 15, s, co, c, e.x, e.z, 1, 6); if (e.team === 'e') e.ai.stun = 1.5; } }
        else if (force) G.damage.damageProp(o, (K.prop + 5) * val(c, 'forcar', 'dano', 1), s, co, 'melee');
      } else if (o.hp !== Infinity && !o.open && !hit) { G.damage.damageProp(o, K.prop, s, co, 'melee'); hit = 2; }
      break;
    }
    W.emit('ml', c.id, kick ? 1 : 0, hit, n, MIDS.indexOf(mel)); G.awareness.noise(c.x, c.z, hit ? kick ? 6 : M.noise : 3, c, 'golpe');
  }
  // abate: agarra por trás (quem está de frente é virado), os dois ficam presos no gesto e só no fim ele morre. Não faz barulho.
  // Se o atacante cair no meio, a vítima se solta
  takedown(p, e) {
    const W = this.W, G = this.game, c = p.char, mel = this.inHand(p), M = MELEE[mel], dx = e.x - c.x, dz = e.z - c.z, d = Math.hypot(dx, dz) || 1, ux = d > .05 ? dx / d : Math.sin(c.ang), uz = d > .05 ? dz / d : Math.cos(c.ang), T = M.take;
    const q = { x: e.x - ux * GRAB.gap, z: e.z - uz * GRAB.gap, y: c.y }; collide(q, c.r, W.obs.filter(o => !o.open)); c.x = q.x; c.z = q.z; c.vx = c.vz = 0; c.crouch = c.prone = false;
    c.ang = e.ang = Math.atan2(ux, uz); c.busy = T + .15; e.grabbed = c; e.ai.stun = T + .5; e.crouch = false; p.melCd = T + .2; c.cd = Math.max(c.cd, T + .2); p.comboT = -9;
    W.emit('tk', c.id, e.id, MIDS.indexOf(mel), T);
    W.later(T, () => { e.grabbed = null; if (e.dead) return; if (c.dead || c.down) { G.awareness.alert(e, false, c); return; } G.damage.kill(e, ux, uz, c, mel === 'fist' ? .6 : 1.4); });
  }
}

// Vida e dano: personagens (ferir, queimar, morrer) e props destrutíveis (material, explosão em cadeia, carcaça).
import { rand, round2 as r2 } from '../../shared/math.js';
import { collide, passable, los, drowning } from '../../shared/physics.js';
import { DROWN } from '../../shared/movement.js';
import { rayBox, boxDist } from '../../shared/math.js';
import { ZONE_MUL, ZONE_ID, VEST, HELMET, LIMP, DOWN, KNOCK, SEVER, LEG_BITS, sideX, limbAt, limbHp, limbAbility, closeBlast, fallHarm } from '../../shared/wounds.js';
import { HEAL } from '../../shared/bag.js';
import { dmgMul } from '../../shared/materials.js';
import { propType } from '../../shared/props.js';
import { LOOT, rollLoot } from '../../shared/items.js';
import { DRIVE, placeCar } from '../../shared/vehicle.js';
import { tiltProp } from '../../shared/tilt.js';
import { can, val, lack } from '../../shared/abilities.js';
import { propRow } from '../net/Protocol.js';

const FALL_T = 1;   // tempo da queda de um poste (a do cliente: knocked.js)
// tabela de queda (DOWN) de cada tipo de personagem
const downKind = c => c.kind === 'enemy' ? 'gunman' : c.kind;

export class DamageSystem {
  constructor(game) { this.game = game; }
  get W() { return this.game.world; }

  /* ---------- personagens ---------- */
  // hit (opcional, só balas): { zone, h (altura do acerto), wd, dist }. Sem hit o dano é "bruto" (explosão, golpe, mordida).
  hurt(c, dmg, dx, dz, src, hx, hz, knock = .05, force = 2.5, hit = null) {
    if (c.god || c.dead) return;
    if (c.car) { dmg *= hit ? DRIVE.shield : DRIVE.soft; }   // dentro do carro quase tudo chega mais fraco
    const zone = hit ? hit.zone : null, raw = dmg; let armor = 0, limb = -1;
    if (zone) {
      limb = limbAt(zone, sideX(c, hx, hz)); const arm = limb === 1 || limb === 2;   // bala de lado no tronco pega o braço: fere menos e o colete não cobre
      // capacete: segura o primeiro tiro na cabeça e é arrancado; arma que perfura ainda fere
      if (zone === 'head' && c.helmet) {
        c.helmet = 0; armor = 1; limb = -1; dmg = hit.wd && hit.wd.pierce > 1 ? dmg * HELMET.pierceMul : Math.min(HELMET.max, dmg * HELMET.mul);
        this.W.emit('hm', c.id, r2(dx), r2(dz)); if (c.team === 'e') c.ai.stun = Math.max(c.ai.stun || 0, HELMET.stun);
      } else dmg *= arm ? SEVER.armMul : ZONE_MUL[zone];
      // colete: o peito só leva um tranco e solta faísca, até o colete ceder
      if (c.vest > 0 && !arm && VEST.zones.includes(zone)) { const ab = dmg * VEST.absorb; c.vest -= ab; dmg -= ab; armor = c.vest > 0 ? 1 : 2; knock *= .6; }
      // perna: manca (e não corre) até se recuperar
      if (zone === 'legs') { if (!c.leg) c.legSide = limb === 3 ? -1 : 1; c.leg = Math.min(1, (c.leg || 0) + LIMP.perHit); }
      if (hit.wd) { const k = closeBlast(hit.wd, hit.dist); force *= k; knock *= k; }
    }
    dmg = Math.max(1, Math.round(dmg)); const before = c.hp;
    c.hp -= dmg; if (c.team === 'e') this.game.awareness.alert(c, !!src && src.team === 'e', src);
    if (!c.car) { c.x += dx * knock; c.z += dz * knock; collide(c, c.r, this.W.obs); }   // o motorista não sai do banco
    this.W.emit('h', c.id, r2(hx), r2(hz), r2(dx), r2(dz), src ? src.id : 0, dmg, zone ? ZONE_ID[zone] : -1, r2(hit ? hit.h : 1.1), armor, r2(force));
    this.pauseRegen(c); c.lastSrc = src; c.lastZone = zone;
    if (c.hp <= 0) {
      if (this.canGoDown(c, zone, dmg - before, force)) this.goDown(c, dx, dz, src, false, force);
      else this.kill(c, dx, dz, src, force);
    } else if (c.kind === 'civ' && !c.down && can(c, 'cair_ferido')) this.goDown(c, dx, dz, src, true);   // civil atingido cai e rasteja
    else this.wallStagger(c, dx, dz, dmg, force);
    if (limb >= 0 && this.cuts(src)) { c.lim[limb] += raw * (src ? val(src, 'arrancar', 'forca', 1) : 1); if (c.lim[limb] >= limbHp(limb) * val(c, limbAbility(limb), 'resistencia', 1) * (c.dead ? SEVER.dead : 1)) this.sever(c, limb, dx, dz, src, force, raw > 60); }
  }

  /* ---------- desmembramento (regras em shared/wounds.js) ---------- */
  cuts(src) { return !src || can(src, 'arrancar'); }
  // high: arranca na raiz (ombro, quadril); senão no cotovelo ou joelho
  sever(c, i, dx, dz, src, force = 3, high = false) {
    const bit = 1 << i; if (c.gone & bit || c.god || !can(c, limbAbility(i))) return false;
    if (!c.dead && (c.team !== 'e' || i === 0 || val(c, limbAbility(i), 'quando', 'vivo') === 'morte')) return false;
    c.gone |= bit; this.W.emit('gb', c.id, i, high ? 1 : 0, r2(dx), r2(dz), r2(force)); if (c.dead) return true;
    if (bit & LEG_BITS) {
      c.knock = 0; c.leg = 1;
      if (c.inf && !can(c, 'sem_perna')) this.kill(c, dx, dz, src, force); else if (c.inf) { c.down = c.crawl = true; c.ai.stun = .7; } else if (!can(c, 'cair_ferido')) this.kill(c, dx, dz, src, force); else if (!c.down) this.goDown(c, dx, dz, src, true, force); else c.bleed = DOWN.gunman.bleed;
    } else if (!c.inf) {
      this.game.loot.dropWeapon(c, dx, dz); c.disarmed = true; c.rl = 0; c.bleed = Math.max(c.bleed, SEVER.bleed); c.ai.stun = .5; this.game.bark(c, 'Meu braço!', 0);
    } else if (!can(c, 'sem_braco')) { c.disarmed = true; c.bleed = Math.max(c.bleed, SEVER.bleed * 3); }
    return true;
  }
  // escopeta colada que matou: leva junto o que estava na mira
  tear(c, zone, dx, dz, force, src = null) {
    if (!this.cuts(src)) return;
    const side = Math.random() < .5 ? 0 : 1, first = zone === 'head' ? 0 : zone === 'legs' ? 3 + side : 1 + side;
    this.sever(c, first, dx, dz, null, force, true); if (Math.random() < .35) this.sever(c, zone === 'legs' ? 4 - side : 1 + (1 - side), dx, dz, null, force);
  }
  // explosão: quem morre perto do centro se despedaça; quem sobrevive pode perder uma perna
  blastLimbs(c, dmg, dx, dz, src = null) {
    if (c.god || !this.cuts(src)) return;
    if (!c.dead) { if (dmg > 55 && Math.random() < .3) this.sever(c, 3 + (Math.random() * 2 | 0), dx, dz, null, 7, true); return; }
    let n = dmg > 105 ? 3 : dmg > 70 ? 2 : dmg > 45 ? 1 : 0;
    for (const i of [0, 1, 2, 3, 4].sort(() => Math.random() - .5)) if (n > 0 && this.sever(c, i, dx, dz, null, 8, Math.random() < .6)) n--;
  }
  // ferido demais para ficar de pé, mas ainda não morto: cabeça, explosão e escopeta colada matam na hora
  canGoDown(c, zone, overkill, force) {
    const D = DOWN[downKind(c)]; if (!D || (c.down && !(c.knock > 0)) || c.inf || !can(c, 'cair_ferido')) return false;
    if (zone === 'head' || overkill > DOWN.maxOverkill || force >= DOWN.maxForce) return false;
    return c.forceDown || Math.random() < D.chance;   // forceDown: boneco de teste (DEV)
  }
  goDown(c, dx, dz, src, keepHp = false, force = 3) {
    const D = DOWN[downKind(c)]; c.down = true; c.knock = 0; c.hp = keepHp ? Math.min(c.hp, D.hp) : D.hp; c.bleed = D.bleed;
    c.crouch = c.prone = false; c.sprint = false; c.jump = c.slide = 0; c.vault = c.zip = c.lad = null; c.ai.stun = 0;
    c.x += dx * .35; c.z += dz * .35; collide(c, c.r, this.W.obs);
    this.W.emit('dn', c.id, r2(dx), r2(dz), src ? src.id : 0, r2(force));
    if (c.kind === 'player') { const p = this.game.players.get(c.pid); if (p && !p.inventory.armed) this.game.items.equip(p, p.inventory.current.id); if (p) this.game.toastAll(`${p.name} está caído: E perto dele para levantar`, p); }
    else if (c.kind === 'ally') this.game.bark(c, 'Fui atingido!', 0);
    else if (c.kind === 'civ') this.game.bark(c, 'Socorro!', 0);
  }
  // arremessado vivo: voa, cai de costas e (se não estiver gravemente ferido) levanta depois de uns segundos
  knockdown(c, dx, dz, src, force) {
    if (c.dead || c.god || c.kind === 'player') return;
    c.fly = { vx: dx * force, vz: dz * force, spin: 0 }; if (c.bleed > 0 || c.crawl) { this.W.emit('dn', c.id, r2(dx), r2(dz), src ? src.id : 0, r2(force)); return; }
    c.down = true; c.knock = rand(...KNOCK.t); c.crouch = c.prone = false; c.stag = 0; c.ai.stun = 0;
    this.W.emit('dn', c.id, r2(dx), r2(dz), src ? src.id : 0, r2(force));
  }
  revive(c, hp) { c.down = false; c.knock = 0; c.hp = hp; c.bleed = 0; c.leg = Math.max(c.leg || 0, .5); this.W.emit('up', c.id); }
  // empurrado contra a parede: cambaleia, se apoia nela e perde alguns instantes
  wallStagger(c, dx, dz, dmg, force) {
    if (c.down || (force < 5 && dmg < 30)) return;
    for (const o of this.W.obs) {
      if (passable(o) || o.h < (c.y || 0) + 1.2 || (o.y0 || 0) > (c.y || 0) + .5) continue;
      const t = rayBox(c.x, c.z, dx, dz, o); if (t > .95) continue;
      c.stag = .9; this.W.emit('wl', c.id, r2(c.x + dx * t), r2(c.z + dz * t)); return;
    }
  }
  // pousou depois de cair h metros: barulho, dano e perna machucada, ou a morte (limites em shared/wounds.js). v: na água, só o respingo
  landed(c) {
    const h = c.fell || 0, v = c.splash || 0; c.fell = c.splash = 0; if (c.dead || c.car) return;
    if (v > 1) { this.W.emit('sp', r2(c.x), r2(c.z), r2(v)); this.game.awareness.noise(c.x, c.z, 4 + v, c, 'passo'); return; }
    if (h < 1) return; this.W.emit('fl', c.id, r2(h)); this.game.awareness.noise(c.x, c.z, 3 + h * 2, c, 'passo');
    const H = fallHarm(h); if (!H || c.god) return; c.lastZone = 'legs';
    if (H.die) { c.hp = 0; if (c.kind === 'player') this.game.toastAll('Caiu de muito alto'); return this.kill(c, 0, 0, null, .5); }
    if (!c.leg) c.legSide = Math.random() < .5 ? -1 : 1; c.leg = Math.min(1, Math.max(c.leg || 0, H.leg));
    this.hurt(c, H.dmg, 0, 0, null, c.x, c.z, 0, 1);
  }
  burn(c, d) {
    if (c.dead || c.team === 'n' || c.swim || c.wade || c.sunk) return;   // na água não queima
    c.hp -= c.car ? d * DRIVE.soft : d; if (c.team === 'e') this.game.awareness.alert(c);
    this.W.emit('u', c.id); this.pauseRegen(c);
    if (c.kind === 'ally') this.game.bark(c, 'Tô pegando fogo!', 5);
    if (c.hp <= 0) this.kill(c, rand(-1, 1), rand(-1, 1), null, 1.5);
  }
  // sem saber nadar, o ar acaba e depois a vida (DROWN em shared/movement.js; por classe, na habilidade nadar). true = morreu agora
  drown(c, dt) {
    if (!drowning(c, this.W.obs)) { c.air = Math.min(1, (c.air ?? 1) + dt / DROWN.back); return false; }
    c.air = Math.max(0, (c.air ?? 1) - dt / Math.max(.1, lack(c, 'nadar', 'ar', DROWN.air))); if (c.air > 0 || c.god) return false;
    c.hp -= lack(c, 'nadar', 'dano', DROWN.dmg) * dt; this.pauseRegen(c); if (this.W.t >= (c.gaspT || 0)) { c.gaspT = this.W.t + .6; this.W.emit('u', c.id); }
    if (c.hp > 0) return false; c.lastZone = null; const p = c.kind === 'player' && this.game.players.get(c.pid); if (p) this.game.toastAll(`${p.name} se afogou`); this.kill(c, 0, 0, null, 0); return true;
  }
  pauseRegen(c) { if (c.kind === 'player') { const p = this.game.players.get(c.pid); if (p) p.regenT = val(c, 'regenerar', 'espera', HEAL.wait); } }
  kill(c, dx, dz, src, force) {
    const W = this.W, wasDown = c.down ? 1 : 0; c.dead = true; c.down = false; c.bleed = 0; c.byNpc = !!src && src.team === 'e';
    c.fly = { vx: dx * force, vz: dz * force, spin: rand(-1, 1) * force * .8 };   // o servidor só desliza o corpo; o ragdoll é do cliente
    W.emit('k', c.id, r2(dx), r2(dz), r2(force), src ? src.id : 0, c.lastZone ? ZONE_ID[c.lastZone] : -1, wasDown);
    if (c.team === 'e') {
      if (!c.byNpc) W.kills++; if (src && src.kind === 'player') { const p = this.game.players.get(src.pid); if (p) p.kills++; }
      this.game.loot.dropWeapon(c, dx, dz); const drop = rollLoot(LOOT.enemyDrop); if (drop) this.game.loot.spawn(drop, c.x, c.z);
    } else if (c.kind === 'ally') this.game.toastAll('Aliado abatido');
    if (c.kind === 'player') { const p = this.game.players.get(c.pid); if (p) { p.respawn = 8; this.game.toastAll(`${p.name} caiu`, p); } }
  }

  /* ---------- props (Destructible) ---------- */
  // o dano depende do material: bala quase não arranha concreto, explosão derruba tijolo, vidro estoura com qualquer coisa
  damageProp(o, dmg, dx = 0, dz = 0, kind = 'bullet') {
    if (o.hp === Infinity || o.dead) return; const d = dmg * dmgMul(o, kind); if (d <= 0) return; o.hp -= d;
    const T = propType(o); if (T.ignitesBelow && o.hp < T.ignitesBelow) this.game.fire.ignite(o, 999);
    if (o.hp <= 0) this.destroyProp(o, dx, dz);
  }
  // poste ou árvore tombando: escolhe para onde (mais ou menos na direção da pancada) e machuca quem estiver embaixo na hora da queda
  fall(o, dx, dz) {
    const W = this.W, a = (dx || dz ? Math.atan2(dx, dz) : rand(-Math.PI, Math.PI)) + rand(-.35, .35), sx = Math.sin(a), sz = Math.cos(a), H = (o.h - (o.y0 || 0)) * .95;
    if (H > 2) W.later(FALL_T, () => {
      for (const c of [...W.chars]) {
        if (c.dead || c.car || Math.abs((c.y || 0) - (o.y0 || 0)) > 1) continue; const t = (c.x - o.x) * sx + (c.z - o.z) * sz, s = (c.x - o.x) * sz - (c.z - o.z) * sx;
        if (t < .4 || t > H || Math.abs(s) > c.r + .2 || !los(o.x, o.z, c.x, c.z, W.obs)) continue; const k = Math.sign(s) || 1; this.hurt(c, 35, sz * k, -sx * k, null, c.x, c.z, .2, 4); this.knockdown(c, sz * k, -sx * k, null, 2);
      }
    });
    return [sx, sz];
  }
  // v: velocidade de quem o derrubou (carro); o que tomba (falls) cai mais depressa
  destroyProp(o, dx = 0, dz = 0, v = 0) {
    const W = this.W, T = propType(o); if (o.dead) return; o.dead = true; W.removeProp(o); if (o.drv) this.game.vehicles.release(o);
    for (const child of [...W.obs]) if (child.parentId === o.id) this.destroyProp(child, dx, dz, v);
    if (o.held > 0) { const c = W.chars.find(q => q.carry === o); if (c) c.carry = null; } else if (!o.held) this.game.carry.topple(o);
    if (T.falls === 'post' && !o.tilt) [dx, dz] = this.fall(o, dx, dz);
    W.emit('d', o.id, r2(dx), r2(dz), r2(v)); this.game.awareness.noise(o.x, o.z, 14, null, 'impacto');
    this.game.fire.detach(o, T.leavesWreck);
    for (const q of [...W.obs]) if (q.t === 'furniture' && q.y0 > .5 && Math.abs(q.y0 - o.h) < .15 && boxDist(o, q.x, q.z) === 0) this.destroyProp(q, dx, dz);   // o que estava em cima cai junto (caixa registradora)
    if (T.explosive) W.later(T.explosive.delay, () => {
      const e = T.explosive; this.game.explosions.explode(o.x, o.z, e.r, e.dmg, null, e.scale);
      if (T.leavesWreck) { const turned = o.yaw !== undefined, wr = { id: W.ids.prop++, x: o.x, z: o.z, w: (turned ? o.hw * 2 : o.w) * .95, d: (turned ? o.hd * 2 : o.d) * .95, h: o.h > 1.6 ? r2(o.h * .92) : .9, t: 'wreck', hp: Infinity, vs: o.vs, y0: 0, rot: turned ? 0 : o.rot, model: o.model }; if (o.tilt) { const [tx, tz, r, H] = o.tilt, [lw, ld] = r & 1 ? [o.baseD, o.baseW] : [o.baseW, o.baseD]; Object.assign(wr, { w: lw * .95, d: ld * .95, h: H > 1.6 ? r2(H * .92) : .9 }); tiltProp(wr, [tx, tz], o.yaw); } else if (turned) placeCar(wr, o.x, o.z, o.yaw); W.obs.push(wr); W.emit('o+', propRow(wr)); }
      if (T.fireOnDestroy) this.game.fire.add(o.x, o.z, T.fireOnDestroy.t, T.fireOnDestroy.s);
    });
  }
}

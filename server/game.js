// Simulação autoritária: o servidor decide movimento, tiros, dano, IA, explosões, destruição e fogo.
import { WD, WIDS, ORDER, GR, G, START, ZONES, PI, TAU, genWorld, collide, rayBox, rayCircle, los, boxDist, angDiff, turn, move, stepPlayer } from '../shared/core.js';

const R = (a, b) => a + Math.random() * (b - a);
const pick = a => a[Math.random() * a.length | 0];
const r2 = v => Math.round(v * 100) / 100;
const clamp1 = v => Math.max(-1, Math.min(1, +v || 0));
const KIND = { player: 0, enemy: 1, civ: 2, ally: 3 };
const FLAM = { shelf: 1, crate: 1, car: 1 };
const MAX_PLAYERS = 8;

export class Game {
  constructor(io) { this.io = io; this.players = new Map(); this.pidN = 1; this.reset(); }

  /* ---------- ciclo de partida ---------- */
  reset() {
    const w = this.world = genWorld(Math.random() * 1e9 | 0);
    this.obs = w.obs.map(o => ({ ...o })); this.nextObs = w.nextObs; this.nextPk = w.nextPk;
    this.chars = []; this.cid = 1;
    this.pickups = new Map(w.pickups.map(p => [p.id, { ...p }]));
    this.caches = w.caches.map(c => ({ ...c, open: false }));
    this.grenades = []; this.rockets = []; this.fires = []; this.delayed = []; this.ev = [];
    this.gid = 1; this.fid = 1; this.t = 0; this.state = 'play'; this.endT = 0; this.kills = 0;
    for (const e of w.enemies) { const c = this.mkChar('e', e.x, e.z, e.hp, 'enemy'); c.ang = e.ang; c.ai.idle = true; }
    for (const n of w.neutrals) { const c = this.mkChar('n', n.x, n.z, 80, 'civ'); c.ang = R(0, TAU); }
    for (const p of this.players.values()) { p.scrap = 0; this.spawnPlayer(p); }
    for (const p of this.players.values()) p.sock.emit('init', this.initFor(p));
  }
  mkChar(team, x, z, hp, kind) {
    const c = { id: this.cid++, team, kind, x, z, ang: 0, hp, max: hp, dead: false, r: .42, cd: 0, mag: 24, rl: 0, bark: 0, roll: 0, rollCd: 0, ai: { lx: x, lz: z } };
    this.chars.push(c); return c;
  }
  spawnPlayer(p, x = START.x + R(-2, 2), z = START.z + R(-1, 1)) {
    const c = this.mkChar('p', x, z, 100, 'player'); c.pid = p.id; c.ang = PI;
    Object.assign(p, { char: c, inv: [{ id: 'pistol', mag: 12, res: Infinity }, { id: 'smg', mag: 32, res: 96 }], cur: 0, reloadT: 0, gren: 3, grenCd: 0, inputs: [], firing: false, respawn: 0, regenT: 0, aim: PI });
  }
  initFor(p) {
    const col = c => c.pid ? (this.players.get(c.pid)?.col ?? 0) : 0;
    return {
      you: p.id, char: p.char.id, exit: this.world.exit, carpets: this.world.carpets,
      obs: this.obs.map(o => [o.id, o.x, o.z, o.w, o.d, o.h, o.t, o.vs]),
      pickups: [...this.pickups.values()].map(k => [k.id, k.kind, k.x, k.z]),
      caches: this.caches.map(c => [c.id, c.open ? 1 : 0]),
      fires: this.fires.map(f => [f.id, f.x, f.z, f.s]),
      dead: this.chars.filter(c => c.dead).map(c => [c.id, r2(c.x), r2(c.z), r2(c.ang), KIND[c.kind], col(c)]),
      roster: this.roster()
    };
  }
  roster() { return [...this.players.values()].map(p => [p.id, p.name, p.col, p.char ? p.char.id : 0]); }
  join(sock, name) {
    if (this.players.size >= MAX_PLAYERS) { sock.emit('full'); return null; }
    const used = new Set([...this.players.values()].map(p => p.col));
    let col = 0; while (used.has(col)) col++;
    const p = { id: this.pidN++, sock, name: String(name || 'Jogador').replace(/[^\p{L}\p{N} _-]/gu, '').slice(0, 16) || 'Jogador', col, scrap: 0, seq: 0 };
    this.players.set(p.id, p);
    // entra perto de alguém vivo, se houver
    const mate = [...this.players.values()].find(q => q !== p && q.char && !q.char.dead);
    this.spawnPlayer(p, mate ? mate.char.x + R(-1.5, 1.5) : undefined, mate ? mate.char.z + R(-1.5, 1.5) : undefined);
    sock.emit('init', this.initFor(p));
    this.io.emit('roster', this.roster());
    this.toastAll(`${p.name} entrou`, p);
    return p;
  }
  leave(p) {
    this.players.delete(p.id);
    if (p.char) { const i = this.chars.indexOf(p.char); if (i >= 0) this.chars.splice(i, 1); this.ev.push(['rm', p.char.id]); }
    for (const c of this.chars) if (c.owner === p.id) c.owner = 0;
    this.io.emit('roster', this.roster());
    this.toastAll(`${p.name} saiu`);
  }
  toastAll(t, except) { for (const q of this.players.values()) if (q !== except) q.sock.emit('toast', t); }
  input(p, a) {
    if (!a || typeof a !== 'object' || p.inputs.length > 40) return;
    p.inputs.push({ s: a.s | 0, dt: Math.min(.1, Math.max(0, +a.dt || 0)), mx: clamp1(a.mx), mz: clamp1(a.mz), a: Number.isFinite(+a.a) ? +a.a : 0, f: !!a.f, r: !!a.r });
  }
  action(p, a) {
    if (!a || this.state !== 'play' || !p.char || p.char.dead) return;
    if (a.k === 'rl') this.reload(p);
    else if (a.k === 'sw') { const n = p.inv.length; if (n < 2) return; p.cur = Number.isInteger(a.i) && a.i >= 0 && a.i < n ? a.i : (p.cur + 1) % n; p.reloadT = 0; }
    else if (a.k === 'gr') {
      if (p.gren <= 0 || p.grenCd > 0) return; p.gren--; p.grenCd = .5;
      const c = p.char; let dx = (+a.x || 0) - c.x, dz = (+a.z || 0) - c.z; const d = Math.hypot(dx, dz) || 1, k = Math.min(13, Math.max(2, d)) / d;
      c.ang = Math.atan2(dx, dz); this.throwGrenade(c, c.x + dx * k, c.z + dz * k);
    }
    else if (a.k === 'it') this.interact(p);
  }
  reload(p) { const w = p.inv[p.cur]; if (p.reloadT > 0 || w.mag >= WD[w.id].mag || w.res <= 0) return; p.reloadT = WD[w.id].rl; }

  /* ---------- combate ---------- */
  cast(ox, oz, dx, dz, max, sh, skip) {
    let t = max, hc = null, ho = null;
    for (const o of this.obs) { const tt = rayBox(ox, oz, dx, dz, o); if (tt < t) { t = tt; ho = o; } }
    for (const c of this.chars) {
      if (c.dead || c === sh || c.team === sh.team || c.team === 'n' || (skip && skip.has(c))) continue;
      const tt = rayCircle(ox, oz, dx, dz, c.x, c.z, c.r); if (tt < t) { t = tt; hc = c; ho = null; }
    }
    return { t, c: hc, o: ho };
  }
  fire(c, wd, wid) {
    const a = c.ang, s = Math.sin(a), co = Math.cos(a), gl = wd.len || .75, mx = c.x + .1 * co + (.2 + gl) * s, mz = c.z - .1 * s + (.2 + gl) * co;
    this.ev.push(['f', c.id, WIDS.indexOf(wid), r2(mx), r2(mz), r2(a)]);
    if (wd.rocket) { this.rockets.push({ id: this.gid++, x: mx, z: mz, dx: s, dz: co, v: 8, src: c, t: 2.5 }); }
    else for (let i = 0; i < wd.pel; i++) {
      const aa = a + (Math.random() - .5) * 2 * wd.sp, dx = Math.sin(aa), dz = Math.cos(aa);
      let ox = c.x, oz = c.z, left = wd.pierce || 1, trav = 0, ex = ox, ez = oz, hit = 0; const skip = new Set();
      for (; ;) {
        const h = this.cast(ox, oz, dx, dz, 42 - trav, c, skip); ex = ox + dx * h.t; ez = oz + dz * h.t;
        if (h.c) { hit = 1; this.hurt(h.c, wd.dmg, dx, dz, c, ex, ez, wd.knock || .05, wd.force || 2.5); skip.add(h.c); if (--left > 0) { trav += h.t; ox = ex; oz = ez; continue; } }
        else if (h.o) { hit = h.o.t; this.damageObs(h.o, wd.dmg, dx, dz); }
        break;
      }
      this.ev.push(['s', r2(mx), r2(mz), r2(ex), r2(ez), wd.tr || 1, hit, r2(dx), r2(dz)]);
    }
    if (c.team === 'p') this.noise(c.x, c.z, wd.noise || 16);
  }
  noise(x, z, r) { for (const e of this.chars) if (e.team === 'e' && !e.dead && e.ai.idle && Math.hypot(e.x - x, e.z - z) < r) this.alertE(e); }
  hurt(c, dmg, dx, dz, src, hx, hz, knock = .05, force = 2.5) {
    if (c.dead || (c.kind === 'player' && c.roll > 0)) return;
    c.hp -= dmg; if (c.team === 'e') this.alertE(c);
    c.x += dx * knock; c.z += dz * knock; collide(c, c.r, this.obs);
    this.ev.push(['h', c.id, r2(hx), r2(hz), r2(dx), r2(dz), src ? src.id : 0]);
    if (c.kind === 'player') { const p = this.players.get(c.pid); if (p) p.regenT = 4; }
    if (c.hp <= 0) this.kill(c, dx, dz, src, force);
  }
  burn(c, d) {
    if (c.dead || c.team === 'n' || (c.kind === 'player' && c.roll > 0)) return;
    c.hp -= d; if (c.team === 'e') this.alertE(c);
    this.ev.push(['u', c.id]);
    if (c.kind === 'player') { const p = this.players.get(c.pid); if (p) p.regenT = 4; }
    if (c.kind === 'ally') this.bark(c, 'Tô pegando fogo!', 5);
    if (c.hp <= 0) this.kill(c, R(-1, 1), R(-1, 1), null, 1.5);
  }
  kill(c, dx, dz, src, force) {
    c.dead = true; c.fly = { vx: dx * force, vz: dz * force, spin: R(-1, 1) * force * .8 };
    this.ev.push(['k', c.id, r2(dx), r2(dz), r2(force), src ? src.id : 0]);
    if (c.team === 'e') {
      this.kills++; if (src && src.kind === 'player') { const p = this.players.get(src.pid); if (p) p.kills = (p.kills || 0) + 1; }
      const r = Math.random(); this.addPickup(r < .35 ? 'ammo' : r < .45 ? 'med' : r < .55 ? 'grenade' : 'scrap', c.x, c.z);
    } else if (c.kind === 'ally') this.toastAll('Aliado abatido');
    if (c.kind === 'player') { const p = this.players.get(c.pid); if (p) { p.respawn = 8; this.toastAll(`${p.name} caiu`, p); } }
  }
  alertE(e) {
    if (!e.ai.idle) return; e.ai.idle = false; this.ev.push(['a', e.id]);
    for (const o of this.chars) if (o.team === 'e' && !o.dead && o.ai.idle && Math.hypot(o.x - e.x, o.z - e.z) < 10) this.alertE(o);
  }
  bark(c, t, cd = 4) { if (c.bark > 0) return; c.bark = cd; this.ev.push(['b', c.id, t]); }

  /* ---------- destruição e fogo ---------- */
  ignite(o, t = R(7, 11)) {
    if (o.burn || o.dead || this.fires.length > 28) return; o.burn = 1;
    const f = { id: this.fid++, x: o.x, z: o.z, t, s: Math.min(1.5, Math.max(.7, Math.max(o.w, o.d) / 3.5)), o };
    this.fires.push(f); this.ev.push(['f+', f.id, r2(f.x), r2(f.z), r2(f.s)]);
  }
  addFire(x, z, t, s) { const f = { id: this.fid++, x, z, t, s }; this.fires.push(f); this.ev.push(['f+', f.id, r2(x), r2(z), r2(s)]); }
  damageObs(o, dmg, dx = 0, dz = 0) {
    if (o.hp === Infinity || o.dead) return; o.hp -= dmg;
    if (o.t === 'car' && o.hp < 160) this.ignite(o, 999);
    if (o.hp <= 0) this.destroyObs(o, dx, dz);
  }
  destroyObs(o, dx = 0, dz = 0) {
    if (o.dead) return; o.dead = true; const i = this.obs.indexOf(o); if (i >= 0) this.obs.splice(i, 1);
    this.ev.push(['d', o.id, r2(dx), r2(dz)]); this.noise(o.x, o.z, 14);
    for (const f of this.fires) if (f.o === o) { f.o = null; f.t = o.t === 'car' ? 0 : Math.min(f.t, 4); }
    if (o.t === 'barrel') this.delayed.push({ t: .06, f: () => this.explode(o.x, o.z, 4.2, 120, null, 1.1) });
    if (o.t === 'car') this.delayed.push({
      t: .05, f: () => {
        this.explode(o.x, o.z, 5.5, 150, null, 1.5);
        const wr = { id: this.nextObs++, x: o.x, z: o.z, w: o.w * .95, d: o.d * .95, h: .9, t: 'wreck', hp: Infinity, vs: 1 };
        this.obs.push(wr); this.ev.push(['o+', [wr.id, wr.x, wr.z, wr.w, wr.d, wr.h, wr.t, wr.vs]]);
        this.addFire(o.x, o.z, 8, 1.2);
      }
    });
  }
  throwGrenade(c, tx, tz) {
    const sx = c.x + Math.sin(c.ang) * .4, sz = c.z + Math.cos(c.ang) * .4, sy = 1.4, d = Math.hypot(tx - sx, tz - sz), T = .35 + d * .05;
    this.grenades.push({ id: this.gid++, x: sx, y: sy, z: sz, vx: (tx - sx) / T, vz: (tz - sz) / T, vy: (.13 - sy + .5 * G * T * T) / T, t: 1.9, src: c });
    this.ev.push(['g', c.id]);
    if (c.team === 'e') for (const a of this.chars) if (a.kind === 'ally' && !a.dead && Math.hypot(a.x - tx, a.z - tz) < 7) { a.bark = 0; this.bark(a, 'Granada!', 2); }
  }
  explode(x, z, r = GR, dmg = 130, src = null, sc = 1) {
    this.ev.push(['x', r2(x), r2(z), r2(r), r2(sc)]);
    for (const c of this.chars) {
      const d = Math.hypot(c.x - x, c.z - z); if (d > r) continue;
      const ux = d > .01 ? (c.x - x) / d : R(-1, 1), uz = d > .01 ? (c.z - z) / d : R(-1, 1);
      if (c.dead) { if (c.fly) { c.fly.vx += ux * 8; c.fly.vz += uz * 8; } continue; }
      if (c.team === 'n') continue; if (d > 1.2 && !los(x, z, c.x, c.z, this.obs)) continue;
      this.hurt(c, dmg * Math.pow(1 - d / r, .6) + 5, ux, uz, src, c.x, c.z, .6 * (1 - d / r), 9);
    }
    for (const o of [...this.obs]) {
      if (o.hp === Infinity) continue; const d = boxDist(o, x, z);
      if (d < r) { const ux = o.x - x, uz = o.z - z, l = Math.hypot(ux, uz) || 1; if (FLAM[o.t] && d < r * .8) this.ignite(o); this.damageObs(o, 160 * (1 - d / r), ux / l, uz / l); }
    }
    this.noise(x, z, 26);
  }

  /* ---------- itens ---------- */
  addPickup(kind, x, z) { const p = { id: this.nextPk++, kind, x, z }; this.pickups.set(p.id, p); this.ev.push(['p+', p.id, kind, r2(x), r2(z)]); }
  collect(p, k) {
    const toast = t => p.sock.emit('toast', t);
    if (k.kind === 'scrap') { const n = 2 + (Math.random() * 4 | 0); p.scrap += n; toast(`+${n} de sucata`); }
    else if (k.kind === 'med') { if (p.char.hp >= 100) return false; p.char.hp = Math.min(100, p.char.hp + 40); toast('+40 de vida'); }
    else if (k.kind === 'ammo') { for (const w of p.inv) if (w.res !== Infinity) w.res += WD[w.id].mag * 2; toast('Munição'); }
    else if (k.kind === 'grenade') { p.gren += 2; toast('+2 granadas'); }
    else if (WD[k.kind]) {
      const have = p.inv.findIndex(w => w.id === k.kind);
      if (have >= 0) p.inv[have].res += WD[k.kind].mag * 2;
      else { p.inv.push({ id: k.kind, mag: WD[k.kind].mag, res: WD[k.kind].res }); p.inv.sort((a, b) => ORDER.indexOf(a.id) - ORDER.indexOf(b.id)); p.cur = p.inv.findIndex(w => w.id === k.kind); p.reloadT = 0; }
      toast('Pegou: ' + WD[k.kind].n);
    }
    this.pickups.delete(k.id); this.ev.push(['p-', k.id]); return true;
  }
  interact(p) {
    const c = p.char;
    for (const n of this.chars) if (n.team === 'n' && !n.dead && Math.hypot(n.x - c.x, n.z - c.z) < 2.4) {
      n.team = 'p'; n.kind = 'ally'; n.owner = p.id; n.bark = 0; this.bark(n, 'Tô contigo!', 0); p.sock.emit('toast', 'Aliado recrutado'); return;
    }
    for (const k of this.caches) if (!k.open && Math.hypot(k.x - c.x, k.z - c.z) < 1.9) {
      k.open = true; this.ev.push(['c', k.id]);
      const n = 2 + (Math.random() * 3 | 0);
      for (let i = 0; i < n; i++) {
        const r = Math.random(), kind = r < .4 ? 'scrap' : r < .6 ? 'ammo' : r < .75 ? 'med' : r < .88 ? 'grenade' : pick(['rifle', 'shotgun', 'smg', 'sniper', 'lmg', 'rpg']);
        const a = R(0, TAU); this.addPickup(kind, k.x + Math.sin(a) * 1.1, k.z + Math.cos(a) * 1.1);
      }
      p.sock.emit('toast', 'Suprimentos encontrados'); return;
    }
  }

  /* ---------- IA ---------- */
  aiEnemy(e, dt) {
    const ai = e.ai;
    if (ai.idle) {
      ai.scan = (ai.scan || R(0, .3)) - dt;
      if (ai.scan <= 0) { ai.scan = .3; for (const c of this.chars) if (c.team === 'p' && !c.dead) { const d = Math.hypot(c.x - e.x, c.z - e.z); if (d < 14 && los(e.x, e.z, c.x, c.z, this.obs)) { this.alertE(e); break; } } }
      ai.look = (ai.look || 0) - dt; if (ai.look <= 0) { ai.look = R(1.5, 4); ai.la = R(0, TAU); }
      e.ang = turn(e.ang, ai.la ?? e.ang, dt * 1.5); return [0, 0];
    }
    let tg = null, bd = 1e9;
    for (const c of this.chars) if (c.team === 'p' && !c.dead) { const d = Math.hypot(c.x - e.x, c.z - e.z); if (d < bd) { bd = d; tg = c; } }
    if (!tg) return [0, 0];
    const dx = (tg.x - e.x) / bd, dz = (tg.z - e.z) / bd, ta = Math.atan2(dx, dz);
    ai.losT = (ai.losT || 0) - dt; if (ai.losT <= 0 || ai.tg !== tg) { ai.los = los(e.x, e.z, tg.x, tg.z, this.obs); ai.losT = .2; ai.tg = tg; }
    let mx = 0, mz = 0;
    for (const g of this.grenades) { const d = Math.hypot(g.x - e.x, g.z - e.z); if (g.src.team !== 'e' && d < GR + .5) { mx = (e.x - g.x) / (d || 1); mz = (e.z - g.z) / (d || 1); e.ang = turn(e.ang, Math.atan2(mx, mz), dt * 8); return [mx * 1.6, mz * 1.6]; } }
    if (ai.detour > 0) { ai.detour -= dt; mx = ai.dx; mz = ai.dz; e.ang = turn(e.ang, Math.atan2(mx, mz), dt * 6); }
    else if (ai.los && bd < 17) {
      const want = ai.range || (ai.range = R(5, 9));
      if (bd > want) { mx = dx; mz = dz; } else if (bd < want - 2) { mx = -dx * .6; mz = -dz * .6; }
      if (ai.str === undefined) ai.str = Math.random() < .5 ? -1 : 1; ai.strT = (ai.strT || 0) - dt; if (ai.strT <= 0) { ai.str *= -1; ai.strT = R(1, 2.5); }
      mx += -dz * ai.str * .5; mz += dx * ai.str * .5; e.ang = turn(e.ang, ta, dt * 5);
      ai.gcd = (ai.gcd ?? R(4, 9)) - dt;
      if (ai.gcd <= 0 && bd > 5 && bd < 14) { ai.gcd = R(9, 16); if (Math.random() < .5) { e.ang = ta; this.throwGrenade(e, tg.x + R(-1.5, 1.5), tg.z + R(-1.5, 1.5)); } }
      if (ai.cd === undefined) ai.cd = R(.6, 1.4); ai.cd -= dt;
      if (ai.cd <= 0 && Math.abs(angDiff(e.ang, ta)) < .25) {
        this.fire(e, WD.enemy, 'enemy'); if (ai.burst === undefined) ai.burst = 2 + (Math.random() * 4 | 0); ai.burst--;
        if (ai.burst <= 0) { ai.burst = undefined; ai.cd = R(.9, 1.8); } else ai.cd = .15;
      }
    }
    else { mx = dx; mz = dz; e.ang = turn(e.ang, Math.atan2(mx, mz), dt * 6); }
    ai.chk = (ai.chk || 0) + dt;
    if (ai.chk > .6) { if (Math.hypot(e.x - ai.lx, e.z - ai.lz) < .35 && (mx || mz) && !(ai.detour > 0)) { const s = Math.random() < .5 ? -1 : 1; ai.dx = -dz * s; ai.dz = dx * s; ai.detour = R(.6, 1.3); } ai.lx = e.x; ai.lz = e.z; ai.chk = 0; }
    return [mx, mz];
  }
  aiAlly(a, dt, slot) {
    const ai = a.ai; ai.losT = (ai.losT || 0) - dt; a.bark -= dt;
    let owner = this.players.get(a.owner);
    if (!owner || !owner.char || owner.char.dead) owner = [...this.players.values()].filter(p => p.char && !p.char.dead).sort((p, q) => Math.hypot(p.char.x - a.x, p.char.z - a.z) - Math.hypot(q.char.x - a.x, q.char.z - a.z))[0];
    if (ai.losT <= 0) {
      ai.losT = .25; const had = ai.tg; ai.tg = null; let bd = 18;
      for (const c of this.chars) { if (c.team !== 'e' || c.dead) continue; const d = Math.hypot(c.x - a.x, c.z - a.z); if ((!c.ai.idle || d < 10) && d < bd && los(a.x, a.z, c.x, c.z, this.obs)) { bd = d; ai.tg = c; } }
      if (ai.tg && !had) this.bark(a, 'Contato!', 6);
    }
    if (ai.tg && ai.tg.dead) ai.tg = null;
    let mx = 0, mz = 0;
    if (owner) {
      const pc = owner.char, s = Math.sin(owner.aim), c = Math.cos(owner.aim), side = slot % 2 ? 1 : -1;
      const tx = pc.x - s * 1.8 + c * 1.6 * side, tz = pc.z - c * 1.8 - s * 1.6 * side;
      mx = tx - a.x; mz = tz - a.z; const d = Math.hypot(mx, mz);
      if (d < 1) { mx = 0; mz = 0; } else { mx /= d; mz /= d; if (d < 3) { mx *= .6; mz *= .6; } }
    }
    for (const g of this.grenades) { const gd = Math.hypot(g.x - a.x, g.z - a.z); if (g.src.team === 'e' && gd < GR + .5) { mx = (a.x - g.x) / (gd || 1); mz = (a.z - g.z) / (gd || 1); } }
    if (a.rl > 0) { a.rl -= dt; if (a.rl <= 0) a.mag = 24; }
    else if (ai.tg) {
      const ta = Math.atan2(ai.tg.x - a.x, ai.tg.z - a.z); a.ang = turn(a.ang, ta, dt * 6); a.cd -= dt;
      if (a.cd <= 0 && Math.abs(angDiff(a.ang, ta)) < .2) { this.fire(a, WD.ally, 'ally'); a.cd = R(.22, .4); if (--a.mag <= 0) { a.rl = 1.6; a.bark = 0; this.bark(a, 'Recarregando!', 3); } }
    }
    if (!ai.tg && (mx || mz)) a.ang = turn(a.ang, Math.atan2(mx, mz), dt * 6);
    return [mx, mz];
  }

  /* ---------- tick ---------- */
  tick(dt) {
    this.t += dt;
    if (this.state !== 'play') { this.endT -= dt; if (this.endT <= 0) { this.reset(); return; } }
    const live = [...this.players.values()];
    for (const p of live) {
      const c = p.char; p.bank = Math.min(.35, (p.bank || 0) + dt);
      for (const inp of p.inputs) {
        p.seq = inp.s; p.firing = inp.f; p.aim = inp.a;
        if (c.dead || this.state !== 'play') continue;
        const d = Math.min(inp.dt, p.bank); p.bank -= d; if (d <= 0) continue;
        c.slow = WD[p.inv[p.cur].id].slow || 1; stepPlayer(c, inp, d, this.obs); c.ang = inp.a;
      }
      p.inputs.length = 0;
      if (c.dead) { p.respawn -= dt; if (p.respawn <= 0 && this.state === 'play') this.respawn(p); continue; }
      if (this.state !== 'play') continue;
      const w = p.inv[p.cur], wd = WD[w.id]; c.cd -= dt; p.grenCd -= dt;
      if (p.reloadT > 0) { p.reloadT -= dt; if (p.reloadT <= 0) { const take = Math.min(wd.mag - w.mag, w.res); w.mag += take; if (w.res !== Infinity) w.res -= take; } }
      else if (p.firing && !(c.roll > 0)) { while (c.cd <= 0) { if (w.mag > 0) { this.fire(c, wd, w.id); w.mag--; c.cd += wd.rate; } else { this.reload(p); break; } } }
      if (!p.firing || p.reloadT > 0) c.cd = Math.max(c.cd, 0);
      p.regenT -= dt; if (p.regenT <= 0 && c.hp < 100) c.hp = Math.min(100, c.hp + 3 * dt);
      for (const k of [...this.pickups.values()]) if (Math.hypot(k.x - c.x, k.z - c.z) < 1.1) this.collect(p, k);
      if (Math.hypot(c.x - this.world.exit.x, c.z - this.world.exit.z) < 2) this.end(true, p);
    }
    if (this.state === 'play' && live.length && live.every(p => p.char.dead)) this.end(false);
    let slot = {};
    for (const c of this.chars) {
      if (c.dead) {
        const f = c.fly; if (f && Math.abs(f.vx) + Math.abs(f.vz) > .02) {
          c.x += f.vx * dt; c.z += f.vz * dt; const k = Math.max(0, 1 - dt * 2.2); f.vx *= k; f.vz *= k; collide(c, .3, this.obs); c.ang += f.spin * dt; f.spin *= Math.max(0, 1 - dt * 3);
        }
        continue;
      }
      if (this.state !== 'play') continue;
      if (c.team === 'e') { const [mx, mz] = this.aiEnemy(c, dt); move(c, mx, mz, 2.6, dt, this.obs); }
      else if (c.kind === 'ally') { slot[c.owner] = (slot[c.owner] || 0) + 1; const [mx, mz] = this.aiAlly(c, dt, slot[c.owner]); move(c, mx, mz, 4, dt, this.obs); }
      else if (c.team === 'n') {
        let best = null, bd = 6; for (const p of live) if (!p.char.dead) { const d = Math.hypot(p.char.x - c.x, p.char.z - c.z); if (d < bd) { bd = d; best = p.char; } }
        if (best) c.ang = turn(c.ang, Math.atan2(best.x - c.x, best.z - c.z), dt * 3);
      }
    }
    for (let i = 0; i < this.chars.length; i++) {
      const a = this.chars[i]; if (a.dead) continue;
      for (let j = i + 1; j < this.chars.length; j++) {
        const b = this.chars[j]; if (b.dead) continue;
        const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz), m = a.r + b.r;
        if (d > 0 && d < m) { const k = (m - d) / d / 2; a.x -= dx * k; a.z -= dz * k; b.x += dx * k; b.z += dz * k; }
      }
    }
    this.updateWorld(dt);
    this.send();
  }
  respawn(p) {
    const mate = [...this.players.values()].find(q => q !== p && !q.char.dead);
    const old = p.char; const sc = p.scrap, kl = p.kills;
    this.spawnPlayer(p, mate ? mate.char.x + R(-1.5, 1.5) : undefined, mate ? mate.char.z + R(-1.5, 1.5) : undefined);
    p.scrap = sc; p.kills = kl; old.pid = p.id;
    p.sock.emit('you', p.char.id); this.io.emit('roster', this.roster());
  }
  end(win, who) {
    this.state = win ? 'win' : 'lose'; this.endT = win ? 9 : 7;
    const stats = [...this.players.values()].map(p => `${p.name}: ${p.scrap} de sucata, ${p.kills || 0} abates`).join(' · ');
    this.ev.push(['end', win ? 1 : 0, win ? `${who.name} chegou à extração. ${stats}` : `O esquadrão caiu. ${stats}`]);
  }
  updateWorld(dt) {
    for (let i = this.delayed.length - 1; i >= 0; i--) { const d = this.delayed[i]; d.t -= dt; if (d.t <= 0) { this.delayed.splice(i, 1); d.f(); } }
    for (let i = this.fires.length - 1; i >= 0; i--) {
      const f = this.fires[i]; f.t -= dt;
      if (f.t <= 0) { if (f.o) f.o.burn = 0; this.fires.splice(i, 1); this.ev.push(['f-', f.id]); continue; }
      f.tick = (f.tick || 0) + dt;
      if (f.tick > .4) {
        f.tick = 0; const rr = 1 + f.s;
        for (const c of this.chars) if (!c.dead && Math.hypot(c.x - f.x, c.z - f.z) < rr) this.burn(c, 7);
        if (f.o) this.damageObs(f.o, f.o.t === 'car' ? 12 : 9);
        if (Math.random() < .12) for (const o of this.obs) if (!o.burn && o.hp !== Infinity && boxDist(o, f.x, f.z) < 1.6 + f.s) { if (o.t === 'barrel') this.damageObs(o, 40); else if (FLAM[o.t]) this.ignite(o); break; }
      }
    }
    for (let i = this.grenades.length - 1; i >= 0; i--) {
      const g = this.grenades[i]; g.vy -= G * dt;
      const nx = g.x + g.vx * dt, nz = g.z + g.vz * dt, ny = g.y + g.vy * dt; let bx = false, bz = false;
      for (const o of this.obs) { if (ny > o.h) continue; if (Math.abs(nx - o.x) < o.w / 2 + .13 && Math.abs(nz - o.z) < o.d / 2 + .13) { if (Math.abs(g.x - o.x) >= o.w / 2 + .13) bx = true; else bz = true; } }
      if (bx) g.vx *= -.45; else g.x = nx; if (bz) g.vz *= -.45; else g.z = nz; g.y = ny;
      if (g.y < .13) { g.y = .13; g.vy = -g.vy * .35; g.vx *= .62; g.vz *= .62; }
      g.t -= dt; if (g.t <= 0) { this.grenades.splice(i, 1); this.explode(g.x, g.z, GR, 130, g.src); }
    }
    for (let i = this.rockets.length - 1; i >= 0; i--) {
      const r = this.rockets[i]; r.v = Math.min(30, r.v + 60 * dt); const step = r.v * dt; r.t -= dt;
      let t = step, hit = r.t <= 0;
      for (const o of this.obs) { const tt = rayBox(r.x, r.z, r.dx, r.dz, o); if (tt <= t) { t = tt; hit = true; } }
      for (const c of this.chars) { if (c.dead || c.team === r.src.team || c.team === 'n') continue; const tt = rayCircle(r.x, r.z, r.dx, r.dz, c.x, c.z, c.r); if (tt <= t) { t = tt; hit = true; } }
      r.x += r.dx * t; r.z += r.dz * t;
      if (hit) { this.rockets.splice(i, 1); this.explode(r.x - r.dx * .3, r.z - r.dz * .3, 5, 170, r.src, 1.3); }
    }
  }
  send() {
    const cs = [];
    for (const c of this.chars) {
      if (c.dead && !(c.fly && Math.abs(c.fly.vx) + Math.abs(c.fly.vz) > .02)) continue;
      const flags = (c.dead ? 1 : 0) | (c.roll > 0 ? 2 : 0) | (c.ai.idle ? 4 : 0) | (c.rl > 0 ? 8 : 0);
      const p = c.pid ? this.players.get(c.pid) : null;
      const wid = p ? WIDS.indexOf(p.inv[p.cur].id) : c.team === 'e' ? 7 : 8;
      cs.push([c.id, r2(c.x), r2(c.z), r2(c.ang), Math.max(0, Math.round(c.hp / c.max * 100)), flags, KIND[c.kind], p ? p.col : 0, wid]);
    }
    const shared = { t: r2(this.t), c: cs, g: this.grenades.map(g => [g.id, r2(g.x), r2(g.y), r2(g.z)]), r: this.rockets.map(r => [r.id, r2(r.x), r2(r.z), r2(Math.atan2(r.dx, r.dz))]), e: this.ev, k: this.kills };
    for (const p of this.players.values()) {
      const c = p.char, w = p.inv[p.cur];
      p.sock.emit('s', {
        ...shared, me: [p.seq, r2(c.x), r2(c.z), r2(c.roll), r2(c.rollCd), r2(c.rdx || 0), r2(c.rdz || 0), Math.ceil(Math.max(0, c.hp)), p.cur,
          p.inv.map(v => [ORDER.indexOf(v.id), v.mag, v.res === Infinity ? -1 : v.res]), p.reloadT > 0 ? r2(1 - p.reloadT / WD[w.id].rl) : -1, p.gren, p.scrap, c.dead ? 1 : 0, r2(Math.max(0, p.respawn))]
      });
    }
    this.ev = [];
  }
}

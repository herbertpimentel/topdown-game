// Simulação autoritária: o servidor decide movimento, tiros, dano, IA, explosões, destruição e fogo.
import { genCity } from '../shared/city.js';
import { WD, WIDS, ORDER, GR, G, START, ZONES, PI, TAU, genWorld, collide, rayBox, rayCircle, los, boxDist, angDiff, turn, move, stepPlayer, isLow, covered, shotClear, shotBlock, grenadeVel, GMAX, groundAt, vstep, passable, dmgMul } from '../shared/core.js';

const R = (a, b) => a + Math.random() * (b - a);
const pick = a => a[Math.random() * a.length | 0];
const r2 = v => Math.round(v * 100) / 100;
const clamp1 = v => Math.max(-1, Math.min(1, +v || 0));
const KIND = { player: 0, enemy: 1, civ: 2, ally: 3 };
const FLAM = { shelf: 1, crate: 1, car: 1 };
const MAX_PLAYERS = 8;
const obsArr = o => [o.id, r2(o.x), r2(o.z), r2(o.w), r2(o.d), r2(o.h), o.t, o.vs, r2(o.y0 || 0), o.ax || 0, o.dir || 0, o.open ? 1 : 0, o.hinge || 0, o.m || 'solid'];

export class Game {
  constructor(io) { this.io = io; this.players = new Map(); this.pidN = 1; this.env = [17.5, 'clear']; this.level = process.env.LEVEL || 'cidade'; this.reset(); }

  /* ---------- ciclo de partida ---------- */
  reset() {
    const seed = Math.random() * 1e9 | 0, w = this.world = this.level === 'cidade' ? genCity(seed) : genWorld(seed);
    w.start = w.start || START; if (w.env) this.env = [...w.env];
    this.obs = w.obs.map(o => ({ ...o })); this.nextObs = w.nextObs; this.nextPk = w.nextPk;
    this.chars = []; this.cid = 1;
    this.pickups = new Map(w.pickups.map(p => [p.id, { ...p }]));
    this.caches = w.caches.map(c => ({ ...c, open: false }));
    this.grenades = []; this.rockets = []; this.fires = []; this.delayed = []; this.ev = [];
    this.gid = 1; this.fid = 1; this.flankN = 0; this.t = 0; this.state = 'play'; this.endT = 0; this.kills = 0;
    for (const e of w.enemies) { const c = this.mkChar('e', e.x, e.z, e.hp, 'enemy'); c.ang = e.ang; c.ai.idle = true; c.y = e.y || 0; c.skin = e.inf ? 2 : Math.random() < .5 ? 0 : 1; c.inf = !!e.inf; if (c.inf) c.spd = R(1.9, 2.7); }
    for (const f of w.fires || []) this.addFire(f.x, f.z, 1e9, f.s);
    for (const n of w.neutrals) { const c = this.mkChar('n', n.x, n.z, 80, 'civ'); c.ang = R(0, TAU); }
    for (const p of this.players.values()) { p.scrap = 0; this.spawnPlayer(p); }
    for (const p of this.players.values()) p.sock.emit('init', this.initFor(p));
  }
  mkChar(team, x, z, hp, kind) {
    const c = { id: this.cid++, team, kind, x, z, y: 0, vy: 0, ang: 0, hp, max: hp, dead: false, r: .42, cd: 0, mag: 24, rl: 0, bark: 0, roll: 0, rollCd: 0, ai: { lx: x, lz: z } };
    this.chars.push(c); return c;
  }
  spawnPlayer(p, x = this.world.start.x + R(-2, 2), z = this.world.start.z + R(-1, 1), y = 0) {
    const c = this.mkChar('p', x, z, 100, 'player'); c.pid = p.id; c.ang = PI; c.y = y;
    Object.assign(p, { char: c, inv: [{ id: 'pistol', mag: 12, res: Infinity }, { id: 'smg', mag: 32, res: 96 }], cur: 0, reloadT: 0, gren: 3, grenCd: 0, inputs: [], firing: false, respawn: 0, regenT: 0, aim: PI });
  }
  initFor(p) {
    const col = c => c.pid ? (this.players.get(c.pid)?.col ?? 0) : 0;
    return {
      you: p.id, char: p.char.id, exit: this.world.exit, carpets: this.world.carpets, env: this.env, level: this.level, zones: this.world.zones || ZONES.map(z => z.n), flats: this.world.flats || [], decos: this.world.decos || [], lamps: this.world.lamps || [], floor: this.world.floor || 'tiles',
      obs: this.obs.map(obsArr),
      pickups: [...this.pickups.values()].map(k => [k.id, k.kind, k.x, k.z, k.y || 0]),
      caches: this.caches.map(c => [c.id, c.open ? 1 : 0]),
      fires: this.fires.map(f => [f.id, f.x, f.z, f.s]),
      dead: this.chars.filter(c => c.dead).map(c => [c.id, r2(c.x), r2(c.z), r2(c.ang), KIND[c.kind], col(c), r2(c.y || 0), c.skin || 0]),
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
    this.spawnPlayer(p, mate ? mate.char.x + R(-.6, .6) : undefined, mate ? mate.char.z + R(-.6, .6) : undefined, mate ? mate.char.y || 0 : 0);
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
    if (!this.players.size) this.reset(); // servidor vazio: próxima pessoa começa numa partida nova
  }
  toastAll(t, except) { for (const q of this.players.values()) if (q !== except) q.sock.emit('toast', t); }
  input(p, a) {
    if (!a || typeof a !== 'object' || p.inputs.length > 40) return;
    p.inputs.push({ s: a.s | 0, dt: Math.min(.1, Math.max(0, +a.dt || 0)), mx: clamp1(a.mx), mz: clamp1(a.mz), a: Number.isFinite(+a.a) ? +a.a : 0, f: !!a.f, r: !!a.r, c: !!a.c, sp: !!a.sp, sl: !!a.sl });
  }
  setEnv(h, w) {
    const W = ['clear', 'fog', 'rain', 'storm']; if (Number.isFinite(+h)) this.env[0] = ((+h % 24) + 24) % 24; if (W.includes(w)) this.env[1] = w;
    this.io.emit('env', this.env);
  }
  action(p, a) {
    if (a && a.k === 'env') { this.setEnv(a.h, a.w); return; }
    if (a && a.k === 'lvl') { const L = ['galpao', 'cidade']; this.level = L.includes(a.l) ? a.l : L[(L.indexOf(this.level) + 1) % L.length]; this.reset(); this.io.emit('env', this.env); return; }
    if (a && a.k === 'god' && process.env.DEV && p.char) { p.char.god = !p.char.god; return; }
    if (a && a.k === 'tp' && process.env.DEV && p.char) { p.char.x = +a.x; p.char.z = +a.z; p.char.y = +a.y || 0; return; }
    if (!a || this.state !== 'play' || !p.char || p.char.dead) return;
    if (a.k === 'rl') this.reload(p);
    else if (a.k === 'sw') { const n = p.inv.length; if (n < 2) return; p.cur = Number.isInteger(a.i) && a.i >= 0 && a.i < n ? a.i : (p.cur + 1) % n; p.reloadT = 0; }
    else if (a.k === 'gr') {
      if (p.gren <= 0 || p.grenCd > 0) return; p.gren--; p.grenCd = .5;
      const c = p.char; let dx = (+a.x || 0) - c.x, dz = (+a.z || 0) - c.z; const d = Math.hypot(dx, dz) || 1, k = Math.min(GMAX, Math.max(1.5, d)) / d;
      c.ang = Math.atan2(dx, dz); this.throwGrenade(c, c.x + dx * k, c.z + dz * k);
    }
    else if (a.k === 'it') this.interact(p);
    else if (a.k === 'ml' || a.k === 'kk') this.melee(p, a.k === 'kk');
  }
  reload(p) { const w = p.inv[p.cur]; if (p.reloadT > 0 || w.mag >= WD[w.id].mag || w.res <= 0) return; p.reloadT = WD[w.id].rl; }

  /* ---------- combate ---------- */
  cast(ox, oz, dx, dz, max, sh, skip, oy = (sh.y || 0)) {
    let t = max, hc = null;
    for (const c of this.chars) {
      if (c.dead || c === sh || c.team === sh.team || c.team === 'n' || (skip && skip.has(c))) continue;
      const tt = rayCircle(ox, oz, dx, dz, c.x, c.z, c.r); if (tt < t) { t = tt; hc = c; }
    }
    // a bala vai do peito de quem atira até o peito do alvo (mira vertical automática); sem alvo, segue reta
    const h0 = oy + 1.2, h1 = hc ? (hc.y || 0) + 1.1 : h0;
    let to = t, ho = null;
    for (const o of this.obs) {
      const tt = rayBox(ox, oz, dx, dz, o); if (tt >= to) continue;
      if (shotBlock(o, tt, ox, oz, oy, h0 + (h1 - h0) * tt / Math.max(t, 1e-3), hc)) { to = tt; ho = o; }
    }
    return ho ? { t: to, c: null, o: ho } : { t, c: hc, o: null };
  }
  fire(c, wd, wid, extra = 0) {
    c.peek = .5;
    const a = c.ang, s = Math.sin(a), co = Math.cos(a), gl = wd.len || .75, mx = c.x + .1 * co + (.2 + gl) * s, mz = c.z - .1 * s + (.2 + gl) * co;
    this.ev.push(['f', c.id, WIDS.indexOf(wid), r2(mx), r2(mz), r2(a), r2(c.y || 0)]);
    if (wd.rocket) { this.rockets.push({ id: this.gid++, x: mx, z: mz, y: (c.y || 0) + 1.2, dx: s, dz: co, v: 8, src: c, t: 2.5 }); }
    else for (let i = 0; i < wd.pel; i++) {
      const aa = a + (Math.random() - .5) * 2 * (wd.sp + extra), dx = Math.sin(aa), dz = Math.cos(aa);
      let ox = c.x, oz = c.z, left = wd.pierce || 1, trav = 0, ex = ox, ez = oz, hit = 0; const skip = new Set();
      for (; ;) {
        const h = this.cast(ox, oz, dx, dz, 42 - trav, c, skip, c.y || 0); ex = ox + dx * h.t; ez = oz + dz * h.t;
        if (h.c) { hit = 1; this.hurt(h.c, wd.dmg, dx, dz, c, ex, ez, wd.knock || .05, wd.force || 2.5); skip.add(h.c); if (--left > 0) { trav += h.t; ox = ex; oz = ez; continue; } }
        else if (h.o) { hit = h.o.m || 'solid'; this.damageObs(h.o, wd.dmg, dx, dz, 'bullet'); }
        break;
      }
      this.ev.push(['s', r2(mx), r2(mz), r2(ex), r2(ez), wd.tr || 1, hit, r2(dx), r2(dz), r2(c.y || 0)]);
      // supressão: balas passando perto deixam o inimigo acuado
      const L = Math.hypot(ex - mx, ez - mz);
      for (const e of this.chars) {
        if (e.dead || e.team === c.team || e.team !== 'e') continue;
        const t = (e.x - mx) * dx + (e.z - mz) * dz; if (t < 0 || t > L) continue;
        if (Math.abs((e.x - mx) * dz - (e.z - mz) * dx) < 1.6) { if (e.ai.idle) this.alertE(e); e.ai.sup = 1.4; }
      }
    }
    if (c.team === 'p') this.noise(c.x, c.z, wd.noise || 16);
  }
  noise(x, z, r) { for (const e of this.chars) if (e.team === 'e' && !e.dead && e.ai.idle && Math.hypot(e.x - x, e.z - z) < r * (e.inf ? 1.35 : 1)) this.alertE(e); }
  hurt(c, dmg, dx, dz, src, hx, hz, knock = .05, force = 2.5) {
    if (c.god) return;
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
    if (!e.ai.idle) return; e.ai.idle = false; this.ev.push(['a', e.id]); e.ai.st = 'seek';
    e.ai.role = this.flankN++ % 3 === 2 ? 'flank' : 'cover';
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
  // dano depende do material: bala quase não arranha concreto, explosão derruba tijolo, vidro estoura com qualquer coisa
  damageObs(o, dmg, dx = 0, dz = 0, kind = 'bullet') {
    if (o.hp === Infinity || o.dead) return; const d = dmg * dmgMul(o, kind); if (d <= 0) return; o.hp -= d;
    if (o.t === 'car' && o.hp < 160) this.ignite(o, 999);
    if (o.hp <= 0) this.destroyObs(o, dx, dz);
  }
  destroyObs(o, dx = 0, dz = 0) {
    if (o.dead) return; o.dead = true; const i = this.obs.indexOf(o); if (i >= 0) this.obs.splice(i, 1);
    this.ev.push(['d', o.id, r2(dx), r2(dz)]); this.noise(o.x, o.z, 14);
    for (const f of this.fires) if (f.o === o) { f.o = null; f.t = o.t === 'car' ? 0 : Math.min(f.t, 4); }
    if (o.t === 'barrel') this.delayed.push({ t: .06, f: () => this.explode(o.x, o.z, 4.2, 120, null, 1.1) });
    if (o.t === 'pump') this.delayed.push({ t: .08, f: () => { this.explode(o.x, o.z, 5.5, 150, null, 1.5); this.addFire(o.x, o.z, 14, 1.3); } });
    if (o.t === 'car') this.delayed.push({
      t: .05, f: () => {
        this.explode(o.x, o.z, 5.5, 150, null, 1.5);
        const wr = { id: this.nextObs++, x: o.x, z: o.z, w: o.w * .95, d: o.d * .95, h: .9, t: 'wreck', hp: Infinity, vs: o.vs, y0: 0 };
        this.obs.push(wr); this.ev.push(['o+', obsArr(wr)]);
        this.addFire(o.x, o.z, 8, 1.2);
      }
    });
  }
  throwGrenade(c, tx, tz) {
    const sx = c.x + Math.sin(c.ang) * .4, sz = c.z + Math.cos(c.ang) * .4, v = grenadeVel(sx, sz, tx, tz);
    this.grenades.push({ id: this.gid++, x: sx, y: v.sy, z: sz, vx: v.vx, vz: v.vz, vy: v.vy, t: 1.9, src: c });
    this.ev.push(['g', c.id]);
    if (c.team === 'e') for (const a of this.chars) if (a.kind === 'ally' && !a.dead && Math.hypot(a.x - tx, a.z - tz) < 7) { a.bark = 0; this.bark(a, 'Granada!', 2); }
  }
  explode(x, z, r = GR, dmg = 130, src = null, sc = 1, y = 0) {
    this.ev.push(['x', r2(x), r2(z), r2(r), r2(sc), r2(y)]);
    for (const c of this.chars) {
      const d = Math.hypot(c.x - x, c.z - z, ((c.y || 0) - y) * 1.3); if (d > r) continue;
      const ux = d > .01 ? (c.x - x) / d : R(-1, 1), uz = d > .01 ? (c.z - z) / d : R(-1, 1);
      if (c.dead) { if (c.fly) { c.fly.vx += ux * 8; c.fly.vz += uz * 8; } continue; }
      if (c.team === 'n') continue; if (d > 1.2 && !los(x, z, c.x, c.z, this.obs, y - .9, (c.y || 0))) continue;
      this.hurt(c, dmg * Math.pow(1 - d / r, .6) + 5, ux, uz, src, c.x, c.z, .6 * (1 - d / r), 9);
    }
    for (const o of [...this.obs]) {
      if (o.hp === Infinity || (o.y0 || 0) > y + 2 || o.h < y - 1) continue; const d = boxDist(o, x, z);
      if (d < r) { const ux = o.x - x, uz = o.z - z, l = Math.hypot(ux, uz) || 1; if (FLAM[o.t] && d < r * .8) this.ignite(o); this.damageObs(o, 160 * Math.max(1, sc) * (1 - d / r), ux / l, uz / l, 'blast'); }
    }
    this.noise(x, z, 26);
  }

  /* ---------- itens ---------- */
  addPickup(kind, x, z, y = groundAt(x, z, 99, this.obs)) { const p = { id: this.nextPk++, kind, x, z, y }; this.pickups.set(p.id, p); this.ev.push(['p+', p.id, kind, r2(x), r2(z), r2(y)]); }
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
  toggleDoor(o, open, kicked = false) {
    if (o.open === open || o.dead) return false;
    if (!open && this.chars.some(c => !c.dead && boxDist(o, c.x, c.z) < c.r + .05)) return false;
    o.open = open; this.ev.push(['dr', o.id, open ? 1 : 0, kicked ? 1 : 0]); if (kicked) this.noise(o.x, o.z, 12); return true;
  }
  melee(p, kick) {
    const c = p.char; if ((p.melCd || 0) > 0 || c.roll > 0 || c.vault) return;
    p.melCd = kick ? .8 : .55; c.act = kick ? 2 : 1; c.actT = .45;
    const s = Math.sin(c.ang), co = Math.cos(c.ang); let hit = 0;
    for (const e of this.chars) {
      if (e.dead || e === c || e.team === c.team || e.team === 'n') continue;
      const dx = e.x - c.x, dz = e.z - c.z, d = Math.hypot(dx, dz); if (d > 1.9 || Math.abs((e.y || 0) - c.y) > 1) continue;
      if (Math.abs(angDiff(Math.atan2(dx, dz), c.ang)) > 1.1) continue;
      const ux = dx / (d || 1), uz = dz / (d || 1); hit = 1;
      if (!kick && e.team === 'e' && e.ai.idle) { this.ev.push(['tk', c.id, e.id]); this.kill(e, ux, uz, c, 1.2); continue; }
      this.hurt(e, kick ? 20 : 45, ux, uz, c, e.x, e.z, kick ? 1.4 : .35, kick ? 7 : 4); if (e.team === 'e') { this.alertE(e); e.ai.stun = kick ? 1.3 : .6; }
    }
    for (const o of [...this.obs]) {
      if (boxDist(o, c.x + s * .8, c.z + co * .8) > .6 || (o.y0 || 0) > c.y + 1 || o.h < c.y + .3) continue;
      if (o.t === 'door' && !o.open) {
        if (kick || o.hp < 60) { this.toggleDoor(o, true, true); hit = 2; for (const e of this.chars) if (!e.dead && e !== c && boxDist(o, e.x, e.z) < 1.6 && e.team !== c.team) { this.hurt(e, 15, s, co, c, e.x, e.z, 1, 6); if (e.team === 'e') e.ai.stun = 1.5; } }
        else { this.damageObs(o, 25, s, co, 'melee'); hit = 2; }
      } else if (o.hp !== Infinity && !o.open) { this.damageObs(o, kick ? 30 : 20, s, co, 'melee'); hit = 2; }
      break;
    }
    this.ev.push(['ml', c.id, kick ? 1 : 0, hit]); this.noise(c.x, c.z, hit ? 6 : 3);
  }
  interact(p) {
    const c = p.char; c.act = 3; c.actT = .4;
    for (const e of this.chars) if (e.team === 'e' && !e.dead && e.ai.idle && Math.hypot(e.x - c.x, e.z - c.z) < 2.1) {
      const dx = (e.x - c.x) || .01, dz = e.z - c.z, d = Math.hypot(dx, dz); c.ang = Math.atan2(dx, dz);
      this.ev.push(['tk', c.id, e.id]); this.kill(e, dx / d, dz / d, c, 1.2); return; // abate silencioso: não faz barulho
    }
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
    let door = null, bd = 1.6;
    for (const o of this.obs) if (o.t === 'door' && !o.dead && Math.abs(c.y) < 1) { const d = boxDist(o, c.x, c.z); if (d < bd) { bd = d; door = o; } }
    if (door) this.toggleDoor(door, !door.open);
  }

  /* ---------- IA ---------- */
  // Inimigo: parado até perceber (visão em cone + suspeita), depois procura abrigo, espia e atira,
  // um em cada três tenta flanquear; balas passando perto deixam o inimigo acuado.
  aiEnemy(e, dt) {
    const ai = e.ai; e.bark -= dt; if (ai.sup > 0) ai.sup -= dt;
    if (e.rl > 0) { e.rl -= dt; if (e.rl <= 0) e.mag = 24; }
    if (ai.stun > 0) { ai.stun -= dt; e.crouch = false; return [0, 0]; }
    if (e.inf) return this.aiInfected(e, dt);
    if (ai.idle) return this.aiIdle(e, dt);
    // alvo: o mais próximo visível; senão, o mais próximo conhecido
    ai.losT = (ai.losT || 0) - dt;
    if (ai.losT <= 0 || !ai.tg || ai.tg.dead) {
      ai.losT = .2; let tg = null, bd = 1e9, vis = false;
      for (const c of this.chars) {
        if (c.team !== 'p' || c.dead) continue; const d = Math.hypot(c.x - e.x, c.z - e.z), v = d < 22 && shotClear(e, c, this.obs);
        const sc = d - (v ? 8 : 0); if (sc < bd) { bd = sc; tg = c; vis = v; }
      }
      ai.tg = tg; ai.vis = vis;
    }
    const tg = ai.tg; if (!tg) { e.crouch = false; return [0, 0]; }
    if (ai.vis) { ai.kx = tg.x; ai.kz = tg.z; ai.lost = 0; } else ai.lost = (ai.lost || 0) + dt;
    const kx = ai.kx ?? tg.x, kz = ai.kz ?? tg.z, bd = Math.hypot(kx - e.x, kz - e.z), dx = (kx - e.x) / (bd || 1), dz = (kz - e.z) / (bd || 1), ta = Math.atan2(dx, dz);
    // fugir de granada sempre tem prioridade
    for (const g of this.grenades) { const d = Math.hypot(g.x - e.x, g.z - e.z); if (g.src.team !== 'e' && d < GR + .8) { e.crouch = false; const mx = (e.x - g.x) / (d || 1), mz = (e.z - g.z) / (d || 1); e.ang = turn(e.ang, Math.atan2(mx, mz), dt * 8); ai.st = 'seek'; return [mx, mz, 4.2]; } }
    const shoot = (extra = 0) => {
      if (!ai.vis || e.rl > 0) return; e.ang = turn(e.ang, ta, dt * 6);
      if (ai.cd === undefined) ai.cd = R(.4, 1); ai.cd -= dt;
      if (ai.cd <= 0 && Math.abs(angDiff(e.ang, ta)) < .25) {
        this.fire(e, WD.enemy, 'enemy', extra); if (ai.burst === undefined) ai.burst = 2 + (Math.random() * 4 | 0); ai.burst--;
        if (--e.mag <= 0) { e.rl = 2.2; ai.burst = undefined; ai.cd = R(.6, 1); if (Math.random() < .6) this.bark(e, 'Recarregando!', 4); if (ai.st === 'hold') ai.ph = 'hide', ai.phT = 2.3; return; }
        if (ai.burst <= 0) { ai.burst = undefined; ai.cd = R(.8, 1.6); } else ai.cd = .14;
      }
    };
    const grenade = () => {
      ai.gcd = (ai.gcd ?? R(5, 10)) - dt;
      if (ai.gcd <= 0 && bd > 5 && bd < 13 && (ai.lost > 1.5 || covered(tg))) { ai.gcd = R(10, 18); e.ang = ta; this.throwGrenade(e, kx + R(-1.2, 1.2), kz + R(-1.2, 1.2)); this.bark(e, 'Granada!', 2); }
    };
    const goTo = (x, z, sp) => {
      let mx = x - e.x, mz = z - e.z; const d = Math.hypot(mx, mz) || 1; mx /= d; mz /= d;
      ai.chk = (ai.chk || 0) + dt;
      if (ai.chk > .5) { if (Math.hypot(e.x - ai.lx, e.z - ai.lz) < .3 && !(ai.detour > 0)) { const s = Math.random() < .5 ? -1 : 1; ai.ddx = -mz * s; ai.ddz = mx * s; ai.detour = R(.5, 1.1); } ai.lx = e.x; ai.lz = e.z; ai.chk = 0; }
      if (ai.detour > 0) { ai.detour -= dt; mx = ai.ddx; mz = ai.ddz; }
      for (const o of this.obs) if (o.t === 'door' && !o.open && boxDist(o, e.x + mx * .6, e.z + mz * .6) < .5) { this.toggleDoor(o, true); break; }
      if (!ai.vis) e.ang = turn(e.ang, Math.atan2(mx, mz), dt * 6);
      return [mx, mz, sp];
    };
    ai.stT = (ai.stT || 0) + dt;
    if (ai.st === 'seek') {
      e.crouch = false; ai.stT = 0;
      if (ai.role === 'flank' && !ai.flanked && this.flankPoint(e, kx, kz)) { ai.st = 'flank'; ai.flanked = true; this.bark(e, 'Vou pelo flanco!', 3); }
      else { const cv = this.findCover(e, kx, kz); if (cv) { ai.cov = cv; ai.st = 'move'; if (Math.random() < .35) this.bark(e, 'Cobertura!', 5); } else ai.st = 'push'; }
    }
    if (ai.st === 'move') {
      e.crouch = false; const cv = ai.cov;
      if (Math.hypot(cv.x - e.x, cv.z - e.z) < .35 || ai.stT > 5) { ai.st = ai.stT > 5 ? 'push' : 'hold'; ai.stT = 0; ai.ph = 'hide'; ai.phT = R(.5, 1.2); ai.peekN = 0; }
      else { shoot(.1); return goTo(cv.x, cv.z, 3.7); }
    }
    if (ai.st === 'flank') {
      e.crouch = false; const f = ai.fp;
      if (Math.hypot(f.x - e.x, f.z - e.z) < .6 || ai.stT > 7 || (ai.vis && bd < 8 && ai.stT > 1.5)) { ai.st = 'push'; ai.stT = 0; ai.range = R(4, 6); }
      else { shoot(.12); return goTo(f.x, f.z, 3.5); }
    }
    if (ai.st === 'hold') {
      const cv = ai.cov; ai.vT = (ai.vT || 0) - dt;
      if (ai.vT <= 0) { ai.vT = .8; if (!this.coverValid(cv.o, cv.x, cv.z, kx, kz) || !this.obs.includes(cv.o)) { ai.st = 'seek'; return [0, 0]; } }
      if (ai.lost > 5) { ai.st = 'push'; ai.stT = 0; this.bark(e, 'Perdi ele!', 6); return [0, 0]; }
      ai.phT -= dt;
      if (ai.ph === 'hide') {
        e.crouch = true; e.ang = turn(e.ang, ta, dt * 4); grenade();
        const back = Math.hypot(cv.x - e.x, cv.z - e.z) > .3 ? goTo(cv.x, cv.z, 2.4) : [0, 0];
        if (ai.phT <= 0 && !(ai.sup > 0) && !(e.rl > 0)) { ai.ph = 'peek'; ai.phT = R(1, 2); ai.peekN++; }
        return back;
      }
      // espiar: em cobertura baixa levanta; em cobertura alta dá um passo para o lado
      e.crouch = false; shoot();
      if (ai.phT <= 0 || (ai.sup > .9 && Math.random() < .03)) { ai.ph = 'hide'; ai.phT = R(1, 2.2); if (ai.peekN > 3 && Math.random() < .4) ai.st = 'seek'; return [0, 0]; }
      if (!isLow(cv.o) && !ai.vis) {
        const s = cv.side || (cv.side = Math.random() < .5 ? -1 : 1), px = cv.x - dz * s * 1.2, pz = cv.z + dx * s * 1.2;
        if (Math.hypot(px - e.x, pz - e.z) > .2) return goTo(px, pz, 2.6);
      }
      return [0, 0];
    }
    // push: sem abrigo por perto, avança e troca tiro andando de lado
    e.crouch = false;
    if (ai.stT > 1.5 && (ai.sup > 0 || Math.random() < dt * .6)) { ai.st = 'seek'; return [0, 0]; }
    if (!ai.vis) return goTo(kx, kz, 3);
    const want = ai.range || (ai.range = R(6, 10)); let mx = 0, mz = 0;
    if (bd > want) { mx = dx; mz = dz; } else if (bd < want - 2) { mx = -dx * .6; mz = -dz * .6; }
    if (ai.str === undefined) ai.str = Math.random() < .5 ? -1 : 1; ai.strT = (ai.strT || 0) - dt; if (ai.strT <= 0) { ai.str *= -1; ai.strT = R(1, 2.5); }
    mx += -dz * ai.str * .6; mz += dx * ai.str * .6; shoot(.05); grenade();
    return [mx, mz, 2.6];
  }
  // infectado: vaga devagar, ouve barulho de longe, persegue e ataca de perto; força portas fechadas
  aiInfected(e, dt) {
    const ai = e.ai; e.crouch = false; ai.atk = (ai.atk || 0) - dt;
    if (ai.idle) {
      const r = this.aiIdle(e, dt); ai.wan = (ai.wan || R(1, 4)) - dt;
      if (ai.wan <= 0) { ai.wan = R(2, 6); ai.wa = Math.random() < .5 ? null : R(0, TAU); }
      if (ai.wa != null && !(ai.sus > .3)) { e.ang = turn(e.ang, ai.wa, dt * 2); return [Math.sin(e.ang) * .35, Math.cos(e.ang) * .35, 1.2]; }
      return r;
    }
    ai.losT = (ai.losT || 0) - dt;
    if (ai.losT <= 0 || !ai.tg || ai.tg.dead) { ai.losT = .3; let bd = 1e9; ai.tg = null; for (const c of this.chars) { if (c.team !== 'p' || c.dead) continue; const d = Math.hypot(c.x - e.x, c.z - e.z) + Math.abs((c.y || 0) - e.y) * 3; if (d < bd) { bd = d; ai.tg = c; } } }
    const tg = ai.tg; if (!tg) return [0, 0];
    const dx = tg.x - e.x, dz = tg.z - e.z, d = Math.hypot(dx, dz) || 1;
    if (d < 1.25 && Math.abs((tg.y || 0) - e.y) < 1) {
      e.ang = turn(e.ang, Math.atan2(dx, dz), dt * 8);
      if (ai.atk <= 0) { ai.atk = R(.9, 1.3); e.act = 1; e.actT = .45; this.ev.push(['ml', e.id, 0, 1]); this.hurt(tg, R(10, 16), dx / d, dz / d, e, tg.x, tg.z, .25, 2); }
      return [0, 0];
    }
    let mx = dx / d, mz = dz / d;
    ai.chk = (ai.chk || 0) + dt;
    if (ai.chk > .5) { if (Math.hypot(e.x - (ai.lx ?? e.x), e.z - (ai.lz ?? e.z)) < .25 && !(ai.detour > 0)) { const s = Math.random() < .5 ? -1 : 1; ai.ddx = -mz * s; ai.ddz = mx * s; ai.detour = R(.6, 1.4); } ai.lx = e.x; ai.lz = e.z; ai.chk = 0; }
    if (ai.detour > 0) { ai.detour -= dt; mx = ai.ddx; mz = ai.ddz; }
    // porta fechada no caminho: esmurra até ceder
    for (const o of this.obs) if (o.t === 'door' && !o.open && boxDist(o, e.x + mx * .6, e.z + mz * .6) < .45) { ai.bang = (ai.bang || 0) - dt; if (ai.bang <= 0) { ai.bang = 1; e.act = 1; e.actT = .45; this.ev.push(['ml', e.id, 0, 2]); this.damageObs(o, 22, 0, 0, 'melee'); if (o.hp < 40) this.toggleDoor(o, true, true); } return [0, 0]; }
    e.ang = turn(e.ang, Math.atan2(mx, mz), dt * 5);
    return [mx, mz, e.spd || 2.3];
  }
  aiIdle(e, dt) {
    // percepção: cone de visão na frente, só curta distância por trás; agachado é visto de bem mais perto
    const ai = e.ai; ai.sus = ai.sus || 0; ai.scan = (ai.scan ?? R(0, .2)) - dt;
    if (ai.scan <= 0) {
      ai.scan = .2; let gain = 0;
      for (const c of this.chars) {
        if (c.dead && !(c.team === 'e' && c.id !== e.id)) continue;
        const d = Math.hypot(c.x - e.x, c.z - e.z); if (d > 16) continue;
        const cone = Math.abs(angDiff(Math.atan2(c.x - e.x, c.z - e.z), e.ang)) < 1.05;
        if (c.dead) { if (cone && d < 10 && los(e.x, e.z, c.x, c.z, this.obs, e.y, c.y)) { gain = Math.max(gain, 3); ai.sx = c.x; ai.sz = c.z; } continue; }
        if (c.team !== 'p') continue;
        const moving = Math.hypot(c.vx ?? 1, c.vz ?? 1) > .6, range = cone ? (c.crouch ? 7 : c.sprint ? 17 : 14) : (c.crouch ? 1 : c.sprint ? 7 : moving ? 3.5 : 1.6);
        if (d < range && shotClear(e, c, this.obs)) { const g = .4 + (1 - d / range) * 2.6; if (g > gain) { gain = g; ai.sx = c.x; ai.sz = c.z; } }
      }
      ai.sus = gain ? ai.sus + gain * .2 : Math.max(0, ai.sus - .05);
      if (ai.sus > .3 && !ai.q) { ai.q = true; this.ev.push(['q', e.id]); }
      if (ai.sus < .05) ai.q = false;
      if (ai.sus >= 1) { this.alertE(e); return [0, 0]; }
    }
    if (ai.sus > .3 && ai.sx !== undefined) { e.ang = turn(e.ang, Math.atan2(ai.sx - e.x, ai.sz - e.z), dt * 2.5); return [0, 0]; }
    ai.look = (ai.look || 0) - dt; if (ai.look <= 0) { ai.look = R(1.5, 4); ai.la = R(0, TAU); }
    e.ang = turn(e.ang, ai.la ?? e.ang, dt * 1.5); return [0, 0];
  }
  coverValid(o, sx, sz, tx, tz) {
    const dx = sx - tx, dz = sz - tz, d = Math.hypot(dx, dz); if (d < 3) return false;
    return rayBox(tx, tz, dx / d, dz / d, o) < d;
  }
  findCover(e, tx, tz) {
    let best = null, bs = 1e9;
    for (const o of this.obs) {
      if (o.t === 'wall' || o.t === 'cwall' || o.t === 'window' || o.t === 'barrel' || o.burn || o.t === 'cache' || o.t === 'door' || o.t === 'stairs' || o.t === 'plat' || o.t === 'rail' || (o.y0 || 0) > (e.y || 0) + .1 || o.h < (e.y || 0) + .8) continue;
      if (Math.hypot(o.x - e.x, o.z - e.z) > 12) continue;
      let ax = o.x - tx, az = o.z - tz; const al = Math.hypot(ax, az) || 1; ax /= al; az /= al; if (al < 4 || al > 20) continue;
      const ext = Math.min(Math.abs(ax) > 1e-3 ? o.w / 2 / Math.abs(ax) : 1e9, Math.abs(az) > 1e-3 ? o.d / 2 / Math.abs(az) : 1e9) + .6;
      const sx = o.x + ax * ext, sz = o.z + az * ext;
      if (Math.abs(sx) > 17.4 || this.obs.some(q => boxDist(q, sx, sz) < .45)) continue;
      if (this.chars.some(c => c !== e && c.team === 'e' && !c.dead && c.ai.cov && (c.ai.st === 'move' || c.ai.st === 'hold') && Math.hypot(c.ai.cov.x - sx, c.ai.cov.z - sz) < 1.3)) continue;
      if (!this.coverValid(o, sx, sz, tx, tz)) continue;
      if (this.grenades.some(g => Math.hypot(g.x - sx, g.z - sz) < GR + .5)) continue;
      const sc = Math.hypot(sx - e.x, sz - e.z) + Math.abs(al - 9) * .35 + (isLow(o) ? 0 : 1);
      if (sc < bs) { bs = sc; best = { x: sx, z: sz, o }; }
    }
    return best;
  }
  flankPoint(e, tx, tz) {
    let dx = tx - e.x, dz = tz - e.z; const d = Math.hypot(dx, dz) || 1; dx /= d; dz /= d;
    const sides = Math.random() < .5 ? [1, -1] : [-1, 1];
    for (const s of sides) for (const dist of [7, 5]) {
      const fx = tx - dz * s * dist - dx * 2, fz = tz + dx * s * dist - dz * 2;
      if (Math.abs(fx) > 16.5 || this.obs.some(q => boxDist(q, fx, fz) < .6)) continue;
      e.ai.fp = { x: fx, z: fz }; return true;
    }
    return false;
  }
  aiAlly(a, dt, slot) {
    const ai = a.ai; ai.losT = (ai.losT || 0) - dt; a.bark -= dt;
    let owner = this.players.get(a.owner);
    if (!owner || !owner.char || owner.char.dead) owner = [...this.players.values()].filter(p => p.char && !p.char.dead).sort((p, q) => Math.hypot(p.char.x - a.x, p.char.z - a.z) - Math.hypot(q.char.x - a.x, q.char.z - a.z))[0];
    if (ai.losT <= 0) {
      ai.losT = .25; const had = ai.tg; ai.tg = null; let bd = 18;
      for (const c of this.chars) { if (c.team !== 'e' || c.dead) continue; const d = Math.hypot(c.x - a.x, c.z - a.z); if ((!c.ai.idle || d < 10) && d < bd && shotClear(a, c, this.obs)) { bd = d; ai.tg = c; } }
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
      const w = p.inv[p.cur], wd = WD[w.id]; c.cd -= dt; p.grenCd -= dt; p.melCd = (p.melCd || 0) - dt;
      if (p.reloadT > 0) { p.reloadT -= dt; if (p.reloadT <= 0) { const take = Math.min(wd.mag - w.mag, w.res); w.mag += take; if (w.res !== Infinity) w.res -= take; } }
      else if (p.firing && !(c.roll > 0) && !c.vault) { while (c.cd <= 0) { if (w.mag > 0) { this.fire(c, wd, w.id); w.mag--; c.cd += wd.rate; } else { this.reload(p); break; } } }
      if (!p.firing || p.reloadT > 0) c.cd = Math.max(c.cd, 0);
      p.regenT -= dt; if (p.regenT <= 0 && c.hp < 100) c.hp = Math.min(100, c.hp + 3 * dt);
      for (const k of [...this.pickups.values()]) if (Math.hypot(k.x - c.x, k.z - c.z) < 1.1 && Math.abs((k.y || 0) - c.y) < 1.2) this.collect(p, k);
      if (Math.hypot(c.x - this.world.exit.x, c.z - this.world.exit.z) < 2) this.end(true, p);
    }
    if (this.state === 'play' && live.length && live.every(p => p.char.dead)) this.end(false);
    let slot = {};
    for (const c of this.chars) {
      if (c.peek > 0) c.peek -= dt; if (c.actT > 0) { c.actT -= dt; if (c.actT <= 0) c.act = 0; }
      if (c.dead) {
        const f = c.fly; if (f && Math.abs(f.vx) + Math.abs(f.vz) > .02) {
          c.x += f.vx * dt; c.z += f.vz * dt; const k = Math.max(0, 1 - dt * 2.2); f.vx *= k; f.vz *= k; collide(c, .3, this.obs); vstep(c, dt, this.obs); c.ang += f.spin * dt; f.spin *= Math.max(0, 1 - dt * 3);
        }
        continue;
      }
      if (this.state !== 'play') continue;
      if (c.team === 'e') { const [mx, mz, sp] = this.aiEnemy(c, dt); move(c, mx, mz, sp || 2.6, dt, this.obs); }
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
    this.spawnPlayer(p, mate ? mate.char.x + R(-.6, .6) : undefined, mate ? mate.char.z + R(-.6, .6) : undefined, mate ? mate.char.y || 0 : 0);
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
        if (f.o) this.damageObs(f.o, f.o.t === 'car' ? 12 : 9, 0, 0, 'fire');
        if (Math.random() < .12) for (const o of this.obs) if (!o.burn && o.hp !== Infinity && boxDist(o, f.x, f.z) < 1.6 + f.s) { if (o.t === 'barrel') this.damageObs(o, 40, 0, 0, 'blast'); else if (FLAM[o.t]) this.ignite(o); break; }
      }
    }
    for (let i = this.grenades.length - 1; i >= 0; i--) {
      const g = this.grenades[i]; g.vy -= G * dt;
      const nx = g.x + g.vx * dt, nz = g.z + g.vz * dt, ny = g.y + g.vy * dt; let bx = false, bz = false;
      for (const o of this.obs) { if (ny > o.h || ny < (o.y0 || 0) || passable(o)) continue; if (Math.abs(nx - o.x) < o.w / 2 + .13 && Math.abs(nz - o.z) < o.d / 2 + .13) { if (Math.abs(g.x - o.x) >= o.w / 2 + .13) bx = true; else bz = true; } }
      if (bx) g.vx *= -.45; else g.x = nx; if (bz) g.vz *= -.45; else g.z = nz; g.y = ny;
      const gg = groundAt(g.x, g.z, g.y - .13, this.obs, 0) + .13; if (g.y < gg) { g.y = gg; g.vy = -g.vy * .35; g.vx *= .62; g.vz *= .62; }
      g.t -= dt; if (g.t <= 0) { this.grenades.splice(i, 1); this.explode(g.x, g.z, GR, 130, g.src, 1, g.y - .13); }
    }
    for (let i = this.rockets.length - 1; i >= 0; i--) {
      const r = this.rockets[i]; r.v = Math.min(30, r.v + 60 * dt); const step = r.v * dt; r.t -= dt;
      let t = step, hit = r.t <= 0;
      for (const o of this.obs) { if (passable(o) || r.y < (o.y0 || 0) || r.y > o.h) continue; const tt = rayBox(r.x, r.z, r.dx, r.dz, o); if (tt <= t) { t = tt; hit = true; } }
      for (const c of this.chars) { if (c.dead || c.team === r.src.team || c.team === 'n') continue; if (Math.abs((c.y || 0) + 1 - r.y) > 2) continue; const tt = rayCircle(r.x, r.z, r.dx, r.dz, c.x, c.z, c.r); if (tt <= t) { t = tt; hit = true; } }
      r.x += r.dx * t; r.z += r.dz * t;
      if (hit) { this.rockets.splice(i, 1); this.explode(r.x - r.dx * .3, r.z - r.dz * .3, 5, 170, r.src, 1.3, Math.max(0, r.y - 1.2)); }
    }
  }
  send() {
    const cs = [];
    for (const c of this.chars) {
      if (c.dead && !(c.fly && Math.abs(c.fly.vx) + Math.abs(c.fly.vz) > .02)) continue;
      const flags = (c.dead ? 1 : 0) | (c.roll > 0 ? 2 : 0) | (c.vault ? 64 : 0) | (c.slide > 0 ? 128 : 0) | (c.sprint ? 256 : 0) | (c.ai.idle ? 4 : 0) | (c.rl > 0 ? 8 : 0) | (covered(c) ? 16 : 0) | (c.crouch ? 32 : 0);
      const p = c.pid ? this.players.get(c.pid) : null;
      const wid = p ? WIDS.indexOf(p.inv[p.cur].id) : c.inf ? -1 : c.team === 'e' ? 7 : c.kind === 'civ' ? -1 : 8;
      cs.push([c.id, r2(c.x), r2(c.z), r2(c.ang), Math.max(0, Math.round(c.hp / c.max * 100)), flags, KIND[c.kind], p ? p.col : (c.skin || 0), wid, r2(c.y || 0), c.act || 0]);
    }
    const shared = { t: r2(this.t), c: cs, g: this.grenades.map(g => [g.id, r2(g.x), r2(g.y), r2(g.z)]), r: this.rockets.map(r => [r.id, r2(r.x), r2(r.z), r2(Math.atan2(r.dx, r.dz))]), e: this.ev, k: this.kills };
    for (const p of this.players.values()) {
      const c = p.char, w = p.inv[p.cur];
      p.sock.emit('s', {
        ...shared, me: [p.seq, r2(c.x), r2(c.z), r2(c.roll), r2(c.rollCd), r2(c.rdx || 0), r2(c.rdz || 0), Math.ceil(Math.max(0, c.hp)), p.cur,
          p.inv.map(v => [ORDER.indexOf(v.id), v.mag, v.res === Infinity ? -1 : v.res]), p.reloadT > 0 ? r2(1 - p.reloadT / WD[w.id].rl) : -1, p.gren, p.scrap, c.dead ? 1 : 0, r2(Math.max(0, p.respawn)), r2(c.vx || 0), r2(c.vz || 0), r2(c.sta ?? 1), r2(c.staD || 0), c.ex ? 1 : 0, r2(c.y || 0), r2(c.vy || 0), c.vault ? [r2(c.vault.t), r2(c.vault.x0), r2(c.vault.z0), r2(c.vault.y0), r2(c.vault.x1), r2(c.vault.z1), r2(c.vault.y1)] : 0, c.slide > 0 ? [r2(c.slide), r2(c.sdx), r2(c.sdz)] : 0, r2(c.slideCd || 0)]
      });
    }
    this.ev = [];
  }
}

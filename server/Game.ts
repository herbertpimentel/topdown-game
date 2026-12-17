// Partida autoritária: recebe entradas, roda os sistemas na ordem do tick e envia snapshots.
//
//   Game ──> World (estado da partida)
//        ├─> PlayerSession (conexão, inventário)  ──> Character (corpo no mundo)
//        ├─> brains de IA (server/ai)             ──> decidem o movimento dos NPCs
//        ├─> sistemas (server/systems)            ──> regras: combate, dano, explosão, fogo, interação, itens
//        └─> modo (server/modes)                  ──> objetivo da partida: ação (fase de teste) ou história (capítulos)
import { rand, PI, TAU } from '../shared/math.js';
import { MAX_PLAYERS } from '../shared/config.js';
import { WD, npcWeapon } from '../shared/weapons.js';
import { HEAL } from '../shared/bag.js';
import { can, val } from '../shared/abilities.js';
import { MECHANICS, useMechanic, tickMechanics } from './mechanics.js';
import './mechanics/index.js';
import { handSlow } from '../shared/inventory.js';
import { VEST, LIMP, DOWN } from '../shared/wounds.js';
import { stepPlayer } from '../shared/movement.js';
import { syncAttachments } from '../shared/attachments.js';
import { handsFull } from '../shared/traverse.js';
import { collide, vstep, move, shore } from '../shared/physics.js';
import { World } from './World.js';
import { loadContent } from './projects.js';
import { createModes } from './modes/index.js';
import { TEAM } from './entities/Character.js';
import { PlayerSession } from './entities/PlayerSession.js';
import { CombatSystem } from './systems/CombatSystem.js';
import { DamageSystem } from './systems/DamageSystem.js';
import { ExplosionSystem } from './systems/ExplosionSystem.js';
import { FireSystem } from './systems/FireSystem.js';
import { InteractionSystem } from './systems/InteractionSystem.js';
import { ItemSystem } from './systems/ItemSystem.js';
import { LootSystem } from './systems/LootSystem.js';
import { VehicleSystem } from './systems/VehicleSystem.js';
import { CarrySystem } from './systems/CarrySystem.js';
import { AwarenessSystem } from './systems/AwarenessSystem.js';
import { DirectorSystem } from './systems/DirectorSystem.js';
import { AiSystem, NpcBrain } from './ai/index.js';
import { AllyBrain } from './ai/AllyBrain.js';
import { CivilianBrain } from './ai/CivilianBrain.js';
import { initPacket, sendSnapshots, roster, chunkPacket } from './net/Protocol.js';

export class Game {
  // project: de qual jogo é a partida ; level: fase inicial (sem ela, o início do projeto)
  constructor(io, previewFactory, project, level) {
    this.previewFactory = previewFactory; this.io = io; this.content = loadContent(project); this.stale = false; this.players = new Map(); this.pidN = 1; this.env = [17.5, 'clear']; this.levelName = previewFactory ? 'editor_preview' : this.firstLevel(level);
    this.combat = new CombatSystem(this); this.damage = new DamageSystem(this); this.explosions = new ExplosionSystem(this);
    this.fire = new FireSystem(this); this.interaction = new InteractionSystem(this); this.loot = new LootSystem(this); this.items = new ItemSystem(this); this.vehicles = new VehicleSystem(this); this.carry = new CarrySystem(this); this.awareness = new AwarenessSystem(this); this.director = new DirectorSystem(this);
    this.brains = { gunman: new NpcBrain(this, 'militia'), infected: new NpcBrain(this, 'infected'), ally: new AllyBrain(this), civilian: new CivilianBrain(this) };
    this.modes = createModes(this); this.emptyT = 0;
    this.reset();
  }

  /* ---------- conteúdo do projeto ---------- */
  firstLevel(...want) {
    const L = this.content.levels, k = [...want, this.content.start].find(n => typeof n === 'string' && Object.hasOwn(L, n));
    if (!k) throw new Error('Este projeto ainda não tem nenhum level.'); return k;
  }
  // algo do projeto foi salvo (stale): relê antes de montar a próxima partida
  refresh(level) { if (!this.stale || this.previewFactory) return; this.content = loadContent(this.content.project); this.levelName = this.firstLevel(this.levelName, level); this.stale = false; }

  /* ---------- ciclo da partida ---------- */
  reset() {
    this.refresh(); const W = this.world = new World(this.levelName, undefined, this.previewFactory, this.content.levels), L = W.level;
    if (L.env) this.env = [...L.env];
    this.autoHeal = L.autoHeal ?? (process.env.AUTO_HEAL ? !['0', 'false', 'off'].includes(process.env.AUTO_HEAL) : HEAL.auto);   // a vida volta sozinha? fase, servidor ou padrão do jogo
    this.state = 'play'; this.endT = 0; this.mode = this.modes[L.mode || 'acao'];
    if (this.ai) this.ai.reset(); else this.ai = new AiSystem(this);
    this.populate(L);
    this.mode.start();
    for (const p of this.players.values()) { p.kills = 0; this.spawnPlayer(p); }
    for (const p of this.players.values()) p.sock.emit('init', initPacket(this, p));
  }
  // nasce inimigos, fogo e civis descritos por uma fase (ou por um setor recém-montado)
  populate(L) {
    const W = this.world; this.ai.populate(L);   // inimigos, esquadrões, pontos e encontros (arquétipos em shared/npcs.js)
    for (const f of L.fires || []) this.fire.add(f.x, f.z, 1e9, f.s);
    for (const n of L.neutrals || []) { const c = W.spawnChar(TEAM.NEUTRAL, 'civ', n.x, n.z, 80); c.ang = rand(0, TAU); c.brain = this.brains.civilian; this.equipKit(c, this.content.unit('civilian')); }
  }
  // o que a classe (ou o personagem) sabe fazer; hp: a vida da classe, se a fase não disse outra
  equipKit(c, U, hp = U?.kit.corpo.vida) { if (!U) return c; c.kit = U.kit; c.look = U.look || null; if (c.look && !c.pid) this.world.emit('ap', c.id, c.look); if (hp) c.hp = c.max = hp; return c; }
  // quem não é do time inimigo, pela classe ou personagem: civil espera ser recrutado, aliado já chega seguindo
  spawnNeutral(U, e) {
    const ally = U.role === 'aliado', c = this.world.spawnChar(ally ? TEAM.PLAYER : TEAM.NEUTRAL, ally ? 'ally' : 'civ', e.x, e.z, e.hp || U.kit.corpo.vida);
    this.equipKit(c, U, e.hp); c.ang = e.ang || 0; c.y = e.y || 0; c.brain = ally ? this.brains.ally : this.brains.civilian; if (ally) c.owner = 0; return c;
  }
  arm(c, id) { c.weapon = id; c.mag = npcWeapon(id).mag; }
  // monta o próximo setor e manda as peças novas para quem já está jogando
  extendWorld(initial) {
    const ch = this.world.extend(); if (!ch) return;
    this.populate(ch);
    if (!initial) this.io.emit('chunk', chunkPacket(this, ch));
  }
  spawnPlayer(p, x = this.mode.respawnPoint().x + rand(-2, 2), z = this.mode.respawnPoint().z + rand(-1, 1), y = 0) {
    const c = this.world.spawnChar(TEAM.PLAYER, 'player', x, z, 100); c.pid = p.id; c.ang = PI; c.y = c.gy = y; this.equipKit(c, this.heroOf(p));
    p.char = c; p.resetLoadout(); this.items.outfit(p);
  }
  // quem a pessoa joga: o personagem que ela escolheu ou, sem escolha, um por cor
  heroIndex(p) { const L = this.content.playables, i = L.findIndex(h => h.id === p.hero); return i >= 0 ? i : L.length ? p.col % L.length : 0; }
  heroOf(p) { return this.content.playables[this.heroIndex(p)] || this.content.unit('player'); }
  // nasce perto de um colega vivo, se houver
  spawnNearMate(p) {
    const mate = [...this.players.values()].find(q => q !== p && q.alive);
    const start = !mate && this.previewFactory ? this.mode.respawnPoint() : null;
    this.spawnPlayer(p, mate ? mate.char.x + rand(-.6, .6) : start?.x, mate ? mate.char.z + rand(-.6, .6) : start?.z, mate ? mate.char.y || 0 : 0);
  }
  makeAlly(c, p) { const U = this.content.unit('ally'), k = c.hp / c.max, look = c.look; this.equipKit(c, U); c.look = look; c.hp = Math.max(1, Math.round(c.max * k)); c.team = TEAM.PLAYER; c.kind = 'ally'; c.owner = p.id; c.bark = 0; c.brain = this.brains.ally; }
  // level: fase pedida na tela de entrada; só vale quando a partida está vazia (o mundo é um só para todos)
  // hero: personagem escolhido na tela de entrada
  join(sock, name, level, hero = null) {
    if (this.players.size >= MAX_PLAYERS) { sock.emit('full'); return null; }
    const old = this.stale && !this.players.size; if (old) this.refresh(level);
    if (!this.previewFactory && Object.hasOwn(this.content.levels, String(level)) && level !== this.levelName) { if (this.players.size) sock.emit('toast', 'Já tem gente jogando: você entrou na partida em andamento'); else { this.levelName = level; this.reset(); } }
    else if (old) this.reset();
    this.emptyT = 0;
    const used = new Set([...this.players.values()].map(p => p.col)); let col = 0; while (used.has(col)) col++;
    const p = new PlayerSession(this.pidN++, sock, name, col); p.hero = typeof hero === 'string' ? hero : null; this.players.set(p.id, p);
    this.spawnNearMate(p);
    sock.emit('init', initPacket(this, p)); this.io.emit('roster', roster(this.players));
    this.toastAll(`${p.name} entrou`, p); this.mode.joined(p);
    return p;
  }
  leave(p) {
    this.players.delete(p.id); this.mode.left(p);
    if (p.char?.car) this.vehicles.release(p.char.car);
    if (p.char?.carry) this.carry.release(p.char);
    if (p.char) { this.world.removeChar(p.char); this.world.emit('rm', p.char.id); }
    for (const c of this.world.chars) if (c.owner === p.id) c.owner = 0;
    this.io.emit('roster', roster(this.players)); this.toastAll(`${p.name} saiu`);
    // servidor vazio: a próxima pessoa começa numa partida nova (na história, quem volta logo continua de onde parou)
    if (!this.players.size) { if (this.mode.grace) this.emptyT = this.mode.grace; else this.reset(); }
  }
  respawn(p) {
    const old = p.char, kl = p.kills;
    this.spawnNearMate(p); p.kills = kl; old.pid = p.id;
    p.sock.emit('you', p.char.id); this.io.emit('roster', roster(this.players));
  }
  // fim de partida: text aparece na tela e a fase recomeça em seguida
  end(win, text, title = win ? 'Extração concluída' : 'Esquadrão abatido') {
    this.state = win ? 'win' : 'lose'; this.endT = win ? 9 : 7;
    const stats = [...this.players.values()].map(p => `${p.name}: ${p.kills || 0} abates`).join(' · ');
    this.world.emit('end', win ? 1 : 0, `${text} ${stats}`, title);
  }
  toastAll(t, except) { for (const q of this.players.values()) if (q !== except) q.toast(t); }
  bark(c, t, cd = 4) { if (c.bark > 0) return; c.bark = cd; this.world.emit('b', c.id, t); }

  /* ---------- comandos do jogador ---------- */
  input(p, a) { p.pushInput(a); }
  setEnv(h, w) {
    const WX = ['clear', 'wet', 'fog', 'rain', 'storm']; if (Number.isFinite(+h)) this.env[0] = ((+h % 24) + 24) % 24; if (WX.includes(w)) this.env[1] = w;
    this.io.emit('env', this.env);
  }
  action(p, a) {
    if (!a) return;
    if (this.mode.action(p, a)) return;
    if (a.k === 'env') return this.setEnv(a.h, a.w);
    if (a.k === 'lvl' && this.previewFactory) return;
    if (a.k === 'lvl') { const L = this.content.actions; if (!L.length) return; this.levelName = L.includes(a.l) ? a.l : L[(L.indexOf(this.levelName) + 1) % L.length]; this.reset(); this.io.emit('env', this.env); return; }
    if (a.k === 'god' && process.env.DEV && p.char) { p.char.god = !p.char.god; return; }
    if (a.k === 'give' && process.env.DEV && WD[a.w]) { p.inventory.addWeapon(a.w); p.inventory.take(a.w); return; }
    // boneco de teste parado (sem IA) na frente do jogador: { police, civ, dist }
    if (a.k === 'dummy' && process.env.DEV && p.char) {
      const c = p.char, d = +a.dist || 3, civ = !!a.civ, e = this.world.spawnChar(civ ? TEAM.NEUTRAL : TEAM.ENEMY, civ ? 'civ' : 'enemy', c.x + Math.sin(c.ang) * d, c.z + Math.cos(c.ang) * d, +a.hp || 100);
      e.ang = c.ang + PI; e.y = c.y || 0; e.skin = a.police ? 0 : 1; if (a.police) e.vest = VEST.hp; if (!civ) { e.helmet = 1; this.arm(e, WD[a.w] ? a.w : 'rifle'); } if (a.inf) { e.inf = true; e.skin = 2; e.helmet = null; e.weapon = null; e.vest = 0; e.spd = 2.3; } if (a.dx) e.x += +a.dx;
      e.brain = civ ? this.brains.civilian : a.ai ? (a.inf ? this.brains.infected : this.brains.gunman) : null; e.ai.idle = !!a.idle; e.forceDown = !!a.down; return;
    }
    if (a.k === 'clear' && process.env.DEV) { for (const c of this.world.chars.filter(c => c.team !== TEAM.PLAYER)) { this.world.removeChar(c); this.world.emit('rm', c.id); } this.director.t = 1e9; return; }
    if (a.k === 'aidbg') { if (this.ai.debug.toggle(p)) p.toast('Depuração da IA'); return; }
    // grupo de teste na frente do jogador: { arch, n, dist }
    if (a.k === 'squad' && process.env.DEV && p.char) {
      const c = p.char, d = +a.dist || 14, n = Math.min(8, +a.n || 4); this.ai.squad(Array.from({ length: n }, (_, i) => this.ai.spawn(a.arch || 'militia', { x: c.x + Math.sin(c.ang) * d + (i % 2 ? 1 : -1) * (i + 1) * .8, z: c.z + Math.cos(c.ang) * d, ang: c.ang + PI, w: WD[a.w] ? a.w : null }))); return;
    }
    if (a.k === 'tp' && process.env.DEV && p.char) { p.char.x = +a.x; p.char.z = +a.z; p.char.y = p.char.gy = +a.y || 0; p.char.vault = p.char.zip = p.char.lad = null; return; }
    if (this.state !== 'play' || !p.alive) return;
    const c = p.char; if (c.car) { if (a.k === 'it') this.vehicles.exit(p); return; }   // dirigindo: só desce
    if (c.carry) { if (a.k === 'it') this.carry.put(p); else if (a.k === 'kk') this.combat.melee(p, true); return; }   // mãos ocupadas: solta ou chuta (o clique arremessa)
    if (handsFull(c) && a.k !== 'sw') return;   // subindo, no cabo ou nadando
    if (c.busy > 0) return;   // no meio de um abate ou pegando algo do chão
    if (a.k === 'ab') return useMechanic(this, p, a);   // habilidade plugada (server/mechanics.js)
    if (c.down && a.k !== 'rl' && a.k !== 'sw') return;   // caído: só atira, recarrega e troca de arma
    switch (a.k) {
      case 'rl': p.inventory.startReload(); break;
      case 'sw': if (!can(c, 'inventario')) break; if (a.id !== undefined) this.items.equip(p, a.id); else this.items.back(p); break;   // id: o que pôr na mão; sem id, volta ao anterior
      case 'dp': this.items.drop(p, a.id); break;
      case 'gr': case 'rk': this.items.throw(p, a); break;
      case 'it': p.heal = 0; this.interaction.interact(p); break;
      case 'ml': case 'kk': p.heal = 0; this.combat.melee(p, a.k === 'kk'); break;
    }
  }

  /* ---------- tick ---------- */
  tick(dt) {
    const W = this.world; W.t += dt;
    if (this.state !== 'play') { this.endT -= dt; if (this.endT <= 0) { if (this.state === 'win') this.levelName = this.mode.nextChapter?.() || this.levelName; this.reset(); return; } }
    const live = [...this.players.values()]; if (!live.length && this.emptyT > 0 && (this.emptyT -= dt) <= 0) { this.reset(); return; }
    for (const p of live) this.updatePlayer(p, dt);
    if (this.state === 'play' && live.length && live.every(p => p.char.dead)) this.mode.wiped();
    this.mode.update(dt);
    this.ai.update(dt);
    this.updateCharacters(dt);
    this.vehicles.update(dt); this.carry.update(dt); syncAttachments(W.obs, W.moved);
    if (MECHANICS.length) tickMechanics(this, dt);
    this.separate();
    W.updateDelayed(dt); this.fire.update(dt); this.explosions.update(dt);
    sendSnapshots(this);
  }
  updatePlayer(p, dt) {
    const c = p.char, W = this.world, inv = p.inventory; p.bank = Math.min(.35, p.bank + dt);
    // aplica as entradas na ordem; o "bank" limita o tempo simulado (anti speed-hack)
    for (const inp of p.inputs) {
      p.seq = inp.s; p.firing = inp.f; p.aim = inp.a; c.aimH = inp.h; c.aimP = inp.ph !== undefined && inp.pd !== undefined ? { h: inp.ph, d: inp.pd } : null;
      if (c.dead || this.state !== 'play') continue;
      c.lamp = !!inp.l && !c.car && can(c, 'lanterna'); const d = Math.min(inp.dt, p.bank); p.bank -= d; if (d <= 0) continue;
      if (c.car) { p.firing = false; this.vehicles.drive(c, inp, d); continue; }
      c.slow = handSlow(inv.hand, p.heal > 0); stepPlayer(c, inp, d, W.obs, W.chars); if (!(c.lift > 0 || c.busy > 0)) c.ang = inp.a; if (c.pushed) this.carry.pushed(c, c.pushed); if (c.fell || c.splash) this.damage.landed(c);   // caído e mancando: stepPlayer lê c.down e c.leg
    }
    p.inputs.length = 0;
    if (c.dead) { p.respawn -= dt; if (p.respawn <= 0 && this.state === 'play') this.respawn(p); return; }
    if (this.state !== 'play') return;
    c.cd -= dt; p.grenCd -= dt; p.melCd -= dt;
    if (this.wounds(c, dt)) return;
    // carregando: o clique arremessa, e a arma só volta a atirar depois de soltar o botão
    if (c.carry) { if (!p.firing) p.throwReady = true; else if (p.throwReady && !c.down && !(c.lift > 0)) { p.throwReady = false; this.carry.throw(p); } p.fireLock = p.firing; c.cd = Math.max(c.cd, 0); return this.recover(p, dt); }
    p.throwReady = false; if (!p.firing) p.fireLock = false; else if (p.fireLock) p.firing = false;
    this.items.update(p, dt);
    if (inv.reloadT > 0) inv.update(dt);
    else if (!inv.armed) { if (p.firing) this.items.use(p); }   // arma branca bate, kit cura; o que se arremessa vem por ação própria
    else if (p.firing && !handsFull(c) && !(c.busy > 0) && (!c.down || can(c, 'atirar_caido')) && !(inv.def.semi && p.semiLock)) {
      // automática: atira enquanto segura; semiautomática (pistola, escopeta, precisão): um tiro por clique
      const w = inv.current, wd = inv.def;
      while (c.cd <= 0) { if (w.mag > 0) { this.combat.fire(c, wd, w.id); w.mag--; c.cd += wd.rate; if (wd.semi) { p.semiLock = true; break; } } else { inv.startReload(); break; } }
    }
    if (!p.firing) p.semiLock = false;
    if (c.bloom) c.bloom = Math.max(0, c.bloom - dt * (p.firing ? .05 : .4));   // a dispersão volta ao soltar o gatilho
    if (!p.firing || inv.reloadT > 0) c.cd = Math.max(c.cd, 0);
    this.recover(p, dt);
  }
  // o que acontece com ou sem arma na mão: vida que volta, itens do chão e a saída
  recover(p, dt) {
    const c = p.char, W = this.world;
    p.regenT -= dt; if (this.autoHeal && can(c, 'regenerar') && p.regenT <= 0 && c.hp < c.max && !c.down) c.hp = Math.min(c.max, c.hp + val(c, 'regenerar', 'ritmo', HEAL.rate) * dt);   // vida volta devagar fora de combate
    if (Math.hypot(c.x - W.exit.x, c.z - W.exit.z) < 2) this.mode.atExit(p);
  }
  updateCharacters(dt) {
    const W = this.world, slot = {};
    // IA longe de todos os jogadores dorme (o mapa grande tem uma centena de personagens)
    const awake = [...this.players.values()].filter(p => !p.char.dead).map(p => p.char), SLEEP = 60;
    for (const c of W.chars) {
      if (c.peek > 0) c.peek -= dt; if (c.actT > 0) { c.actT -= dt; if (c.actT <= 0) c.act = 0; }
      if (c.dead) { this.ragdoll(c, dt); continue; }
      if (!c.pid && this.wounds(c, dt)) continue;
      if (c.down && c.fly && !c.pid) { this.ragdoll(c, dt); if (Math.hypot(c.fly.vx, c.fly.vz) < .3) c.fly = null; continue; }   // arremessado: ainda escorregando
      if (this.state !== 'play' || !c.brain) continue;
      if (c.kind === 'ally') c.slot = slot[c.owner] = (slot[c.owner] || 0) + 1;
      if (c.team === 'e' && !awake.some(p => Math.abs(p.z - c.z) < SLEEP && Math.abs(p.x - c.x) < SLEEP)) continue;
      c.near = c.team === 'e' && awake.some(p => Math.hypot(p.x - c.x, p.z - c.z) < 30);
      // caiu na água (ali não dá para lutar, e a navegação não passa por ela): larga tudo e tenta chegar à margem. Quem não sabe nadar mal sai do lugar (move)
      const out = (c.swim || c.sunk) && (c.team === 'e' || !can(c, 'nadar')) && shore(c, W.obs); if (out) { c.ang = Math.atan2(out[0], out[1]); move(c, out[0], out[1], c.spd || 2.3, dt, W.obs); if (c.fell || c.splash) this.damage.landed(c); continue; }
      const r = c.brain.update(c, dt); if (c.crouch && !can(c, 'agachar')) c.crouch = false; if (!r || !c.down && !can(c, 'andar')) continue;
      move(c, r[0], r[1], (r[2] || c.brain.speed) * this.woundSpeed(c) * val(c, 'andar', 'ritmo', 1), dt, W.obs); if (c.fell || c.splash) this.damage.landed(c);
    }
  }
  // ferimentos ao longo do tempo: sangrar no chão, a perna melhorando, o cambaleio passando. true = morreu agora
  wounds(c, dt) {
    if (this.damage.drown(c, dt)) return true;
    if (c.stag > 0) c.stag -= dt;
    if (c.leg > 0 && (this.autoHeal || !c.pid)) c.leg = Math.max(0, c.leg - LIMP.heal * dt);
    if (c.knock > 0 && c.down) { c.knock -= dt; if (c.knock <= 0) { c.down = false; this.world.emit('up', c.id); } }
    if ((c.down || c.disarmed) && c.bleed > 0 && !c.god) { c.hp -= c.bleed * dt; if (c.hp <= 0) { this.damage.kill(c, 0, 0, c.lastSrc, .4); return true; } }
    return false;
  }
  woundSpeed(c) { return (c.down ? DOWN.speed[c.kind === 'enemy' ? 'gunman' : c.kind] || .5 : 1) * (1 - LIMP.slow * (c.leg || 0)) * (c.stag > 0 ? .3 : 1); }
  // corpo arremessado desliza, gira e para
  ragdoll(c, dt) {
    const f = c.fly; if (!f || Math.abs(f.vx) + Math.abs(f.vz) <= .02) return;
    c.x += f.vx * dt; c.z += f.vz * dt; const k = Math.max(0, 1 - dt * 4.5); f.vx *= k; f.vz *= k;   // para perto de onde o ragdoll do cliente para
    collide(c, .3, this.world.obs); vstep(c, dt, this.world.obs); if (c.fell || c.splash) this.damage.landed(c); if (c.dead) c.ang += f.spin * dt; f.spin *= Math.max(0, 1 - dt * 3);
  }
  // personagens vivos não se sobrepõem
  separate() {
    const C = this.world.chars;
    for (let i = 0; i < C.length; i++) {
      const a = C[i]; if (a.dead || a.car) continue;
      for (let j = i + 1; j < C.length; j++) {
        const b = C[j]; if (b.dead || b.car || a.grabbed === b || b.grabbed === a) continue;
        const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz), m = a.r + b.r;
        if (d > 0 && d < m) { const k = (m - d) / d / 2; a.x -= dx * k; a.z -= dz * k; b.x += dx * k; b.z += dz * k; }
      }
    }
  }
}

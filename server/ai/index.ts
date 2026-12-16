// Sistema de IA da partida: dá mente aos NPCs, forma os esquadrões e guarda o que eles compartilham
// (navegação, pontos, encontros, canais de fala). Também registra condições, tarefas e agendas.
import { rng } from '../../shared/math.js';
import { npcDef } from '../../shared/npcs.js';
import { rollWeapon, npcWeapon } from '../../shared/weapons.js';
import { VEST } from '../../shared/wounds.js';
import { TEAM } from '../entities/Character.js';
import { Mind } from './core/Mind.js';
import { Squad } from './core/Squad.js';
import { EV, validate } from './core/registry.js';
import './conditions.js';
import './tasks/move.js';
import './tasks/gun.js';
import './tasks/bite.js';
import { PACKS } from './schedules/index.js';
import { VOICES } from './voices.js';
import { NpcBrain } from './NpcBrain.js';
import { Nav } from './Nav.js';
import { Points } from './Points.js';
import { Encounters } from './Encounters.js';
import { AiDebug } from './Debug.js';

validate();
export { NpcBrain, PACKS };
const GESTURES = { sinal: 1, chamar: 2, arremesso: 3 };

// arquétipo pronto para uso: pacotes viram lista de agendas, voz vira falas
const ready = new Map();
export function archetype(name) {
  let d = ready.get(name); if (d) return d; const a = npcDef(name);
  const schedules = [...new Set(a.behaviors.flatMap(b => { if (!PACKS[b]) throw new Error(`pacote desconhecido em ${name}: ${b}`); return PACKS[b]; }))];
  ready.set(name, d = { ...a, schedules, lines: a.voice ? VOICES[a.voice] : null }); return d;
}

export class AiSystem {
  constructor(game) { this.game = game; this.debug = new AiDebug(this); this.reset(); }
  // AI_SEED repete as mesmas decisões (a dispersão dos tiros continua sorteada pelo combate)
  reset(seed = process.env.AI_SEED ? +process.env.AI_SEED : this.game.world.level.seed ?? Math.random() * 1e9) {
    const W = this.game.world; this.seed = seed >>> 0; this.R = rng(this.seed ^ 0x5bd1e995); this.squads = []; this.minds = new Map(); this.squadN = 1; this.tSweep = 0;
    this.nav = new Nav(W); this.points = new Points(this.nav); this.encounters = new Encounters(this); this.game.awareness.reset(); this.debug.reset();
  }
  get W() { return this.game.world; }

  /* ---------- criação ---------- */
  // NPC a partir do arquétipo. e: { x, z, y, hp, ang, arch, w (arma) }; opt.sector limita as armas pesadas
  spawn(arch, e, { sector = 9 } = {}) {
    const d = archetype(arch), B = d.body, c = this.W.spawnChar(TEAM.ENEMY, 'enemy', e.x, e.z, e.hp || B.hp);
    c.arch = arch; c.ang = e.ang || 0; c.y = e.y || 0; c.ai.idle = true; c.side = d.faction; c.inf = !!d.inf; c.skin = B.skin; if (B.vest) c.vest = VEST.hp; if (B.helmet) c.helmet = 1; if (B.speed) c.spd = B.speed[0] + this.R() * (B.speed[1] - B.speed[0]);
    if (d.arsenal) this.game.arm(c, e.w || rollWeapon(d.arsenal, sector, this.R()));
    c.brain = this.game.brains[d.inf ? 'infected' : 'gunman']; return c;
  }
  // nasce tudo de uma fase ou setor: NPCs, esquadrões, pontos e encontros
  populate(L) {
    const sector = L.plan ? L.plan.i : 9, list = L.enemies.map(e => ({ ...e, arch: e.arch || (e.inf ? 'infected' : 'soldier') }));
    for (const p of L.points || []) this.points.add(p);
    // quem a fase não agrupou: os que nascem perto e são do mesmo tipo formam esquadrão
    const loose = list.filter(e => !e.inf && !e.sq), groups = new Map(); let n = 0;
    for (const e of list) if (e.sq) { if (!groups.has(e.sq)) groups.set(e.sq, []); groups.get(e.sq).push(e); }
    while (loose.length) {
      const g = [loose.shift()], J = npcDef(g[0].arch).squad; if (J) for (let i = 0; i < g.length; i++) for (let k = 0; k < loose.length && g.length < J.max; k++) if (loose[k].arch === g[0].arch && Math.hypot(loose[k].x - g[i].x, loose[k].z - g[i].z) < J.join) g.push(loose.splice(k--, 1)[0]);
      groups.set('auto' + n++, g);
    }
    for (const e of list) if (e.inf) this.spawn(e.arch, e, { sector });
    for (const [tag, g] of groups) {
      const kind = this.R() < .5 ? 'police' : 'militia', chars = g.map(e => this.spawn(e.arch === 'soldier' ? kind : e.arch, e, { sector }));   // 'soldier' genérico: o grupo inteiro é polícia ou milícia
      if (chars.length > 1 || !tag.startsWith('auto')) this.squad(chars, tag);
    }
    for (const x of L.encounters || []) this.encounters.add(x);
  }
  mindOf(c) {
    if (c.mind) return c.mind; if (!(c.brain instanceof NpcBrain) || c.dead) return null;
    const d = archetype(c.arch || (c.inf ? 'infected' : c.brain.arch)), W = this.W, m = new Mind(c, d, (this.seed + Math.imul(c.id, 0x9e3779b1)) >>> 0, () => W.t, (who, line) => this.speak(who, line));
    c.mind = m; m.W = W; m.game = this.game; m.brain = c.brain; m.nav = this.nav; m.points = this.points; m.avoid = []; m.heard = this.game.awareness.seq; m.cover = m.flank = m.point = null;
    m.leaveCover = () => { if (m.cover) { m.cover = null; this.points.unclaim(m.id); } };
    m.gesture = g => W.emit('an', c.id, GESTURES[g] || g);
    // não consegue chegar: avisa o grupo, evita o lugar e diz em voz alta quando era importante
    m.noPath = (to, q) => { m.avoid.push({ x: q.x, z: q.z, until: m.now + 8 }); m.signal('SEM_CAMINHO'); m.emit(EV.NO_PATH, { x: q.x, z: q.z, destino: to }); if (to === 'cobertura') m.leaveCover(); if (to === 'inimigo' || to === 'ultima' || to === 'suspeita') m.say('sem_caminho'); };
    const end = m.onScheduleEnd; m.onScheduleEnd = () => { end.call(m); if (m.point) { this.points.vacate(m.point, m.id); m.point = null; } m.path = null; };
    this.debug.attach(m); this.minds.set(c.id, m); return m;
  }
  squad(chars, tag = null) {
    const ms = chars.map(c => this.mindOf(c)).filter(Boolean); if (!ms.length) return null; const W = this.W;
    const s = new Squad('E' + this.squadN++, ms[0].def.squad || {}, () => W.t, { tag, speak: (m, line) => this.speak(m, line) });
    for (const m of ms) s.add(m); this.squads.push(s); return s;
  }
  // fala: balão, rádio e gesto no cliente. line null = calou
  speak(m, line) { const W = this.W; if (!line) { W.emit('bx', m.id); return; } m.npc.bark = line.dur; W.emit('b', m.id, line.text, line.radio ? 1 : 0, line.dur, m.def.voice); if (line.gesture) W.emit('an', m.id, line.gesture); }

  /* ---------- tick ---------- */
  update(dt) {
    const now = this.W.t, live = now >= this.tSweep ? new Set(this.W.chars) : null; if (live) this.tSweep = now + .5; this.nav.beginTick(); this.game.awareness.update();
    for (const [id, m] of this.minds) {
      const c = m.npc; if (!c.dead && c.team === TEAM.ENEMY && (!live || live.has(c))) { if (!m.squad) m.own.update(now); continue; }
      m.exec.cancel(c.dead ? 'morto' : 'mudou de lado'); if (m.squad) m.squad.remove(m, c.dead ? 'morto' : 'saiu'); m.leaveCover(); this.points.releaseAll(id); this.minds.delete(id);
    }
    for (const s of this.squads) s.update(now); this.squads = this.squads.filter(s => s.members.length);
    this.encounters.update(dt); this.debug.update(dt);
  }
}

// História: um capítulo feito à mão do projeto (projects/<id>/stories). Este modo liga a simulação ao roteiro: conversa com personagens,
// objetos com sid, trancas, missões, enigmas e gatilhos. O estado é do grupo todo; diálogo e enigma abrem só para quem usou.
import { Mode } from './Mode.js';
import { TEAM } from '../entities/Character.js';
import { los } from '../../shared/physics.js';
import { partIndex } from '../../shared/interactables.js';
import { round2 as r2 } from '../../shared/math.js';
import { can } from '../../shared/abilities.js';
import { StoryState } from '../story/State.js';
import { Quests } from '../story/Quests.js';
import { Dialogue } from '../story/Dialogue.js';
import { Puzzles } from '../story/Puzzles.js';
import { StoryNpcBrain } from '../story/NpcBrain.js';
import { check, run, inSpot } from '../story/rules.js';
import { validate } from '../story/validate.js';

const TALK = 2.1;   // o cliente usa o mesmo alcance (grenadeArc.js)

export class StoryMode extends Mode {
  id = 'historia'; grace = 180;
  constructor(game) {
    super(game); this.quests = new Quests(this); this.dialogue = new Dialogue(this); this.puzzles = new Puzzles(this); this.brain = new StoryNpcBrain(game); this.warned = new Set();
    this.interactions = [{
      name: 'talk',
      find: (g, c) => can(c, 'conversar') && [...this.npcs.values()].filter(o => can(o, 'conversar')).map(o => ({ o, d: Math.hypot(o.x - c.x, o.z - c.z) })).filter(({ o, d }) => d < TALK && los(c.x, c.z, o.x, o.z, this.W.obs, c.y || 0, o.y || 0)).sort((a, b) => a.d - b.d)[0]?.o,
      use: (g, p, o) => { p.char.ang = Math.atan2(o.x - p.char.x, o.z - p.char.z); this.safe('diálogo ' + o.npc, () => this.dialogue.talk(p, o.npc)); }
    }];
  }

  /* ---------- roteiro incompleto ---------- */
  // roda f; se o roteiro estiver errado, avisa uma vez no console e devolve other
  safe(what, f, other = undefined) { try { return f(); } catch (e) { const t = `história ${this.chapter.id}: ${what}: ${e.message}`; if (!this.warned.has(t)) { this.warned.add(t); console.error(t); } return other; } }
  need(v, kind, id) { if (!v) throw new Error(`${kind} desconhecido: ${id}`); return v; }

  /* ---------- ciclo ---------- */
  start() {
    const L = this.W.level, C = this.chapter = this.game.content.chapters[L.chapter];
    for (const e of this.safe('roteiro em formato inesperado', () => validate(C, L, C.unit), [])) this.safe('conferência', () => { throw new Error(e); });
    this.state = new StoryState(); this.npcs = new Map(); this.sids = new Map(); this.dialogue.open.clear(); this.puzzles.using.clear(); this.sent = ''; this.tCheck = 0; this.dirty = true;
    for (const o of this.W.obs) if (o.sid) this.sids.set(o.sid, o);
    for (const n of L.npcs) {
      if (!C.npcs[n.id]) continue;   // a fase cita alguém fora do elenco: validate já avisou
      const c = this.W.spawnChar(TEAM.NEUTRAL, 'civ', n.x, n.z, 80), D = C.npcs[n.id];
      Object.assign(c, { npc: n.id, god: true, ang: n.ang, y: n.y || 0, home: { x: n.x, z: n.z }, brain: this.brain, down: !!D.down, kit: D.kit }); this.npcs.set(n.id, c);
    }
    run(this, null, C.start); this.quests.advance();
  }
  update(dt) {
    if (this.game.state !== 'play') return; this.dialogue.update();
    if ((this.tCheck -= dt) <= 0 || this.dirty) {
      this.tCheck = .25; this.triggers();
      if (this.quests.advance() || this.dirty) this.sync();
    }
  }
  // gatilhos do capítulo: { in: lugar, when, do }, uma vez cada (a não ser com once: false)
  triggers() {
    (this.chapter.triggers || []).forEach((t, i) => this.safe('gatilho ' + i, () => {
      const key = 'gatilho:' + i; if (t.once !== false && this.state.once.has(key)) return; let who = null;
      if (t.in) { const s = this.spot(t.in); who = [...this.game.players.values()].find(p => p.alive && inSpot(s, p.char)); if (!who) return; }
      if (!check(this, t.when)) return; this.state.once.add(key); run(this, who, t.do);
    }));
  }
  left(p) { this.dialogue.open.delete(p.id); this.puzzles.close(p); }
  respawnPoint() { const k = this.state.checkpoint; return k && this.spot(k) || this.W.start; }
  nextChapter() { const n = this.chapter.next; return n && Object.hasOwn(this.game.content.levels, n) ? n : null; }
  recruitable(c) { return c.team === TEAM.NEUTRAL && !c.npc; }
  finish() { for (const p of this.game.players.values()) { this.dialogue.close(p); this.puzzles.close(p); } this.sync(); this.game.end(true, this.chapter.ending, 'Fim do capítulo'); }

  /* ---------- objetos ---------- */
  unlock(p, o) {
    const L = o.lock, S = this.state;
    if (L.flag ? check(this, L.flag) : S.items.has(L.item)) { if (L.item) { this.game.toastAll('Usou: ' + this.item(L.item).n); if (L.take) S.items.delete(L.item); } this.freeLock(o); this.touch(); return true; }
    p.toast(L.msg || 'Está trancado'); return false;
  }
  // o que o capítulo ligou ao objeto: props: { sid: { parte ou '*': { when, do, else, once } ou uma lista (vale a primeira que servir) } }
  partUsed(p, o, part, open) { this.safe('objeto ' + o.sid, () => this.used(p, o, part, open)); }
  used(p, o, part, open) {
    if (!o.sid || !open) return; const A = this.chapter.props[o.sid], rules = [A?.[part.id] || A?.['*'] || []].flat();
    for (const [i, R] of rules.entries()) {
      const key = `objeto:${o.sid}.${part.id}.${i}`; if ((R.once ?? !part.again) && this.state.once.has(key)) continue;
      if (check(this, R.when)) { this.state.once.add(key); run(this, p, R.do); break; } if (R.else) { run(this, p, R.else); break; }
    }
    this.puzzles.pulled(p, o.sid);
  }
  collect(p, k) { if (!k.kind.startsWith('q:')) return false; run(this, p, [['give', k.kind.slice(2)]]); return true; }
  setProp(sid, part, open) { const o = this.need(this.sids.get(sid), 'objeto', sid); if (open && o.lock) this.freeLock(o); this.game.interaction.setPart(o, part ? partIndex(o, part) : 0, open, { story: true }); }
  setLock(sid) { this.freeLock(this.need(this.sids.get(sid), 'objeto', sid)); }
  freeLock(o) { if (!o.lock) return; o.lock = null; this.W.emit('lk', o.id, 0); }

  /* ---------- nomes do capítulo ---------- */
  item(id) { return this.chapter.items[id]; }
  spot(id) { return this.W.level.spots[id]; }
  // lugar de um objetivo: [x, z, personagem a seguir ou 0]
  place(at) {
    if (typeof at !== 'string') return null; const [k, v] = at.includes(':') ? at.split(':') : ['spot', at];
    const q = k === 'npc' ? this.npcs.get(v) : k === 'prop' ? this.sids.get(v) : this.spot(v); return q ? [r2(q.x), r2(q.z), k === 'npc' ? q.id : 0] : null;
  }

  /* ---------- cliente ---------- */
  touch() { this.dirty = true; }
  view() { const S = this.state, C = this.chapter; return { q: this.quests.view(), items: [...S.items.keys()].map(k => [k, C.items[k].n, C.items[k].d, C.items[k].m || k]), docs: [...S.docs].map(k => [k, C.docs[k].n, C.docs[k].t]) }; }
  sync() { this.dirty = false; const v = this.view(), s = JSON.stringify(v); if (s === this.sent) return; this.sent = s; this.game.io.emit('story', v); }
  packet() {
    const C = this.chapter; return { ...this.view(), chapter: C.n, models: Object.fromEntries(Object.entries(C.items).map(([k, i]) => [k, i.m || k])), npcs: [...this.npcs].map(([k, c]) => [c.id, C.npcs[k].n, C.npcs[k].look, C.npcs[k].voice || null, can(c, 'conversar') ? 1 : 0]) };
  }
  notify(kind, text) { this.game.io.emit('nt', [kind, text]); this.touch(); }
  openDoc(p, id) { const D = this.chapter.docs[id]; p.sock.emit('doc', [id, D.n, D.t]); }
  action(p, a) {
    if (a.k === 'lvl') { p.toast('Na história, a tecla K não troca de fase'); return true; }
    if (a.k === 'restart') { this.game.toastAll(`${p.name} recomeçou o capítulo`); this.game.reset(); return true; }
    if (a.k === 'dlg') { if (a.x) this.dialogue.close(p); else if (this.game.state === 'play' && p.alive) this.safe('diálogo', () => this.dialogue.answer(p, a.n, a.i)); return true; }
    if (a.k === 'pz') { if (a.x) this.puzzles.close(p); else if (this.game.state === 'play' && p.alive) this.safe('enigma', () => this.puzzles.answer(p, a.v)); return true; }
    return false;
  }
}

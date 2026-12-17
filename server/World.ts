// Estado de uma partida: fase, props, personagens, itens, projéteis, fogo e a fila de eventos do tick.
// Não tem regra de jogo: as regras ficam nos sistemas (server/systems) e nos brains (server/ai).
import { genWorld } from '../shared/levels/galpao.js';
import { genCity } from './cityLevel.js';
import { listLevelFiles, loadLevel } from './levelLoader.js';
import { genProcedural, buildSector } from '../shared/levels/procedural.js';
import { CHAPTERS } from './story/chapters/index.js';
import { setupInteract } from '../shared/interactables.js';
import { START } from '../shared/config.js';
import { Character } from './entities/Character.js';

// fases de ação (teste) e capítulos da história: todas devolvem os mesmos dados; a fase diz o seu modo (server/modes)
const ACTION = { cidade: genProcedural, galpao: genWorld, cidade_fixa: genCity };
export const ACTION_LEVELS = Object.keys(ACTION);
export const LEVELS = { ...ACTION, ...Object.fromEntries(Object.values(CHAPTERS).map(C => [C.id, seed => ({ ...C.level(seed), mode: 'historia', chapter: C.id })])) };

// Novos arquivos ficam dispon?veis sem reiniciar o servidor; cap?tulos preservam seu modo.
export function refreshLevels() {
  for (const { id, invalid } of listLevelFiles()) {
    if (!invalid && !Object.hasOwn(LEVELS, id)) { LEVELS[id] = loadLevel(id); ACTION_LEVELS.push(id); }
  }
}
refreshLevels();

export class World {
  constructor(levelName, seed = Math.random() * 1e9 | 0, levelFactory = null) {
    const L = this.level = (levelFactory || LEVELS[levelName])(seed);
    this.name = levelName; L.start = L.start || START;
    this.obs = L.obs.map(o => setupInteract({ ...o }));         // props (obstáculos), com o estado do que abre
    this.pickups = new Map(L.pickups.map(p => [p.id, { ...p }])); // Collectables no chão
    this.chars = []; this.grenades = []; this.rockets = []; this.fires = []; this.delayed = [];
    this.cars = [];                                                // carros que alguém já dirigiu (vão em todo snapshot)
    this.loose = new Set();                                        // props no ar (arremessados, caindo): ver CarrySystem
    this.moved = new Set();                                        // props que mudaram de lugar ou de mãos neste tick (vão no snapshot)
    this.events = [];                                              // eventos do tick, enviados no snapshot
    this.ids = { char: 1, proj: 1, fire: 1, prop: L.nextObs, pickup: L.nextPk };
    this.t = 0; this.kills = 0; this.flankN = 0;
  }
  get exit() { return this.level.exit; }
  get procedural() { return !!this.level.procedural; }
  get frontier() { const L = this.level; if (!L.procedural) return L.bounds ? L.bounds.z0 : -82; return L.built ? L.plan[L.built - 1].z1 : 0; }
  get complete() { const L = this.level; return !L.procedural || L.built >= L.plan.length; }
  // fase procedural: monta o próximo setor do plano e devolve o que foi criado (o Game nasce os inimigos e avisa os clientes)
  extend() {
    const L = this.level; if (this.complete) return null;
    const p = L.plan[L.built++], S = buildSector(p, this.ids);
    this.ids.prop = S.nextObs; this.ids.pickup = S.nextPk;
    const obs = S.obs.map(o => setupInteract({ ...o }));
    this.obs.push(...obs); for (const k of S.pickups) this.pickups.set(k.id, { ...k });
    L.decos.push(...S.decos); L.flats.push(...S.flats); L.lamps.push(...S.lamps); L.rooms.push(...S.rooms);
    if (S.start) L.start = S.start; if (S.exit) L.exit = S.exit;
    return { plan: p, obs, pickups: S.pickups, decos: S.decos, flats: S.flats, rooms: S.rooms, enemies: S.enemies, fires: S.fires, neutrals: S.neutrals, points: S.points, encounters: S.encounters, exit: S.exit };
  }
  get start() { return this.level.start; }
  emit(...e) { this.events.push(e); }
  later(t, f) { this.delayed.push({ t, f }); }
  spawnChar(team, kind, x, z, hp) { const c = new Character(this.ids.char++, team, kind, x, z, hp); this.chars.push(c); return c; }
  removeChar(c) { const i = this.chars.indexOf(c); if (i >= 0) this.chars.splice(i, 1); }
  removeProp(o) { const i = this.obs.indexOf(o); if (i >= 0) this.obs.splice(i, 1); }
  *living(filter) { for (const c of this.chars) if (!c.dead && (!filter || filter(c))) yield c; }
  // ações agendadas (explosão em cadeia com atraso)
  updateDelayed(dt) { for (let i = this.delayed.length - 1; i >= 0; i--) { const d = this.delayed[i]; d.t -= dt; if (d.t <= 0) { this.delayed.splice(i, 1); d.f(); } } }
}


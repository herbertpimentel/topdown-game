// Interactable: o que o jogador faz com E. Cada interação é um objeto com find() e use(),
// testadas em ordem de prioridade.
// Gente vem primeiro; tudo o que ABRE (porta, carro, móvel) é uma interação só, descrita em shared/interactables.js.
import { boxDist } from '../../shared/math.js';
import { los } from '../../shared/physics.js';
import { rollContainer } from '../../shared/items.js';
import { REVIVE_HP } from '../../shared/wounds.js';
import { findCarry } from '../../shared/carry.js';
import { GRAB, partFirst } from '../../shared/melee.js';
import { round2 as r2 } from '../../shared/math.js';
import { can, val } from '../../shared/abilities.js';
import { findPart, partBox, isOpen, defOf, defId } from '../../shared/interactables.js';

// ao alcance e sem parede no meio
const near = (g, c, o, r) => Math.hypot(o.x - c.x, o.z - c.z) < r && los(c.x, c.z, o.x, o.z, g.world.obs, c.y || 0, o.y || 0);

// depois de levantar e de abater vêm os usos do modo de jogo (conversar, na história)
const INTERACTIONS = [
  { // levantar quem está caído (colega, aliado ou civil ferido)
    name: 'revive',
    find: (g, c) => can(c, 'levantar') && g.world.chars.find(o => o !== c && o.down && !o.dead && !o.npc && o.team !== 'e' && near(g, c, o, 1.9)),
    use(g, p, o) { g.damage.revive(o, Math.min(o.max, val(p.char, 'levantar', 'vida', REVIVE_HP))); g.bark(o, 'Valeu!', 0); p.toast('Levantou o ferido'); }
  },
  { // abate silencioso: inimigo desprevenido ao alcance (não faz barulho)
    name: 'takedown',
    find: (g, c) => can(c, 'abate') && g.world.chars.find(e => e.team === 'e' && !e.dead && e.ai.idle && !e.grabbed && near(g, c, e, GRAB.reach)),
    use: (g, p, e) => g.combat.takedown(p, e)
  },
  { // recrutar civil: vira aliado que segue e atira
    name: 'recruit',
    find: (g, c) => can(c, 'recrutar') && g.world.chars.find(n => g.mode.recruitable(n) && !n.dead && !n.down && near(g, c, n, 2.4)),
    use(g, p, n) { g.makeAlly(n, p); g.bark(n, 'Tô contigo!', 0); p.toast('Aliado recrutado'); }
  },
  { // item do chão: abaixa e pega
    name: 'pick',
    find(g, c, p) { const k = g.loot.reachable(p); return k && !partFirst(c, findPart(c, g.world.obs), k) ? k : null; },
    use: (g, p, k) => g.loot.grab(p, k)
  },
  { // objeto que abre: porta, carro, móvel, caixa registradora... (dados em shared/interactables.js)
    name: k => defId(k.o),
    find: (g, c) => findPart(c, g.world.obs),
    use: (g, p, k) => k.p.seat ? g.vehicles.enter(p, k.o, k.p) : k.p.again ? g.mode.partUsed(p, k.o, k.p, true) : g.interaction.setPart(k.o, k.i, !isOpen(k.o, k.i), { by: p, at: k })
  },
  { // objeto leve: pega nas mãos (regras em shared/carry.js). Por último: abrir e falar vêm antes
    name: 'carry',
    find: (g, c) => findCarry(c, c.ang, g.world.obs),
    use: (g, p, o) => g.carry.grab(p, o)
  }
];

// Efeitos de abrir uma parte: does: { nome: parâmetro } em shared/interactables.js. Para uma parte fazer algo novo, adicione
// aqui a função e use o nome nos dados. x = { g, p (jogador ou null), o (prop), part, at (ponto da parte) }
export const EFFECTS = {
  // saqueia uma vez só; o prefab pode trocar a tabela (opção loot)
  loot(x, table) {
    const { g, p, o, part } = x, bit = 1 << defOf(o).parts.indexOf(part); if (!p || o.got & bit) return; o.got |= bit;
    const L = o.loot === undefined ? table : typeof o.loot === 'object' ? o.loot[part.id] ?? table : o.loot, items = L ? rollContainer(L) : [];
    g.loot.spill(items, x.at, p.char); if (!items.length && !(o.sid && o.loot === false)) p.toast('Vazio');   // objeto da história: quem responde é o roteiro
  },
  noise(x, r) { x.g.awareness.noise(x.at.x, x.at.z, r, null, 'impacto'); },
  event(x, name) { x.g.ai.encounters.fire(name, { x: x.at.x, z: x.at.z }); }   // gatilho { event: nome } de um encontro
};

export class InteractionSystem {
  constructor(game) { this.game = game; }
  interact(p) {
    const c = p.char; c.act = 3; c.actT = .4;
    for (const it of [...INTERACTIONS.slice(0, 2), ...this.game.mode.interactions, ...INTERACTIONS.slice(2)]) { const target = it.find(this.game, c, p); if (target) { const name = it.name.call ? it.name(target) : it.name; it.use(this.game, p, target); this.game.ai.encounters.fire('interact', { name, x: target.x, z: target.z }); return name; } }
    return null;
  }
  // abre ou fecha uma parte de um prop. by: jogador que abriu; at: ponto da parte; kicked: arrombada (faz barulho);
  // story: quem abriu foi o roteiro (passa pela tranca e não dispara os efeitos do capítulo de novo)
  setPart(o, i, open, { by = null, who = by && by.char, at = null, kicked = false, story = false } = {}) {
    const W = this.game.world, part = defOf(o).parts[i];
    if (o.dead || isOpen(o, i) === open) return false;
    if (open && o.lock && !story && !(by && this.game.mode.unlock(by, o))) return false;   // trancado: só a chave (ou a história) abre
    if (part.pass && !open && W.chars.some(c => !c.dead && boxDist(o, c.x, c.z) < c.r + .05)) return false;   // não fecha em cima de alguém
    if (open && part.pass && who) o.dir = (o.w > o.d ? who.z - o.z : who.x - o.x) > 0 ? -1 : 1;   // a porta abre para longe de quem empurra
    o.on = open ? o.on | 1 << i : o.on & ~(1 << i); if (part.pass) o.open = open;
    W.emit('dr', o.id, i, open ? 1 : 0, kicked ? 1 : 0, o.dir || 0); if (who && !kicked && !story) W.emit('hd', who.id, open && (part.pass || part.seat) ? 1 : 0, r2((at ? at.x : o.x) - who.x), r2((at ? at.z : o.z) - who.z)); if (kicked) this.game.awareness.noise(o.x, o.z, 12, null, 'porta');
    if (open && part.does) { const x = { g: this.game, p: by, o, part, at: at || partBox(o, part) }; for (const [k, v] of Object.entries(part.does)) EFFECTS[k](x, v); }
    if (!story) this.game.mode.partUsed(by, o, part, open);
    return true;
  }
  // porta de passagem (IA, chute)
  setDoor(o, open, kicked = false, who = null) { return this.setPart(o, 0, open, { kicked, who }); }
}

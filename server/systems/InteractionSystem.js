// Interactable: o que o jogador faz com E. Cada interação é um objeto com find() e use(),
// testadas em ordem de prioridade. Para criar uma nova, basta adicionar outra na lista INTERACTIONS.
import { rand, pick, boxDist } from '../../shared/math.js';
import { TAU } from '../../shared/math.js';
import { LOOT, rollLoot } from '../../shared/items.js';
import { REVIVE_HP } from '../../shared/wounds.js';

const INTERACTIONS = [
  { // levantar quem está caído (colega, aliado ou civil ferido)
    name: 'revive',
    find: (g, c) => g.world.chars.find(o => o !== c && o.down && !o.dead && o.team !== 'e' && Math.hypot(o.x - c.x, o.z - c.z) < 1.9),
    use(g, p, o) { g.damage.revive(o, REVIVE_HP); g.bark(o, 'Valeu!', 0); p.toast('Levantou o ferido'); }
  },
  { // abate silencioso: inimigo desprevenido ao alcance (não faz barulho)
    name: 'takedown',
    find: (g, c) => g.world.chars.find(e => e.team === 'e' && !e.dead && e.ai.idle && Math.hypot(e.x - c.x, e.z - c.z) < 2.1),
    use(g, p, e) {
      const c = p.char, dx = (e.x - c.x) || .01, dz = e.z - c.z, d = Math.hypot(dx, dz); c.ang = Math.atan2(dx, dz);
      g.world.emit('tk', c.id, e.id); g.damage.kill(e, dx / d, dz / d, c, 1.2);
    }
  },
  { // recrutar civil: vira aliado que segue e atira
    name: 'recruit',
    find: (g, c) => g.world.chars.find(n => n.team === 'n' && !n.dead && !n.down && Math.hypot(n.x - c.x, n.z - c.z) < 2.4),
    use(g, p, n) { g.makeAlly(n, p); g.bark(n, 'Tô contigo!', 0); p.toast('Aliado recrutado'); }
  },
  { // baú de suprimentos: espalha itens em volta
    name: 'cache',
    find: (g, c) => g.world.caches.find(k => !k.open && Math.hypot(k.x - c.x, k.z - c.z) < 1.9),
    use(g, p, k) {
      k.open = true; g.world.emit('c', k.id);
      const n = 2 + (Math.random() * 3 | 0);
      for (let i = 0; i < n; i++) {
        let kind = rollLoot(LOOT.cache); if (kind === 'weapon') kind = pick(LOOT.cacheWeapons);
        const a = rand(0, TAU); g.loot.spawn(kind, k.x + Math.sin(a) * 1.1, k.z + Math.cos(a) * 1.1);
      }
      p.toast('Suprimentos encontrados');
    }
  },
  { // porta mais próxima: abre ou fecha
    name: 'door',
    find(g, c) {
      let door = null, bd = 1.6;
      for (const o of g.world.obs) if (o.t === 'door' && !o.dead && Math.abs(c.y) < 1) { const d = boxDist(o, c.x, c.z); if (d < bd) { bd = d; door = o; } }
      return door;
    },
    use(g, p, o) { g.interaction.setDoor(o, !o.open); }
  }
];

export class InteractionSystem {
  constructor(game) { this.game = game; }
  interact(p) {
    const c = p.char; c.act = 3; c.actT = .4;
    for (const it of INTERACTIONS) { const target = it.find(this.game, c); if (target) { it.use(this.game, p, target); return it.name; } }
    return null;
  }
  // abre/fecha porta (não fecha em cima de alguém); arrombar faz barulho
  setDoor(o, open, kicked = false) {
    const W = this.game.world;
    if (o.open === open || o.dead) return false;
    if (!open && W.chars.some(c => !c.dead && boxDist(o, c.x, c.z) < c.r + .05)) return false;
    o.open = open; W.emit('dr', o.id, open ? 1 : 0, kicked ? 1 : 0); if (kicked) this.game.awareness.noise(o.x, o.z, 12); return true;
  }
}

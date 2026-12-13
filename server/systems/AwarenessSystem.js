// Percepção coletiva dos inimigos: barulho acorda quem está perto, e quem é alertado avisa o grupo.
export class AwarenessSystem {
  constructor(game) { this.game = game; }
  get W() { return this.game.world; }
  noise(x, z, r) { for (const e of this.W.chars) if (e.team === 'e' && !e.dead && e.ai.idle && Math.hypot(e.x - x, e.z - z) < r * (e.inf ? 1.35 : 1)) this.alert(e); }
  alert(e) {
    const W = this.W; if (!e.ai.idle) return; e.ai.idle = false; W.emit('a', e.id); e.ai.st = 'seek';
    e.ai.role = W.flankN++ % 3 === 2 ? 'flank' : 'cover';   // um em cada três tenta flanquear
    for (const o of W.chars) if (o.team === 'e' && !o.dead && o.ai.idle && Math.hypot(o.x - e.x, o.z - e.z) < 10) this.alert(o);
  }
}

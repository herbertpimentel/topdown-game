// Personagem do mundo (jogador, inimigo, aliado ou civil). Só estado; o comportamento vem do "brain" (server/ai)
// e dos sistemas (server/systems). Os nomes curtos dos campos são os mesmos usados pela física compartilhada.
export const TEAM = { PLAYER: 'p', ENEMY: 'e', NEUTRAL: 'n' };
export const KIND = { player: 0, enemy: 1, civ: 2, ally: 3 };   // código enviado pela rede

export class Character {
  constructor(id, team, kind, x, z, hp) {
    this.id = id; this.team = team; this.kind = kind;
    // Transform
    this.x = x; this.z = z; this.y = 0; this.vy = 0; this.ang = 0; this.r = .42;
    // Health
    this.hp = hp; this.max = hp; this.dead = false;
    // ferimentos (shared/wounds.js): caído, sangrando, mancando, colete, cambaleando
    this.down = false; this.bleed = 0; this.leg = 0; this.legSide = 1; this.vest = 0; this.stag = 0;
    // Arma (NPCs: pente e recarga; jogadores usam o inventário da sessão)
    this.cd = 0; this.mag = 24; this.rl = 0;
    // estado de ação e fala
    this.bark = 0; this.roll = 0; this.rollCd = 0; this.act = 0; this.actT = 0;
    // memória da IA (cada brain guarda o que precisa aqui)
    this.ai = { lx: x, lz: z };
    this.brain = null;   // ver server/ai
  }
  get alive() { return !this.dead; }
  // pode atingir o outro? (não acerta o próprio time nem civis)
  isHostileTo(o) { return o !== this && o.team !== this.team && o.team !== TEAM.NEUTRAL; }
  distTo(o) { return Math.hypot(o.x - this.x, o.z - this.z); }
}

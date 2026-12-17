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
    this.prone = false;   // rastejando de propósito (jogador): ver shared/movement.js
    this.seenK = 0; this.seenT = -9;   // o quanto algum inimigo já percebeu (0..1) e quando: indicador de furtividade
    this.busy = 0;        // tempo que falta de um gesto que prende no lugar (abate, pegar do chão)
    this.mel = 'fist';    // arma branca que carrega (shared/melee.js); só bate com ela quem a equipa
    this.grabbed = null;  // sendo abatido por este personagem
    this.lamp = false;    // lanterna acesa (jogador)
    this.hid = null;      // luz, mato e quanto isso esconde: { k, light, grass }, ver shared/stealth.js
    this.helmet = null;   // null = não usa; 1 = na cabeça; 0 = um tiro arrancou
    this.gone = 0; this.lim = [0, 0, 0, 0, 0];   // membros arrancados (bits, ver LIMBS) e dano acumulado em cada um
    this.crawl = false; this.disarmed = false;   // infectado sem perna rasteja; soldado sem braço perde a arma
    this.knock = 0;       // derrubado sem ferimento grave (escopeta de perto): levanta quando zera
    // Arma (NPCs: pente e recarga; jogadores usam o inventário da sessão)
    this.cd = 0; this.mag = 24; this.rl = 0; this.weapon = null;   // weapon: arma do inimigo (ver npcWeapon em shared/weapons.js); cai no chão quando ele morre
    // estado de ação e fala
    this.car = null;      // prop que está dirigindo (ver VehicleSystem)
    this.vault = null;    // subindo em algo, no cabo, na escada vertical, nadando, na viga (shared/traverse.js e movement.js)
    this.zip = this.lad = null; this.swim = this.wade = this.sunk = this.bal = false; this.air = 1; this.gy = undefined; this.fell = 0; this.splash = 0;
    this.lift = 0;        // tempo que falta para tirar do chão algo pesado
    this.carry = null;    // prop nas mãos (ver CarrySystem)
    this.bark = 0; this.jump = 0; this.jumpCd = 0; this.act = 0; this.actT = 0;
    // memória da IA (cada brain guarda o que precisa aqui)
    this.ai = { lx: x, lz: z };
    this.brain = null;   // ver server/ai
  }
  get alive() { return !this.dead; }
  // lado na briga: infectado e soldado são do time inimigo ('e'), mas também inimigos entre si
  get faction() { return this.inf ? 'z' : this.team === TEAM.ENEMY ? this.side || this.team : this.team; }   // side: facção do arquétipo (shared/npcs.js)
  isHostileTo(o) { return o !== this && o.faction !== this.faction && o.team !== TEAM.NEUTRAL; }
  distTo(o) { return Math.hypot(o.x - this.x, o.z - this.z); }
}

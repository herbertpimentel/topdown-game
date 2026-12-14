// Formato da rede (compacto, arrays em vez de objetos). Tudo o que sai do servidor passa por aqui.
// Por que arrays? Um personagem como objeto {"id":3,"x":1.25,...} repete o nome de cada campo em todo pacote, 30 vezes
// por segundo, para cada jogador. Como array [3,1.25,...] só vão os valores, e os dois lados combinam a posição de
// cada campo. Flags booleanas vão juntas num inteiro, um bit cada (charFlags): 1 = morto, 2 = rolando, 4 = desatento...
// e o cliente testa com `flags & 512`. Números são arredondados a 2 casas (centímetros bastam).
import { round2 as r2 } from '../../shared/math.js';
import { WIDS, ORDER, WD } from '../../shared/weapons.js';
import { covered } from '../../shared/physics.js';
import { ZONES } from '../../shared/config.js';
import { KIND } from '../entities/Character.js';

// prop: [id, x, z, w, d, h, tipo, semente visual, y0, eixo, direção, aberto, dobradiça, material]
export const propRow = o => [o.id, r2(o.x), r2(o.z), r2(o.w), r2(o.d), r2(o.h), o.t, o.vs, r2(o.y0 || 0), o.ax || 0, o.dir || 0, o.open ? 1 : 0, o.hinge || 0, o.m || 'solid'];

const charFlags = c => (c.dead ? 1 : 0) | (c.roll > 0 ? 2 : 0) | (c.ai.idle ? 4 : 0) | (c.rl > 0 ? 8 : 0) | (covered(c) ? 16 : 0) | (c.crouch ? 32 : 0) | (c.vault ? 64 : 0) | (c.slide > 0 ? 128 : 0) | (c.sprint ? 256 : 0) | (c.down ? 512 : 0) | (c.leg > .2 ? 1024 : 0) | (c.legSide > 0 ? 2048 : 0) | (c.stag > 0 ? 4096 : 0);
const weaponIndex = (c, p) => p ? WIDS.indexOf(p.inventory.current.id) : c.inf ? -1 : c.team === 'e' ? 7 : c.kind === 'civ' ? -1 : 8;

export function roster(players) { return [...players.values()].map(p => [p.id, p.name, p.col, p.char ? p.char.id : 0]); }

// estado completo para quem acabou de entrar (ou quando a fase reinicia)
// versão do servidor: muda a cada deploy; o cliente antigo que reconectar recarrega a página
export const BUILD = String(Date.now());
export function initPacket(game, p) {
  const W = game.world, L = W.level, col = c => c.pid ? (game.players.get(c.pid)?.col ?? 0) : 0;
  return {
    ver: BUILD, you: p.id, char: p.char.id, exit: L.exit, carpets: L.carpets, env: game.env, level: W.name, zones: L.zones || ZONES.map(z => z.n), zoneZ: L.zoneZ || ZONES, bounds: L.bounds || null, flats: L.flats || [], decos: L.decos || [], lamps: L.lamps || [], floor: L.floor || 'tiles',
    obs: W.obs.map(propRow),
    pickups: [...W.pickups.values()].map(k => [k.id, k.kind, k.x, k.z, k.y || 0]),
    caches: W.caches.map(c => [c.id, c.open ? 1 : 0]),
    fires: W.fires.map(f => [f.id, f.x, f.z, f.s]),
    dead: W.chars.filter(c => c.dead).map(c => [c.id, r2(c.x), r2(c.z), r2(c.ang), KIND[c.kind], col(c), r2(c.y || 0), c.skin || 0]),
    roster: roster(game.players)
  };
}

// snapshot do tick: personagens, projéteis, eventos e o estado privado de cada jogador
export function sendSnapshots(game) {
  const W = game.world, cs = [];
  for (const c of W.chars) {
    if (c.dead && !(c.fly && Math.abs(c.fly.vx) + Math.abs(c.fly.vz) > .02)) continue;
    const p = c.pid ? game.players.get(c.pid) : null;
    cs.push([c.id, r2(c.x), r2(c.z), r2(c.ang), Math.max(0, Math.round(c.hp / c.max * 100)), charFlags(c), KIND[c.kind], p ? p.col : (c.skin || 0), weaponIndex(c, p), r2(c.y || 0), c.act || 0]);
  }
  const shared = { t: r2(W.t), c: cs, g: W.grenades.map(g => [g.id, r2(g.x), r2(g.y), r2(g.z)]), r: W.rockets.map(r => [r.id, r2(r.x), r2(r.z), r2(Math.atan2(r.dx, r.dz))]), e: W.events, k: W.kills };
  for (const p of game.players.values()) {
    const c = p.char, inv = p.inventory;
    p.sock.emit('s', {
      ...shared, me: [p.seq, r2(c.x), r2(c.z), r2(c.roll), r2(c.rollCd), r2(c.rdx || 0), r2(c.rdz || 0), Math.ceil(Math.max(0, c.hp)), inv.cur,
        inv.slots.map(v => [ORDER.indexOf(v.id), v.mag, v.res === Infinity ? -1 : v.res]), inv.reloadT > 0 ? r2(1 - inv.reloadT / inv.def.rl) : -1, p.gren, p.scrap, c.dead ? 1 : 0, r2(Math.max(0, p.respawn)), r2(c.vx || 0), r2(c.vz || 0), r2(c.sta ?? 1), r2(c.staD || 0), c.ex ? 1 : 0, r2(c.y || 0), r2(c.vy || 0), c.vault ? [r2(c.vault.t), r2(c.vault.x0), r2(c.vault.z0), r2(c.vault.y0), r2(c.vault.x1), r2(c.vault.z1), r2(c.vault.y1)] : 0, c.slide > 0 ? [r2(c.slide), r2(c.sdx), r2(c.sdz)] : 0, r2(c.slideCd || 0), c.down ? 1 : 0, r2(c.leg || 0)]
    });
  }
  W.events = [];
}

// setor novo da fase procedural: só as peças criadas agora (o cliente monta e soma ao que já tem)
export function chunkPacket(game, ch) {
  return {
    obs: ch.obs.map(propRow), decos: ch.decos, flats: ch.flats, exit: ch.exit || null,
    pickups: ch.pickups.map(k => [k.id, k.kind, k.x, k.z, k.y || 0]), caches: ch.caches.map(c => [c.id, 0])
  };
}

// Formato da rede (compacto, arrays em vez de objetos). Tudo o que sai do servidor passa por aqui.
import { propRow } from '../../shared/propRow.js';
import { round2 as r2 } from '../../shared/math.js';
import { WIDS, ORDER, WD } from '../../shared/weapons.js';
import { carSpeed, specOf } from '../../shared/vehicle.js';
import { isPushing } from '../../shared/carry.js';
import { MIDS } from '../../shared/melee.js';
import { HEAL } from '../../shared/bag.js';
import { HANDS } from '../../shared/inventory.js';
import { vaultKind } from '../../shared/traverse.js';
import { covered, inDeep } from '../../shared/physics.js';
import { ZONES } from '../../shared/config.js';
import { spotted } from '../ai/Senses.js';
import { can, val } from '../../shared/abilities.js';
import { KIND } from '../entities/Character.js';

export { propRow };
const r3 = v => Math.round(v * 1000) / 1000;
// prop que mudou de lugar ou de mãos: [id, x, z, base, quem carrega (-1 no ar), quartos de volta]
const moveRow = o => [o.id, r3(o.x), r3(o.z), r3(o.y0 || 0), o.held || 0, o.turn || 0, ...(o.parentId ? [r3(o.attachmentYaw || 0)] : [])];

const charFlags = (c, p) => (c.dead ? 1 : 0) | (c.jump > 0 ? 2 : 0) | (c.ai.idle ? 4 : 0) | (c.rl > 0 || p && p.inventory.reloadT > 0 ? 8 : 0) | (covered(c) ? 16 : 0) | (c.crouch ? 32 : 0) | (c.vault ? 64 : 0) | (c.slide > 0 ? 128 : 0) | (c.sprint ? 256 : 0) | (c.down ? 512 : 0) | (c.leg > .2 ? 1024 : 0) | (c.legSide > 0 ? 2048 : 0) | (c.stag > 0 ? 4096 : 0) | (c.helmet === 0 ? 8192 : 0) | (c.car ? 16384 : 0) | (isPushing(c) ? 32768 : 0) | (c.zip ? 2097152 : 0) | (c.lad ? 8388608 : 0) | (p && p.heal > 0 ? 65536 : 0) | (c.swim ? 1048576 : 0) | (c.bal ? 4194304 : 0) | (c.carry ? 131072 : 0) | (c.prone ? 262144 : 0) | (c.lamp ? 524288 : 0) | (c.swim && inDeep(c) === 'afoga' ? 16777216 : 0) | (c.sunk ? 33554432 : 0);
// subida em andamento, para os outros verem as mãos na beirada: [andamento 0..1, borda x e z, altura de saída e de chegada, jeito de subir (vaultKind)]
const vaultRow = v => [r2(Math.min(1, v.t / v.T)), r2(v.ex), r2(v.ez), r2(v.y0), r2(v.y1), vaultKind(v)];
// o que está na mão: posição em HANDS (as armas vêm primeiro, na ordem de WIDS)
const weaponIndex = (c, p) => p ? HANDS.indexOf(p.inventory.hand) : !can(c, 'atirar') ? -1 : c.inf ? -1 : c.team === 'e' ? (c.disarmed ? -1 : WIDS.indexOf(c.weapon || 'enemy')) : c.kind === 'civ' ? -1 : 8;

// cor e personagem do jogador num número só: cor + 8 x posição em heroes
const colOf = (game, p) => p.col + 8 * game.heroIndex(p);

export function roster(players) { return [...players.values()].map(p => [p.id, p.name, p.col, p.char ? p.char.id : 0]); }

// estado completo para quem acabou de entrar (ou quando a fase reinicia)
// versão do servidor: muda a cada deploy; o cliente antigo que reconectar recarrega a página
export const BUILD = String(Date.now());
export function initPacket(game, p) {
  const W = game.world, L = W.level, col = c => c.pid ? (game.players.has(c.pid) ? colOf(game, game.players.get(c.pid)) : 0) : 0;
  return {
    ver: BUILD, you: p.id, char: p.char.id, exit: L.exit, carpets: L.carpets, env: game.env, atmosphere: L.atmosphere || null, level: W.name, zones: L.zones || ZONES.map(z => z.n), zoneZ: L.zoneZ || ZONES, bounds: L.bounds || null, flats: L.flats || [], decos: L.decos || [], lamps: L.lamps || [], rooms: L.rooms || [], floor: L.floor || 'tiles', look: L.look || null,
    kit: p.char.kit,   // habilidades do personagem, para a predição e os avisos na tela
    looks: W.chars.filter(c => c.look && !c.pid).map(c => [c.id, c.look]),   // aparência de quem é um personagem do projeto
    heroes: game.content.heroes,   // aparência dos jogadores neste projeto (vazio: as do motor)
    mode: game.mode.id, story: game.mode.packet(p),   // narrativa: só existe no modo história
    obs: W.obs.map(propRow), held: W.obs.filter(o => o.held).map(moveRow),
    pickups: [...W.pickups.values()].map(k => [k.id, k.kind, k.x, k.z, k.y || 0]),
    fires: W.fires.map(f => [f.id, f.x, f.z, f.s, f.o ? f.o.id : 0]),
    dead: W.chars.filter(c => c.dead).map(c => [c.id, r2(c.x), r2(c.z), r2(c.ang), KIND[c.kind], col(c), r2(c.y || 0), c.skin || 0, c.helmet === 0 ? 1 : 0, c.gone]),
    roster: roster(game.players)
  };
}

// snapshot do tick: personagens, projéteis, eventos e o estado privado de cada jogador
export function sendSnapshots(game) {
  const W = game.world, cs = [];
  for (const c of W.chars) {
    if (c.dead && !(c.fly && Math.abs(c.fly.vx) + Math.abs(c.fly.vz) > .02)) continue;
    const p = c.pid ? game.players.get(c.pid) : null;
    cs.push([c.id, r2(c.x), r2(c.z), r2(c.ang), Math.max(0, Math.round(c.hp / c.max * 100)), charFlags(c, p), KIND[c.kind], p ? colOf(game, p) : (c.skin || 0), weaponIndex(c, p), r2(c.y || 0), c.act || 0, c.gone, MIDS.indexOf(c.mel), ...(c.vault ? [vaultRow(c.vault)] : [])]);
  }
  const shared = { t: r2(W.t), c: cs, g: W.grenades.map(g => [g.id, r2(g.x), r2(g.y), r2(g.z), g.rock ? 1 + g.kind : 0]), r: W.rockets.map(r => [r.id, r2(r.x), r2(r.z), r2(Math.atan2(r.dx, r.dz))]), e: W.events, k: W.kills,
    v: W.cars.map(o => [o.id, r2(o.x), r2(o.z), r3(o.yaw), o.drv || 0, r2(carSpeed(o)), r2(o.sa), r2(o.slip), o.brk, o.skid]),   // carros já dirigidos
    mv: [...W.moved].filter(o => !o.dead).map(moveRow) };
  for (const p of game.players.values()) {
    const c = p.char, inv = p.inventory;
    p.sock.emit('s', {
      ...shared, me: [p.seq, r2(c.x), r2(c.z), r3(c.jump), r3(c.jumpCd || 0), r3(c.gy ?? c.y), (c.swim ? 1 : 0) | (c.wade ? 2 : 0) | (c.sunk ? 4 : 0), Math.ceil(Math.max(0, c.hp)), inv.cur,
        inv.slots.map(v => [ORDER.indexOf(v.id), v.mag, v.res === Infinity ? -1 : v.res]), inv.reloadT > 0 ? r2(1 - inv.reloadT / inv.def.rl) : -1, p.gren, p.kills, c.dead ? 1 : 0, r2(Math.max(0, p.respawn)), r2(c.vx || 0), r2(c.vz || 0), r2(c.sta ?? 1), r2(c.staD || 0), c.ex ? 1 : 0, r2(c.y || 0), r2(c.vy || 0), c.vault ? [r3(c.vault.t), r2(c.vault.x0), r2(c.vault.z0), r2(c.vault.y0), r2(c.vault.x1), r2(c.vault.z1), r2(c.vault.y1), r3(c.vault.T), r3(c.vault.ex), r3(c.vault.ez), r3(c.vault.f), c.vault.air, c.vault.lad || 0] : 0, c.slide > 0 ? [r2(c.slide), r2(c.sdx), r2(c.sdz)] : 0, r2(c.slideCd || 0), c.down ? 1 : 0, r2(c.leg || 0),
        c.car ? [c.car.id, r3(c.car.x), r3(c.car.z), r3(c.car.yaw), r3(c.car.vx), r3(c.car.vz), Math.max(0, Math.round(c.car.hp / specOf(c.car).hp * 100)), r3(c.car.w2), r3(c.car.sa), r3(c.car.al)] : 0,
        c.carry ? c.carry.id : 0, c.push ? [c.push, r3(c.pushT)] : 0, r3(Math.max(0, c.lift)), r2(spotted(c, W.t)), c.hid ? [r2(c.hid.k), r2(c.hid.light), c.hid.grass ? 1 : 0] : 0, p.rocks, r3(Math.max(0, c.busy)), p.bottles, p.cans, c.zip ? [c.zip.id, r3(c.zip.s), r3(c.zip.v), c.zip.f, r2(c.zip.far), r3(c.zip.in)] : 0,
        p.meds, HANDS.indexOf(inv.hand), p.heal > 0 ? r2(p.heal / HEAL.T) : -1, c.lad ? [c.lad.id, r3(c.lad.v), r3(Math.min(9, c.lad.in))] : 0, r2(c.air ?? 1)]
    });
  }
  W.events = []; W.moved.clear();
}

// setor novo da fase procedural: só as peças criadas agora (o cliente monta e soma ao que já tem)
export function chunkPacket(game, ch) {
  return {
    obs: ch.obs.map(propRow), decos: ch.decos, flats: ch.flats, rooms: ch.rooms, exit: ch.exit || null,
    pickups: ch.pickups.map(k => [k.id, k.kind, k.x, k.z, k.y || 0])
  };
}

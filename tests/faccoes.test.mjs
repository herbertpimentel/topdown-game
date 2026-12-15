// Facções: infectado e soldado brigam entre si, soldado se defende, fogo amigo; e desmembramento.
import { makeGame, check, done } from './helpers.mjs';
import { AIM } from '../shared/wounds.js';
import { FRIENDLY_FIRE } from '../shared/config.js';
import { WD } from '../shared/weapons.js';

const { g, p, step } = makeGame('galpao'), c = p.char, W = g.world, emit = W.emit.bind(W); let log = []; W.emit = (...e) => { log.push(e); emit(...e); };
const clear = () => { W.chars.splice(0, W.chars.length, c); W.obs.length = 0; W.fires.length = 0; W.pickups.clear(); log = []; Object.assign(c, { x: 0, z: 0, y: 0, hp: 100, god: 1, down: false, dead: false }); };
const soldier = (x, z, o = {}) => { const e = W.spawnChar('e', 'enemy', x, z, 100); Object.assign(e, { skin: 1, helmet: 1, brain: g.brains.gunman }, o); g.arm(e, o.weapon || 'rifle'); e.ai.idle = !o.awake; return e; };
const zombie = (x, z, o = {}) => { const e = W.spawnChar('e', 'enemy', x, z, 90); Object.assign(e, { inf: true, skin: 2, spd: 2.4, brain: g.brains.infected }, o); e.ai.idle = !o.awake; return e; };

/* ---------- infectado x soldado ---------- */
clear(); c.x = 20; let s = soldier(0, -8, { brain: null }), z = zombie(0, -10, { awake: 1 });
step({}, 60); check('infectado ataca soldado', s.hp < 100 && log.some(e => e[0] === 'ml' && e[1] === z.id), `hp=${s.hp}`);
let wins = 0; for (let i = 0; i < 12; i++) { clear(); c.x = 25; s = soldier(0, -8, { ang: 0 }); z = zombie(0, 0, { awake: 1 }); step({}, 30 * 9); if (z.dead && !s.dead) wins++; }
check('soldado se defende e costuma vencer um infectado', wins >= 7, `${wins} de 12`);
clear(); c.x = 25; s = soldier(0, -8, { awake: 1, weapon: 'pistol' }); z = zombie(0, -6.8, { awake: 1, hp: 1e4, brain: null }); step({}, 45);
check('encostou: soldado chuta para abrir espaço', log.some(e => e[0] === 'ml' && e[1] === s.id));
clear(); c.x = 25; c.z = 0; W.obs.push({ id: 990, x: 12, z: -4, w: .6, d: 60, h: 4, y0: 0, t: 'wall', m: 'solid', hp: Infinity }); s = soldier(0, -8, { ang: 0 }); z = zombie(0, -4, { awake: 1 });
step({}, 30 * 14); check('depois da briga não sai caçando quem não viu', s.dead || s.down || !s.ai.hunt, `idle=${s.ai.idle}`);
check('abate feito por NPC não conta para o esquadrão', W.kills === 0 || !z.dead, `abates=${W.kills}`);

/* ---------- fogo amigo ---------- */
clear(); s = soldier(0, -8, { brain: null, ang: 0 }); let m = soldier(0, -5, { brain: null, hp: 1e4 }); s.ang = 0; g.combat.fire(s, WD.rifle, 'rifle'); g.combat.fire(s, WD.rifle, 'rifle'); g.combat.fire(s, WD.rifle, 'rifle');
check('bala de soldado acerta colega na frente', m.hp < 1e4);
check('mas ele repara no colega na linha de tiro', g.combat.friendAhead(s, c) && !g.combat.friendAhead(m, c));
clear(); m = W.spawnChar('p', 'ally', 0, -5, 1e4); c.ang = Math.PI; c.aimH = AIM.chest; for (let i = 0; i < 5; i++) { c.bloom = 0; g.combat.fire(c, WD.rifle, 'rifle'); }
const hits = log.filter(e => e[0] === 'h'); check('bala do esquadrão acerta aliado com dano reduzido', hits.length > 0 && hits.every(e => e[7] <= WD.rifle.dmg * 1.1 * FRIENDLY_FIRE.p), hits.map(e => e[7]).join());

/* ---------- desmembramento ---------- */
const D = g.damage, hit = (e, zone, lx, dmg, n = 1) => { for (let i = 0; i < n && !e.dead; i++) D.hurt(e, dmg, 0, -1, c, e.x + lx * Math.cos(e.ang), e.z - lx * Math.sin(e.ang), 0, 2.5, { zone, h: AIM[zone], wd: WD.rifle, dist: 6 }); };
clear(); z = zombie(0, -6, { awake: 1, hp: 1e4 }); hit(z, 'legs', -.1, 28, 2); check('dois tiros de fuzil não arrancam a perna', !z.gone); hit(z, 'legs', -.1, 28);
check('o terceiro na mesma perna arranca', z.gone === 8 && z.crawl && z.down && !z.dead && log.some(e => e[0] === 'gb' && e[2] === 3)); const z0 = z.z; step({}, 60); check('infectado sem perna rasteja atrás do jogador', z.z > z0 + .6, `${(z.z - z0).toFixed(1)} m`);
step({}, 30 * 20); c.god = 0; step({}, 60); check('e ainda morde', c.hp < 100, `hp=${c.hp}`); c.god = 1;
clear(); s = soldier(0, -8, { awake: 1, hp: 1e4 }); hit(s, 'chest', .35, 40, 2);
check('soldado sem braço larga a arma e foge', s.gone === 4 && s.disarmed && W.pickups.size === 1 && !s.dead); const d0 = Math.hypot(s.x, s.z); step({}, 60); check('  correndo para longe', Math.hypot(s.x, s.z) > d0 + 1.5 && !log.some(e => e[0] === 'f' && e[1] === s.id));
clear(); s = soldier(0, -6, { awake: 1, hp: 1e4 }); hit(s, 'legs', .1, 80); check('soldado sem perna cai e não levanta', s.down && s.gone === 16 && s.bleed > 0); D.knockdown(s, 0, -1, c, 5); step({}, 150); check('  nem depois de arremessado', s.down || s.dead);
clear(); s = soldier(0, -6, { awake: 1, helmet: 0 }); hit(s, 'head', 0, 180); check('tiro de precisão na cabeça arranca', s.dead && s.gone === 1);
clear(); m = W.spawnChar('p', 'ally', 0, -5, 1e4); hit(m, 'legs', .1, 200); check('aliado vivo não perde membro', !m.gone);
clear(); let parts = 0; for (let i = 0; i < 20; i++) { const e = zombie(0, -4 - i * .01, { hp: 20 }); g.explosions.explode(0, -3.5, 4.2, 130); parts += e.gone.toString(2).replace(/0/g, '').length; }
check('explosão despedaça', parts >= 25, `${parts} pedaços em 20 corpos`);
clear(); let torn = 0; for (let i = 0; i < 20; i++) { const e = zombie(0, -1.3); c.ang = Math.PI; c.aimH = AIM.chest; g.combat.fire(c, WD.shotgun, 'shotgun'); if (e.gone) torn++; e.dead = true; }
check('escopeta colada arranca pedaço', torn >= 12, `${torn} de 20`);
done();

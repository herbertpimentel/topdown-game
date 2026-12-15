// Ferimentos: região do corpo, colete, mancar, cair ferido e continuar atirando, civil que rasteja, reanimar,
// escopeta colada que arremessa.
import { makeGame, check, done } from './helpers.mjs';
import { hitZone, VEST, DOWN } from '../shared/wounds.js';

const { g, p, events, step } = makeGame('galpao'); const c = p.char, W = g.world; c.god = 1; g.director.t = 1e9;
for (const e of W.chars) if (e.team !== 'p') e.dead = true;
const D = g.damage;
const enemy = (hp = 100, vest = 0) => { const e = W.spawnChar('e', 'enemy', c.x, c.z - 5, hp); e.brain = g.brains.gunman; e.ai.idle = false; e.vest = vest; e.skin = vest ? 0 : 1; e.y = c.y; return e; };
const shoot = (e, zone, dmg = 30) => D.hurt(e, dmg, 0, -1, c, e.x, e.z, .05, 2.5, { zone, h: 1, wd: null, dist: 5 });

check('altura vira região', hitZone(.5) === 'legs' && hitZone(.9) === 'belly' && hitZone(1.2) === 'chest' && hitZone(1.6) === 'head');
check('agachado, a cabeça fica mais baixa', hitZone(1.3, true) === 'head');

const a = enemy(100, VEST.hp); shoot(a, 'chest');
check('colete segura tiro no peito', a.hp > 95, `hp=${a.hp}`);
const b = enemy(100, VEST.hp); shoot(b, 'belly');
check('barriga não tem colete', b.hp <= 70, `hp=${b.hp}`);

const l = enemy(100); shoot(l, 'legs', 10);
check('tiro na perna faz mancar', l.leg > .4 && g.woundSpeed(l) < .85, `leg=${l.leg.toFixed(2)} vel=${g.woundSpeed(l).toFixed(2)}`);

const h = enemy(60); shoot(h, 'head', 30);
check('tiro na cabeça mata na hora', h.dead && !h.down);

// sem sorte: força a queda para testar o estado
const chance = DOWN.gunman.chance; DOWN.gunman.chance = 1;
const d = enemy(30); shoot(d, 'belly', 31);
check('cai ferido em vez de morrer', d.down && !d.dead && d.hp === DOWN.gunman.hp, `hp=${d.hp}`);
d.ai.tg = c; d.ai.vis = true; d.ai.losT = 1; d.ai.cd = 0; d.ang = Math.PI; const f0 = events.f || 0;
for (let i = 0; i < 40; i++) { d.ai.losT = 1; d.ai.vis = true; step({}, 1); }
check('caído continua atirando', (events.f || 0) > f0, `${(events.f || 0) - f0} tiros`);
step({}, 30 * 30); check('sangra até morrer', d.dead);
DOWN.gunman.chance = chance;

W.obs.length = 0; for (const e of W.chars) if (e.team === 'e') e.dead = true;   // campo aberto e só quem atirou por perto: inimigo vivo também afasta o civil
const civ = W.spawnChar('n', 'civ', c.x + 3, c.z, 80); civ.brain = g.brains.civilian;
D.hurt(civ, 10, 1, 0, c, civ.x, civ.z, .05, 2.5, { zone: 'belly', h: .9, wd: null, dist: 3 });
check('civil atingido cai', civ.down && !civ.dead);
const x0 = civ.x; step({}, 30); check('civil rasteja para longe de quem atirou', civ.x > x0 + .3, `${(civ.x - x0).toFixed(2)} m`);
c.x = civ.x - 1; c.z = civ.z; c.god = 1; g.interaction.interact(p);
check('E levanta o ferido', !civ.down && civ.hp > 0);

// escopeta colada arremessa; de longe, não
const close = enemy(10), far = enemy(10); far.z = c.z - 12; DOWN.gunman.chance = 0;
D.hurt(close, 40, 0, -1, c, close.x, close.z, .12, 6, { zone: 'chest', h: 1.2, wd: { pel: 9 }, dist: .8 });
D.hurt(far, 40, 0, -1, c, far.x, far.z, .12, 6, { zone: 'chest', h: 1.2, wd: { pel: 9 }, dist: 12 });
check('escopeta de perto arremessa o corpo', Math.abs(close.fly.vz) > Math.abs(far.fly.vz) * 2.5, `${close.fly.vz.toFixed(1)} vs ${far.fly.vz.toFixed(1)}`);
DOWN.gunman.chance = chance;

// jogador caído: anda bem devagar e não corre
c.god = 0; c.hp = 5; D.hurt(c, 20, 0, 1, null, c.x, c.z, 0, 1, { zone: 'belly', h: .9, wd: null, dist: 4 });
check('jogador cai ferido', c.down && !c.dead);
c.god = 1; const z0 = c.z; step({ mz: -1, sp: true }, 30); const moved = Math.abs(c.z - z0);
check('caído só se arrasta', moved > .3 && moved < 1.6, `${moved.toFixed(2)} m em 1 s`);
done();

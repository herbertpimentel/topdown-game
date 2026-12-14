// Destruição por material: vidro quebra com 1 tiro, concreto aguenta muito mais que tijolo.
import { makeGame, check, done } from './helpers.mjs';
import { WD } from '../shared/weapons.js';
const { g, p } = makeGame('cidade_fixa'); p.char.god = 1;
const O = g.world.obs, shots = o => { let n = 0; while (!o.dead && n < 400) { g.damage.damageProp(o, WD.rifle.dmg, 1, 0, 'bullet'); n++; } return o.dead ? n : 999; };
const win = shots(O.find(o => o.t === 'window')), brick = shots(O.find(o => o.t === 'wall' && o.m === 'brick')), conc = shots(O.find(o => o.t === 'cwall')), car = shots(O.find(o => o.t === 'car'));
check('vidro: 1 tiro', win === 1, win); check('tijolo < concreto', brick < conc, `${brick} x ${conc}`); check('carro quebra', car < 400, car);
for (let i = 0; i < 10; i++) g.tick(1 / 30);
check('carro vira carcaça', g.world.obs.some(o => o.t === 'wreck'));
const b = O.find(o => o.t === 'barrel'); if (b) { g.damage.damageProp(b, 99, 0, 0, 'bullet'); for (let i = 0; i < 5; i++) g.tick(1 / 30); check('tambor explode', b.dead); }
const wall = O.find(o => o.t === 'wall' && o.m === 'brick' && !o.dead); let k = 0; while (!wall.dead && k < 20) { g.explosions.explode(wall.x, wall.z + 1, 4.5, 130, null, 1); k++; }
check('granadas derrubam tijolo', wall.dead, `${k} granadas`);
done();

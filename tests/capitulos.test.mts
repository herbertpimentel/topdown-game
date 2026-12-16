import { makeGame, check, done } from './helpers.mjs';
import { Nav } from '../server/ai/Nav.js';

for (let i = 2; i <= 6; i++) {
  const { g } = makeGame('capitulo' + i), nav = new Nav(g.world), target = g.world.level.spots.destino;
  check(`capítulo ${i}: há caminho até o destino`, !!nav.find({ x: 0, z: 25, y: 0 }, target.x, target.z, 0));
  g.mode.finish(); g.tick(10);
  check(`capítulo ${i}: conclusão carrega o próximo`, g.levelName === 'capitulo' + Math.min(i + 1, 6));
}
{
  const { g, p } = makeGame('capitulo3'), valve = g.mode.sids.get('valvula'), door = g.mode.sids.get('porta_controle');
  check('sala de controle começa trancada', !!door.lock);
  g.mode.partUsed(p, valve, { id: 'puxar' }, true);
  check('isolar a bomba libera a sala', g.mode.state.flags.has('bomba_isolada') && !door.lock);
}
{
  const { g, p } = makeGame('capitulo5'), door = g.mode.sids.get('porta_escritorio');
  g.mode.puzzles.open(p, 'codigo'); g.mode.puzzles.answer(p, '1111');
  check('código errado mantém o escritório trancado', !!door.lock);
  g.mode.puzzles.answer(p, '1987');
  check('código da clínica abre o escritório', !door.lock);
}
done();

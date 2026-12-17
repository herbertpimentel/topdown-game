// Roteiro pela metade (o normal enquanto se escreve na IDE): a partida avisa e segue, sem erro no tick nem no uso de objetos e diálogos.
import assert from 'node:assert/strict';
import { content, makeGame } from './helpers.mjs';

const C = content.chapters.capitulo2, bad = {
  start: [['quest', 'nada'], ['quest', 'q'], ['quest', 'vazia'], ['give', 'nada'], ['read', 'nada'], ['spawn', 'nada', 'soldier'], ['checkpoint', 'nada'], ['open', 'nada'], ['stage', 'q', 'nada'], ['inventado'], 'texto', null],
  quests: { q: { n: 'Q', stages: [{ id: 'a', t: 'Etapa', at: 'npc:nada', until: ['clear:nada', '!item:x'] }], do: [['puzzle', 'nada']] }, vazia: { n: 'Vazia' } },
  talks: { guia: { start: [{ go: 'nada' }], nodes: {} }, contato: {} }, items: {}, docs: {}, props: { nada: { '*': { do: [['unlock', 'nada']] } } },
  puzzles: { s: { type: 'inventado' }, t: { type: 'sequencia', props: ['nada'], order: ['nada'] } }, triggers: [{ in: 'nada', do: [['end']] }, { when: 'inventada:x', do: [['flag', 'y']] }, { do: [['flag', 'ok'], ['noise', 'nada']] }, null]
};
const G = makeGame('capitulo2'), { g, p } = G; Object.assign(g.content.chapters.capitulo2, bad);
const errors = [], log = console.error; console.error = t => errors.push(String(t));
try {
  g.reset(); G.step({}, 90); const M = g.mode, T = errors.length; assert.ok(T > 10); G.step({}, 90); assert.equal(errors.length, T, 'cada problema aparece uma vez só');
  assert.ok(M.state.flags.has('ok'), 'o que está certo no gatilho continua rodando'); assert.ok(!M.state.flags.has('y')); assert.deepEqual([...M.state.quests.keys()], ['q']); assert.ok(!M.state.items.size && !M.state.docs.size); assert.equal(g.state, 'play');
  const talk = M.interactions[0]; for (const c of M.npcs.values()) talk.use(g, p, c); assert.equal(M.dialogue.open.size, 0); M.partUsed(p, { sid: 'nada' }, { id: 'x' }, true); M.action(p, { k: 'pz', v: 1 }); M.packet(); assert.equal(M.respawnPoint(), M.W.start);
} finally { console.error = log; }
console.log('Roteiro incompleto OK'); process.exit(0);

// A linguagem dos capítulos: condições (when) e efeitos (do). Diálogo, missão, objeto, gatilho e enigma usam as mesmas.
//
// Condição: texto, lista (todas precisam valer) ou { any: [...] } (basta uma). "!" na frente nega.
//   'luz'                    a marca 'luz' foi ligada            'item:chave'      o grupo está com o item
//   'had:chave'              já teve o item alguma vez           'quest:energia'   missão em andamento
//   'stage:energia.achar'    missão nessa etapa                  'done:energia'    missão concluída
//   'clear:patio'            nenhum inimigo vivo no lugar        'solved:codigo'   enigma resolvido
//
// Efeito: [nome, ...parâmetros], na ordem. A lista está em EFFECTS; um efeito novo é uma função a mais aqui.
//
// O roteiro é escrito na IDE e pode estar pela metade: o que cita algo que não existe é pulado (condição não vale, efeito não roda)
// e aparece uma vez no console (T.safe). A partida segue.
import { rand, round2 as r2 } from '../../shared/math.js';

const inSpot = (s, c, m = 0) => !!s && Math.abs(c.x - s.x) <= s.w / 2 + m && Math.abs(c.z - s.z) <= s.d / 2 + m;
export { inSpot };

export const CONDITIONS = {
  item: (T, id) => T.state.items.has(id),
  had: (T, id) => T.state.had.has(id),
  quest: (T, id) => { const q = T.state.quests.get(id); return !!q && !q.done; },
  stage: (T, v) => { const [id, st] = v.split('.'), q = T.state.quests.get(id); return !!q && !q.done && q.stage === st; },
  done: (T, id) => !!T.state.quests.get(id)?.done,
  clear: (T, id) => { const s = T.need(T.spot(id), 'lugar', id); return !T.W.chars.some(c => c.team === 'e' && !c.dead && inSpot(s, c)); },
  solved: (T, id) => !!T.state.puzzles.get(id)?.solved
};
export const check = (T, when) => T.safe(`condição ${JSON.stringify(when)}`, () => test(T, when), false);
function test(T, when) {
  if (!when) return true;
  if (Array.isArray(when)) return when.every(w => test(T, w));
  if (when.any) return when.any.some(w => test(T, w));
  if (when[0] === '!') return !test(T, when.slice(1));
  const i = when.indexOf(':'); return i < 0 ? T.state.flags.has(when) : CONDITIONS[when.slice(0, i)](T, when.slice(i + 1));
}

// T = StoryMode, p = jogador que causou (pode ser null)
export const EFFECTS = {
  flag(T, p, k) { T.state.flags.add(k); },
  unflag(T, p, k) { T.state.flags.delete(k); },
  // item de história. give não repete um item que o grupo já teve
  give(T, p, id) { const S = T.state, I = T.need(T.item(id), 'item', id); if (S.had.has(id)) return; S.had.add(id); S.items.set(id, 1); T.notify('item', I.n); },
  take(T, p, id) { T.state.items.delete(id); },
  quest(T, p, id) { T.quests.start(id); },
  stage(T, p, id, st) { T.quests.goto(id, st); },
  done(T, p, id) { T.quests.finish(id, p); },
  // objetos do cenário, pelo sid. open e close valem mesmo com o objeto trancado
  open(T, p, sid, part) { T.setProp(sid, part, true); },
  close(T, p, sid, part) { T.setProp(sid, part, false); },
  unlock(T, p, sid) { T.setLock(sid, false); },
  // leitura e enigma abrem só na tela de quem usou
  read(T, p, id) { T.need(T.chapter.docs[id], 'texto', id); T.state.docs.add(id); if (p) T.openDoc(p, id); },
  puzzle(T, p, id) { if (p) T.puzzles.open(p, id); },
  toast(T, p, text) { T.game.toastAll(text); },
  say(T, p, npc, text) { const c = T.npcs.get(npc); if (c) { c.bark = 0; T.game.bark(c, text, 0); } },
  // itens comuns (munição, kit médico, arma) aos pés de quem causou
  drop(T, p, ...kinds) { const c = p?.char; if (c) T.game.loot.spill(kinds, { x: c.x, z: c.z }, { ...c, x: c.x, z: c.z + 1 }); },
  // inimigos num lugar: arquétipo (shared/npcs.js), quantos, e se já nascem atrás do grupo
  spawn(T, p, spot, arch, n = 1, hunt = true) {
    const s = T.need(T.spot(spot), 'lugar', spot), G = T.game, who = p?.char || [...G.players.values()].find(q => q.alive)?.char, L = [];
    for (let i = 0; i < n; i++) { const c = G.ai.spawn(arch, { x: s.x + rand(-.5, .5) * s.w, z: s.z + rand(-.5, .5) * s.d, ang: rand(0, 6.28) }); L.push(c); if (hunt && who) G.awareness.alert(c, false, who); }
    if (arch !== 'infected' && n > 1) G.ai.squad(L);
  },
  noise(T, p, spot, r = 30) { const s = T.need(T.spot(spot), 'lugar', spot); T.game.awareness.noise(s.x, s.z, r, null, 'impacto'); },
  env(T, p, hour, weather) { T.game.setEnv(hour, weather); },
  checkpoint(T, p, spot) { T.need(T.spot(spot), 'lugar', spot); if (T.state.checkpoint !== spot) { T.state.checkpoint = spot; T.notify('save', 'Ponto de volta'); } },
  effect(T, p, spot) { const s = T.need(T.spot(spot), 'lugar', spot); T.W.emit('sx', r2(s.x), r2(s.z)); },   // faíscas: algo ligou
  end(T, p) { T.finish(); }
};
export function run(T, p, list) { for (const e of list || []) T.safe(`efeito ${JSON.stringify(e)}`, () => { const [name, ...a] = e; T.need(EFFECTS[name], 'efeito', name)(T, p, ...a); }); if (list?.length) T.touch(); }

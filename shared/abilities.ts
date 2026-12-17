// Habilidades: o registro do que um personagem pode fazer. Aqui só há o mecanismo, sem depender do resto do jogo (por isso
// movement.js, traverse.js e os sistemas podem importar daqui). A lista está em abilityCatalog.js; as classes, em classes.js.
//
// O resultado de uma classe (mais os ajustes do personagem) é o KIT: { habilidade: { parâmetro: valor } }, só com o que está ligado
// e funciona. O corpo leva o seu em c.kit, igual no servidor e na predição do cliente. O código pergunta:
//   can(c, 'saltar')                       tem a habilidade?
//   val(c, 'saltar', 'impulso', JUMP.up)   valor do parâmetro; o último argumento vale para corpo sem kit (testes, bonecos)
// Corpo sem kit pode tudo, com os valores do motor.
export const can = (c, id) => !c.kit || c.kit[id] !== undefined;
export const val = (c, id, key, normal) => c.kit?.[id]?.[key] ?? normal;
// o que acontece com quem NÃO tem a habilidade (parâmetros com off: true), como afundar sem saber nadar
export const lack = (c, id, key, normal) => c.kit?.corpo?.sem?.[id]?.[key] ?? normal;

// tipos de personagem: cada um é um "cérebro" diferente, então uma habilidade pode funcionar num e faltar em outro
export const ROLES = { player: 'Jogador', soldado: 'Soldado', infectado: 'Infectado', aliado: 'Aliado', civil: 'Civil' };
export const sideOf = role => role === 'player' ? 'player' : 'npc';
export const CATEGORIES = { base: 'Corpo', locomocao: 'Locomoção', combate: 'Combate', desmembramento: 'Desmembramento', interacao: 'Interação com o mundo', furtividade: 'Furtividade e percepção', comportamento: 'Comportamento', social: 'Sobrevivência e social' };

// defineAbility(id, {
//   n, d      nome e descrição na IDE
//   cat       uma de CATEGORIES
//   player    true: funciona para o jogador; 'pendente': ainda não existe; ausente: não se aplica
//   npc       lista de tipos em que funciona (['soldado', 'infectado']); 'pendente'; ausente: não se aplica
//   params    { chave: { n, v (padrão), min, max, step, unit, hint, options (lista [valor, nome]: vira seleção), for (tipos em que vale),
//                        path ('memory.persist': o padrão vem do arquétipo, e o valor volta para lá), scale (do arquétipo para a tela),
//                        off (true: vale com a habilidade DESLIGADA, e o código lê com lack), when ((valores) => boolean: quando o campo aparece) } }
//   needs     outras habilidades sem as quais esta não funciona
//   fixed     não dá para desligar (o corpo)
//   agendas   comportamentos da IA (server/ai/schedules) que esta habilidade liga
//   npcOn     (arquétipo) => boolean: nas classes do motor, o que decide se um NPC a tem, quando não é por agenda
//   off       nasce desligada nas classes do motor (mecânica nova que não deve mudar quem já existe)
//   key       código da tecla do jogador que a aciona, como 'KeyU' (ver server/mechanics.ts)
// })
export const ABILITIES: Record<string, any> = {};
export function defineAbility(id, o) {
  if (!/^[a-z][a-z0-9_]*$/.test(id)) throw new Error('identificador de habilidade inválido: ' + id); if (ABILITIES[id]) throw new Error('habilidade repetida: ' + id); if (!CATEGORIES[o.cat]) throw new Error(`${id}: categoria desconhecida ${o.cat}`);
  const npc = Array.isArray(o.npc) ? o.npc : [], params = { ...o.params }; for (const r of npc) if (!ROLES[r] || r === 'player') throw new Error(`${id}: tipo desconhecido ${r}`);
  if (o.agendas) params.preferencia = { n: 'Preferência', v: 0, min: -60, max: 60, step: 5, for: ['soldado', 'infectado'], hint: 'Pontos a mais ou a menos quando a IA escolhe o que fazer' };
  return ABILITIES[id] = { needs: [], agendas: [], d: '', ...o, id, params, ready: [...(o.player === true ? ['player'] : []), ...npc], applies: { player: !!o.player, npc: !!o.npc } };
}
export const ability = id => Object.hasOwn(ABILITIES, id) ? ABILITIES[id] : null;

// 'pronta', 'pendente' (aplica-se, mas falta programar para este tipo) ou null (não se aplica)
export const statusOf = (id, role) => { const A = ability(id); return !A || !A.applies[sideOf(role)] ? null : A.ready.includes(role) ? 'pronta' : 'pendente'; };
export const abilitiesFor = role => Object.values(ABILITIES).filter(A => A.applies[sideOf(role)]);
export const paramsFor = (id, role) => Object.entries<any>(ABILITIES[id].params).filter(([, P]) => !P.for || P.for.includes(role));
// os campos que fazem sentido agora: os da habilidade ligada ou os de quem não a tem
export const shownParams = (id, role, st) => paramsFor(id, role).filter(([, P]) => (ABILITIES[id].fixed || !!P.off !== !!st.on) && (!P.when || P.when(st)));
// valor que o parâmetro aceita, ou undefined se não serve (arquivo editado à mão, parâmetro que mudou de tipo)
export function clean(P, v) {
  if (P.options) return P.options.some(([k]) => k === v) ? v : undefined;
  return typeof v === 'number' && Number.isFinite(v) ? Math.max(P.min ?? -Infinity, Math.min(P.max ?? Infinity, v)) : undefined;
}

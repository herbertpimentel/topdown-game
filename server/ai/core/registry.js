// Vocabulário da IA: estados, resultados de tarefa, eventos de esquadrão e os três registros (condições, tarefas e
// agendas). Novas peças entram chamando defineX num módulo próprio; o executor e o seletor não mudam.
export const STATE = {
  IDLE: 'inativo', PATROL: 'patrulhando', ALERT: 'alerta', INVESTIGATE: 'investigando',
  COMBAT: 'combate', SEARCH: 'procurando', REGROUP: 'reagrupando', DOWN: 'incapacitado'
};
export const PASSIVE = new Set([STATE.IDLE, STATE.PATROL]);   // ainda não percebeu nada (dá para abater em silêncio)
export const ANY = Object.values(STATE), AWAKE = ANY.filter(s => s !== STATE.DOWN);

export const RUNNING = 'executando', DONE = 'concluida', FAILED = 'falhou';

export const EV = {
  SEEN: 'PERSONAGEM_AVISTADO', LOST: 'PERSONAGEM_PERDIDO', SOUND: 'SOM_DETECTADO', JOIN: 'MEMBRO_ADICIONADO', LEAVE: 'MEMBRO_REMOVIDO',
  START: 'AGENDA_INICIADA', END: 'AGENDA_CONCLUIDA', BREAK: 'AGENDA_INTERROMPIDA', NO_PATH: 'CAMINHO_INDISPONIVEL',
  TAKE: 'RESERVA_ADQUIRIDA', FREE: 'RESERVA_LIBERADA', ENCOUNTER: 'ENCONTRO_ATIVADO', CLEAR: 'AREA_LIMPA'
};

const conditions = new Map(), tasks = new Map(), schedules = new Map();
const put = (map, kind, name, v) => { if (map.has(name)) throw new Error(`${kind} repetida: ${name}`); map.set(name, v); return v; };

// condição: fn(mente) -> verdadeiro ou falso. Só lê o contexto; é avaliada sob demanda e guardada até o próximo pensamento.
export const defineCondition = (name, fn) => put(conditions, 'condição', name, fn);
export const condition = name => { const f = conditions.get(name); if (!f) throw new Error('condição desconhecida: ' + name); return f; };
// condição que só existe como sinal: vale durante um pensamento, depois do acontecimento (ver Mind.signal)
export const defineSignal = name => defineCondition(name, () => false);

// tarefa: { start(m, p, d), update(m, p, d, dt), cancel(m, p, d), finish(m, p, d) }, todas opcionais.
//   m mente do NPC, p parâmetros da agenda, d memória desta execução. start e update devolvem RUNNING, DONE ou FAILED;
//   sem update, a tarefa termina no mesmo instante.
export const defineTask = (name, t) => put(tasks, 'tarefa', name, { name, ...t });
export const task = name => { const t = tasks.get(name); if (!t) throw new Error('tarefa desconhecida: ' + name); return t; };

// agenda: dados puros. Campos:
//   states     estados gerais em que pode rodar        when / unless   condições obrigatórias / proibidas
//   prio       prioridade base                         bonus           { CONDICAO: pontos } somados à prioridade
//   tasks      [[tarefa, parâmetros], ...]             interrupt       condições que a cancelam
//   slots      reservas do esquadrão que ocupa         onFail          agenda alternativa quando uma tarefa falha
//   maxT       tempo máximo (s)                        cooldown        intervalo mínimo entre execuções (s ou [min, max])
//   minT       tempo mínimo antes de trocar por outra de maior pontuação (Infinity = só sai concluída ou interrompida)
export function defineSchedule(id, s) {
  if (!s.states?.length || !s.tasks?.length || typeof s.prio !== 'number') throw new Error('agenda incompleta: ' + id);
  return put(schedules, 'agenda', id, { id, when: [], unless: [], bonus: {}, interrupt: [], slots: [], onFail: null, maxT: Infinity, cooldown: 0, minT: .8, ...s });
}
export const schedule = id => { const s = schedules.get(id); if (!s) throw new Error('agenda desconhecida: ' + id); return s; };
// confere se tudo o que as agendas citam existe (roda uma vez, quando a IA é carregada)
export function validate() {
  for (const s of schedules.values()) {
    for (const c of [...s.when, ...s.unless, ...s.interrupt, ...Object.keys(s.bonus)]) condition(c);
    for (const [t] of s.tasks) task(t); if (s.onFail) schedule(s.onFail);
  }
}

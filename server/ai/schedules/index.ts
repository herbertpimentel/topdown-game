// Pacotes de agendas. Um arquétipo (shared/npcs.js) escolhe pacotes pelo nome; a mesma agenda serve a vários.
// Agenda nova: defineSchedule aqui (ou em outro módulo importado em server/ai/index.js) e o id num pacote.
import { defineSchedule, STATE as S, AWAKE } from '../core/registry.js';

// granada no pé ou braço arrancado interrompem qualquer agenda
const A = (id, s) => defineSchedule(id, { ...s, interrupt: [...new Set([...(s.interrupt || []), 'GRANADA_PERTO', 'DESARMADO'])] });
const URGENTE = ['INFECTADO_PERTO'];
const CALMO = [S.IDLE, S.PATROL], PRONTO = [S.ALERT, S.INVESTIGATE, S.SEARCH, S.REGROUP];

export const PACKS = {
  guarda: ['Guardar', 'VigiarPonto', 'VoltarAoPosto', 'ObservarVulto', 'ManterProntidao'],
  patrulha: ['Patrulhar', 'AcompanharLider'],
  investigacao: ['InvestigarLugar', 'CobrirInvestigacao', 'ObservarVulto', 'ManterProntidao'],
  combate: ['ReagirAoContato', 'Engajar', 'Suprimir', 'Avancar', 'ManterPosicao', 'RecarregarAbaixado', 'FugirDaGranada', 'DefenderDeInfectado', 'FugirDesarmado'],
  cobertura: ['TomarCobertura', 'AtacarDaCobertura', 'EsperarNaCobertura', 'RecarregarEmCobertura'],
  flanco: ['Flanquear'], granada: ['LancarGranada'],
  busca: ['VerificarUltimaPosicao', 'VarrerArea', 'CobrirBusca', 'ManterProntidao'],
  grupo: ['Reagrupar'], ferido: ['LutarCaido'], encontro: ['AssumirPosicao'],
  vagar: ['Vagar', 'ObservarVulto', 'ManterProntidao'], mordida: ['Morder', 'Perseguir']
};

/* ---------- calma: guarda e patrulha ---------- */
A('Guardar', { states: CALMO, prio: 10, tasks: [['OlharEmVolta', { t: [4, 8] }]], interrupt: ['SUSPEITA'] });
A('VigiarPonto', { states: CALMO, prio: 14, when: ['TEM_VIGIA'], tasks: [['AcharPonto', { use: 'guarda', max: 18 }], ['PedirCaminho', { to: 'ponto' }], ['Andar', { sp: 'patrol' }], ['OcuparPonto', { t: [8, 16] }]], interrupt: ['SUSPEITA'], minT: Infinity });
A('VoltarAoPosto', { states: [S.IDLE, S.REGROUP], prio: 20, when: ['LONGE_DO_POSTO'], unless: ['NO_ALTO', 'TEM_PATRULHA'], tasks: [['PedirCaminho', { to: 'posto' }], ['Andar', { sp: 'patrol' }]], interrupt: ['SUSPEITA'], minT: Infinity, retry: 12 });
A('Patrulhar', { states: [S.PATROL], prio: 18, when: ['TEM_PATRULHA', 'SOU_LIDER'], tasks: [['AcharPonto', { use: 'patrulha', max: 45 }], ['PedirCaminho', { to: 'ponto' }], ['Andar', { sp: 'patrol' }], ['OcuparPonto', { t: [2, 5] }]], interrupt: ['SUSPEITA'], minT: Infinity });
A('AcompanharLider', { states: [S.PATROL], prio: 18, when: ['SEGUE_LIDER', 'LIDER_LONGE'], tasks: [['PedirCaminho', { to: 'lider' }], ['Andar', { sp: 'patrol', near: .8 }]], interrupt: ['SUSPEITA'] });
A('Vagar', { states: CALMO, prio: 10, tasks: [['Vagar', { t: [2, 6] }]], interrupt: ['SUSPEITA'] });
A('ObservarVulto', { states: CALMO, prio: 40, when: ['SUSPEITA'], tasks: [['OlharVulto', { t: [2, 3.5] }]], minT: Infinity });

/* ---------- desconfiança ---------- */
// um vai olhar, os outros dão cobertura
A('InvestigarLugar', {
  states: [S.INVESTIGATE], prio: 50, when: ['LUGAR_SUSPEITO'], unless: ['NO_ALTO'], slots: ['investigacao'], bonus: { LUGAR_PERTO: 8, CORPO_VISTO: 10 },
  tasks: [['Falar', { cat: 'investigar', se: 'LUGAR_SUSPEITO' }], ['Virar', { to: 'suspeita', k: 4 }], ['EsperarReacao'], ['PedirCaminho', { to: 'suspeita' }], ['Andar', { sp: 'search', near: 1 }], ['OlharEmVolta', { t: [2, 3.5], quick: true }], ['MarcarVerificado', { o: 'suspeita' }], ['Falar', { cat: 'limpo' }]],
  onFail: 'CobrirInvestigacao', minT: Infinity, maxT: 25, retry: 6
});
A('CobrirInvestigacao', { states: [S.INVESTIGATE], prio: 20, when: ['LUGAR_SUSPEITO'], tasks: [['Virar', { to: 'suspeita', k: 4 }], ['Esperar', { t: [2, 4], face: 'suspeita' }], ['DesistirDoLugar', { t: 12 }]], interrupt: ['SOM_PERCEBIDO', 'LUZ_PERCEBIDA', 'RESERVA_LIVRE'] });
A('ManterProntidao', { states: PRONTO, prio: 5, tasks: [['OlharEmVolta', { t: [1.5, 3], quick: true }]], interrupt: ['SOM_PERCEBIDO', 'LUZ_PERCEBIDA', 'RELATO_RECEBIDO', 'INIMIGO_VISIVEL'] });

/* ---------- combate ---------- */
// primeiro contato: avisa, aponta e só então age (o jogador percebe que foi visto)
A('ReagirAoContato', { states: [S.COMBAT], prio: 100, when: ['INIMIGO_NOVO', 'INIMIGO_CONHECIDO', 'INIMIGO_VISIVEL'], unless: ['RECARREGANDO'], tasks: [['Falar', { cat: 'contato', se: 'INIMIGO_VISIVEL' }], ['EsperarReacao']], interrupt: [...URGENTE, 'FERIDO'], cooldown: 8, minT: Infinity });
A('Engajar', { states: [S.COMBAT], prio: 46, when: ['INIMIGO_CONHECIDO', 'INIMIGO_VISIVEL', 'ARMADO'], unless: ['RECARREGANDO'], slots: ['ataque'], bonus: { ARMA_DE_INVESTIDA: 22, INIMIGO_PERTO: 8, SUPRIMIDO: -14, VIDA_BAIXA: -10, NO_ALTO: 20 }, tasks: [['Engajar', { t: [1.5, 4] }]], interrupt: [...URGENTE, 'RECARREGANDO', 'SUPRIMIDO'], minT: 1.2 });
A('TomarCobertura', {
  states: [S.COMBAT], prio: 50, when: ['INIMIGO_CONHECIDO'], unless: ['EM_COBERTURA', 'NO_ALTO'], bonus: { SUPRIMIDO: 18, VIDA_BAIXA: 12, FERIDO: 10, TIRO_PERTO: 10, ARMA_DE_INVESTIDA: -20 },
  tasks: [['AcharCobertura'], ['Falar', { cat: 'cobertura' }], ['PedirCaminho', { to: 'cobertura' }], ['Andar', { sp: 'run', near: .35, shoot: .1 }], ['Esconder', { t: [.4, 1] }]], interrupt: URGENTE, maxT: 8, minT: 2, retry: 5
});
A('AtacarDaCobertura', {
  states: [S.COMBAT], prio: 62, when: ['INIMIGO_CONHECIDO', 'EM_COBERTURA', 'ARMADO'], unless: ['RECARREGANDO'], slots: ['ataque'], bonus: { INIMIGO_VISIVEL: 6 },
  tasks: [['Espiar', { t: [1, 2] }], ['Esconder', { t: [.8, 1.8] }], ['Espiar', { t: [1, 2] }], ['Esconder', { t: [.8, 1.8] }]], interrupt: [...URGENTE, 'RECARREGANDO'], minT: 2, cooldown: .5
});
A('EsperarNaCobertura', { states: [S.COMBAT], prio: 42, when: ['EM_COBERTURA'], bonus: { SUPRIMIDO: 10, VIDA_BAIXA: 8 }, tasks: [['Falar', { cat: 'aguardando', se: 'EM_COBERTURA' }], ['Esconder', { t: [1.4, 2.8] }]], interrupt: [...URGENTE, 'RESERVA_LIVRE'] });
A('RecarregarEmCobertura', { states: [S.COMBAT], prio: 80, when: ['RECARREGANDO'], unless: ['NO_ALTO'], tasks: [['Falar', { cat: 'recarregando', se: 'RECARREGANDO' }], ['GarantirCobertura'], ['PedirCaminho', { to: 'cobertura' }], ['Andar', { sp: 'run', near: .4 }], ['Esconder', { t: .2 }]], interrupt: URGENTE, onFail: 'RecarregarAbaixado', minT: Infinity, maxT: 7 });
A('RecarregarAbaixado', { states: [S.COMBAT, S.SEARCH, S.ALERT], prio: 60, when: ['RECARREGANDO'], tasks: [['Falar', { cat: 'recarregando', se: 'RECARREGANDO' }], ['EsperarRecarga']], interrupt: URGENTE, minT: Infinity });
A('Flanquear', {
  states: [S.COMBAT], prio: 48, when: ['INIMIGO_CONHECIDO', 'TEM_ESQUADRAO', 'ARMADO'], unless: ['NO_ALTO', 'RECARREGANDO', 'INIMIGO_PERTO', 'ARMA_DE_PRECISAO', 'VIDA_BAIXA'], slots: ['flanco'], bonus: { COLEGA_ATACANDO: 18, INIMIGO_ABRIGADO: 10, SUPRIMIDO: -16, INIMIGO_LONGE: -6 },
  tasks: [['AcharFlanco'], ['Falar', { cat: 'flanco', se: 'TEM_INIMIGO', wait: .35 }], ['PedirCaminho', { to: 'flanco' }], ['Andar', { sp: 'run', near: .6, shoot: .12 }], ['Virar', { to: 'inimigo' }]], interrupt: URGENTE, cooldown: [12, 18], maxT: 10, minT: Infinity
});
A('Suprimir', { states: [S.COMBAT], prio: 52, when: ['PERDIDO_HA_POUCO', 'ARMADO', 'VISTO_POR_MIM'], unless: ['RECARREGANDO', 'ARMA_DE_PRECISAO', 'ARMA_DE_INVESTIDA'], slots: ['supressao'], bonus: { COLEGA_FLANQUEANDO: 24 }, tasks: [['Falar', { cat: 'suprimir', se: 'TEM_INIMIGO' }], ['Suprimir', { t: [1.5, 3] }]], interrupt: [...URGENTE, 'RECARREGANDO'], cooldown: [5, 8] });
A('Avancar', {
  states: [S.COMBAT], prio: 44, when: ['INIMIGO_CONHECIDO', 'ARMADO'], unless: ['INIMIGO_VISIVEL', 'RECARREGANDO', 'NO_ALTO'], slots: ['avanco'], bonus: { ARMA_DE_INVESTIDA: 25, COLEGA_VENDO: 6, SUPRIMIDO: -20, VIDA_BAIXA: -12 },
  tasks: [['Falar', { cat: 'avancar', se: 'INIMIGO_CONHECIDO' }], ['PedirCaminho', { to: 'inimigo' }], ['Andar', { sp: 'walk', near: 1.2, until: ['INIMIGO_VISIVEL'] }]], interrupt: [...URGENTE, 'INIMIGO_VISIVEL', 'FERIDO'], onFail: 'ManterPosicao', cooldown: [2, 4], retry: 5
});
A('ManterPosicao', { states: [S.COMBAT], prio: 5, tasks: [['Virar', { to: 'inimigo' }], ['Esperar', { t: [.6, 1.4], face: 'inimigo', crouch: true }]], interrupt: [...URGENTE, 'INIMIGO_VISIVEL', 'RESERVA_LIVRE'] });
A('LancarGranada', { states: [S.COMBAT], prio: 78, when: ['PODE_GRANADA', 'ARMADO'], unless: ['RECARREGANDO'], slots: ['granada'], tasks: [['Falar', { cat: 'granada', wait: .45 }], ['LancarGranada'], ['Esperar', { t: .4 }]], cooldown: 8, minT: Infinity });
/* ---------- emergências ---------- */
A('FugirDaGranada', { states: AWAKE, prio: 300, when: ['GRANADA_PERTO'], tasks: [['Falar', { cat: 'granada_vindo' }], ['FugirDaGranada']], minT: Infinity, maxT: 3 });
A('FugirDesarmado', { states: AWAKE, prio: 250, when: ['DESARMADO'], tasks: [['FugirDaLuta'], ['Esperar', { t: [1, 2], crouch: true }]] });
A('DefenderDeInfectado', { states: [S.COMBAT], prio: 200, when: ['ALVO_INFECTADO'], tasks: [['Falar', { cat: 'infectado', se: 'ALVO_INFECTADO' }], ['DefenderDeInfectado']], minT: 1 });
A('LutarCaido', { states: [S.DOWN], prio: 50, when: ['ARMADO'], tasks: [['Falar', { cat: 'ferido' }], ['LutarCaido', { t: [2, 4] }]] });

/* ---------- busca ---------- */
A('VerificarUltimaPosicao', {
  states: [S.SEARCH], prio: 50, when: ['ULTIMA_POSICAO'], unless: ['NO_ALTO'], slots: ['investigacao'],
  tasks: [['Falar', { cat: 'perdido' }], ['PedirCaminho', { to: 'ultima' }], ['Andar', { sp: 'search', near: .8 }], ['OlharEmVolta', { t: [1, 2], quick: true }], ['MarcarVerificado', { o: 'ultima' }]], interrupt: ['SOM_PERCEBIDO'], onFail: 'CobrirBusca', maxT: 15, minT: Infinity, retry: 8
});
A('VarrerArea', { states: [S.SEARCH], prio: 40, unless: ['NO_ALTO'], slots: ['busca'], tasks: [['Falar', { cat: 'procurar' }], ['AcharBusca'], ['PedirCaminho', { to: 'busca' }], ['Andar', { sp: 'search', near: .7 }], ['OlharEmVolta', { t: [1, 2.2], quick: true }]], interrupt: ['SOM_PERCEBIDO', 'LUZ_PERCEBIDA', 'RELATO_RECEBIDO'], onFail: 'CobrirBusca', maxT: 12, minT: Infinity });
A('CobrirBusca', { states: [S.SEARCH], prio: 15, tasks: [['OlharEmVolta', { t: [1.5, 3], quick: true, crouch: true }]], interrupt: ['SOM_PERCEBIDO', 'LUZ_PERCEBIDA', 'RELATO_RECEBIDO', 'RESERVA_LIVRE'] });
/* ---------- grupo e encontros ---------- */
A('Reagrupar', { states: [S.REGROUP, S.ALERT], prio: 30, when: ['LIDER_LONGE'], unless: ['NO_ALTO'], bonus: { ORDEM_PONTO: -40 }, tasks: [['Falar', { cat: 'reagrupar' }], ['PedirCaminho', { to: 'lider' }], ['Andar', { sp: 'walk', near: 1 }]], onFail: 'VoltarAoPosto', cooldown: 2, retry: 8 });
A('AssumirPosicao', {
  states: [...CALMO, ...PRONTO], prio: 90, when: ['ORDEM_PONTO'], tasks: [['AcharPonto', {}], ['PedirCaminho', { to: 'ponto' }], ['Andar', { sp: 'run' }], ['OcuparPonto', { ready: true }]], interrupt: ['INIMIGO_VISIVEL', 'FERIDO', 'ORDEM_NOVA'], minT: Infinity, retry: 1.5
});

/* ---------- infectado ---------- */
A('Perseguir', { states: [S.COMBAT], prio: 50, when: ['TEM_INIMIGO'], tasks: [['Perseguir']], minT: Infinity, onFail: null, retry: 1 });
A('Morder', { states: [S.COMBAT], prio: 80, when: ['PRESA_AO_ALCANCE'], tasks: [['Morder']], minT: Infinity });

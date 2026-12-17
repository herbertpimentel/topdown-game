// Arquétipos de NPC: prefabs de inimigo, só dados. O corpo, os sentidos, o temperamento, o esquadrão e os pacotes de
// comportamento se combinam; um arquétipo herda de outro e muda só o que for diferente.
//
//   faction    com quem briga (a mesma facção não se ataca; 'e' soldados, 'z' infectados, 'r' rebeldes)
//   body       hp (só quando a fase não diz), skin (visual no cliente), helmet, vest (colete), speed [min, max]
//   arsenal    tabela de armas em ARMORY (weapons.js); null = desarmado
//   senses     ver Senses: alcance, campo de visão (meio ângulo, rad), audição, ganho de reconhecimento
//   memory     persist: segundos para a confiança cair a 37%; soundTrust: confiança de um som hostil ouvido
//   temper     react (s até reagir ao primeiro contato), think (s entre pensamentos), decide (s entre decisões),
//              search e calm (s procurando e de prontidão), jitter (variação da pontuação), navTries (tolerância a travar)
//   speed      patrol, search, walk, run (m/s)
//   squad      null = age sozinho; senão radioDelay, persist, max, join (m para agrupar sozinho) e slots (reservas)
//   doors      'abre' (padrão), 'arromba' (um chute) ou 'esmurra' (bate até ceder)
//   voice      conjunto de falas (server/ai/voices.js)
//   behaviors  pacotes de agendas (server/ai/schedules); +/- em "add" e "remove" ao herdar
//   bias       { Agenda: pontos } para o arquétipo preferir ou evitar um comportamento
// pacotes de agendas: o que cada nome em "behaviors" liga. A lista fica aqui porque as classes (classes.js) também a usam, na IDE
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

const A = {};
const merge = (a, b) => { const o = { ...a }; for (const k in b) o[k] = b[k] && typeof b[k] === 'object' && !Array.isArray(b[k]) && a?.[k] && typeof a[k] === 'object' && !Array.isArray(a[k]) ? merge(a[k], b[k]) : b[k]; return o; };
// cria um arquétipo; parent é o nome de quem ele herda (ou null)
export function defineNpc(name, parent, { add = [], remove = [], ...patch }) {
  if (parent && !A[parent]) throw new Error('arquétipo desconhecido: ' + parent);
  const base = parent ? A[parent] : {}, o = merge(base, patch); o.name = name; o.abstract = !!patch.abstract;
  o.behaviors = [...(patch.behaviors || base.behaviors || []).filter(b => !remove.includes(b)), ...add]; return A[name] = o;
}
export const npcDef = name => { const d = A[name]; if (!d) throw new Error('arquétipo desconhecido: ' + name); return d; };
export const npcNames = () => Object.keys(A).filter(n => !A[n].abstract);

/* ---------- soldado: base de todo grupo armado ---------- */
defineNpc('soldier', null, {
  abstract: true, faction: 'e', arsenal: 'militia',
  body: { hp: 60, skin: 1, helmet: true, vest: false },
  senses: { range: 14, sprint: 17, crouch: 7, prone: 4, back: 3.5, backStill: 1.6, backSprint: 7, backCrouch: 1, backProne: .6, combat: 22, fov: 1.05, fovAlert: 2, vfov: 1.1, gain: 1, hearing: 1, shout: 10 },
  memory: { persist: 8, soundTrust: .45 },
  temper: { react: [.3, .7], think: .2, decide: [.6, 1.1], search: [14, 22], calm: [5, 9], jitter: 4, navTries: 4 },
  speed: { patrol: 1.5, search: 2.2, walk: 2.6, run: 3.7 },
  squad: {
    radioDelay: .35, persist: 10, max: 6, join: 14,
    slots: {
      ataque: { cap: n => Math.max(2, Math.ceil(n / 2)), ttl: 7 }, flanco: { cap: n => n > 4 ? 2 : 1, ttl: 10 }, avanco: { cap: 1, ttl: 8 },
      supressao: { cap: 1, ttl: 5 }, granada: { cap: 1, ttl: 4 }, investigacao: { cap: 1, ttl: 25 }, busca: { cap: 2, ttl: 14 }
    }
  },
  voice: 'soldado', behaviors: ['guarda', 'patrulha', 'investigacao', 'combate', 'cobertura', 'flanco', 'granada', 'busca', 'grupo', 'ferido', 'encontro'], bias: {}
});
// polícia: colete no peito, mais disciplina, menos investida
defineNpc('police', 'soldier', { abstract: false, arsenal: 'police', body: { skin: 0, vest: true }, voice: 'policia', temper: { react: [.35, .75] }, bias: { EsperarNaCobertura: 4, Flanquear: -4 } });
// milícia: sem colete, aperta mais
defineNpc('militia', 'soldier', { abstract: false, body: { skin: 1 }, voice: 'soldado', bias: { Avancar: 4 } });
// rebeldes: o mesmo comportamento de esquadrão com outro temperamento, armas, falas e facção (brigam com soldados também)
defineNpc('rebel', 'soldier', {
  abstract: false, faction: 'r', arsenal: 'rebel', body: { skin: 3, helmet: false }, voice: 'rebelde',
  temper: { react: [.25, .9], jitter: 9, search: [8, 14] }, memory: { persist: 6 }, squad: { max: 5 }, bias: { Flanquear: 8, Avancar: 8, EsperarNaCobertura: -6 }
});

/* ---------- infectado: o mesmo núcleo, sozinho, sem arma nem rádio ---------- */
defineNpc('infected', null, {
  faction: 'z', inf: true, arsenal: null, doors: 'esmurra', huntsCivilians: true,
  body: { hp: 70, skin: 2, helmet: false, vest: false, speed: [1.9, 2.7] },
  senses: { range: 14, sprint: 17, crouch: 7, prone: 4, back: 3.5, backStill: 1.6, backSprint: 7, backCrouch: 1, backProne: .6, combat: 24, fov: 1.05, fovAlert: 3.2, vfov: 1.2, gain: 1, hearing: 1.35, shout: 10 },
  memory: { persist: 14, soundTrust: .85 },
  temper: { react: [0, .15], think: .25, decide: [.8, 1.4], search: [8, 14], calm: [3, 6], jitter: 3, navTries: 8 },
  speed: { patrol: 1.2, search: 1.6, walk: 1.6, run: null },   // run null: usa a velocidade sorteada do corpo
  squad: null, voice: null, behaviors: ['vagar', 'investigacao', 'mordida', 'busca'], bias: {}
});

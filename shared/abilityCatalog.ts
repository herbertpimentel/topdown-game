// Todas as habilidades do jogo, prontas e por fazer. Uma nova é uma entrada aqui mais o código que pergunta por ela com can() e val().
// Terminou uma pendente? Troque 'pendente' por true (jogador) ou pela lista de tipos (NPC): as classes que já a tinham ligada passam a usá-la.
// Passo a passo em docs/HABILIDADES.md.
import { defineAbility as A } from './abilities.js';
import { SPEED, CROUCH, PRONE, SPRINT, SLIDE_T, SLIDE_SPEED, SLIDE_CD, JUMP, SWIM, DROWN, TIRE } from './movement.js';
import { CLIMB, ZIP, LADDER, BEAM } from './traverse.js';
import { CARRY, PUSH } from './carry.js';
import { BAG, HEAL } from './bag.js';
import { REVIVE_HP } from './wounds.js';
import { ARMORY, WD, WIDS } from './weapons.js';
import { MELEE, MIDS } from './melee.js';

const P = ['player'], IA = ['soldado', 'infectado'], S = ['soldado'], HUMANOS = ['soldado', 'aliado'], NPC = ['soldado', 'infectado', 'aliado', 'civil'];
const times = (n, x = {}) => ({ n, v: 1, min: .1, max: 5, step: .1, unit: '×', ...x });
const cost = v => ({ n: 'Gasto de fôlego', v, min: 0, max: 1, step: .02, hint: '1 é o fôlego inteiro' });

/* ---------- corpo ---------- */
A('corpo', { n: 'Corpo', cat: 'base', d: 'O que todo personagem tem.', fixed: true, player: true, npc: NPC, params: {
  vida: { n: 'Vida', v: 100, min: 1, max: 5000, step: 10, path: 'body.hp' }
} });

const GUNS = WIDS.filter(k => k !== 'enemy' && k !== 'ally').map(k => [k, WD[k].n]);
A('inventario', { n: 'Usar inventário', cat: 'base', d: 'Guarda vários objetos e troca entre eles. Desligado, só tem o que está na mão, e pegar outro larga o atual.', player: true, npc: 'pendente', params: {
  arma: { n: 'Arma além da pistola', v: 'smg', for: P, options: [['nenhuma', 'Nenhuma'], ...GUNS.filter(([k]) => k !== 'pistol')], hint: 'Com o que começa. Só recebe o que sabe usar' },
  ...Object.fromEntries(Object.values<any>(BAG).map(B => [B.id, { n: B.ns, v: B.start, min: 0, max: B.max, step: 1, for: P }])),
  objeto: { n: 'Começa com', v: 'pistol', off: true, for: P, options: [['fist', 'Nada'], ...GUNS, ...MIDS.filter(k => k !== 'fist').map(k => [k, MELEE[k].n]), ...Object.values<any>(BAG).map(B => [B.id, B.n])], hint: 'O único objeto que carrega. Só recebe o que sabe usar' }
} });

/* ---------- locomoção ---------- */
A('andar', { n: 'Andar', cat: 'locomocao', d: 'Desligado, fica plantado no lugar.', player: true, npc: NPC, params: {
  velocidade: { n: 'Velocidade', v: SPEED, min: .5, max: 12, step: .1, unit: 'm/s', for: P }, ritmo: times('Ritmo', { for: NPC })
} });
A('correr', { n: 'Correr', cat: 'locomocao', d: 'Jogador: gasta fôlego. NPC: desligado, persegue e avança andando.', player: true, npc: IA, needs: ['andar'], params: {
  fator: { n: 'Velocidade', v: SPRINT, min: 1, max: 4, step: .1, unit: '×', for: P, hint: 'Em relação a andar' }, folego: { n: 'Fôlego', v: TIRE, min: .5, max: 120, step: .5, unit: 's', for: P, hint: 'Quanto aguenta correr' }, ritmo: times('Velocidade', { for: IA })
} });
A('agachar', { n: 'Agachar', cat: 'locomocao', d: 'Anda baixo, atrás de coberturas.', player: true, npc: S, params: { fator: { n: 'Velocidade', v: CROUCH, min: .1, max: 1.5, step: .05, unit: '×', for: P } } });
A('deitar', { n: 'Deitar e rastejar', cat: 'locomocao', d: 'Segurar agachar: rasteja em silêncio.', player: true, npc: 'pendente', needs: ['agachar'], params: { fator: { n: 'Velocidade', v: PRONE, min: .05, max: 1.5, step: .05, unit: '×' } } });
A('deslizar', { n: 'Deslizar', cat: 'locomocao', d: 'Agachar correndo.', player: true, npc: 'pendente', needs: ['correr'], params: {
  velocidade: { n: 'Velocidade', v: SLIDE_SPEED, min: 4, max: 20, step: .5, unit: 'm/s' }, duracao: { n: 'Duração', v: SLIDE_T, min: .1, max: 3, step: .02, unit: 's' }, espera: { n: 'Espera', v: SLIDE_CD, min: 0, max: 20, step: .1, unit: 's' }
} });
A('saltar', { n: 'Saltar', cat: 'locomocao', d: 'Parado pula no lugar; correndo cobre um vão.', player: true, npc: 'pendente', params: {
  impulso: { n: 'Impulso para cima', v: JUMP.up, min: 1, max: 15, step: .1, unit: 'm/s' }, corrida: { n: 'Velocidade correndo', v: JUMP.run, min: 2, max: 20, step: .5, unit: 'm/s' }, custo: cost(JUMP.cost)
} });
A('escalar', { n: 'Escalar e agarrar beirada', cat: 'locomocao', d: 'Sobe em caixotes, carros e sacadas.', player: true, npc: 'pendente', params: { altura: { n: 'Altura máxima', v: CLIMB.max, min: .5, max: 6, step: .1, unit: 'm' }, custo: cost(CLIMB.cost) } });
A('escada', { n: 'Escada vertical', cat: 'locomocao', d: 'Agarra e sobe pelos degraus.', player: true, npc: 'pendente', params: { velocidade: { n: 'Velocidade', v: LADDER.up, min: .3, max: 8, step: .1, unit: 'm/s' } } });
A('tirolesa', { n: 'Tirolesa e corda', cat: 'locomocao', d: 'Desliza ou atravessa pendurado no cabo.', player: true, npc: 'pendente', params: { velocidade: { n: 'Velocidade máxima', v: ZIP.max, min: 1, max: 25, step: .5, unit: 'm/s' } } });
A('viga', { n: 'Equilibrar em viga', cat: 'locomocao', d: 'Anda devagar e o corpo procura o meio. Desligado, escorrega e cai.', player: true, npc: 'pendente', params: { fator: { n: 'Velocidade', v: BEAM.speed, min: .1, max: 1.5, step: .05, unit: '×' } } });
A('nadar', { n: 'Nadar', cat: 'locomocao', d: 'Desligado, escolha se a pessoa boia, se afoga ou afunda. NPC: só cai na água se for jogado, e volta para a borda.', player: true, npc: NPC, params: {
  velocidade: { n: 'Velocidade', v: SWIM.speed, min: .3, max: 10, step: .1, unit: 'm/s', for: P }, rapido: { n: 'Nado rápido', v: SWIM.sprint, min: .3, max: 15, step: .1, unit: 'm/s', for: P }, folego: { n: 'Fôlego', v: SWIM.tire, min: 1, max: 120, step: 1, unit: 's', for: P, hint: 'Quanto aguenta nadar rápido' }, ritmo: times('Velocidade', { for: NPC }),
  agua: { n: 'Em água funda', v: 'boia', off: true, options: [['boia', 'Boia'], ['afoga', 'Se afoga'], ['afunda', 'Afunda']], hint: 'Boia: fica na superfície, sem risco, e vai devagar até a borda. Se afoga: se debate na superfície e só se salva se alcançar a borda a tempo. Afunda: vai para o fundo e só sai por escada ou onde dá pé' },
  ar: { n: 'Aguenta sem respirar', v: DROWN.air, min: 0, max: 600, step: 1, unit: 's', off: true, when: st => st.agua !== 'boia', hint: 'Depois disso começa a perder vida' }, dano: { n: 'Vida que perde', v: DROWN.dmg, min: 0, max: 1000, step: 5, unit: 'por s', off: true, when: st => st.agua !== 'boia', hint: 'Sem ar, até sair da água ou morrer' }
} });
A('esquivar', { n: 'Esquivar ou rolar', cat: 'locomocao', d: 'Um impulso curto que escapa de golpes e tiros.', player: 'pendente', npc: 'pendente' });
A('mergulhar', { n: 'Mergulhar', cat: 'locomocao', d: 'Nadar submerso, com fôlego.', player: 'pendente', npc: 'pendente', needs: ['nadar'] });
A('voar', { n: 'Voar', cat: 'locomocao', d: 'Anda pelo ar, livre do chão.', player: 'pendente', npc: 'pendente' });
A('planar', { n: 'Planar', cat: 'locomocao', d: 'Cair devagar, com paraquedas ou asa.', player: 'pendente', npc: 'pendente' });
A('gancho', { n: 'Usar gancho', cat: 'locomocao', d: 'Lança um gancho e se puxa até ele.', player: 'pendente', npc: 'pendente' });

/* ---------- combate ---------- */
A('atirar', { n: 'Atirar e recarregar', cat: 'combate', d: 'Desligado, não usa arma de fogo.', player: true, npc: HUMANOS, npcOn: d => !!d.arsenal, params: {
  dano: times('Dano', { max: 20, hint: 'Multiplica o dano da arma: 1 é o normal dela, 2 é o dobro' }), dispersao: times('Dispersão', { min: 0, hint: 'Quanto o tiro desvia da mira: 1 é o normal da arma, 0 vai sempre no alvo, 2 erra o dobro' }),
  arsenal: { n: 'Arsenal', v: 'militia', path: 'arsenal', for: S, options: Object.keys(ARMORY).map(k => [k, ({ police: 'Polícia', militia: 'Milícia', rebel: 'Rebeldes' })[k] || k]), hint: 'De onde a arma é sorteada, quando o level não diz' }
} });
A('granada', { n: 'Lançar granada', cat: 'combate', d: 'Arremessa granadas. NPC: lança em quem está protegido ou acabou de sumir de vista.', player: true, npc: S, agendas: ['LancarGranada'], params: {
  intervalo: { n: 'Intervalo', v: 14, min: 1, max: 120, step: 1, unit: 's', for: S }
} });
A('mirar', { n: 'Mirar em parte do corpo', cat: 'combate', d: 'O cursor escolhe cabeça, peito ou perna. Desligado, o tiro vai sempre no peito.', player: true, npc: 'pendente' });
A('soco', { n: 'Soco em sequência', cat: 'combate', d: 'Três golpes seguidos de mão vazia.', player: true, npc: 'pendente', params: { dano: times('Dano', { max: 20 }) } });
A('chute', { n: 'Chute', cat: 'combate', d: 'NPC: só contra infectado que encosta.', player: true, npc: S, agendas: ['DefenderDeInfectado'], params: { dano: times('Dano', { max: 20 }) } });
A('arma_branca', { n: 'Arma branca', cat: 'combate', d: 'Faca, taco e cano.', player: true, npc: 'pendente', params: { dano: times('Dano', { max: 20 }) } });
A('abate', { n: 'Abate silencioso', cat: 'combate', d: 'Derruba de uma vez quem está desprevenido.', player: true, npc: 'pendente' });
A('morder', { n: 'Morder', cat: 'combate', d: 'Ataca com os dentes quem estiver encostado.', player: 'pendente', npc: ['infectado'], agendas: ['Morder'], params: { dano: times('Dano', { max: 20, for: ['infectado'] }) } });
A('atirar_caido', { n: 'Atirar caído', cat: 'combate', d: 'Ferido no chão, continua atirando.', player: true, npc: S, needs: ['atirar', 'cair_ferido'], agendas: ['LutarCaido'] });
A('bloquear', { n: 'Bloquear ou aparar', cat: 'combate', d: 'Segura ou desvia um golpe corpo a corpo.', player: 'pendente', npc: 'pendente' });
A('refem', { n: 'Agarrar como refém ou escudo', cat: 'combate', d: 'Segura um inimigo à frente do corpo.', player: 'pendente', npc: 'pendente' });
A('armadilha', { n: 'Armadilha ou mina', cat: 'combate', d: 'Deixa no chão algo que dispara quando alguém passa.', player: 'pendente', npc: 'pendente' });
A('torreta', { n: 'Torreta ou arma montada', cat: 'combate', d: 'Opera uma arma fixa no cenário.', player: 'pendente', npc: 'pendente' });

/* ---------- desmembramento ---------- */
const limb = { resistencia: times('Resistência', { max: 50, hint: 'Maior, aguenta mais tiros antes de perder' }), quando: { n: 'Quando', v: 'vivo', for: IA, options: [['vivo', 'Vivo ou morto'], ['morte', 'Só ao morrer']] } };
A('arrancar', { n: 'Arrancar membros', cat: 'desmembramento', d: 'Os tiros e explosões dele conseguem arrancar membros dos outros.', player: true, npc: HUMANOS, params: { forca: times('Facilidade', { max: 20, hint: 'Maior, arranca com menos tiros' }) } });
A('perder_braco', { n: 'Perder os braços', cat: 'desmembramento', d: 'Soldado larga a arma e foge sangrando. Jogador, aliado e civil só perdem ao morrer.', player: true, npc: NPC, params: limb });
A('perder_perna', { n: 'Perder as pernas', cat: 'desmembramento', d: 'Soldado cai ferido. Jogador, aliado e civil só perdem ao morrer.', player: true, npc: NPC, params: limb });
A('perder_cabeca', { n: 'Perder a cabeça', cat: 'desmembramento', d: 'Só com o golpe que mata.', player: true, npc: NPC, params: { resistencia: limb.resistencia } });
A('sem_braco', { n: 'Continuar sem um braço', cat: 'desmembramento', d: 'Segue lutando, com a mordida mais fraca. Desligado, sangra até morrer.', player: 'pendente', npc: ['infectado'] });
A('sem_perna', { n: 'Continuar sem as pernas', cat: 'desmembramento', d: 'Segue atacando, rastejando. Desligado, morre na hora.', player: 'pendente', npc: ['infectado'] });

/* ---------- interação ---------- */
A('abrir', { n: 'Abrir portas', cat: 'interacao', d: 'Abre e fecha portas com a mão.', player: true, npc: IA, npcOn: d => d.doors !== 'esmurra' });
A('arrombar', { n: 'Arrombar portas', cat: 'interacao', d: 'Um chute e a porta abre na hora. NPC: só se não souber abrir com a mão.', player: true, npc: IA, npcOn: d => d.doors === 'arromba', needs: ['chute'] });
A('forcar', { n: 'Forçar arrombar portas', cat: 'interacao', d: 'Bate na porta várias vezes, até ela ceder. NPC: só se não souber abrir nem arrombar.', player: true, npc: IA, npcOn: d => d.doors === 'esmurra', params: { dano: times('Força por golpe', { max: 20, hint: 'Maior derruba a porta com menos golpes' }) } });
A('saquear', { n: 'Pegar itens e saquear', cat: 'interacao', d: 'Itens do chão, gavetas, armários e porta-malas.', player: true, npc: 'pendente' });
A('carregar', { n: 'Carregar e arremessar objetos', cat: 'interacao', d: 'Pega caixotes, tambores e bancos, empilha ou joga longe.', player: true, npc: 'pendente', params: { peso: { n: 'Peso máximo', v: CARRY.mass, min: 5, max: 1000, step: 5, unit: 'kg' } } });
A('empurrar', { n: 'Empurrar objetos', cat: 'interacao', d: 'Anda contra um objeto solto e ele sai do lugar.', player: true, npc: 'pendente', params: { peso: { n: 'Peso máximo', v: PUSH.mass, min: 10, max: 5000, step: 10, unit: 'kg' } } });
A('dirigir', { n: 'Dirigir', cat: 'interacao', d: 'Entra nos veículos e assume o volante.', player: true, npc: 'pendente' });
A('passageiro', { n: 'Ir de passageiro', cat: 'interacao', d: 'Entra num veículo que outra pessoa dirige.', player: 'pendente', npc: 'pendente' });
A('usar', { n: 'Ler, usar teclado e alavanca', cat: 'interacao', d: 'Lê bilhetes, digita senhas e mexe em alavancas.', player: true, npc: 'pendente' });

/* ---------- furtividade e percepção ---------- */
A('esconder', { n: 'Esconder-se no escuro e no mato', cat: 'furtividade', d: 'No escuro ou no mato alto, é mais difícil de ser visto.', player: true, npc: 'pendente' });
A('distrair', { n: 'Distrair com pedra, garrafa ou lata', cat: 'furtividade', d: 'O barulho do arremesso atrai quem estiver perto.', player: true, npc: 'pendente' });
A('lanterna', { n: 'Usar lanterna', cat: 'furtividade', d: 'Ilumina à frente, mas também chama atenção.', player: true, npc: 'pendente' });
A('perceber', { n: 'Ver, ouvir e lembrar do inimigo', cat: 'furtividade', d: 'Desligado, só sabe do inimigo quando leva tiro ou um colega avisa.', npc: IA, params: {
  visao: times('Alcance da visão', { min: 0 }), campo: { n: 'Campo de visão', v: 120, min: 10, max: 360, step: 5, unit: '°', path: 'senses.fov', scale: 360 / Math.PI },
  audicao: { n: 'Audição', v: 1, min: 0, max: 5, step: .05, unit: '×', path: 'senses.hearing' }, memoria: { n: 'Memória', v: 8, min: 1, max: 120, step: 1, unit: 's', path: 'memory.persist', hint: 'Por quanto tempo procura antes de desistir' }
} });
A('notar', { n: 'Notar corpo, luz e tiro perto', cat: 'furtividade', d: 'Desconfia de um corpo no chão, de uma lanterna ou de uma bala que passou perto.', npc: IA });
A('esconder_corpo', { n: 'Arrastar e esconder corpo', cat: 'furtividade', d: 'Tira um corpo do caminho para ninguém achar.', player: 'pendente', npc: 'pendente' });
A('disfarcar', { n: 'Disfarçar-se', cat: 'furtividade', d: 'Passa por um deles até fazer algo suspeito.', player: 'pendente', npc: 'pendente' });
A('deixar_rastro', { n: 'Deixar rastro', cat: 'furtividade', d: 'Deixa rastros que podem ser seguidos pelo cheiro ou pelas pegadas.', player: 'pendente', npc: 'pendente' });
A('farejar', { n: 'Farejar ou seguir rastro', cat: 'furtividade', d: 'Encontra alguém pelo cheiro ou pelas pegadas.', player: 'pendente', npc: 'pendente' });

/* ---------- comportamento: só NPC ---------- */
A('guardar', { n: 'Guardar posto', cat: 'comportamento', d: 'Vigia pontos de guarda e volta ao lugar.', npc: S, needs: ['andar'], agendas: ['VigiarPonto', 'VoltarAoPosto'] });
A('patrulhar', { n: 'Patrulhar', cat: 'comportamento', d: 'Precisa de pontos de patrulha no level.', npc: S, needs: ['andar'], agendas: ['Patrulhar'] });
A('vagar', { n: 'Vagar', cat: 'comportamento', d: 'Anda sem rumo quando está calmo.', npc: IA, needs: ['andar'], agendas: ['Vagar'] });
A('investigar', { n: 'Investigar', cat: 'comportamento', d: 'Vai ver de onde veio o barulho.', npc: IA, needs: ['andar'], agendas: ['InvestigarLugar', 'CobrirInvestigacao'] });
A('procurar', { n: 'Procurar quem sumiu', cat: 'comportamento', d: 'Vai até onde viu o alvo pela última vez e vasculha em volta.', npc: IA, needs: ['andar'], agendas: ['VerificarUltimaPosicao', 'VarrerArea', 'CobrirBusca'] });
A('perseguir', { n: 'Perseguir', cat: 'comportamento', d: 'Corre atrás do alvo até encostar.', npc: IA, needs: ['andar'], agendas: ['Perseguir'] });
A('cobertura', { n: 'Usar cobertura e espiar', cat: 'comportamento', d: 'Luta atrás de obstáculos, aparece para atirar e recarrega protegido.', npc: S, needs: ['andar', 'agachar'], agendas: ['TomarCobertura', 'AtacarDaCobertura', 'EsperarNaCobertura', 'RecarregarEmCobertura'] });
A('flanquear', { n: 'Flanquear', cat: 'comportamento', d: 'Dá a volta para atacar pelo lado.', npc: S, needs: ['andar', 'atirar'], agendas: ['Flanquear'] });
A('avancar', { n: 'Avançar', cat: 'comportamento', d: 'Ganha terreno em direção ao alvo, atirando.', npc: S, needs: ['andar', 'atirar'], agendas: ['Avancar'] });
A('suprimir', { n: 'Suprimir', cat: 'comportamento', d: 'Atira onde viu o alvo pela última vez, para prendê-lo ali.', npc: S, needs: ['atirar'], agendas: ['Suprimir'] });
A('fugir', { n: 'Fugir do perigo', cat: 'comportamento', d: 'Corre de granada e, desarmado, da luta.', npc: HUMANOS, needs: ['andar'], agendas: ['FugirDaGranada', 'FugirDesarmado'] });
A('reagrupar', { n: 'Reagrupar e seguir o líder', cat: 'comportamento', d: 'Volta para perto do esquadrão e acompanha quem comanda.', npc: S, needs: ['andar'], agendas: ['Reagrupar', 'AcompanharLider'] });
A('seguir', { n: 'Seguir e proteger o jogador', cat: 'comportamento', d: 'Anda atrás de quem o recrutou e atira em quem ameaçar.', npc: ['aliado'], needs: ['andar'] });
A('emboscada', { n: 'Emboscada coordenada', cat: 'comportamento', d: 'Obedece aos encontros montados no level.', npc: S, needs: ['andar'], agendas: ['AssumirPosicao'] });
A('render_se', { n: 'Render-se', cat: 'comportamento', d: 'Larga a arma e se entrega.', npc: 'pendente' });
A('reforco', { n: 'Chamar reforço ou acionar alarme', cat: 'comportamento', d: 'Pede ajuda ou dispara o alarme do lugar.', npc: 'pendente' });
A('rotina', { n: 'Rotina diária', cat: 'comportamento', d: 'Trabalhar, sentar, dormir.', npc: 'pendente' });
A('panico', { n: 'Civil fugir ou entrar em pânico', cat: 'comportamento', d: 'Corre e grita quando o perigo aparece.', npc: 'pendente' });

/* ---------- sobrevivência e social ---------- */
A('regenerar', { n: 'Vida que volta sozinha', cat: 'social', d: 'O level também pode desligar.', player: true, npc: 'pendente', params: {
  ritmo: { n: 'Ritmo', v: HEAL.rate, min: .1, max: 200, step: .5, unit: 'por s' }, espera: { n: 'Espera depois do dano', v: HEAL.wait, min: 0, max: 60, step: .5, unit: 's' }
} });
A('curar', { n: 'Curar-se com kit', cat: 'social', d: 'Usa um kit m?dico. Correr ou saltar interrompe.', player: true, npc: 'pendente' });
A('levantar', { n: 'Levantar ferido', cat: 'social', d: 'Ajuda um companheiro caído a ficar de pé.', player: true, npc: 'pendente', params: { vida: { n: 'Vida de quem levanta', v: REVIVE_HP, min: 1, max: 1000, step: 5 } } });
A('cair_ferido', { n: 'Cair ferido e rastejar', cat: 'social', d: 'Em vez de morrer na hora. Desligado, morre direto.', player: true, npc: ['soldado', 'aliado', 'civil'] });
A('conversar', { n: 'Conversar', cat: 'social', d: 'Com os personagens da história.', player: true, npc: ['civil'] });
A('recrutar', { n: 'Recrutar aliado', cat: 'social', d: 'Chama um civil para lutar ao seu lado.', player: true });
A('ordens', { n: 'Dar ordens ao aliado', cat: 'social', d: 'Ficar, atacar, ir até ali.', player: 'pendente' });
A('negociar', { n: 'Negociar', cat: 'social', d: 'Compra, vende e troca itens.', player: 'pendente', npc: 'pendente' });
A('gestos', { n: 'Gestos', cat: 'social', d: 'Sinais com a mão para o grupo.', player: 'pendente', npc: S });
A('marcar_alvo', { n: 'Marcar alvo para o time', cat: 'social', d: 'Aponta um inimigo para todo o time ver.', player: 'pendente', npc: 'pendente' });
A('fome', { n: 'Fome', cat: 'social', d: 'Precisa comer para não enfraquecer.', player: 'pendente', npc: 'pendente' });
A('sede', { n: 'Sede', cat: 'social', d: 'Precisa beber para não enfraquecer.', player: 'pendente', npc: 'pendente' });
A('frio', { n: 'Frio', cat: 'social', d: 'Precisa de abrigo ou agasalho em lugar frio.', player: 'pendente', npc: 'pendente' });

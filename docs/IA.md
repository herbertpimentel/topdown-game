# Inteligência artificial dos NPCs

Este documento é para quem vai criar inimigos, montar fases ou mexer no comportamento deles. Ele explica como a IA está organizada, o que dá para configurar sem programar e onde ela se afasta da arquitetura que serviu de referência.

Soldados, polícia, rebeldes e infectados usam o **mesmo cérebro** (`server/ai/NpcBrain.js`). O que muda entre eles é o **arquétipo**: um objeto de dados em `shared/npcs.js` com corpo, armas, sentidos, temperamento, esquadrão, falas e pacotes de comportamento. Não há modelo de linguagem nem serviço externo: tudo roda no servidor da partida.

## Receitas

### Criar uma variação de soldado

Um arquétipo herda de outro e declara só o que muda:

```js
// shared/npcs.js
defineNpc('rebel_scout', 'rebel', {
  body: { hp: 45 },
  senses: { range: 18 },                 // enxerga mais longe
  bias: { Flanquear: 20, Avancar: -10 }, // prefere dar a volta
  remove: ['granada']                    // sem este pacote, nunca lança granada
});
```

Para pôr na fase, crie o prefab em `shared/prefabs.js` e use como qualquer outro:

```js
def('rebel_scout', 'Personagens', { ent: 'gun', arch: 'rebel_scout' });

// na fase
['rebel_scout', 4, -20, { ang: 1.5 }],
['squad', 0, -30, { arch: 'rebel_scout', n: 4, sq: 'batedores' }],
```

NPCs com a mesma etiqueta `sq` formam um esquadrão. Sem etiqueta, os que nascem perto e são do mesmo arquétipo se juntam sozinhos.

| Prefab | O que cria |
| --- | --- |
| `police`, `militia`, `rebel` | um NPC. Opções: `ang`, `w` (arma), `hp`, `sq` |
| `squad`, `rebel_squad` | um grupo em cunha. Opções: `arch`, `n`, `ang`, `sq`, `hp`, `w` (lista de armas), `gap` |
| `gunman` | soldado genérico: o grupo inteiro é sorteado como polícia ou milícia |
| `infected` | grupo de infectados. Opções: `n`, `r` |
| `ai_point` | ponto de comportamento |
| `encounter` | encontro coordenado |

### Variar os infectados

Vale a mesma regra. Este é mais rápido e ouve melhor:

```js
defineNpc('infected_runner', 'infected', { body: { hp: 45, speed: [3, 3.6] }, senses: { hearing: 1.8 } });
```

### Criar um comportamento novo

Um comportamento é uma **agenda**: dados puros em `server/ai/schedules/index.js`, com uma lista de tarefas.

```js
A('Emboscar', {
  states: [S.COMBAT], prio: 55,
  when: ['EM_COBERTURA', 'ARMADO'], unless: ['INIMIGO_VISIVEL'],
  bonus: { INIMIGO_PERTO: 10 },
  slots: ['ataque'],
  tasks: [['Esconder', { t: [2, 4] }], ['Espiar', { t: [1, 2] }]],
  interrupt: ['GRANADA_PERTO', 'SUPRIMIDO'],
  onFail: 'ManterPosicao', maxT: 10, cooldown: 6
});
```

Depois inclua o nome num pacote (`PACKS`, em `shared/npcs.js`) e o pacote num arquétipo. Para poder ligar e desligar por classe, cite a agenda em `agendas` de uma habilidade ([HABILIDADES.md](HABILIDADES.md)). Se faltar uma condição ou uma tarefa, registre com `defineCondition` (`conditions.js`) ou `defineTask` (`tasks/`). O servidor não sobe se uma agenda citar um nome que não existe.

### Dar um lugar para patrulhar ou vigiar

```js
['ai_point', 0, -20, { uses: ['patrulha'], squad: 'patio' }],
['ai_point', 4, -14, { uses: ['guarda'], ang: 3.14, cap: 1, prio: 1 }],
```

Um esquadrão patrulha quando encontra pontos `patrulha` por perto: o líder escolhe o próximo e os outros acompanham. `cap` é quantos NPCs cabem no ponto, `prio` é a prioridade narrativa e `when` é uma condição para o ponto estar ativo. `anim: { enter, stay, exit }` define os gestos.

### Montar um encontro

Um encontro tem gatilho, participantes e etapas. O exemplo completo é a `emboscada` do setor dos contêineres (`shared/levels/sectors.js`):

```js
['encounter', 0, -11, { w: 50, d: 8, id: 'emboscada', squad: 'patio', trigger: { region: true }, stages: [
  { name: 'posicionar', say: 'posicionar', gesture: 'chamar', roles: [{ n: 'resto', point: 'emboscada' }], until: ['prontos', 'contato'], maxT: 10 },
  { name: 'esperar', roles: [{ n: 'resto', point: 'emboscada' }], until: ['contato'], maxT: 25 },
  { name: 'atacar', say: 'atacar', roles: [{ n: 1, agendas: { Flanquear: 40 } }, { n: 'resto', agendas: { TomarCobertura: 15 } }], maxT: 10 }
] }]
```

- **Gatilho**: `{ region: true }` (um jogador entrou na área), `{ event: 'nome' }` (disparado com `game.ai.encounters.fire('nome')`) ou `{ interact: 'door', r: 4 }` (alguém usou uma interação com esse nome a até 4 m).
- **Papel**: `n` NPCs recebem um ponto para ocupar (`point`, a etiqueta dos `ai_point`) e/ou pontos extras em certas agendas.
- **Fim da etapa**: quando uma das verificações de `until` vale ou quando passa `maxT`. Há `prontos`, `contato`, `combate`, `inimigo_na_regiao`, `inimigo_fora`, `sem_inimigo` e `baixas`; outras entram com `defineCheck`.
- **Cancelamento**: `cancel: ['baixas']`. Um encontro sem integrantes vivos também se cancela.

O encontro não controla ninguém: o NPC continua fugindo de granada, reagindo a tiro e escolhendo a própria agenda. Quando o encontro acaba, todos voltam ao normal.

## Como funciona

### O ciclo de um NPC

1. **Sentidos** criam observações: o que o NPC viu, ouviu ou sentiu.
2. A **memória** guarda cada personagem conhecido, com posição, instante, origem e confiança.
3. O **rádio** traz o que o esquadrão contou, com 0,35 s de atraso.
4. As **condições** são reavaliadas (`INIMIGO_VISIVEL`, `SUPRIMIDO`, `GRANADA_PERTO`...).
5. O **estado geral** pode mudar.
6. A agenda atual pode ser **interrompida**.
7. O **seletor** escolhe outra, quando é hora.
8. A **tarefa** atual roda e pede movimento, mira ou tiro ao resto do jogo.

Sentidos e decisões têm intervalos próprios, desencontrados entre os NPCs. Só a tarefa e o movimento rodam em todo tick.

### Estados

| Estado | Entra quando |
| --- | --- |
| `inativo` | está tudo calmo |
| `patrulhando` | está calmo e há pontos de ronda |
| `alerta` | a ameaça acabou, o lugar foi verificado ou foi alertado |
| `investigando` | há um lugar suspeito (som, corpo) |
| `combate` | vê um inimigo, ou sabe dele com confiança de 0,5 ou mais |
| `procurando` | a confiança caiu abaixo de 0,35 ou a última posição estava vazia |
| `reagrupando` | voltou à calma longe do líder ou do posto |
| `incapacitado` | está caído, ferido |

O estado só limita quais agendas podem rodar.

### Escolha da agenda

Primeiro saem as agendas com estado errado, condição faltando, intervalo correndo ou reserva ocupada. Entre as que sobram, ganha a maior soma:

```
prioridade + bônus das condições + bias do arquétipo + ordem do encontro + 12 se já é a atual + pequena variação
```

Os 12 pontos de continuidade e o `minT` evitam que o NPC fique trocando de ideia. Uma condição que já valia quando a agenda começou só a interrompe depois de deixar de valer e voltar.

### Memória e confiança

A confiança cai com o tempo: `conf × e^(−Δt / persist)`. Ver vale 1; ouvir vale o `soundTrust` do arquétipo, ajustado pelo volume; relato de colega vale 85% do original e nunca vira "estou vendo". Abaixo de 0,06 o registro é apagado. Quem olha para a última posição e não encontra ninguém derruba a confiança na hora. Nenhum NPC lê a posição de um jogador que não percebeu.

### Esquadrão

O esquadrão compartilha memória, um barramento de eventos (`PERSONAGEM_AVISTADO`, `SOM_DETECTADO`, `RESERVA_LIBERADA`...), uma fila de fala e as **reservas**, que limitam quantos fazem a mesma coisa:

| Reserva | Vagas | Expira em |
| --- | --- | --- |
| `ataque` | metade do grupo, no mínimo 2 | 7 s |
| `flanco` | 1 (2 com mais de 4 integrantes) | 10 s |
| `avanco` | 1 | 8 s |
| `supressao` | 1 | 5 s |
| `granada` | 1 | 4 s |
| `investigacao` | 1 | 25 s |
| `busca` | 2 | 14 s |

Uma agenda ocupa todas as reservas de que precisa ou nenhuma. Elas são devolvidas quando a agenda termina, falha ou é cancelada, e quando o NPC morre ou sai do grupo.

### O que o jogador percebe

Antes de flanquear, avançar ou lançar granada, o NPC avisa com fala (balão e voz sintetizada, com chiado quando é rádio) e, em alguns casos, com gesto. Cada categoria de fala em `server/ai/voices.js` tem prioridade, intervalo mínimo e validade: "Perdi contato" não é dito se o alvo reapareceu. Fala uma pessoa do esquadrão por vez.

### Onde fica cada coisa

```
shared/npcs.js       arquétipos
server/ai/core/      motor genérico, que não conhece o jogo: registros, memória, reservas, executor, seletor, esquadrão, falas, mente
server/ai/
  index.js           AiSystem: cria NPCs e esquadrões, atualiza tudo
  NpcBrain.js        o ciclo
  Senses.js          visão, audição, dor, relatos
  states.js          transições de estado e escolha da ameaça
  conditions.js      condições e sinais
  schedules/         agendas e pacotes
  tasks/             tarefas: move, gun, bite
  Nav.js             caminhos
  Points.js          pontos de comportamento e abrigos ocupados
  Encounters.js      encontros
  Tactics.js         achar abrigo e flanco, conferir o arco da granada
  voices.js          falas
  Debug.js           registro e retrato para a tela
```

`AllyBrain` e `CivilianBrain` continuam separados: aliados e civis não usam este motor.

## Parâmetros

Todos ficam no arquétipo. Os valores abaixo são os do `soldier`.

| Campo | Valor | O que faz |
| --- | --- | --- |
| `senses.range`, `sprint`, `crouch` | 14, 17, 7 m | distância em que percebe, calmo, alguém andando, correndo ou agachado |
| `senses.prone`, `backProne` | 4, 0,6 m | o mesmo para alguém deitado, dentro e fora do campo de visão. Parado, agachado ou deitado aparece ainda menos (`STILL`), e em combate é mais difícil de reencontrar (`REFIND`, em `Senses.js`) |
| `senses.back*` | 1 a 7 m | o mesmo, fora do campo de visão |
| `senses.combat` | 22 m | alcance depois de alertado (a mira de uma sniper aumenta) |
| `senses.fov`, `fovAlert` | 1,05 e 2 rad | meio ângulo do campo de visão, calmo e alertado |
| `senses.gain` | 1 | rapidez para reconhecer quem está à vista |
| `senses.hearing`, `shout` | 1, 10 m | multiplicador da audição; alcance do grito de alerta |
| `memory.persist`, `soundTrust` | 8 s, 0,45 | ritmo em que esquece; confiança num som |
| `temper.react` | 0,3 a 0,7 s | demora para agir no primeiro contato |
| `temper.think`, `decide` | 0,2 s; 0,6 a 1,1 s | intervalo entre pensamentos e entre decisões |
| `temper.search`, `calm` | 14 a 22 s; 5 a 9 s | quanto procura e quanto fica de prontidão |
| `temper.jitter` | 4 | variação da pontuação; mais alto, menos previsível |
| `squad.radioDelay`, `max`, `join` | 0,35 s, 6, 14 m | atraso do rádio; tamanho e distância para agrupar sozinho |
| `bias` | `{}` | pontos a mais ou a menos por agenda |

Chuva, neblina e tempestade reduzem visão e audição (`MURK` e `DAMP` em `Senses.js`). O alcance de cada som é definido por quem o produz (tiro, porta, explosão, passos) no `AwarenessSystem`.

**Bala batendo** (`IMPACT` em `shared/stealth.js`): todo tiro que acerta algo faz um segundo som, no ponto do impacto, com alcance pelo material (metal 13 m, vidro 13 m, madeira 9 m, chão 7 m...). A até 5 m e sem parede no meio, o NPC entende como perigo (`TIRO_PERTO`): sai da calma, fica acuado e procura abrigo, com uma ideia imprecisa de onde veio. Mais longe, é um barulho a investigar. Infectado só é atraído, e bala do próprio lado não assusta.

## Depuração

A depuração não existe em produção: só funciona com `DEV=1` ou `AI_DEBUG=1` no servidor.

- **Tecla F8** no jogo: estado, agenda, tarefa, campo de visão, sons, memória, caminho, pontos, reservas e as agendas mais bem pontuadas de cada NPC perto de você.
- **`AI_LOG=1`** escreve cada decisão no console do servidor; `AI_LOG=json` escreve uma linha JSON por evento.
- **`AI_SEED=123`** fixa os sorteios da IA para repetir um comportamento.
- Com `DEV=1`, `sock.emit('act', { k: 'squad', arch: 'rebel', n: 4, dist: 12 })` cria um esquadrão na sua frente.

`tests/ia.test.mjs` cobre percepção, memória, interrupções, reservas, comunicação, navegação, encontros, arquétipos e determinismo.

## Limitações

- **Navegação só no térreo.** Quem está numa sacada ou mezanino anda em linha reta no mesmo piso e não usa escada. Não há pontos de salto.
- **Cinco buscas de caminho por tick**, no máximo. Com muitos NPCs, alguns esperam o próximo tick.
- **`AI_SEED` não cobre a dispersão dos tiros**, sorteada no `CombatSystem`. Duas partidas com a mesma semente podem divergir depois do primeiro disparo.
- **NPC contra NPC só começa com um jogador a menos de 30 m**, para não gastar processamento nem esvaziar a fase longe de todos.
- **As vozes são sintetizadas**, sem gravações. O texto do balão é o que carrega o sentido.
- **Nenhum setor padrão usa rebeldes.** Os prefabs estão prontos para as fases que quiserem.

## Diferenças em relação à arquitetura de referência

A referência conceitual foi a IA de NPCs do Source SDK 2013 (condições, agendas, tarefas e reservas de esquadrão). Nenhum código foi copiado.

| No Source | Aqui | Motivo |
| --- | --- | --- |
| Uma função por classe decide a agenda, com regras em ordem fixa | Condições obrigatórias mais pontuação | uma variação ajusta pontos, sem reescrever a decisão |
| Uma classe C++ por tipo de NPC | Um cérebro e arquétipos em dados | compor inimigos sem código |
| Condições em bits, todas calculadas a cada pensamento | Funções avaliadas sob demanda e guardadas até o próximo pensamento | mais simples, e só paga pelo que usa |
| Reserva de esquadrão sem prazo | Reserva com prazo | uma falha não trava o grupo |
| Memória de inimigos compartilhada na hora pelo esquadrão | Memória individual e relatos com atraso e confiança menor | o jogador pode agir antes de o grupo saber |
| Malha de nós feita no editor | Grade de 0,5 m gerada da fase | o cenário é procedural e destrutível |
| Cenas roteirizadas assumem o controle do NPC | Encontros só dão ordens e preferências | o NPC continua reagindo ao que acontece |

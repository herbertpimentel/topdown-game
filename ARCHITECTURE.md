# Arquitetura

Motor de jogos top-down cooperativos, com uma IDE para criar vários jogos. O **servidor é autoritário**: ele simula tudo (movimento, tiros, dano, IA, explosões) a 30 Hz e envia snapshots. O **cliente** só desenha, toca som e prevê o movimento do próprio jogador usando o mesmo código do servidor.

```
shared/   regras e dados usados pelos dois lados
server/   simulação da partida (Node + Socket.IO) e API dos projetos
projects/ os jogos: levels, classes, personagens, histórias e assets de cada um, só dados
editor-ui/ interface da IDE e do editor de níveis (React)
public/   cliente (three.js), modelos e sons
tests/    testes de simulação sem rede (npm test)
```

## Projeto e motor

O motor (`shared/`, `server/`, `public/`, `assets-src/`) não conhece nenhum jogo. `server/projects.ts` lê `projects/<id>/` e devolve o conteúdo de uma partida (`loadContent`): levels, histórias, aparências dos jogáveis e onde começa. `server/index.ts` cria uma `Game` por projeto quando alguém entra e a descarta quando esvazia; editar o conteúdo a atualiza na próxima partida.

As páginas recebem o projeto no endereço (`?project=<id>`, lido em `public/js/core/project.ts`). Os modelos do projeto entram por cima dos do motor em `/models/manifest.json?project=<id>`. Um modelo novo vira o prefab `asset:<categoria>/<nome>` (`prefabOf` em `shared/prefabs.ts`), então vai para o mapa sem mexer em código.

**Habilidades e classes** (`shared/abilities.js`, `abilityCatalog.js`, `classes.js`): cada coisa que um personagem faz é uma habilidade registrada, com parâmetros. Classe do motor, classe do projeto e personagem se somam num kit (`c.kit`), que vale no servidor e na predição; o código consulta com `can` e `val`. Detalhes em `docs/HABILIDADES.md`.

`editor-ui/studio/`: `home` (lista de projetos), `workspace` (seções, levels e assets), `classes`, `characters`, `abilities` (ficha de habilidades, usada nas duas), `stories` e `core` (API, avisos e documento em edição).

## shared/ (dados e regras comuns)

| Módulo | O que tem |
|---|---|
| `config.js` | constantes (tick, gravidade, raio da granada, zonas) |
| `math.js` | matemática pura: ângulos, raios contra caixa e círculo, rng com seed |
| `weapons.js` | **dados** de cada arma (dano, cadência, pente, recarga, som, coice) |
| `materials.js` | materiais e o multiplicador de dano por tipo (bala, explosão, golpe, fogo) |
| `props.js` | **tipos de prop descritos por componentes** (ver abaixo) |
| `physics.js` | colisão, chão e escadas, linha de visão, linha de tiro e cobertura |
| `movement.js` | movimento do jogador (inércia, corrida, salto, escalar, deslizar, nadar), igual no servidor e no cliente |
| `traverse.js` | travessias, igual nos dois lados: os três jeitos de subir (e onde o corpo está em cada instante), cabo, viga e para onde o corpo olha |
| `selfState.js` | como o cliente devolve o próprio estado do snapshot para o corpo previsto |
| `vehicle.js` | direção dos carros, igual no servidor e no cliente: dois eixos com curva de pneu, transferência de carga, freio de mão e batida com impulso. O ajuste comum fica em `DRIVE` e o de cada modelo em `VEHICLES` (massa, potência, curva, vida). `shove` calcula o arremesso de objetos soltos |
| `stealth.js` | esconder-se e chamar atenção: claridade do lugar, mato alto, lanterna e o que dá para arremessar |
| `melee.js` | corpo a corpo e coleta: dados dos golpes, do abate e do gesto de pegar; `findPickup` diz qual item está ao alcance, igual no servidor e no cliente |
| `carry.js` | carregar e empurrar, igual no servidor e no cliente: peso (volume x `density`), o que dá para pegar, onde cabe, um passo de empurrão |
| `items.js` | itens coletáveis e tabelas de saque |
| `prefabs.js` | **prefabs**: peças reutilizáveis para montar fases (simples e compostos) |
| `levels/` | geradores de fases por seed; os mapas fixos são de cada projeto |
| `core.js` | índice que reexporta tudo (atalho para imports) |

### Props por componentes

Um prop (caixote, carro, parede, porta...) é só dados: posição, tamanho e tipo. O comportamento vem dos componentes do tipo em `PROPS` (`shared/props.js`):

```js
car:    { material: 'metal', hp: 320, flammable: true, ignitesBelow: 160,
          explosive: { r: 5.5, dmg: 150, scale: 1.5, delay: .05 }, fireOnDestroy: { t: 8, s: 1.2 }, leavesWreck: true },
barrel: { material: 'sheet', hp: 18, cookOff: 40, explosive: { r: 4.2, dmg: 120, scale: 1.1, delay: .06 } },
door:   { material: 'wood', hp: 140, noVault: true, interactable: 'door' },
window: { material: 'glass', hp: 12, noVault: true, seeThrough: true },
```

Os sistemas leem os componentes: `DamageSystem` usa `material/hp/explosive/leavesWreck`, `FireSystem` usa `flammable/cookOff/burnDamage`, a física usa `noVault/seeThrough/shootThrough/walkable`, a IA usa `cover`. Para criar um prop novo, adicione o tipo em `PROPS`, um prefab em `prefabs.js` e o visual no cliente.

### Prefabs e fases

Uma fase é uma lista `[prefab, x, z, opções]`. Prefabs compostos (loja, ônibus, delegacia, escada de incêndio) são listas de peças com posição relativa. `buildLevel` monta tudo e devolve props, inimigos, itens, fogo e decoração. É o formato que o editor de fases vai gerar.

A fase também declara `zoneZ` (setores com nome e faixa de z, mostrados no HUD) e `bounds` (limites do mapa, usados pelo chão e pelos testes). `node tools/levelmap.mjs cidade > mapa.svg` desenha a planta vista de cima.

**Cidade procedural** (`levels/procedural.js` + `levels/sectors.js`): a fase padrão sorteia um plano com posto, 7 setores do meio (comércio, becos, avenida, contêineres, praça, sem repetir em seguida, alguns espelhados em x) e a delegacia. Cada setor é um molde com comprimento fixo e faixas livres na entrada e na saída, então qualquer um encaixa depois de qualquer outro; o molde recebe um sorteador e varia carros, itens, cobertura e inimigos. O servidor monta só o posto e o setor seguinte; o `DirectorSystem` monta o próximo quando alguém chega a 110 m do fim do que existe e o envia aos clientes (`chunk`). Vida e tamanho dos grupos crescem a cada setor (`difficulty`). A fase fixa antiga continua como `cidade_fixa`.

**Diretor** (`systems/DirectorSystem.js`): monta os setores conforme o grupo avança. Não manda hordas: o objetivo é progredir até a delegacia. O código das hordas continua lá, desligado; `HORDES=1` liga.

**Armas** (`shared/weapons.js`): cada arma tem dano, cadência, alcance, queda de dano com a distância (`falloff`), semiautomática ou automática, dispersão que cresce segurando o gatilho (`bloom`) e atordoamento (`stun`). O cliente mostra o dano de cada acerto na tela.

**Efeitos de tiro** (`public/js/fx/gunFx.js`): clarão em estrela com labareda no cano, projétil brilhante que viaja e deixa faixa de fumaça, faísca em estrela com anel de choque no impacto; tudo em pools de malhas. O personagem pisca branco ao ser atingido, a arma sobe com o coice e o cano solta fumaça depois da rajada. `window.__fxSlow = .05` deixa os efeitos em câmera lenta para depurar.

**Modelos** (`assets-src/`, `docs/ASSETS.md`): cada objeto é um FBX com um JSON ao lado (tamanho, pontos, peças que abrem). Em desenvolvimento o cliente lê o FBX; `npm run build` gera GLB em `dist/models`. `public/js/assets/library.js` entrega as cópias e `public/js/world/propModels.js` diz que modelo representa cada tipo de prop. Editor em `/editor.html`.

**Prédios** (`building`) são só uma caixa de colisão no servidor. No cliente, `buildBlock` (`world/buildings.js`) divide o quarteirão em prédios de 6 a 10 m montados com módulos de fachada de 2 m por andar de 3 m; quarteirões fundos ganham uma segunda fileira de costas. Cada prédio vira uma malha por material, e a decoração do mapa é unida em trechos de 40 m.

**Paredes** (`world/walls.js`): a fase usa grade de 1 m e `segments` (`shared/props.js`) corta em pedaços de 2 m e 1 m. O cliente escolhe quina, T, cruz ou ponta pelos vizinhos; quando um pedaço cai, o vizinho ganha a ponta quebrada.

**Balística e altura do tiro** (`CombatSystem.cast`, `public/js/input/aim.js`): a bala tem trajetória em três dimensões, do cano até o ponto mirado. O cursor escolhe a altura: em cima de alguém, vai na parte do corpo sob o cursor; em cima de um prop, naquele ponto. No gamepad e no toque, que não têm cursor, o tiro sai na altura do peito. O cliente manda `h` (altura no corpo, sempre como se o alvo estivesse de pé; o servidor ajusta para agachado) e `ph`/`pd` (altura e distância de um ponto do cenário). Tiro alto demais passa por cima, tiro baixo bate no chão (`'floor'`), e um caixote baixo protege as pernas mas não o peito.

**Ferimentos** (`shared/wounds.js` + `DamageSystem`): a altura do acerto vira região (perna, barriga, peito ou cabeça), cada uma com multiplicador de dano. Policiais (`skin 0`) têm colete (`c.vest`), que segura quase todo tiro no peito até ceder: só faísca e estalo metálico. Atiradores usam capacete (`c.helmet`): o primeiro tiro na cabeça arranca o capacete (evento `hm`) e atordoa, o seguinte mata. Perna atingida faz mancar (`c.leg`: mais lento, sem correr; kit médico cura). Com a vida zerada, atiradores, aliados, civis e jogadores podem **cair feridos** (`c.down`) em vez de morrer: sangram até morrer, atiradores continuam atirando de costas no chão (agenda `LutarCaido`), civis rastejam para longe de quem atirou (`CivilianBrain.crawl`), e qualquer um do time pode levantar o ferido com E (`revive` em `InteractionSystem`). Escopeta de perto (`KNOCK`: 4 ou mais chumbos a até 3,4 m) arremessa; quem sobrevive, por causa do colete, fica caído uns 3 s e levanta (evento `up`). Empurrado contra a parede, o personagem cambaleia (`c.stag`, evento `wl`). Balas também acertam civis no caminho.

**Armas dos inimigos** (`shared/weapons.js`): `ARMORY` sorteia a arma de cada atirador por grupo (polícia ou milícia); metralhadora pesada e sniper só a partir do terceiro setor. `npcWeapon(id)` dá o perfil da arma na mão de um NPC (dano, rajada, pausa, distância preferida; escopeta avança). Ao **morrer**, ele larga a arma com a munição que restou (`LootSystem.dropWeapon`, evento `p+`); caído ferido, ainda a usa. No editor de fases, a opção `w` do `gunman` fixa a arma.

**Ragdoll ativo** (`public/js/characters/ragdoll.js`): nenhuma animação de morte pronta. Ao morrer (ou cair ferido), o corpo vira 16 pontos ligados por ossos (Verlet), começando da pose em que estava. Os músculos puxam cada ponto para a pose de pé, que vai cedendo (joelhos dobrando) enquanto a força cai tremendo; enquanto há força, o corpo dá passos para recuperar o equilíbrio. Tiro na cabeça desliga os músculos na hora; tiro na perna faz a perna ceder primeiro; escopeta colada arremessa o corpo; quem morre já caído só amolece. Se há parede perto, uma mão procura a parede, se agarra e escorrega até o chão. O ragdoll é só visual (cada cliente simula o seu); o servidor continua dono da posição do corpo. Caído vivo: depois do ragdoll, `captureBlend`/`applyBlend` misturam para a pose deitada (`downPose`, de costas com a arma apontada, ou `crawlPose`, de bruços). Personagem vivo atingido leva um tranco por molas (`reactions.js`: tronco, cabeça, perna que dobra), manca e ganha marcas de bala no corpo.

**Marcas** (`public/js/fx/marks.js`): cada tiro deixa um furo conforme o material (concreto ou tijolo lascado, madeira, metal amassado, vidro rachado, raspão no asfalto). Sangue sai em jato na direção da bala e mancha o que estiver atrás (parede, carro, caixote, chão), escorrendo nas superfícies em pé; quem rasteja deixa rastro. A marca é colada na malha do modelo (raio contra a malha), não na caixa de colisão. Dura um tempo e some, como as cápsulas (`LIFE`: furo 14 a 18 s, sangue 24 a 32 s), ou junto com o prop destruído. Com `DEV=1`, `act 'dummy'` cria um boneco para testar (`police`, `civ`, `down`, `hp`, `dist`, `ai`, `w`) e `act 'clear'` tira todos os NPCs.

**Facções e fogo amigo** (`Character.faction`, `FRIENDLY_FIRE` em `shared/config.js`): jogadores e aliados, atiradores e infectados são três lados. Infectados atacam soldados, e soldados se defendem; a briga só começa com um jogador a menos de 30 m. A bala fere quem estiver na frente: entre companheiros vale `FRIENDLY_FIRE.p` (50%), entre inimigos `FRIENDLY_FIRE.e` (100%). NPC não atira com amigo na linha (`friendAhead`). Mortes causadas por NPC não contam no placar.

**Desmembramento** (`SEVER` em `shared/wounds.js`, `DamageSystem.sever`, `public/js/characters/gore.js`): cada membro acumula dano próprio; passou do limite (ou tiro de escopeta de perto, ou explosão), é arrancado. `c.gone` guarda os membros perdidos (bits na ordem de `LIMBS`) e vai no snapshot; o evento `gb` dispara o visual: a peça voa, o toco esguicha. Infectado sem perna rasteja; atirador sem braço larga a arma e foge. Jogadores, aliados e civis só perdem membros ao morrer.

**Passada** (`footPath` e `solveLeg` em `avatar.js`): cada pé segue uma trajetória no espaço do personagem (apoio parado no chão, calcanhar subindo, balanço com o joelho dobrado, pouso) e a perna sai por IK, com quadril, joelho e tornozelo. A fase avança pela distância percorrida e o apoio anda na velocidade do corpo, então o pé não escorrega. `runK` mistura andar e correr (passo maior, menos tempo de apoio, fase de voo, calcanhar alto), `crouch` abaixa o quadril com os pés no chão e `mv` mistura com a pose parada. Deslize, pulo e escalada são poses próprias por cima. A inclinação do corpo entra por `lean`/`tilt`, dentro da pose, para não tirar os pés do chão.

**Mancar** (parâmetros da perna ferida em `poseAvatar`): apoio curto na perna ferida, pé baixo e aberto para fora no balanço; a perna boa pousa logo e segura o peso por mais tempo. O tronco tomba para o lado ferido e a mão de apoio vai à coxa quando não está atirando.

**Armas nas mãos** (`weaponPose.js`): `HOLD` tem, por arma, onde ela fica, onde as mãos pegam, como corre, recarrega e é sacada. `gunState` calcula os pesos (corrida, recarga, saque, coice, descanso) e `poseGun` posiciona a arma; as mãos vão até ela por IK. O coice é uma mola amortecida (`kickGun`). Os passos da recarga seguem os tempos de `reloadSfx`. Mudou `g`? Ajuste `cano` em `shared/weapons.js`; `modelos.test` confere.

**Inventário**: o servidor manda. `shared/inventory.js` lista tudo que pode ir à mão (`HANDS`, cuja posição vai na rede) e os dez lugares fixos do menu (`gearSlots`). As ações são `{k:'sw',id}` (equipa; sem `id` volta ao anterior) e `{k:'dp',id}` (larga). O menu radial e a mochila ficam em `public/js/ui/gear.js`; o item na mão e o gesto do curativo, em `public/js/characters/handheld.js`. Trocar entre item e arma com o clique apertado não dispara até soltar (`fireLock`).

**Escada vertical** (`findLadder`, `mountLadder`, `stepLadder` em `shared/traverse.js`): o corpo fica preso ao eixo do prop `ladder` enquanto `lad` existir. No alto reaproveita `vault` para pisar no piso, e para entrar por cima usa um `vault` com `lad`. Roda igual no cliente e no servidor.

**Travessias** (`parkour.js`): subir, saltar, cair, pousar, cabo, viga e nado. Mãos e pés vão por IK até a beirada, o cabo e o topo. `travMode` escolhe a pose pelas marcas do snapshot e mistura a passagem; `travPose` toma o corpo inteiro, `travOverlay` soma por cima da pose normal. Nos outros personagens essas marcas valem no instante interpolado (`interpolation.js`), para a pose casar com a posição.

**Água** (`world/water.js`): o prop `water` tem o fundo em `y0` (negativo). O cliente recorta o piso, monta o tanque e a superfície; os pisos de decoração (`road`, `sidewalk`) não são recortados.

**No chão** (`lying.js`): `pronePose` é o rastejar de propósito (cotovelos e joelhos alternando, arma pronta), `downPose` o jogador ferido (de costas, empurrando com a perna boa) e `crawlPose` o civil ou infectado ferido. `prone` vem da entrada `pr` (junto com `c`) e vai na flag 262144; `low(c)` em `shared/wounds.js` vale para os dois tipos de corpo baixo. `me[31]` diz ao jogador quanto ele foi notado (`spotted`, em `Senses.js`).

**Decalques moldados** (`public/js/fx/project.js`): sangue e furos são projetados nas malhas dentro de uma caixa e recortados por ela, então dobram nas quinas, sobem na calçada e acabam na beira da superfície. Malha com `userData.mark` (a própria marca) ou `userData.void` (janela sem vidro) não recebe mancha.

**Veículos** (`public/js/world/vehicles.js`): as peças vêm separadas no modelo (`vidro_*`, `roda_*` e as partes do JSON). Vidro lateral estoura no primeiro tiro; o para-brisa trinca e cai no segundo. Pneu atingido fura e o carro arria naquele canto. Explosão e golpe também quebram. É visual e local: quem entra depois vê o carro inteiro.

**Derrubados** (`public/js/world/knocked.js`): prop com `falls` em `props.js` (poste, árvore, cerca, prateleira) tomba ao ser destruído, na direção da pancada, e para no que estiver no caminho; poste caindo machuca (`DamageSystem.fall`). Enfeites da lista `KNOCK` (cone, lixeira, banco, hidrante...) são corpos rígidos só do cliente. Caixotes e tambores são props de verdade: o servidor os arremessa com `CarrySystem.fling`, e o cliente já mostra o voo até a confirmação.

**Veículo novo**: modelo em `assets-src/veiculos/<nome>`, e o mesmo nome em `VEHICLES` (`vehicle.js`), no prefab e em `INTERACTABLES`. `tests/modelos.test.mjs` confere os quatro.

**Gestos** (`public/js/characters/action.js`): golpes, abate, pegar do chão e mão na porta são listas de quadros-chave aplicadas por cima da pose normal. Cada quadro diz onde vão as mãos, o peito e o pé; braços e pernas saem por IK, e os pés continuam no chão. O servidor decide tudo e manda só o evento (`ml`, `tk`, `pu`, `hd`); `c.busy` prende o jogador no abate e na coleta, e o cliente prevê isso em `stepPlayer`.

**Objetos soltos** (`shared/carry.js`, `CarrySystem`, `public/js/world/movables.js`): `density` em `PROPS` torna o tipo empurrável e `carry` deixa pegar com E. `prop.held` é o id de quem carrega, ou -1 no ar; nos dois casos o prop não bloqueia nada. Empurrar acontece dentro de `stepPlayer`, que muda a posição do prop: o cliente prevê, e a cada snapshot volta à posição do servidor e refaz as entradas pendentes. Só o que se mexeu vai na rede (`mv`). Peça com `sid` (roteiro) nunca sai do lugar. No cliente o prop ganha um grupo próprio (`o.rig`) na primeira vez em que se mexe.

**Peso na animação** (`public/js/characters/load.js`, `poseAvatar`): o peso da física (`carryW`, `pushW`, de 0 a 1) entra na pose. Carregando: abaixa para pegar e pousar, demora mais com peso, leva o pesado baixo e inclinado para trás, com passo curto e balanço, e o objeto se atrasa no giro. Empurrando: quanto mais pesado, mais o corpo deita sobre o objeto, com os pés atrás; se ele não anda, treme de esforço. As mãos vão por IK ao lugar real do objeto. É só visual.

**Oclusão** (`public/js/world/occlusion.js`): raios da câmera até seis pontos do corpo, contra a malha de cada peça (prédio, toldo, parede). A peça só fica translúcida quando tapa mesmo o jogador.

**IA dos inimigos** (`shared/npcs.js` + `server/ai`): soldados, polícia, milícia, rebeldes e infectados usam o mesmo cérebro; o que muda é o arquétipo (corpo, armas, sentidos, temperamento, esquadrão, falas e pacotes de comportamento). Cada NPC só sabe o que percebeu ou o que um colega contou, com confiança que cai com o tempo. O esquadrão divide informação e limita quantos atacam, flanqueiam ou lançam granada ao mesmo tempo. A fase pode pôr pontos (`ai_point`) e encontros coordenados (`encounter`). Tudo em `docs/IA.md`.

**Telhados** (`public/js/world/roofs.js`): todo prefab composto com `room: { x, z, w, d, h }` (loja, ônibus, delegacia) vira um ambiente, enviado em `rooms` no pacote inicial e em cada setor. De fora o telhado é opaco e a mira não passa por ele; com o personagem dentro, ele some por completo, junto com a placa da fachada; com o personagem atrás, fica translúcido e o conteúdo (móveis, itens, gente) some para não entregar o interior. Usa a transição e os raios da oclusão. É só visual (sem colisão) e vale para cada jogador conforme o próprio personagem. `tests/telhados.test.mjs` garante que a volta de cada loja é fechada.

## server/ (simulação)

```
Game.js                  orquestra a partida e a ordem do tick
World.js                 estado da partida (props, personagens, itens, projéteis, fogo, eventos)
entities/
  Character.js           corpo no mundo: transform, vida, time, memória da IA e o brain
  PlayerSession.js       conexão do jogador: nome, entradas, placar, inventário
  Inventory.js           armas, pente, reserva, recarga e o que está na mão (hand) e estava antes (prev)
modes/                   regras de cada tipo de fase: ActionMode (setores, extração) e StoryMode (capítulos); Game chama game.mode
story/                   motor da história (detalhes em docs/HISTORIA.md)
  State.js, rules.js     estado do grupo; condições e efeitos usados por todo o roteiro
  Quests.js, Dialogue.js, Puzzles.js, NpcBrain.js   missões, conversas, enigmas e personagens
  validate.js            confere os nomes citados num capítulo
ai/                      comportamento dos NPCs (detalhes em docs/IA.md)
  Brain.js               base: update(c, dt) -> [mx, mz, velocidade]; andar com desvio
  core/                  motor genérico: condições, tarefas, agendas, memória, reservas, esquadrão, falas
  index.js               AiSystem: cria NPCs e esquadrões a partir dos arquétipos e atualiza tudo
  NpcBrain.js            o cérebro único dos inimigos: sentidos, memória, estado, escolha, tarefa
  Senses.js, states.js, conditions.js, schedules/, tasks/, voices.js   as peças do jogo que o motor usa
  Nav.js, Points.js, Encounters.js, Tactics.js   caminhos, pontos, encontros, abrigo e flanco
  Debug.js               registro e tela de depuração (tecla F8, só com DEV=1)
  AllyBrain.js           segue o dono em formação e dá cobertura
  CivilianBrain.js       espera ser recrutado; ferido, rasteja para longe
systems/                 regras do jogo (cada uma num lugar)
  CombatSystem.js        disparo, perfuração, supressão, soco e chute
  DamageSystem.js        ferir, queimar, morrer; dano por material em props e destruição
  ExplosionSystem.js     explosões, granadas e foguetes
  FireSystem.js          fogo que fere, espalha e esquenta tambores
  InteractionSystem.js   Interactables (tecla E): abate silencioso, recrutar, pegar item, baú, porta
  VehicleSystem.js       carros: entrar, sair, bater, atropelar, rodar sem motorista
  CarrySystem.js         objetos soltos: pegar, soltar, arremessar, cair, bater
  ItemSystem.js          equipar, largar, arremessar e usar o que está na mão; curativo em andamento
  LootSystem.js          Collectables: itens no chão e o efeito de cada um
  AwarenessSystem.js     sons do mundo (tiro, passo, porta, grito), que os NPCs ouvem
net/Protocol.js          formato compacto da rede (init e snapshots)
```

### Ordem do tick (`Game.tick`)

1. Entradas de cada jogador → `stepPlayer` (movimento), tiro, recarga, coleta e extração.
2. IA compartilhada (`ai.update`): sons, esquadrões, reservas, encontros. Depois, os personagens: cada NPC roda o seu brain e anda (`move`); mortos deslizam (ragdoll simples).
3. Separação entre personagens.
4. Ações agendadas (explosões em cadeia), fogo e projéteis.
5. Snapshot para cada jogador (`net/Protocol.js`).

### Como estender

- **Nova habilidade**: declare em `shared/abilityCatalog.js` e escreva o comportamento com `defineMechanic` (`server/mechanics/`), em `shared/movement.js` se for movimento, ou como agenda da IA. Passo a passo em `docs/HABILIDADES.md`.
- **Nova arma**: adicione em `WD` (`shared/weapons.js`), o modelo em `assets-src/armas/<id>` (com os pontos `cano` e `ejecao`) e o som no cliente.
- **Novo inimigo**: crie um arquétipo em `shared/npcs.js` herdando de outro (`defineNpc`) e um prefab em `prefabs.js`; ele já aparece como classe na IDE. Para só ajustar um que existe, basta uma classe no projeto. Comportamento novo é uma agenda em `server/ai/schedules`. Receitas em `docs/IA.md`.
- **Nova interação** (alavanca, computador...): adicione um objeto `{ name, find, use }` em `INTERACTIONS` (`InteractionSystem.js`).
- **Novo capítulo, diálogo, missão ou enigma**: só dados em `projects/<id>/stories`. Receitas em `docs/HISTORIA.md`.
- **Novo modo de jogo**: herde de `Mode` (`server/modes`) e registre em `modes/index.js`; a fase escolhe com `mode`.
- **Novo item**: adicione em `ITEMS` (`shared/items.js`) e o efeito em `COLLECT` (`LootSystem.js`). Se for de guardar e usar, entra em `BAG` (`shared/bag.js`), ganha lugar em `gearSlots` (`shared/inventory.js`), o uso em `ItemSystem.use` e a peça na mão em `handheld.js`.
- **Novo prop**: componente em `PROPS`, prefab em `prefabs.js`, modelo em `assets-src` e uma linha em `BUILD` (`world/propModels.js`). Móvel que abre só precisa do modelo `moveis/<use>`.

## public/ (cliente)

O cliente fica em `public/js/`, um módulo por assunto. `main.js` é o ponto de entrada (laço de quadros e tela de entrada).

```
core/        util.js (DOM, aleatório), state.js (estado compartilhado S: mundo atual, listas, jogador local)
render/      renderer, texturas, luzes, partículas na GPU, ambiente (hora e clima), materiais
assets/      library (modelos FBX/GLB + JSON), model (leitura), fxPresets (efeitos dos pontos)
editor/      editor de modelos (/editor.html)
studio/      boneco 3D e retratos da seção Personagens da IDE
world/       worldView (monta o mundo do init), propViews (visual de cada prop), decoViews,
             propModels (modelo de cada prop), place (módulos e fileiras), walls, buildings, sockets (luz e partícula dos pontos), worldAnim (portas), occlusion (transparência), roofs (telhado dos ambientes), vehicles (vidros e pneus), visibility (visão e pegadas)
characters/  avatar.js (personagem por peças), characterView (arma na mão, animação), ragdoll, reactions, gore (membros), interpolation
fx/          effects (impacto por material, explosão, destruição), fxUpdate (partículas, cápsulas que somem), marks (furos e sangue), project (decalque moldado)
audio/       sfx.js (sons gravados: uma gravação por arma, variação só de pitch e volume), audio.js
net/         net.js (Socket.IO, snapshots, predição e eventos do servidor)
story/       modo história: objetivo, conversa, diário, teclado numérico, retratos e peças móveis
input/       input.js (teclado, mouse, toque, gamepad), grenadeArc.js
ui/          hud.js
```

Os módulos trocam funções e constantes por `import`/`export`. O que vários módulos precisam alterar (o grupo do mundo, mapas de personagens e props, o snapshot atual, o estado do HUD) fica no objeto `S` de `core/state.js`.

## Testes

`npm test` roda partidas sem rede: na cidade, acha o caminho do início à delegacia, confere que cada bloqueio tem mais de uma passagem e percorre a rota; escada e escalada no galpão, portas, destruição por material, explosões em cadeia, IA e coleta. `historia.test.mjs` confere o motor da história e joga o piloto do começo ao fim. `projetos.test.mjs` exercita a API e o isolamento entre projetos numa pasta temporária, e `roteiro-incompleto.test.mjs` garante que uma história pela metade não derruba a partida.


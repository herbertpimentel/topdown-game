# Arquitetura

Shooter top-down cooperativo. O **servidor é autoritário**: ele simula tudo (movimento, tiros, dano, IA, explosões) a 30 Hz e envia snapshots. O **cliente** só desenha, toca som e prevê o movimento do próprio jogador usando o mesmo código do servidor.

```
shared/   regras e dados usados pelos dois lados
server/   simulação da partida (Node + Socket.IO)
public/   cliente (three.js), modelos e sons
tests/    testes de simulação sem rede (npm test)
```

## shared/ (dados e regras comuns)

| Módulo | O que tem |
|---|---|
| `config.js` | constantes (tick, gravidade, raio da granada, zonas) |
| `math.js` | matemática pura: ângulos, raios contra caixa e círculo, rng com seed |
| `weapons.js` | **dados** de cada arma (dano, cadência, pente, recarga, som, coice) |
| `materials.js` | materiais e o multiplicador de dano por tipo (bala, explosão, golpe, fogo) |
| `props.js` | **tipos de prop descritos por componentes** (ver abaixo) |
| `physics.js` | colisão, chão e escadas, linha de visão, linha de tiro e cobertura |
| `movement.js` | movimento do jogador (inércia, corrida, rolar, escalar, deslizar), igual no servidor e no cliente |
| `items.js` | itens coletáveis e tabelas de saque |
| `prefabs.js` | **prefabs**: peças reutilizáveis para montar fases (simples e compostos) |
| `levels/` | fases: `galpao.js` (gerada pela seed) e `cidade.js` (só dados com prefabs) |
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

**Diretor** (`systems/DirectorSystem.js`): além de montar setores, manda hordas de infectados fora da vista dos jogadores, com intervalo menor e hordas maiores conforme o grupo avança.

**Armas** (`shared/weapons.js`): cada arma tem dano, cadência, alcance, queda de dano com a distância (`falloff`), semiautomática ou automática, dispersão que cresce segurando o gatilho (`bloom`) e atordoamento (`stun`). O cliente mostra o dano de cada acerto na tela.

**Efeitos de tiro** (`public/js/fx/gunFx.js`): clarão em estrela com labareda no cano, projétil brilhante que viaja e deixa faixa de fumaça, faísca em estrela com anel de choque no impacto; tudo em pools de malhas. O personagem pisca branco ao ser atingido, a arma sobe com o coice e o cano solta fumaça depois da rajada. `window.__fxSlow = .05` deixa os efeitos em câmera lenta para depurar.

**Prédios** (`building`) são só uma caixa de colisão no servidor. No cliente, na cidade, `kayBlock` (`world/kit.js`) enche o quarteirão com os prédios do KayKit City Builder Bits (escala 6, andar de 3 m), em fileiras viradas para a rua; quarteirões fundos ganham uma segunda fileira de costas. Carros, postes, lixeiras, hidrantes, bancos, semáforos e caçambas também vêm do KayKit. O antigo `modularBlock` monta a caixa com o kit Modular Buildings na escala dos personagens (módulo de 4,8 m, andar de 3 m, porta de 2,4 m): fachada em toda a borda, térreo de loja ou de casa, andares de cima com janelas e sacadas, telhado com caixas de ar. Depois `bake` une as peças em uma malha por material, e a decoração do mapa inteiro também é unida em trechos de 40 m.

**Ferimentos** (`shared/wounds.js` + `DamageSystem`): a bala chega numa altura do corpo (o jogador escolhe com o cursor; `main.js` mede onde o cursor está no corpo do alvo e manda `h` na entrada; NPCs miram no tronco com variação). A altura vira região: perna, barriga, peito ou cabeça, cada uma com multiplicador de dano. Policiais (`skin 0`) têm colete (`c.vest`) que segura quase todo tiro no peito até ceder: o cliente mostra faísca e estalo metálico. Perna atingida faz mancar (`c.leg`: mais lento, sem correr; kit médico cura). Com a vida zerada, atiradores, aliados, civis e jogadores podem **cair feridos** (`c.down`) em vez de morrer: sangram até morrer, atiradores continuam atirando deitados e se arrastam para trás (`GunmanBrain.downed`), civis rastejam para longe de quem atirou (`CivilianBrain.crawl`), e qualquer um do time pode levantar o ferido com E (`revive` em `InteractionSystem`). Cabeça, explosão e escopeta colada matam na hora. Escopeta de perto multiplica o empurrão (`closeBlast`). Empurrado contra a parede, o personagem cambaleia (`c.stag`, evento `wl`). Balas também acertam civis no caminho.

**Ragdoll ativo** (`public/js/characters/ragdoll.js`): nenhuma animação de morte pronta. Ao morrer (ou cair ferido), o corpo vira 16 pontos ligados por ossos (Verlet), começando da pose em que estava. Os músculos puxam cada ponto para a pose de pé, que vai cedendo (joelhos dobrando) enquanto a força cai tremendo; enquanto há força, o corpo dá passos para recuperar o equilíbrio. Tiro na cabeça desliga os músculos na hora; tiro na perna faz a perna ceder primeiro; escopeta colada arremessa o corpo. Se há parede perto, uma mão procura a parede, se agarra e escorrega até o chão. O ragdoll é só visual (cada cliente simula o seu); o servidor continua dono da posição do corpo. Caído vivo: depois do ragdoll, `captureBlend`/`applyBlend` misturam para a pose deitada (`downPose`, de costas com a arma apontada, ou `crawlPose`, de bruços). Personagem vivo atingido leva um tranco por molas (`reactions.js`: tronco, cabeça, perna que dobra), manca e ganha marcas de bala no corpo.

**Marcas** (`public/js/fx/marks.js`): cada tiro que para num prop deixa um furo conforme o material (concreto lascado, madeira, metal amassado, vidro rachado); sangue espirra na parede atrás de quem foi atingido; quem rasteja deixa rastro. As marcas ficam presas ao prop e somem quando ele é destruído. Com `DEV=1`, `act 'dummy'` cria um boneco parado para testar (`police`, `civ`, `down`, `hp`, `dist`).

## server/ (simulação)

```
Game.js                  orquestra a partida e a ordem do tick
World.js                 estado da partida (props, personagens, itens, projéteis, fogo, eventos)
entities/
  Character.js           corpo no mundo: transform, vida, time, memória da IA e o brain
  PlayerSession.js       conexão do jogador: nome, entradas, placar, inventário
  Inventory.js           armas, pente, reserva, troca e recarga
ai/                      brains (comportamentos) dos NPCs
  Brain.js               base: update(c, dt) -> [mx, mz, velocidade]; andar com desvio
  Perception.js          cone de visão e suspeita de quem ainda não foi alertado
  Tactics.js             achar abrigo e ponto de flanco
  GunmanBrain.js         máquina de estados: seek, move, flank, hold (hide/peek), push
  InfectedBrain.js       vaga, ouve barulho, persegue, ataca e esmurra portas
  AllyBrain.js           segue o dono em formação e dá cobertura
  CivilianBrain.js       espera ser recrutado; ferido, rasteja para longe
systems/                 regras do jogo (cada uma num lugar)
  CombatSystem.js        disparo, perfuração, supressão, soco e chute
  DamageSystem.js        ferir, queimar, morrer; dano por material em props e destruição
  ExplosionSystem.js     explosões, granadas e foguetes
  FireSystem.js          fogo que fere, espalha e esquenta tambores
  InteractionSystem.js   Interactables (tecla E): abate silencioso, recrutar, baú, porta
  LootSystem.js          Collectables: itens no chão e o efeito de cada um
  AwarenessSystem.js     barulho e alerta em grupo
net/Protocol.js          formato compacto da rede (init e snapshots)
```

### Ordem do tick (`Game.tick`)

1. Entradas de cada jogador → `stepPlayer` (movimento), tiro, recarga, coleta e extração.
2. Personagens: cada NPC roda o seu brain e anda (`move`); mortos deslizam (ragdoll simples).
3. Separação entre personagens.
4. Ações agendadas (explosões em cadeia), fogo e projéteis.
5. Snapshot para cada jogador (`net/Protocol.js`).

### Como estender

- **Nova arma**: adicione em `WD` (`shared/weapons.js`) e o modelo e som no cliente.
- **Novo inimigo**: crie um brain em `server/ai` (estenda `HostileBrain`), registre em `Game.brains` e use no spawn.
- **Nova interação** (alavanca, computador...): adicione um objeto `{ name, find, use }` em `INTERACTIONS` (`InteractionSystem.js`).
- **Novo item**: adicione em `ITEMS` (`shared/items.js`) e o efeito em `COLLECT` (`LootSystem.js`).
- **Novo prop**: componente em `PROPS`, prefab em `prefabs.js`, visual no cliente.

## public/ (cliente)

O cliente fica em `public/js/`, um módulo por assunto. `main.js` é o ponto de entrada (laço de quadros e tela de entrada).

```
core/        util.js (DOM, aleatório), state.js (estado compartilhado S: mundo atual, listas, jogador local)
render/      renderer, texturas, luzes, partículas na GPU, ambiente (hora e clima), materiais
assets/      biblioteca de modelos (kits Kenney, armas), carregamento e conversão para toon
world/       worldView (monta o mundo do init), propViews (visual de cada prop), decoViews,
             kit (encaixe de modelos pela caixa), worldAnim (portas, transparência), visibility (visão e pegadas)
characters/  avatar.js (personagem por peças), characterView (arma na mão, animação), interpolation
fx/          effects (impacto por material, explosão, destruição), fxUpdate (partículas, cápsulas que somem)
audio/       sfx.js (sons gravados: uma gravação por arma, variação só de pitch e volume), audio.js
net/         net.js (Socket.IO, snapshots, predição e eventos do servidor)
input/       input.js (teclado, mouse, toque, gamepad), grenadeArc.js
ui/          hud.js
```

Os módulos trocam funções e constantes por `import`/`export`. O que vários módulos precisam alterar (o grupo do mundo, mapas de personagens e props, o snapshot atual, o estado do HUD) fica no objeto `S` de `core/state.js`.

## Testes

`npm test` roda partidas sem rede: na cidade, acha o caminho do início à delegacia, confere que cada bloqueio tem mais de uma passagem e percorre a rota; escada e escalada no galpão, portas, destruição por material, explosões em cadeia, IA e coleta.

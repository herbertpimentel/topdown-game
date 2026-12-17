# topdown-game

IDE e motor para criar jogos top-down co-op online (three.js + Node + Socket.IO) com servidor autoritário. Cada projeto é um jogo, com levels, classes, personagens, histórias e assets próprios; as mecânicas de jogador e NPC são do motor, ligadas e ajustadas por classe em cada projeto.

## Rodar local
```
npm install
npm run dev     # IDE em http://localhost:3000, lendo os FBX de assets-src
npm run build   # gera os GLB em dist/models
npm start       # jogo com os GLB
```

As fontes do servidor, cliente, código compartilhado, ferramentas e testes ficam em `.ts` ou `.mts`. `npm run compile` gera os módulos JavaScript em `.build/`; os imports mantêm a extensão do arquivo gerado. Durante o desenvolvimento, `npm run dev` recompila e reinicia o servidor ao detectar alterações.

Esta é uma migração inicial: o compilador usa `noCheck` para emitir o código legado. Ainda é necessário adicionar tipos e corrigir os diagnósticos antes de ativar a verificação de tipos para todo o projeto.

## Projetos
A tela inicial lista os projetos. Abrir um mostra as seis seções dele: visão geral, levels, classes, personagens, histórias e assets. Tudo fica em arquivos, prontos para o git:

```
projects/<id>/
  project.json       nome, descrição e por onde o jogo começa
  levels/*.json      mapas (docs/LEVELS.md)
  classes/*.json     o que cada tipo de personagem sabe fazer (docs/HABILIDADES.md)
  characters/*.json  classe, aparência, voz, se é jogável e o que muda em relação à classe
  stories/*.json     elenco, missões, diálogos e enigmas (docs/HISTORIA.md)
  assets/            modelos só deste jogo; com o nome de um do motor, troca aquele modelo (docs/ASSETS.md)
```

O que se exclui na IDE vai para `projects/.lixeira/`. Cada projeto tem a sua própria partida no servidor: quem joga um não encontra quem joga outro. A variável `PROJECTS_DIR` muda a pasta dos projetos. Criar, editar e excluir (menos salvar um level) só funciona no computador em que o servidor roda.

## Estrutura
- `projects/` — os jogos. `server/projects.ts` lê e grava; `server/projectsApi.ts` é a API usada pela IDE (`/api/projects`).
- `editor-ui/` — interface da IDE (`studio/`) e do editor de níveis, em React.
- `shared/core.ts` — constantes, armas, geração do mundo (determinística por seed), movimento/colisão. Usado pelo servidor e pelo cliente.
- `server/Game.ts` — simulação autoritária (30 Hz): jogadores, IA, tiros, dano, explosões, fogo, destruição, itens, extração.
- `server/index.ts` — Express + Socket.IO, serve o cliente e roda o loop.
- `public/` — cliente: renderização, efeitos, HUD, controles (PC, gamepad, touch), predição do próprio movimento e interpolação dos outros.

## História
Uma história liga um level a um elenco, com conversas, missões, chaves e enigmas. O projeto `topdown` traz seis, a começar por "A clínica". Para escrever uma: [docs/HISTORIA.md](docs/HISTORIA.md).

## Carros
E na porta da frente entra e sai. W acelera, S freia e dá ré, A e D viram, Espaço é o freio de mão. No controle e no celular, aponte para onde quer ir. Dentro do carro o dano é menor, a lanterna apaga e, à noite, os faróis acendem. Faróis, lanternas e vidros quebram com tiro e batida, e freada forte ou derrapagem deixa rastro no chão. O ajuste da direção fica em `DRIVE` (`shared/vehicle.js`).

Além dos carros há fusca, kombi, picape, furgão, caminhão-baú e caminhão de carroceria, cada um com peso, velocidade e curva próprios. O que é solto (caixote, tambor, caçamba, cone, lixeira) sai voando com a batida; poste, placa e cerca tombam, e árvore só cai com caminhão.

## Carregar, empurrar, saltar e atravessar
- **Carregar**: E pega objeto leve (caixote pequeno, tambor, banco); E de novo põe no chão ou em cima de outro, clique arremessa. Tambor arremessado explode. Com as mãos ocupadas não dá para atirar, correr nem saltar. Tambor e caixote são pesados: até terminar de levantar (cerca de meio segundo), o jogador fica travado no lugar.
- **Empurrar**: ande contra um objeto solto (caixotes, móveis, caçamba, cavalete). Quanto mais pesado, mais devagar. Agachado não empurra, para a cobertura ficar no lugar.
- **Saltar**: Espaço. Parado, pula no lugar; correndo, cobre um vão de uns 4 m. Gasta fôlego. Se uma beirada passar ao alcance das mãos no meio do salto, o personagem se agarra e sobe.
- **Escalar**: Espaço sobe no que está à frente. Coisa baixa (até 1,15 m) ele sobe com a perna; até 1,7 m apoia as mãos e põe o joelho; mais alto, pula, se pendura e se puxa. Acima de 1,95 m (contêiner, sacada, até 3,1 m) gasta fôlego e pede pernas boas e mãos livres.
- **Cair**: até 2,8 m não machuca. Daí em diante tira vida e deixa mancando; de 6,5 m ou mais, mata. Água funda amortece qualquer queda.
- **Tirolesa e corda**: Espaço agarra o cabo e Espaço solta. Inclinado, desce sozinho (para trás freia); reto, anda-se com uma mão depois da outra.
- **Escada vertical**: Espaço agarra, de baixo ou do alto. Andar contra ela sobe, para longe desce; Shift sobe mais depressa (gasta fôlego) e escorrega na descida. Espaço de novo pula para trás. As mãos ficam ocupadas.
- **Viga**: em cima de algo estreito e alto o personagem anda devagar, de braços abertos. Só cai de lado quem insiste em andar para o lado.
- **Nadar**: em água funda. Shift nada depressa e gasta fôlego; Espaço na borda sai da água. No raso, anda-se devagar. Na água não dá para atirar. Quem não sabe nadar (habilidade desligada na classe) boia, se afoga ou afunda, conforme o escolhido na IDE; a barra embaixo do personagem mostra o ar que resta.

O level `travessia` é uma pista com tudo isso; as escadas verticais estão em `escadas`.

O ajuste fica em `CARRY` e `PUSH` (`shared/carry.js`) em `JUMP`, `SWIM` e `DROWN` (`shared/movement.js`), em `CLIMB`, `ZIP`, `LADDER` e `BEAM` (`shared/traverse.js`), em `WATER` (`shared/physics.js`) e em `FALL` (`shared/wounds.js`).

## Inventário
Só se usa o que está **equipado**: arma de fogo atira, arma branca bate, kit médico cura, granada, pedra, garrafa e lata se arremessam. Soco (F) e chute (V) valem sempre.

| | Teclado e mouse | Controle | Toque |
|---|---|---|---|
| Menu radial | segurar Q ou o botão direito, apontar e soltar | segurar Y e apontar com o analógico direito | segurar "Equipar" e arrastar |
| Voltar ao item anterior | toque rápido em Q | toque rápido em Y | toque em "Equipar" |
| Direto | 1 a 0, roda do mouse, G granada, H arremessáveis, X kit | LB granada, direcional para a direita e para cima | |
| Mãos vazias (guardar tudo) | Z, ou o último lugar do menu; de novo, volta | menu radial | menu radial |
| Mochila (ver, equipar, largar) | I | Select | botão "Mochila" |
| Usar | clique (arremessáveis: segurar para mirar, soltar para jogar) | RT | atirar |

Cabem 4 armas de fogo, 1 arma branca, 3 kits e 6 granadas. Com as 4 armas ocupadas, pegar outra troca pela que está na mão. A pistola não se larga.

**Curativo**: com o kit na mão, o clique começa. Leva 2,8 s, devolve 50 de vida e cura a perna. Dá para andar devagar; correr, saltar, deitar ou trocar de item interrompe, sem gastar o kit.

**Vida que volta sozinha**: ligada por padrão. `AUTO_HEAL=0` no servidor desliga para todas as fases, e `"autoHeal": true` ou `false` no JSON da fase (ou no editor, seção Partida) vale mais que a variável. Ritmo e espera em `HEAL`, limites em `BAG` e `GUNS_MAX` (`shared/bag.js`).

## Furtividade
C ou Ctrl agacha; segurar (ou apertar B) deita. Rastejar é lento e silencioso, o corpo passa por baixo de tiros e atrás de muretas baixas, e o inimigo calmo só percebe de perto. Parado chama ainda menos atenção. Depois de descoberto, quem sai de vista e deita é mais difícil de reencontrar. Atirar entrega a posição; correr, saltar ou escalar levanta do chão. O aviso embaixo do personagem mostra oculto, notado (%) ou visto. Armas de um projétil espalham menos deitado.

Ajuste: `PRONE` e `CROUCH` (`shared/movement.js`), `senses.prone` e `backProne` (`shared/npcs.js`), `STILL` e `REFIND` (`server/ai/Senses.js`).

- **Luz e mato**: no escuro o inimigo enxerga bem menos, e o mato alto esconde quem entra nele, ainda mais agachado. O aviso embaixo do personagem mostra "No escuro", "No mato" ou "Lanterna acesa".
- **Lanterna**: T liga e desliga; segurar T acende só enquanto segura. Acesa, entrega você de longe, e o facho no rosto do inimigo chama a atenção dele.
- **Distração**: H põe na mão pedra, garrafa ou lata; segurar o clique mira e soltar arremessa. O anel mostra até onde o barulho chega, e quem ouve vai olhar.

Ajuste: `HIDE`, `LAMP` e `THROWS` (`shared/stealth.js`).

## Corpo a corpo
- **Golpes**: F emenda três (jab, cruzado e gancho), e o terceiro é o forte. V é o chute: atordoa, empurra e arromba porta na hora. Os outros golpes também derrubam a porta, aos poucos.
- **Faca, taco e cano de ferro**: ficam no chão ou em armários, gavetas e lixeiras. Equipada, o clique ou F bate com ela, e pegar outra deixa a antiga no lugar. A faca é rápida e silenciosa; taco e cano acertam em arco e derrubam no golpe forte.
- **Abate**: F ou E perto de um inimigo desprevenido. Os dois ficam presos no gesto, que muda com a arma; se você cair no meio, ele se solta.
- **Pegar do chão**: E perto do item. O personagem se abaixa e leva junto o que estiver colado. Passar por cima não pega.
- **Portas**: E abre empurrando com uma mão, sempre para longe de você, e fecha puxando.

Ajuste: `MELEE`, `KICK`, `GRAB` e `PICK` (`shared/melee.js`). Os gestos ficam em `public/js/characters/action.js`.

## Modelos
Cada objeto é um FBX com um JSON em `assets-src/`; hoje são placeholders gerados, prontos para trocar. Editor em `/editor.html` (os do motor) ou pela seção Assets de um projeto (com `npm run dev`). Guia em [docs/ASSETS.md](docs/ASSETS.md).

Mapas são montados no editor de níveis, aberto pela seção Levels do projeto: cena em 3D com os objetos do jogo, ímã e grade para encaixar, interior de edificações e teste na hora. A tecla `?` mostra os atalhos. A lógica fica em `public/js/level-editor/` (documento e store sem DOM, cena em `scene/`) e a interface em `editor-ui/` (React, compilada pelo Vite).

## Deploy (Railway)
O `Dockerfile` gera a imagem; o servidor usa a variável `PORT`. Healthcheck: `/health`.

## Créditos
Os modelos (`assets-src/`) e os personagens (`public/js/characters/avatar.js`) são próprios.
Sons: todos CC0, ver `public/assets/audio/CREDITS.md`.

## Testes de ambiente
Durante o jogo: `[` e `]` mudam a hora do dia, `L` troca o clima (limpo, neblina, chuva, tempestade), `K` alterna a fase entre os levels de ação do projeto. Com `DEV=1` no servidor, `act {k:'tp',x,z,y}` teleporta (só para testes).

## Aprender com o código

[docs/TUTORIAL.md](docs/TUTORIAL.md) ensina a fazer este jogo do zero, passo a passo, para quem programa mas nunca fez jogo: do game loop ao multiplayer, sempre mostrando o problema antes da solução. O mapa dos módulos está em [ARCHITECTURE.md](ARCHITECTURE.md).

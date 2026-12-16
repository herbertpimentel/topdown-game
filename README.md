# topdown-game

Shooter top-down co-op online (three.js + Node + Socket.IO) com servidor autoritário.

## Rodar local
```
npm install
npm run dev     # http://localhost:3000, lendo os FBX de assets-src
npm run build   # gera os GLB em dist/models
npm start       # jogo com os GLB
```

As fontes do servidor, cliente, código compartilhado, ferramentas e testes ficam em `.ts` ou `.mts`. `npm run compile` gera os módulos JavaScript em `.build/`; os imports mantêm a extensão do arquivo gerado. Durante o desenvolvimento, `npm run dev` recompila e reinicia o servidor ao detectar alterações.

Esta é uma migração inicial: o compilador usa `noCheck` para emitir o código legado. Ainda é necessário adicionar tipos e corrigir os diagnósticos antes de ativar a verificação de tipos para todo o projeto.

## Estrutura
- `shared/core.ts` — constantes, armas, geração do mundo (determinística por seed), movimento/colisão. Usado pelo servidor e pelo cliente.
- `server/Game.ts` — simulação autoritária (30 Hz): jogadores, IA, tiros, dano, explosões, fogo, destruição, itens, extração.
- `server/index.ts` — Express + Socket.IO, serve o cliente e roda o loop.
- `public/` — cliente: renderização, efeitos, HUD, controles (PC, gamepad, touch), predição do próprio movimento e interpolação dos outros.

## História
A tela inicial oferece **História** (piloto "A clínica": conversas, missões, chaves e enigmas) e **Ação** (a cidade gerada, que é a fase de teste). Para escrever um capítulo: [docs/HISTORIA.md](docs/HISTORIA.md).

## Carros
E na porta da frente entra e sai. W acelera, S freia e dá ré, A e D viram, Espaço é o freio de mão. No controle e no celular, aponte para onde quer ir. Dentro do carro o dano é menor, a lanterna apaga e, à noite, os faróis acendem. Faróis, lanternas e vidros quebram com tiro e batida, e freada forte ou derrapagem deixa rastro no chão. O ajuste da direção fica em `DRIVE` (`shared/vehicle.js`).

Além dos carros há fusca, kombi, picape, furgão, caminhão-baú e caminhão de carroceria, cada um com peso, velocidade e curva próprios. O que é solto (caixote, tambor, caçamba, cone, lixeira) sai voando com a batida; poste, placa e cerca tombam, e árvore só cai com caminhão.

## Carregar, empurrar e escalar
- **Carregar**: E pega objeto leve (caixote pequeno, tambor, banco); E de novo põe no chão ou em cima de outro, clique arremessa. Tambor arremessado explode. Com as mãos ocupadas não dá para atirar, correr nem rolar. Tambor e caixote são pesados: até terminar de levantar (cerca de meio segundo), o jogador fica travado no lugar.
- **Empurrar**: ande contra um objeto solto (caixotes, móveis, caçamba, cavalete). Quanto mais pesado, mais devagar. Agachado não empurra, para a cobertura ficar no lugar.
- **Escalar**: Espaço sobe no que está à frente. Acima de 1,95 m (contêiner, sacada, até 3,1 m) é uma escalada: demora, gasta fôlego e pede pernas boas e mãos livres.

O ajuste fica em `CARRY` e `PUSH` (`shared/carry.js`) e em `CLIMB` (`shared/movement.js`).

## Furtividade
C ou Ctrl agacha; segurar (ou apertar B) deita. Rastejar é lento e silencioso, o corpo passa por baixo de tiros e atrás de muretas baixas, e o inimigo calmo só percebe de perto. Parado chama ainda menos atenção. Depois de descoberto, quem sai de vista e deita é mais difícil de reencontrar. Atirar entrega a posição; correr, rolar ou escalar levanta do chão. O aviso embaixo do personagem mostra oculto, notado (%) ou visto. Armas de um projétil espalham menos deitado.

Ajuste: `PRONE` e `CROUCH` (`shared/movement.js`), `senses.prone` e `backProne` (`shared/npcs.js`), `STILL` e `REFIND` (`server/ai/Senses.js`).

- **Luz e mato**: no escuro o inimigo enxerga bem menos, e o mato alto esconde quem entra nele, ainda mais agachado. O aviso embaixo do personagem mostra "No escuro", "No mato" ou "Lanterna acesa".
- **Lanterna**: T liga e desliga; segurar T acende só enquanto segura. Acesa, entrega você de longe, e o facho no rosto do inimigo chama a atenção dele.
- **Distração**: H segura e solta para arremessar pedra, garrafa ou lata. O anel mostra até onde o barulho chega, e quem ouve vai olhar.

Ajuste: `HIDE`, `LAMP` e `THROWS` (`shared/stealth.js`).

## Corpo a corpo
- **Golpes**: F emenda três (jab, cruzado e gancho), e o terceiro é o forte. V é o chute: atordoa, empurra e arromba porta.
- **Faca, taco e cano de ferro**: ficam no chão ou em armários, gavetas e lixeiras. F usa a que você tem, e pegar outra deixa a antiga no lugar. A faca é rápida e silenciosa; taco e cano acertam em arco e derrubam no golpe forte.
- **Abate**: F ou E perto de um inimigo desprevenido. Os dois ficam presos no gesto, que muda com a arma; se você cair no meio, ele se solta.
- **Pegar do chão**: E perto do item. O personagem se abaixa e leva junto o que estiver colado. Passar por cima não pega.
- **Portas**: E abre empurrando com uma mão, sempre para longe de você, e fecha puxando.

Ajuste: `MELEE`, `KICK`, `GRAB` e `PICK` (`shared/melee.js`). Os gestos ficam em `public/js/characters/action.js`.

## Modelos
Cada objeto é um FBX com um JSON em `assets-src/`; hoje são placeholders gerados, prontos para trocar. Editor em `/editor.html` (com `npm run dev`). Guia em [docs/ASSETS.md](docs/ASSETS.md).

## Deploy (Railway)
O `Dockerfile` gera a imagem; o servidor usa a variável `PORT`. Healthcheck: `/health`.

## Créditos
Os modelos (`assets-src/`) e os personagens (`public/js/characters/avatar.js`) são próprios.
Sons: todos CC0, ver `public/assets/audio/CREDITS.md`.

## Testes de ambiente
Durante o jogo: `[` e `]` mudam a hora do dia, `L` troca o clima (limpo, neblina, chuva, tempestade), `K` alterna a fase (cidade à noite / galpão de testes; só no modo ação). A fase inicial vem de `LEVEL` (padrão `cidade`). Com `DEV=1` no servidor, `act {k:'tp',x,z,y}` teleporta (só para testes).

## Aprender com o código

[docs/TUTORIAL.md](docs/TUTORIAL.md) ensina a fazer este jogo do zero, passo a passo, para quem programa mas nunca fez jogo: do game loop ao multiplayer, sempre mostrando o problema antes da solução. O mapa dos módulos está em [ARCHITECTURE.md](ARCHITECTURE.md).

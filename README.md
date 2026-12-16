# topdown-game

Shooter top-down co-op online (three.js + Node + Socket.IO) com servidor autoritário.

## Rodar local
```
npm install
npm run dev     # http://localhost:3000, lendo os FBX de assets-src
npm run build   # gera os GLB em dist/models
npm start       # jogo com os GLB
```

## Estrutura
- `shared/core.js` — constantes, armas, geração do mundo (determinística por seed), movimento/colisão. Usado pelo servidor e pelo cliente.
- `server/game.js` — simulação autoritária (30 Hz): jogadores, IA, tiros, dano, explosões, fogo, destruição, itens, extração.
- `server/index.js` — Express + Socket.IO, serve o cliente e roda o loop.
- `public/` — cliente: renderização, efeitos, HUD, controles (PC, gamepad, touch), predição do próprio movimento e interpolação dos outros.

## Modelos
Cada objeto é um FBX com um JSON em `assets-src/`; hoje são placeholders gerados, prontos para trocar. Editor em `/editor.html` (com `npm run dev`). Guia em [docs/ASSETS.md](docs/ASSETS.md).

## Deploy (Railway)
O `Dockerfile` gera a imagem; o servidor usa a variável `PORT`. Healthcheck: `/health`.

## Créditos
Os modelos de `assets-src/` são próprios. Os kits abaixo não são mais usados pelo jogo, mas continuam no repositório.
Modelos da Kenney (www.kenney.nl), licença CC0, em `public/assets/kenney`: Car Kit, Weapon Pack, Retro Urban Kit, Mini Shop, Survival Kit, Building Kit, Modular Buildings, Furniture Kit, Factory Kit, City Kit Commercial, City Kit Industrial, City Kit Roads, City Kit Suburban, Nature Kit e os carros estacionados (cada pasta tem o `License.txt`). Prédios, carros e mobiliário urbano da cidade: KayKit City Builder Bits, de Kay Lousberg (www.kaylousberg.com), licença CC0, em `public/assets/kaykit/city` (com `License.txt`). Os personagens são próprios (`public/js/characters/avatar.js`).
Sons: todos CC0, ver `public/assets/audio/CREDITS.md`.

## Testes de ambiente
Durante o jogo: `[` e `]` mudam a hora do dia, `L` troca o clima (limpo, neblina, chuva, tempestade), `K` alterna a fase (cidade à noite / galpão de testes). A fase inicial vem de `LEVEL` (padrão `cidade`). Com `DEV=1` no servidor, `act {k:'tp',x,z,y}` teleporta (só para testes).
- Kenney Retro Urban Kit, Mini Shop e Survival Kit (CC0, kenney.nl): paredes, portas, caçambas, barreiras, bancos, gôndolas, freezers, caixa registradora, caixotes e barris. Licenças em public/assets/kenney/{urban,shop,survival}/License.txt.
- Kenney Weapon Pack (CC0): armas low-poly (pistola, uzi, metralhadora, escopeta, sniper, lança-foguetes) e granada. Licença em public/assets/kenney/weapons/License.txt.

## Aprender com o código

[docs/TUTORIAL.md](docs/TUTORIAL.md) ensina a fazer este jogo do zero, passo a passo, para quem programa mas nunca fez jogo: do game loop ao multiplayer, sempre mostrando o problema antes da solução. O mapa dos módulos está em [ARCHITECTURE.md](ARCHITECTURE.md).

# topdown-game

Shooter top-down co-op online (three.js + Node + Socket.IO) com servidor autoritário.

## Rodar local
```
npm install
npm start   # http://localhost:3000
```

## Estrutura
- `shared/core.js` — constantes, armas, geração do mundo (determinística por seed), movimento/colisão. Usado pelo servidor e pelo cliente.
- `server/game.js` — simulação autoritária (30 Hz): jogadores, IA, tiros, dano, explosões, fogo, destruição, itens, extração.
- `server/index.js` — Express + Socket.IO, serve o cliente e roda o loop.
- `public/` — cliente: renderização, efeitos, HUD, controles (PC, gamepad, touch), predição do próprio movimento e interpolação dos outros.

## Deploy (Railway)
O `Dockerfile` gera a imagem; o servidor usa a variável `PORT`. Healthcheck: `/health`.

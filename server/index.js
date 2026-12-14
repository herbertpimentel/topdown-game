// Servidor HTTP + Socket.IO. Serve o cliente estático e roda a simulação em ticks fixos.
import express from 'express';
import { createServer } from 'node:http';
import { Server } from 'socket.io';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { Game } from './Game.js';
import { TICK } from '../shared/config.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const threePath = join(root, 'node_modules', 'three', 'build', 'three.module.js');

const app = express();
app.get('/health', (_, res) => res.json({ ok: true, players: game.players.size }));
app.get('/vendor/three.module.js', (_, res) => res.type('application/javascript').sendFile(threePath));
app.use('/vendor/jsm', express.static(join(root, 'node_modules', 'three', 'examples', 'jsm')));
// código (html/js) sempre revalidado: depois de um deploy o navegador não pode misturar módulos novos e velhos
const fresh = { setHeaders: (res, path) => { if (/\.(html|js|mjs)$/.test(path)) res.setHeader('Cache-Control', 'no-cache'); } };
app.use('/shared', express.static(join(root, 'shared'), fresh));
app.use(express.static(join(root, 'public'), fresh));

const http = createServer(app);
const io = new Server(http, { cors: { origin: '*' }, pingInterval: 5000, pingTimeout: 10000 });
const game = new Game(io);

io.on('connection', sock => {
  let p = null;
  sock.on('join', name => { if (!p) p = game.join(sock, name); });
  sock.on('in', a => { if (p) game.input(p, a); });
  sock.on('act', a => { if (p) game.action(p, a); });
  sock.on('ping2', (t, cb) => { if (typeof cb === 'function') cb(t); });
  sock.on('disconnect', () => { if (p) game.leave(p); p = null; });
});

// Laço de jogo com passo FIXO (fixed timestep). O setInterval do Node não é pontual (atrasa, adianta), então em vez
// de simular "o tempo que passou" de uma vez, acumulamos o tempo real em acc e gastamos em fatias iguais de 1/30 s.
// Passo fixo deixa a física previsível (mesmo resultado sempre, igual ao cliente) e estável (passo grande demais
// atravessa paredes). O teto de 0,25 s evita a "espiral da morte": se o servidor travar, não tenta recuperar
// segundos inteiros de uma vez, o que o atrasaria ainda mais.
const step = 1 / TICK;
let last = performance.now(), acc = 0;
setInterval(() => {
  const now = performance.now(); acc += Math.min(.25, (now - last) / 1000); last = now;
  while (acc >= step) { acc -= step; try { game.tick(step); } catch (e) { console.error(e); } }
}, 1000 / TICK / 2);

const PORT = process.env.PORT || 3000;
http.listen(PORT, () => console.log(`servidor no ar na porta ${PORT}`));

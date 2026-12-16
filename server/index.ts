// Servidor HTTP + Socket.IO. Serve o cliente estático e roda a simulação em ticks fixos.
import express from 'express';
import { createServer } from 'node:http';
import { Server } from 'socket.io';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { Game } from './Game.js';
import { mountModels } from './models.js';
import { TICK } from '../shared/config.js';
import { listLevelFiles, readLevel, writeLevel } from './levelLoader.js';
import { refreshLevels } from './World.js';

const compiledRoot = join(dirname(fileURLToPath(import.meta.url)), '..');
const root = join(compiledRoot, '..');
const threePath = join(root, 'node_modules', 'three', 'build', 'three.module.js');

const app = express();
app.use('/api/levels', express.json({ limit: '10mb' }));
app.get('/api/levels', (_, res) => {
  try { res.json({ files: listLevelFiles(), procedural: [{ id: 'cidade', name: 'Cidade procedural' }, { id: 'galpao', name: 'Galp?o procedural' }] }); }
  catch (e) { res.status(500).json({ error: e.message }); }
});
app.get('/api/levels/:id', (req, res) => {
  try { res.json(readLevel(req.params.id)); }
  catch (e) { res.status(e.code === 'ENOENT' ? 404 : 400).json({ error: e.message }); }
});
app.put('/api/levels/:id', (req, res) => {
  try { writeLevel(req.params.id, req.body, req.query.overwrite === 'true'); refreshLevels(); game.changedLevels.add(req.params.id); res.json({ ok: true }); }
  catch (e) { res.status(e.code === 'EEXIST' ? 409 : 400).json({ error: e.code === 'EEXIST' ? 'J? existe um level com esse identificador.' : e.message }); }
});

app.get('/health', (_, res) => res.json({ ok: true, players: game.players.size }));
app.get('/vendor/three.module.js', (_, res) => res.type('application/javascript').sendFile(threePath));
app.use('/vendor/jsm', express.static(join(root, 'node_modules', 'three', 'examples', 'jsm')));
// código (html/js) sempre revalidado: depois de um deploy o navegador não pode misturar módulos novos e velhos
const fresh = { setHeaders: (res, path) => { if (/\.(html|js|mjs)$/.test(path)) res.setHeader('Cache-Control', 'no-cache'); } };
app.use('/shared', express.static(join(compiledRoot, 'shared'), fresh));
app.use('/js', express.static(join(compiledRoot, 'public', 'js'), fresh));
const models = mountModels(app);
app.use(express.static(join(root, 'public'), fresh));

const http = createServer(app);
const io = new Server(http, { cors: { origin: '*' }, pingInterval: 5000, pingTimeout: 10000 });
const game = new Game(io);

io.on('connection', sock => {
  let p = null;
  sock.on('join', (name, level) => { if (!p) p = game.join(sock, name, level); });
  sock.on('in', a => { if (p) game.input(p, a); });
  sock.on('act', a => { if (p) game.action(p, a); });
  sock.on('ping2', (t, cb) => { if (typeof cb === 'function') cb(t); });
  sock.on('disconnect', () => { if (p) game.leave(p); p = null; });
});

const step = 1 / TICK;
let last = performance.now(), acc = 0;
setInterval(() => {
  const now = performance.now(); acc += Math.min(.25, (now - last) / 1000); last = now;
  while (acc >= step) { acc -= step; try { game.tick(step); } catch (e) { console.error(e); } }
}, 1000 / TICK / 2);

const PORT = process.env.PORT || 3000;
http.listen(PORT, () => console.log(`servidor no ar na porta ${PORT} (modelos: ${models})`));

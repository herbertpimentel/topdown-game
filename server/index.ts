// Servidor HTTP + Socket.IO. Serve o cliente estático e roda a simulação em ticks fixos.
import express from 'express';
import { createServer } from 'node:http';
import { Server } from 'socket.io';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { Game } from './Game.js';
import { mountModels } from './models.js';
import { TICK } from '../shared/config.js';
import { makeLevel, projectObjects, validateLevel } from './projects.js';
import { projectsApi } from './projectsApi.js';

const compiledRoot = join(dirname(fileURLToPath(import.meta.url)), '..');
const root = join(compiledRoot, '..');
const threePath = join(root, 'node_modules', 'three', 'build', 'three.module.js');

const app = express();
// uma partida por projeto, criada quando alguém entra e descartada quando esvazia
const games = new Map(), previews = new Set();
app.use('/api/projects', projectsApi({ changed: p => { const g = games.get(p); if (g) g.stale = true; }, busy: p => !!games.get(p)?.players.size, closed: p => games.delete(p) }));
// o jogo e o editor de níveis são sempre de um projeto: sem dizer qual, volta para a lista
app.get(['/jogo.html', '/level-editor.html'], (req, res, next) => req.query.project ? next() : res.redirect('/'));

app.get('/health', (_, res) => res.json({ ok: true, players: [...games.values()].reduce((n, g) => n + g.players.size, 0) }));
app.get('/vendor/three.module.js', (_, res) => res.type('application/javascript').sendFile(threePath));
app.use('/vendor/jsm', express.static(join(root, 'node_modules', 'three', 'examples', 'jsm')));
// código (html/js) sempre revalidado: depois de um deploy o navegador não pode misturar módulos novos e velhos
const fresh = { setHeaders: (res, path) => { if (/\.(html|js|mjs)$/.test(path)) res.setHeader('Cache-Control', 'no-cache'); } };
app.use('/shared', express.static(join(compiledRoot, 'shared'), fresh));
app.use('/js', express.static(join(compiledRoot, 'public', 'js'), fresh));
const models = mountModels(app);
app.use(express.static(join(root, 'public'), fresh));

const http = createServer(app);
const io = new Server(http, { cors: { origin: '*' }, pingInterval: 5000, pingTimeout: 10000, maxHttpBufferSize: 11 * 1024 * 1024 });

// entra na partida do projeto, criando-a se for o primeiro
function matchOf(project, level) {
  let g = games.get(project); if (g) return g;
  const room = 'project:' + project; g = new Game({ emit: (...a) => io.to(room).emit(...a) }, null, project, level); games.set(project, g); return g;
}
io.on('connection', sock => {
  let p = null, game = null;
  // um arquivo com defeito no projeto não pode derrubar o servidor nem as outras partidas
  const on = (name, f) => sock.on(name, (...a) => { try { f(...a); } catch (e) { console.error(name, e); } });
  on('join', (name, level, preview, project, hero) => {
    if (p) return; const id = String(project);
    try {
      if (preview) {
        if (JSON.stringify(preview).length > 10 * 1024 * 1024) throw new Error('Mapa grande demais.');
        const objects = projectObjects(id); validateLevel(preview, objects); game = new Game(io.to(sock.id), seed => makeLevel(preview, seed, objects), id); previews.add(game);
      } else { game = matchOf(id, level); sock.join('project:' + id); }
      p = game.join(sock, name, level, hero);
    } catch (e) {
      console.error('join', e.message); previews.delete(game); if (game && !game.players.size && games.get(id) === game) games.delete(id);
      if (!preview) sock.leave('project:' + id); game = null; sock.emit('joinError', e.message);
    }
  });
  on('in', a => { if (p) game.input(p, a); });
  on('act', a => { if (p) game.action(p, a); });
  on('ping2', (t, cb) => { if (typeof cb === 'function') cb(t); });
  on('disconnect', () => { const q = p; p = null; previews.delete(game); if (q) game.leave(q); });
});
// vazia e sem espera (a história segura o lugar de quem caiu por alguns minutos): pode ir
const sweep = () => { for (const [id, g] of games) if (!g.players.size && !(g.emptyT > 0)) games.delete(id); };

const step = 1 / TICK;
let last = performance.now(), acc = 0;
setInterval(() => {
  const now = performance.now(); acc += Math.min(.25, (now - last) / 1000); last = now;
  while (acc >= step) { acc -= step; for (const g of [...games.values(), ...previews]) { try { g.tick(step); } catch (e) { console.error(e); } } }
  sweep();
}, 1000 / TICK / 2);

const PORT = process.env.PORT || 3000;
http.listen(PORT, () => console.log(`servidor no ar na porta ${PORT} (modelos: ${models})`));

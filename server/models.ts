// Modelos servidos em /models. Desenvolvimento: FBX e JSON direto de assets-src/, com gravação pelo editor (/editor.html).
// Com ?project=<id> entram também os modelos do projeto (projects/<id>/assets), que trocam os do motor de mesmo nome, e gravar
// vale só para o projeto. Os do projeto são servidos em FBX em qualquer modo.
// Produção (NODE_ENV=production ou --dist): os GLB de dist/models, gerados por "npm run build"; nada pode ser gravado.
import express from 'express';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { SRC, OUT, devManifest } from '../tools/models.mjs';
import { assetsDir, toTrash } from './projects.js';

const NAME = /^[a-z0-9_]+(\/[a-z0-9_]+){1,3}$/, LOCAL = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/;
// só a própria máquina grava: confere o endereço, o Host e a origem (um site aberto em outra aba não consegue)
export function onlyLocal(req, res, next) {
  const ip = req.socket.remoteAddress || '', host = req.headers.host || '', from = req.headers.origin;
  if (/^(::1|127\.|::ffff:127\.)/.test(ip) && LOCAL.test(host) && (!from || from === `http://${host}`) && req.headers['x-editor'] === '1') return next();
  res.status(403).json({ error: 'o editor só grava a partir desta máquina' });
}
export function mountModels(app) {
  const wantDist = process.env.NODE_ENV === 'production' || process.argv.includes('--dist'), dist = wantDist && existsSync(join(OUT, 'manifest.json'));
  if (wantDist && !dist) console.warn('dist/models não existe: servindo os FBX. Rode "npm run build" antes de publicar.');
  const base = () => dist ? JSON.parse(readFileSync(join(OUT, 'manifest.json'), 'utf8')) : { ...devManifest(), dev: !wantDist };
  const safe = f => (req, res, next) => { try { f(req, res, next); } catch (e) { if (!e.status) console.error(e); res.status(e.status || 500).json({ error: e.message }); } };
  app.get('/models/manifest.json', safe((req, res) => {
    const M = base(), p = String(req.query.project || ''); res.set('Cache-Control', 'no-cache');
    if (p) { for (const [n, a] of Object.entries<any>(devManifest(assetsDir(p), `/project-models/${p}`).assets)) M.assets[n] = { ...a, own: true, override: !!M.assets[n] }; M.count = Object.keys(M.assets).length; }
    res.json(M);
  }));
  app.use('/project-models/:p', safe((req, res, next) => express.static(assetsDir(req.params.p), { setHeaders: r => r.setHeader('Cache-Control', 'no-cache') })(req, res, next)));
  if (dist) { app.use('/models', express.static(OUT, { setHeaders: (res, p) => res.setHeader('Cache-Control', p.endsWith('.json') ? 'no-cache' : 'public, max-age=31536000, immutable') })); return 'dist'; }
  app.use('/models', express.static(SRC, { setHeaders: res => res.setHeader('Cache-Control', 'no-cache') }));
  if (wantDist) return 'fbx';
  const rootOf = req => req.query.project ? assetsDir(String(req.query.project)) : SRC;
  const target = (req, res) => { const n = String(req.query.name || ''); if (!NAME.test(n)) { res.status(400).json({ error: 'nome inválido: use categoria/nome, com letras minúsculas, números e _' }); return null; } return join(rootOf(req), n, n.split('/').pop()); };
  // primeira mudança do projeto num modelo do motor: leva uma cópia para o projeto, e o original fica como está
  const adopt = (req, f, fbx) => {
    const n = String(req.query.name), from = join(SRC, n); if (!req.query.project || existsSync(f + '.fbx') || !existsSync(from)) return;
    for (const e of readdirSync(from, { withFileTypes: true })) if (e.isFile() && !/\.(bak|tmp)$/.test(e.name) && (fbx || !/\.fbx$/i.test(e.name))) cpSync(join(from, e.name), join(rootOf(req), n, e.name));
  };
  const save = (f, data) => { mkdirSync(join(f, '..'), { recursive: true }); writeFileSync(f + '.tmp', data); renameSync(f + '.tmp', f); };
  app.put('/dev/models/json', onlyLocal, express.json({ limit: '1mb' }), safe((req, res) => {
    if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) return res.status(400).json({ error: 'JSON inválido' }); const f = target(req, res); if (!f) return; adopt(req, f, true);
    if (req.query.project && !existsSync(f + '.fbx')) return res.status(400).json({ error: 'importe o FBX antes de salvar' });
    save(f + '.json', JSON.stringify(req.body, null, 2).replace(/\[\s+((?:-?[\d.e-]+|"[^"]*")(?:,\s+(?:-?[\d.e-]+|"[^"]*"))*)\s+\]/g, (_, a) => '[' + a.replace(/\s+/g, ' ') + ']') + '\n'); res.json({ ok: true });
  }));
  app.put('/dev/models/fbx', onlyLocal, express.raw({ type: '*/*', limit: '200mb' }), safe((req, res) => {
    if (!Buffer.isBuffer(req.body) || !(req.body.subarray(0, 18).toString('latin1') === 'Kaydara FBX Binary' || /^\s*;?\s*FBX/.test(req.body.subarray(0, 64).toString('latin1')))) return res.status(400).json({ error: 'o arquivo não é um FBX' });
    const f = target(req, res); if (!f) return; adopt(req, f, false); if (existsSync(f + '.fbx')) renameSync(f + '.fbx', f + '.fbx.bak'); save(f + '.fbx', req.body); if (!existsSync(f + '.json')) save(f + '.json', '{}\n'); res.json({ ok: true });
  }));
  // tira o modelo do projeto: some do jogo ou, se trocava um do motor, o original volta a valer
  app.delete('/dev/models', onlyLocal, safe((req, res) => {
    const n = String(req.query.name || ''), dir = NAME.test(n) && req.query.project ? join(rootOf(req), n) : ''; if (!dir || !existsSync(dir)) return res.status(404).json({ error: 'modelo não encontrado no projeto' });
    if (readdirSync(dir, { withFileTypes: true }).some(e => e.isDirectory())) return res.status(400).json({ error: 'há outros modelos dentro desta pasta' });
    toTrash(dir, `${req.query.project}_assets_${n}`); res.json({ ok: true });
  }));
  return 'fbx';
}

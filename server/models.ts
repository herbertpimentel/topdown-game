// Modelos servidos em /models. Desenvolvimento: FBX e JSON direto de assets-src/, com gravação pelo editor (/editor.html).
// Produção (NODE_ENV=production ou --dist): os GLB de dist/models, gerados por "npm run build"; nada pode ser gravado.
import express from 'express';
import { existsSync, mkdirSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { SRC, OUT, devManifest } from '../tools/models.mjs';

const NAME = /^[a-z0-9_]+(\/[a-z0-9_]+){1,3}$/, LOCAL = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/;
// só a própria máquina grava: confere o endereço, o Host e a origem (um site aberto em outra aba não consegue)
function onlyLocal(req, res, next) {
  const ip = req.socket.remoteAddress || '', host = req.headers.host || '', from = req.headers.origin;
  if (/^(::1|127\.|::ffff:127\.)/.test(ip) && LOCAL.test(host) && (!from || from === `http://${host}`) && req.headers['x-editor'] === '1') return next();
  res.status(403).json({ error: 'o editor só grava a partir desta máquina' });
}
export function mountModels(app) {
  const wantDist = process.env.NODE_ENV === 'production' || process.argv.includes('--dist'), dist = wantDist && existsSync(join(OUT, 'manifest.json'));
  if (wantDist && !dist) console.warn('dist/models não existe: servindo os FBX. Rode "npm run build" antes de publicar.');
  if (dist) { app.use('/models', express.static(OUT, { setHeaders: (res, p) => res.setHeader('Cache-Control', p.endsWith('.json') ? 'no-cache' : 'public, max-age=31536000, immutable') })); return 'dist'; }
  app.get('/models/manifest.json', (_, res) => res.set('Cache-Control', 'no-cache').json({ ...devManifest(), dev: !wantDist }));
  app.use('/models', express.static(SRC, { setHeaders: res => res.setHeader('Cache-Control', 'no-cache') }));
  if (wantDist) return 'fbx';
  const target = (req, res) => { const n = String(req.query.name || ''); if (!NAME.test(n)) { res.status(400).json({ error: 'nome inválido: use categoria/nome, com letras minúsculas, números e _' }); return null; } const dir = join(SRC, n); mkdirSync(dir, { recursive: true }); return join(dir, n.split('/').pop()); };
  const save = (f, data) => { writeFileSync(f + '.tmp', data); renameSync(f + '.tmp', f); };
  app.put('/dev/models/json', onlyLocal, express.json({ limit: '1mb' }), (req, res) => {
    if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) return res.status(400).json({ error: 'JSON inválido' }); const f = target(req, res); if (!f) return;
    save(f + '.json', JSON.stringify(req.body, null, 2).replace(/\[\s+((?:-?[\d.e-]+|"[^"]*")(?:,\s+(?:-?[\d.e-]+|"[^"]*"))*)\s+\]/g, (_, a) => '[' + a.replace(/\s+/g, ' ') + ']') + '\n'); res.json({ ok: true });
  });
  app.put('/dev/models/fbx', onlyLocal, express.raw({ type: '*/*', limit: '200mb' }), (req, res) => {
    if (!Buffer.isBuffer(req.body) || !(req.body.subarray(0, 18).toString('latin1') === 'Kaydara FBX Binary' || /^\s*;?\s*FBX/.test(req.body.subarray(0, 64).toString('latin1')))) return res.status(400).json({ error: 'o arquivo não é um FBX' });
    const f = target(req, res); if (!f) return; if (existsSync(f + '.fbx')) renameSync(f + '.fbx', f + '.fbx.bak'); save(f + '.fbx', req.body); if (!existsSync(f + '.json')) save(f + '.json', '{}\n'); res.json({ ok: true });
  });
  return 'fbx';
}

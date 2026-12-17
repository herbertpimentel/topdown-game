// API dos projetos, usada pela IDE, pelos editores e pela tela de entrada do jogo. As regras dos arquivos ficam em projects.ts.
// match: o que a partida em andamento precisa saber { changed(projeto), busy(projeto), closed(projeto) }
import express from 'express';
import { onlyLocal } from './models.js';
import { createProject, deleteDoc, deleteProject, listProjects, loadContent, overview, patchProject, readDoc, storyProblems, writeDoc } from './projects.js';

export function projectsApi(match) {
  const api = express.Router(), json = express.json({ limit: '10mb' });
  const run = f => (req, res) => { try { res.json(f(req) ?? { ok: true }); } catch (e) { if (!e.status) console.error(e); res.status(e.status || 500).json({ error: e.message }); } };
  api.get('/', run(listProjects));
  api.post('/', onlyLocal, json, run(req => createProject(req.body)));
  api.get('/:p', run(req => overview(req.params.p)));
  api.patch('/:p', onlyLocal, json, run(req => { const P = patchProject(req.params.p, req.body); match.changed(req.params.p); return P; }));
  api.delete('/:p', onlyLocal, run(req => {
    const p = req.params.p; if (match.busy(p)) throw Object.assign(new Error('Há gente jogando este projeto agora.'), { status: 409 });
    deleteProject(p); match.closed(p);
  }));
  api.get('/:p/:kind/:id', run(req => readDoc(req.params.p, req.params.kind, req.params.id)));
  // levels aceitam gravação de outra máquina, como sempre foi; o resto, só desta
  const guard = (req, res, next) => req.params.kind === 'levels' ? next() : onlyLocal(req, res, next);
  api.put('/:p/:kind/:id', guard, json, run(req => {
    const { p, kind, id } = req.params; writeDoc(p, kind, id, req.body, req.query.overwrite === 'true'); match.changed(p);
    return { ok: true, ...(kind === 'stories' ? { problems: storyProblems(loadContent(p).chapters[id]) } : {}) };
  }));
  api.delete('/:p/:kind/:id', onlyLocal, run(req => { deleteDoc(req.params.p, req.params.kind, req.params.id); match.changed(req.params.p); }));
  api.use((err, req, res, next) => res.status(err.status || 400).json({ error: err.type === 'entity.too.large' ? 'Arquivo grande demais.' : 'JSON inválido.' }));
  return api;
}

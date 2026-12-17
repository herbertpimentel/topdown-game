// Projetos: criar, editar e excluir pela API, com os arquivos numa pasta temporária, e partidas de projetos diferentes lado a lado.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

const dir = mkdtempSync(join(tmpdir(), 'projetos-')), port = 21000 + Math.floor(Math.random() * 20000), base = `http://127.0.0.1:${port}`;
const child = spawn(process.execPath, ['.build/server/index.js'], { env: { ...process.env, PORT: String(port), PROJECTS_DIR: dir, NODE_ENV: '' }, stdio: 'ignore' });
const call = async (method, path, body = undefined, headers = { 'X-Editor': '1' }) => { const r = await fetch(base + path, { method, headers: { 'Content-Type': 'application/json', ...headers }, body: body && JSON.stringify(body) }); return [r.status, await r.json()] as [number, any]; };
// entra na partida e devolve o primeiro init ou joinError; o socket fica aberto
const sockets = [];
const join2 = (project, level = undefined) => new Promise<any>((ok, no) => {
  const s = new WebSocket(`ws://127.0.0.1:${port}/socket.io/?EIO=4&transport=websocket`), t = setTimeout(() => no(Error('tempo esgotado ao entrar')), 8000); sockets.push(s); s.onerror = no;
  s.onmessage = e => { const m = String(e.data); if (m[0] === '0') s.send('40'); else if (m.startsWith('40')) s.send('42' + JSON.stringify(['join', 'Teste', level, null, project])); else if (m === '2') s.send('3'); else if (m.startsWith('42')) { const [k, d] = JSON.parse(m.slice(2)); if (k === 'init' || k === 'joinError') { clearTimeout(t); ok([k, d]); } } };
});
const level = id => ({ id, name: 'Mapa ' + id, start: { x: 0, z: 0 }, exit: { x: 3, z: 3 }, place: [['crate', 1, 1], ['npc', 4, 4, { id: 'ana' }], ['asset:objetos/fonte', -4, -4, { w: 2, h: 1, d: 2 }]] });
try {
  let up = false; for (let i = 0; i < 100 && !up; i++) { try { up = (await fetch(base + '/health')).ok; } catch { await delay(100); } } assert.ok(up, 'servidor iniciou');
  assert.deepEqual(await call('GET', '/api/projects'), [200, []]);
  assert.equal((await fetch(base + '/jogo.html', { redirect: 'manual' })).status, 302, 'sem projeto, volta para a lista');

  // criar: o identificador sai do nome e não se repete
  const [, A] = await call('POST', '/api/projects', { name: 'Fuga da Ilha!', description: 'teste' }), [, B] = await call('POST', '/api/projects', { name: 'Fuga da Ilha!' }); assert.equal(A.id, 'fuga_da_ilha'); assert.equal(B.id, 'fuga_da_ilha_2');
  assert.equal((await call('POST', '/api/projects', { name: '  ' }))[0], 400); assert.equal((await call('POST', '/api/projects', { name: 'X' }, {}))[0], 403, 'só a própria IDE grava');
  assert.equal((await call('GET', '/api/projects/..%2F..'))[0], 400); assert.equal((await call('GET', `/api/projects/${A.id}/levels/..%2Fproject`))[0], 400); assert.equal((await call('GET', '/api/projects/nada'))[0], 404);
  const P = '/api/projects/' + A.id, Q = '/api/projects/' + B.id;
  assert.deepEqual(await join2(A.id), ['joinError', 'Este projeto ainda não tem nenhum level.']);

  // levels
  assert.equal((await call('PUT', P + '/levels/praia', level('praia')))[0], 200); assert.deepEqual((await call('GET', P + '/levels/praia'))[1], level('praia'));
  assert.equal((await call('PUT', P + '/levels/praia', level('praia')))[0], 409); assert.equal((await call('PUT', P + '/levels/praia?overwrite=true', { ...level('praia'), place: [['nao_existe', 1, 1]] }))[0], 400);
  assert.deepEqual((await call('GET', P + '/levels/praia'))[1], level('praia')); assert.equal((await call('PUT', P + '/levels/cidade', level('cidade')))[0], 400, 'nome de fase do motor');
  assert.equal((await call('GET', Q))[1].levels.length, 0, 'o level é só do primeiro projeto');

  // personagens e história
  const ana = { name: 'Ana', playable: true, look: { skin: '#c98d65', top: 'tee' } }; assert.equal((await call('PUT', P + '/characters/ana', ana))[0], 200); assert.equal((await call('PUT', P + '/characters/vazio', { name: 'x' }))[0], 400);
  const story = { name: 'Chegada', level: 'praia', npcs: { ana: { character: 'ana' } }, quests: { q: { n: 'Q', stages: [{ id: 'a', t: 'Fale', at: 'npc:ana', until: 'fim' }] } }, talks: { ana: { start: [{ go: 'oi' }], nodes: { oi: { t: 'Oi', do: [['flag', 'fim']] } } } }, start: [['quest', 'q']] };
  assert.deepEqual((await call('PUT', P + '/stories/chegada', story))[1].problems, []);
  assert.ok((await call('PUT', P + '/stories/chegada?overwrite=true', { ...story, start: [['quest', 'nada']] }))[1].problems.some(t => t.includes('nada'))); assert.equal((await call('PUT', P + '/stories/chegada?overwrite=true', { ...story, quests: [] }))[0], 400);
  assert.equal((await call('PUT', P + '/stories/praia', { name: 'x' }))[0], 400, 'mesmo nome de um level que não é o dela'); await call('PUT', P + '/stories/chegada?overwrite=true', story);
  await call('PATCH', P, { start: 'chegada', name: 'Fuga' }); const [, O] = await call('GET', P); assert.equal(O.project.name, 'Fuga'); assert.deepEqual(O.play.map(x => x.id), ['chegada', 'praia']); assert.deepEqual(O.levels[0].stories, ['chegada']);

  // uma partida por projeto, com o conteúdo e os jogadores de cada um
  await call('PUT', Q + '/levels/praia', { ...level('praia'), place: [] });
  const [k1, I1] = await join2(A.id), [, I2] = await join2(B.id, 'praia');
  assert.equal(k1, 'init'); assert.equal(I1.mode, 'historia'); assert.equal(I1.story.npcs[0][1], 'Ana'); assert.deepEqual(I1.heroes, [ana.look]); assert.equal(I1.roster.length, 1); assert.ok(I1.obs.some(o => o[6] === 'asset' && o[17] === 'objetos/fonte' && o[3] === 2));
  assert.equal(I2.mode, 'acao'); assert.equal(I2.obs.length, 0); assert.deepEqual(I2.heroes, []); assert.equal(I2.roster.length, 1);
  assert.equal((await call('DELETE', P))[0], 409, 'não apaga com gente jogando');

  // assets: mudar um modelo do motor cria a cópia do projeto; excluir devolve o original
  const src = JSON.parse(readFileSync('assets-src/objetos/barril/barril.json', 'utf8')), url = `/dev/models/json?project=${B.id}&name=objetos/barril`;
  assert.equal((await call('PUT', url, { ...src, scale: 2 }))[0], 200); const own = async id => (await call('GET', '/models/manifest.json?project=' + id))[1].assets['objetos/barril'];
  let a = await own(B.id); assert.ok(a.own && a.override && a.json.scale === 2); assert.equal((await fetch(base + a.url)).status, 200); assert.ok(!(await own(A.id)).own); assert.deepEqual(JSON.parse(readFileSync('assets-src/objetos/barril/barril.json', 'utf8')), src);
  assert.equal((await call('DELETE', `/dev/models?project=${B.id}&name=objetos/barril`))[0], 200); assert.ok(!(await own(B.id)).own); assert.equal((await call('DELETE', '/dev/models?name=objetos/barril'))[0], 404, 'o do motor não se apaga');

  // excluir manda para a lixeira
  assert.equal((await call('DELETE', P + '/characters/ana'))[0], 200); assert.ok((await call('GET', P))[1].stories[0].problems.some(t => t.includes('personagem desconhecido ana')));
  for (const s of sockets) s.close(); await delay(300); assert.equal((await call('DELETE', Q))[0], 200); assert.ok(!existsSync(join(dir, B.id))); assert.equal(readdirSync(join(dir, '.lixeira')).length, 3);
  console.log('Projetos: API, isolamento, assets e partidas OK');
} finally { for (const s of sockets) s.close(); child.kill(); await delay(200); rmSync(dir, { recursive: true, force: true, maxRetries: 5 }); }

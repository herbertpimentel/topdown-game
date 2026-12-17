// Editor dos modelos (só em desenvolvimento): vê cada FBX, ajusta o JSON (tamanho, pontos, peças que abrem, cores), troca o
// FBX e monta o boneco. Quem grava é o servidor local (server/models.js): com ?project=<id>, no projeto (mudar um modelo do motor
// cria uma cópia do projeto); sem projeto, na biblioteca do motor (assets-src/), que vale para todos.
import * as THREE from 'three';
import { makeStage } from './stage.js';
import { characterTab } from './character.js';
import { getManifest, loadAssets, register, readModel, names, asset, spawn, pickTint, partList, nodeOf } from '../assets/library.js';
import { FX_NAMES } from '../assets/fxPresets.js';
import { PROJECT, projectApi, withProject } from '../core/project.js';

const $ = id => document.getElementById(id), copy = o => JSON.parse(JSON.stringify(o)), r3 = v => Math.round(v * 1000) / 1000;
const el = (t, p = {}, ...k) => { const e = Object.assign(document.createElement(t), p); e.append(...k.filter(x => x != null)); return e; };
let msgT; const say = (t, err) => { $('msg').textContent = t; $('msg').className = err ? 'err' : ''; clearTimeout(msgT); if (!err) msgT = setTimeout(() => $('msg').textContent = '', 4000); };
const st = makeStage($('view')), saved = new Map(), draft = new Map(), dirty = new Set(); let cur = null, sel = null, opened = {}, obj = null, tab = 'obj', dev = true;
const isDirty = n => dirty.has(n), origin = new Map();   // modelos do projeto: 'own' (novo) ou 'override' (troca um do motor)
const HOME = PROJECT ? `projects/${PROJECT}/assets/` : 'assets-src/', mine = n => { if (PROJECT && !origin.has(n)) origin.set(n, 'override'); };
let onlyMine = false; const MARK = { own: 'do projeto', override: 'trocado' };

/* ---------- lista ---------- */
const LABEL = { estrutura: 'Estrutura', predios: 'Prédios', objetos: 'Objetos', moveis: 'Móveis', rua: 'Rua', veiculos: 'Veículos', armas: 'Armas', itens: 'Itens', personagem: 'Personagem' };
function drawList() {
  const q = $('q').value.trim().toLowerCase(), G = new Map(); for (const n of names()) { if (q && !n.includes(q) || onlyMine && !origin.has(n)) continue; const p = n.split('/'), g = p[0]; if (!G.has(g)) G.set(g, []); G.get(g).push([n, p.slice(1).join(' / ')]); }
  $('list').replaceChildren(...[...G].flatMap(([g, L]) => [el('h3', { textContent: LABEL[g] || g }), ...L.map(([n, t]) => el('button', { className: n === cur ? 'on' : '', onclick: () => open(n) }, t, el('span', { className: 'mk', textContent: isDirty(n) ? 'não salvo' : MARK[origin.get(n)] || '' })))]));
  if (!G.size) $('list').append(el('p', { className: 'hint', style: 'margin:10px', textContent: onlyMine && !q ? 'Este projeto ainda usa só os modelos do motor. Edite um deles ou crie um objeto novo.' : 'Nenhum modelo com esse nome.' }));
}
/* ---------- mudança no JSON ---------- */
const J = () => draft.get(cur);
function changed(full = true) {
  const a = asset(cur); register(cur, a.raw, J()); JSON.stringify(J()) === saved.get(cur) ? dirty.delete(cur) : dirty.add(cur);
  build(); status(); drawList(); if (full) panel(); else syncText();
}
function status() { const n = dirty.size; $('save').disabled = !n || !dev; $('save').textContent = n > 1 ? `Salvar (${n})` : 'Salvar'; $('undo').disabled = !isDirty(cur); $('state').textContent = !dev ? 'Só leitura: abra com npm run dev' : n ? 'Há mudanças não salvas' : ''; }
async function send(kind, name, body, type) { const r = await fetch(withProject(`/dev/models/${kind}?name=${encodeURIComponent(name)}`), { method: 'PUT', headers: { 'Content-Type': type, 'X-Editor': '1' }, body }); if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || 'erro ' + r.status); }
async function save() { try { for (const n of [...dirty]) { const t = JSON.stringify(draft.get(n)); await send('json', n, t, 'application/json'); saved.set(n, t); dirty.delete(n); mine(n); } say('Salvo em ' + HOME); if (tab === 'obj') panel(); } catch (e) { say('Não salvou: ' + e.message, true); } status(); drawList(); }

/* ---------- cena ---------- */
function build() {
  st.root.clear(); st.marks.clear(); st.giz.detach(); obj = spawn(cur, { tint: pickTint(cur, () => .01) }); if (!obj) return; st.root.add(obj);
  const s = J().size; st.guide.visible = !!s && cur.split('/')[0] !== 'personagem'; if (s) { st.guide.scale.set(...s); st.guide.position.set(0, s[1] / 2, 0); }
  for (const [id, v] of Object.entries(opened)) pose(id, v);
  const b = new THREE.Box3().setFromObject(obj).getSize(new THREE.Vector3()).length() || 1, rad = Math.min(.12, b * .03);
  for (const [k, p] of Object.entries(asset(cur).sockets)) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(rad, 12, 8), new THREE.MeshBasicMaterial({ color: p.light || p.glow ? '#ffc84a' : p.fx ? '#7ad0ff' : '#ff6ad0', depthTest: false, transparent: true, opacity: .9 })); m.renderOrder = 9; m.position.set(...p.pos); m.userData.key = k; st.marks.add(m);
    if (p.light) { const l = new THREE.PointLight(p.light.color || '#ffc27a', 12 * (p.light.intensity ?? 1), p.light.range || 10, 1.3); l.position.copy(m.position); st.marks.add(l); }
    if (sel && sel.k === k) { m.scale.setScalar(1.35); st.giz.attach(m); }
  }
  if (sel && sel.part) { const n = nodeOf(obj, sel.part); if (n) { const a = new THREE.AxesHelper(b * .35); a.material.depthTest = false; a.renderOrder = 9; n.add(a); } }
  emitters();
}
const emitters = () => st.setEmitters(Object.values(asset(cur).sockets).filter(p => p.fx).map(p => ({ fx: p.fx, pos: p.pos, rate: p.rate, size: p.size })));
function pose(id, v) { for (const p of partList(J(), id)) { const n = nodeOf(obj, p.node); if (!n) continue; if (p.move === 'slide') { n.userData.at ??= n.position[p.axis]; n.position[p.axis] = n.userData.at + p.value * v; } else n.rotation[p.axis] = p.value * v * Math.PI / 180; } }
st.giz.addEventListener('objectChange', () => { const o = st.giz.object, k = o && o.userData.key; if (!k) return; const S = J().sockets ||= {}; (S[k] ||= {}).pos = o.position.toArray().map(r3); asset(cur).sockets[k] = { ...asset(cur).sockets[k], pos: S[k].pos }; emitters(); for (const i of document.querySelectorAll(`[data-s="${CSS.escape(k)}"]`)) i.value = S[k].pos[+i.dataset.i]; });
st.giz.addEventListener('mouseUp', () => { if (st.giz.object) changed(false); });
const ray = new THREE.Raycaster(); let down = null; st.dom.addEventListener('pointerdown', e => down = [e.clientX, e.clientY]);
st.dom.addEventListener('pointerup', e => { if (tab !== 'obj' || !down || st.giz.dragging || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 4) return; const b = st.dom.getBoundingClientRect(); ray.setFromCamera(new THREE.Vector2((e.clientX - b.left) / b.width * 2 - 1, 1 - (e.clientY - b.top) / b.height * 2), st.cam); const h = ray.intersectObjects(st.marks.children.filter(m => m.isMesh))[0]; if (h) { sel = { k: h.object.userData.key }; build(); panel(); } });

/* ---------- painel ---------- */
const num = (v, on, step = .01, data = {}) => { const i = el('input', { type: 'number', step, value: r3(v ?? 0) }); Object.assign(i.dataset, data); i.onchange = () => { const n = parseFloat(i.value); if (Number.isFinite(n)) on(n); }; return i; };
const v3 = (a, on, step, s) => el('div', { className: 'v3' }, ...[0, 1, 2].map(i => num(a[i], v => { const c = [...a]; c[i] = v; on(c); }, step, s === undefined ? {} : { s, i })));
const row = (t, e) => el('label', { className: 'r' }, el('span', { textContent: t }), e);
const pick = (L, v, on) => { const s = el('select', { onchange: () => on(s.value) }, ...L.map(x => el('option', { value: x[0], textContent: x[1], selected: x[0] === v }))); return s; };
const check = (v, on) => { const i = el('input', { type: 'checkbox', checked: !!v }); i.onchange = () => on(i.checked); return i; };
const color = (v, on) => { const i = el('input', { type: 'color', value: v || '#ffffff' }); i.onchange = () => on(i.value); return i; };
const set = (o, k, v, def) => { if (v === def || v === undefined || (Array.isArray(v) && JSON.stringify(v) === JSON.stringify(def))) delete o[k]; else o[k] = v; changed(); };
function panel() {
  const j = J(), a = asset(cur), nodes = a.raw.nodes.map(n => n.name), P = $('right'), S = [];
  const tris = a.raw.nodes.reduce((s, n) => s + n.prims.reduce((q, p) => q + p.geo.attributes.position.count / 3, 0), 0), box = new THREE.Box3().setFromObject(obj), dim = box.isEmpty() ? [0, 0, 0] : box.getSize(new THREE.Vector3()).toArray();
  S.push(el('section', {}, el('h2', { textContent: cur }), el('p', { className: 'hint', textContent: `${Math.round(tris)} triângulos · ${dim.map(v => v.toFixed(2)).join(' x ')} m` }), originBox()));
  const k = j.scale ?? 1; S.push(el('section', {}, el('h2', { textContent: 'Ajuste do modelo' }), row('Escala', num(Array.isArray(k) ? k[0] : k, v => v > 0 && set(j, 'scale', v, 1), .01)), row('Posição', v3(j.offset || [0, 0, 0], v => set(j, 'offset', v, [0, 0, 0]))), row('Giro (graus)', v3(j.rotation || [0, 0, 0], v => set(j, 'rotation', v, [0, 0, 0]), 15)),
    j.size ? row('Caixa (m)', v3(j.size, v => v.every(x => x > 0) && set(j, 'size', v))) : null, j.size ? el('p', { className: 'hint', textContent: 'A caixa verde é o tamanho para o qual o modelo foi feito (largura, altura, profundidade). A colisão real fica em shared/prefabs.js.' }) : null));
  /* pontos */
  const addS = el('button', { textContent: 'Adicionar', onclick: () => { let n = prompt('Nome do ponto (ex.: luz, fumaca, cano)'); if (!n) return; n = n.trim().toLowerCase().replace(/[^a-z0-9_]/g, '_'); (j.sockets ||= {})[n] ||= { pos: [0, r3(dim[1]), 0] }; sel = { k: n }; changed(); } }), secS = el('section', {}, el('h2', {}, 'Pontos', addS)); S.push(secS);
  const E = Object.entries(a.sockets); if (!E.length) secS.append(el('p', { className: 'hint', textContent: 'Nenhum ponto. Use pontos para luz, partícula, cano da arma etc.' }));
  for (const [n, p] of E) {
    const on = sel && sel.k === n, own = () => ((j.sockets ||= {})[n] ||= { pos: [...p.pos] }), it = el('div', { className: 'it' + (on ? ' on' : '') }, el('div', { className: 'hd' }, el('b', { textContent: n, onclick: () => { sel = on ? null : { k: n }; build(); panel(); } }), j.sockets?.[n] ? el('button', { textContent: 'Remover', onclick: () => { delete j.sockets[n]; sel = null; changed(); } }) : el('span', { className: 'hint', textContent: 'vem do FBX' }))); secS.append(it); if (!on) continue;
    it.append(row('Posição', v3(p.pos, v => { own().pos = v; changed(); }, .01, n)), row('Partícula', pick([['', 'nenhuma'], ...FX_NAMES.map(f => [f, f])], p.fx || '', v => { v ? own().fx = v : delete own().fx; changed(); })));
    if (p.fx) it.append(row('Quantidade', num(p.rate ?? 1, v => set(own(), 'rate', v, 1), .1)), row('Tamanho', num(p.size ?? 1, v => set(own(), 'size', v, 1), .1)));
    it.append(row('Luz', check(p.light, v => { v ? own().light = { color: '#ffc27a', range: 14 } : delete own().light; changed(); }))); if (p.light) it.append(row('Cor da luz', color(p.light.color, v => { own().light.color = v; changed(); })), row('Alcance', num(p.light.range ?? 14, v => { own().light.range = v; changed(); }, .5)), row('Força', num(p.light.intensity ?? 1, v => set(own().light, 'intensity', v, 1), .1)));
    it.append(row('Brilho', check(p.glow, v => { v ? own().glow = { color: '#ffc070', size: 1 } : delete own().glow; changed(); }))); if (p.glow) it.append(row('Cor do brilho', color(p.glow.color, v => { own().glow.color = v; changed(); })), row('Tamanho', num(p.glow.size ?? 1, v => { own().glow.size = v; changed(); }, .1)), row('Piscar', check(p.glow.blink, v => set(own().glow, 'blink', v || undefined))));
    it.append(row('Poça no chão', check(p.pool, v => set(own(), 'pool', v || undefined))));
  }
  /* peças que se mexem */
  const addP = el('button', { textContent: 'Adicionar', onclick: () => { const n = prompt('Id da parte (o mesmo de shared/interactables.js)'); if (!n) return; (j.parts ||= {})[n.trim()] = { move: 'rotate', axis: 'y', value: 90, ...(nodes.includes(n.trim()) ? {} : { node: nodes[0] }) }; changed(); } }), secP = el('section', {}, el('h2', {}, 'Peças que se mexem', addP)); S.push(secP);
  if (!j.parts || !Object.keys(j.parts).length) secP.append(el('p', { className: 'hint', textContent: 'Nenhuma peça se mexe neste modelo.' }));
  for (const id of Object.keys(j.parts || {})) {
    const L = [].concat(j.parts[id]), it = el('div', { className: 'it' }, el('div', { className: 'hd' }, el('b', { textContent: id, onclick: () => { sel = { part: partList(j, id)[0].node }; build(); panel(); } }), el('button', { textContent: 'Remover', onclick: () => { delete j.parts[id]; delete opened[id]; changed(); } }))), sl = el('input', { type: 'range', min: 0, max: 1, step: .01, value: opened[id] || 0 }); sl.oninput = () => { opened[id] = +sl.value; pose(id, opened[id]); }; it.append(row('Testar', sl));
    for (const p of L) { const n = p.node || id; it.append(row('Objeto', pick([...(nodes.includes(n) ? [] : [[n, n + ' (não existe)']]), ...nodes.map(x => [x, x])], n, v => { v === id ? delete p.node : p.node = v; changed(); })), row('Movimento', pick([['rotate', 'girar'], ['slide', 'deslizar']], p.move || 'rotate', v => { p.move = v; changed(); })), row('Eixo', pick([['x', 'x'], ['y', 'y'], ['z', 'z']], p.axis || 'y', v => { p.axis = v; changed(); })), row(p.move === 'slide' ? 'Metros' : 'Graus', num(p.value ?? 0, v => { p.value = v; changed(); }, p.move === 'slide' ? .01 : 5))); }
    secP.append(it);
  }
  S.push(el('section', {}, el('h2', { textContent: 'Objetos dentro do FBX' }), el('p', { className: 'hint', textContent: nodes.join(', ') || 'nenhum' })));
  const ta = el('textarea', { id: 'json', spellcheck: false, value: JSON.stringify(j, null, 2) }); ta.setAttribute('aria-label', 'JSON'); ta.onchange = () => { try { const v = JSON.parse(ta.value); if (!v || typeof v !== 'object' || Array.isArray(v)) throw new Error('precisa ser um objeto { }'); draft.set(cur, v); changed(); } catch (e) { say('JSON inválido: ' + e.message, true); } };
  S.push(el('section', {}, el('h2', { textContent: 'JSON' }), ta)); const y = P.scrollTop; P.replaceChildren(...S); P.scrollTop = y;
}
const syncText = () => { const t = $('json'); if (t) t.value = JSON.stringify(J(), null, 2); };

/* ---------- abrir, importar ---------- */
const adopt = n => { if (draft.has(n)) return; const t = JSON.stringify(asset(n).json); saved.set(n, t); draft.set(n, JSON.parse(t)); };
function open(n) { if (tab !== 'obj') setTab('obj'); cur = n; sel = null; opened = {}; adopt(n); build(); panel(); st.frame(obj); status(); drawList(); history.replaceState(null, '', '#' + n); }
async function importFbx(file, name = cur) {
  if (!file) return; if (!/\.fbx$/i.test(file.name)) return say('Escolha um arquivo .fbx', true);
  try {
    const buf = await file.arrayBuffer(), raw = await readModel(buf, 'fbx'); if (!raw.nodes.some(n => n.prims.length)) throw new Error('o FBX não tem nenhuma malha');
    const had = asset(name); if (!had && PROJECT) origin.set(name, 'own'); const miss = had ? Object.keys(had.json.parts || {}).flatMap(id => partList(had.json, id).map(p => p.node)).filter(n => !raw.nodes.some(q => q.name === n)) : [];
    await send('fbx', name, buf, 'application/octet-stream'); mine(name); adoptRaw(name, raw); open(name); if (!had) await firstSize();
    miss.length ? say(`Trocado, mas faltam no FBX os objetos: ${miss.join(', ')}. Essas peças não vão se mexer.`, true) : say('Modelo trocado. O anterior ficou como .fbx.bak');
  } catch (e) { say('Não importou: ' + e.message, true); }
}
// objeto novo: a caixa (size) começa com as medidas do modelo, para ele entrar no mapa no tamanho certo
async function firstSize() { if (cur.startsWith('personagem/')) return; const d = new THREE.Box3().setFromObject(obj).getSize(new THREE.Vector3()).toArray().map(v => Math.max(.01, r3(v))); J().size = d; changed(); await save(); }
function originBox() {
  if (!PROJECT) return null; const o = origin.get(cur); if (!o) return el('p', { className: 'hint', textContent: 'Modelo do motor. Ao salvar uma mudança, este projeto ganha uma cópia própria; os outros jogos não mudam.' });
  const own = o === 'own', b = el('button', { textContent: own ? 'Excluir do projeto' : 'Voltar ao modelo do motor', onclick: async () => { if (!confirm(own ? `Excluir ${cur} deste projeto? Os levels que usam o objeto mostram uma caixa roxa no lugar.` : `Descartar a versão deste projeto de ${cur} e voltar ao modelo do motor?`)) return; try { const r = await fetch(withProject('/dev/models?name=' + encodeURIComponent(cur)), { method: 'DELETE', headers: { 'X-Editor': '1' } }); if (!r.ok) throw new Error((await r.json()).error); dirty.delete(cur); if (own) history.replaceState(null, '', '#'); location.reload(); } catch (e) { say('Não deu certo: ' + e.message, true); } } }); b.disabled = !dev;
  return el('div', { className: 'own' }, el('p', { className: 'hint', textContent: own ? 'Modelo só deste projeto.' : 'Versão deste projeto, no lugar da do motor.' }), b);
}
function adoptRaw(name, raw) { const json = draft.get(name) || {}; register(name, raw, json); if (!draft.has(name)) { draft.set(name, json); saved.set(name, JSON.stringify(json)); } }
let forName = null; $('imp').onclick = () => { forName = cur; $('file').click(); }; $('file').onchange = () => { importFbx($('file').files[0], forName); $('file').value = ''; };
$('new').onclick = () => { const n = (prompt('Nome do objeto, com a categoria (ex.: rua/fonte)') || '').trim().toLowerCase(); if (!n) return; if (!/^[a-z0-9_]+(\/[a-z0-9_]+){1,3}$/.test(n)) return say('Use categoria/nome, com letras minúsculas, números e _', true); if (asset(n)) return open(n); forName = n; $('file').click(); };
$('save').onclick = save; $('undo').onclick = () => { draft.set(cur, JSON.parse(saved.get(cur))); sel = null; changed(); };
addEventListener('keydown', e => { if ((e.metaKey || e.ctrlKey) && e.key === 's') { e.preventDefault(); if (dirty.size && dev) save(); } }); addEventListener('beforeunload', e => { if (dirty.size) e.preventDefault(); });
let over = 0; const V = $('view'); V.ondragenter = e => { e.preventDefault(); over++; $('drop').style.display = 'grid'; }; V.ondragleave = () => { if (!--over) $('drop').style.display = 'none'; }; V.ondragover = e => e.preventDefault(); V.ondrop = e => { e.preventDefault(); over = 0; $('drop').style.display = 'none'; if (tab === 'obj') importFbx(e.dataTransfer.files[0]); };
$('q').oninput = drawList;

/* ---------- abas ---------- */
const chars = characterTab({ st, el, panel: $('right'), bar: $('bar'), open });
function setTab(t) { tab = t; $('tObj').classList.toggle('on', t === 'obj'); $('tChar').classList.toggle('on', t === 'char'); st.root.clear(); st.marks.clear(); st.giz.detach(); st.setEmitters([]); st.guide.visible = false; $('imp').disabled = t !== 'obj'; t === 'char' ? chars.show() : chars.hide(); }
$('tObj').onclick = () => { if (cur) { setTab('obj'); open(cur); } }; $('tChar').onclick = () => setTab('char');

try {
  const M = await getManifest(); dev = !!M.dev; for (const [n, a] of Object.entries(M.assets)) if (a.own) origin.set(n, a.override ? 'override' : 'own');
  if (PROJECT) { $('back').href = withProject('/') + '#assets'; $('where').textContent = (await (await fetch(projectApi())).json()).project?.name || PROJECT; $('scope').hidden = false; for (const b of $('scope').children) b.onclick = () => { onlyMine = b.dataset.v === 'mine'; for (const x of $('scope').children) x.classList.toggle('on', x === b); drawList(); }; } const bad = await loadAssets((n, t) => $('state').textContent = `Carregando ${n}/${t}`); if (bad.length) say('Não carregaram: ' + bad.join(', '), true);
  const h = decodeURIComponent(location.hash.slice(1)); drawList(); if (h === 'personagem') { adopt(cur = names()[0]); setTab('char'); status(); } else open(asset(h) ? h : 'veiculos/car_sedan');
} catch (e) { say('Não abriu: ' + e.message, true); }

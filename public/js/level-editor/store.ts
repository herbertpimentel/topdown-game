// Estado do editor e comandos. A interface (React) e a cena (three.js) leem daqui e só mudam o mapa por estes comandos:
// nenhuma das duas conhece a outra. O mapa é imutável, então o histórico guarda referências e não cópias.
import * as D from './document.js';
import { snapTo } from './snapping.js';
import { PROJECT, projectApi, withProject } from '../core/project.js';

const PREFS = 'level-editor-prefs-v2', DRAFT = 'level-editor-draft:' + PROJECT, LIMIT = 200, MERGE_MS = 900;
const VALID_ID = /^[a-zA-Z0-9_-]{1,80}$/;
const read = (box, key) => { try { return JSON.parse(globalThis[box]?.getItem(key)) || null; } catch { return null; } };
const write = (box, key, value) => { try { globalThis[box]?.setItem(key, JSON.stringify(value)); } catch { /* cota cheia ou modo privado: segue sem guardar */ } };
const DEFAULT_PREFS = {
  snap: { grid: true, magnet: true, surface: false, step: .5, angle: 15 },
  view: { camera: 'persp', lighting: 'studio', grid: true, roofs: false, labels: true, context: true, speed: 1 }
};

export function createStore() {
  const prefs = read('localStorage', PREFS) || {}, first = D.newDocument(), listeners = new Set();
  const s = {
    doc: first, saved: first, fileId: null, scope: null, selection: [], hover: null,
    tool: { type: 'select' }, gizmo: 'move', snap: { ...DEFAULT_PREFS.snap, ...prefs.snap }, view: { ...DEFAULT_PREFS.view, ...prefs.view },
    ready: false, loading: { done: 0, total: 0 }, dialog: null, toasts: [], clipboard: null, live: null, menu: null, canUndo: false, canRedo: false, busy: false
  };
  let state = s, undo = [], redo = [], mergeKey = null, mergeAt = 0, draftTimer = null, toastId = 0;
  const api = {
    viewport: null,   // preenchido pela cena: { focus, center, cursor }
    get: () => state,
    subscribe(f) { listeners.add(f); return () => listeners.delete(f); }
  };
  function set(patch) {
    const next = { ...state, ...patch }; next.canUndo = undo.length > 0; next.canRedo = redo.length > 0; const old = state; state = next;
    if (patch.snap || patch.view) write('localStorage', PREFS, { snap: next.snap, view: next.view });
    if (next.doc !== old.doc) { clearTimeout(draftTimer); draftTimer = setTimeout(saveDraft, 400); }
    for (const f of [...listeners]) f(next, old);
  }
  const alive = (doc, scope, ids) => { const E = D.entitiesOf(doc, scope); return ids.filter(id => E.has(id)); };
  const frame = () => ({ doc: state.doc, scope: state.scope, selection: state.selection });

  /* ---------- histórico ---------- */
  // merge: chave que junta mudanças seguidas do mesmo campo (arrastar um número, escolher cor) numa só entrada
  api.commit = (doc, { selection = state.selection, scope = state.scope, merge = null } = {}) => {
    if (doc === state.doc) return false; const now = Date.now();
    if (!(merge && merge === mergeKey && now - mergeAt < MERGE_MS && undo.length)) { undo.push(frame()); if (undo.length > LIMIT) undo.shift(); }
    mergeKey = merge; mergeAt = now; redo = []; set({ doc, scope, selection: alive(doc, scope, selection) }); return true;
  };
  const travel = (from, to) => { const f = from.pop(); if (!f) return; to.push(frame()); mergeKey = null; set({ doc: f.doc, scope: f.scope, selection: alive(f.doc, f.scope, f.selection), tool: { type: 'select' } }); };
  api.undo = () => travel(undo, redo);
  api.redo = () => travel(redo, undo);
  // troca de camada ativa e afins: não entra no histórico nem suja o arquivo
  const quiet = doc => set({ doc, ...(state.saved === state.doc ? { saved: doc } : {}) });
  api.dirty = () => state.doc !== state.saved;

  /* ---------- avisos e confirmação ---------- */
  api.toast = (text, kind = 'info') => {
    const id = ++toastId; set({ toasts: [...state.toasts.slice(-3), { id, text, kind }] });
    setTimeout(() => api.dismiss(id), kind === 'error' ? 8000 : 3500);
  };
  api.dismiss = id => set({ toasts: state.toasts.filter(t => t.id !== id) });
  api.ask = options => new Promise(resolve => set({ dialog: { type: 'confirm', ...options, done: ok => { set({ dialog: null }); resolve(ok); } } }));
  api.openDialog = type => set({ dialog: { type } });
  api.closeDialog = () => set({ dialog: null });

  /* ---------- seleção, ferramenta e escopo ---------- */
  api.select = (ids, mode = 'set') => {
    const cur = new Set(state.selection); if (mode === 'set') { if (ids.length === cur.size && ids.every(i => cur.has(i))) return; set({ selection: [...new Set(ids)] }); return; }
    for (const id of ids) if (mode === 'toggle' && cur.has(id)) cur.delete(id); else cur.add(id); set({ selection: [...cur] });
  };
  api.selectable = () => [...D.entitiesOf(state.doc, state.scope).values()].filter(e => D.editable(state.doc, e));
  api.selectAll = () => api.select(api.selectable().map(e => e.id));
  api.hover = id => { if (id !== state.hover) set({ hover: id }); };
  api.setLive = live => { if (live || state.live) set({ live }); };
  api.setMenu = menu => { if (menu || state.menu) set({ menu }); };
  api.setTool = tool => {
    if (typeof tool === 'string') tool = { type: tool };
    if (['wall', 'door', 'window'].includes(tool.type) && !state.scope) { api.toast('Paredes, portas e janelas são do interior. Abra uma edificação primeiro.'); return; }
    if (tool.type === 'building' && state.scope) { api.toast('Volte ao mundo para desenhar outra edificação.'); return; }
    if (tool.type !== 'select') { const l = D.layerOf(state.doc, state.doc.activeLayer); if (!l.visible || l.locked) { api.toast(`A camada "${l.name}" está ${l.locked ? 'bloqueada' : 'oculta'}. Escolha outra para criar objetos.`, 'warn'); return; } }
    set({ tool, ...(tool.type !== 'select' ? { selection: [] } : {}) });
  };
  api.setGizmo = gizmo => set({ gizmo, tool: { type: 'select' } });
  api.setSnap = patch => set({ snap: { ...state.snap, ...patch } });
  api.setView = patch => set({ view: { ...state.view, ...patch } });
  api.setReady = () => set({ ready: true });
  api.setLoading = (done, total) => set({ loading: { done, total } });
  api.enter = id => {
    const b = D.buildingOf(state.doc, id); if (!b) return;
    if (!D.editable(state.doc, b)) { api.toast('A camada desta edificação está oculta ou bloqueada.', 'warn'); return; }
    const base = { selection: [], tool: { type: 'select' }, hover: null };
    if (b.interior) set({ scope: id, ...base }); else { api.commit(D.patchBuilding(state.doc, id, { interior: true }), { scope: id, selection: [] }); set(base); }
    api.viewport?.focus([], id);
  };
  api.exit = () => { if (!state.scope) return; const id = state.scope; set({ scope: null, selection: [id], tool: { type: 'select' }, hover: null }); api.viewport?.focus([id]); };
  // Esc volta um passo de cada vez: ferramenta, seleção, interior
  api.back = () => { if (state.tool.type !== 'select') set({ tool: { type: 'select' } }); else if (state.selection.length) api.select([]); else api.exit(); };

  /* ---------- edição ---------- */
  const sel = () => { const E = D.entitiesOf(state.doc, state.scope); return state.selection.filter(id => E.has(id) && D.editable(state.doc, E.get(id))); };
  api.entities = () => D.entitiesOf(state.doc, state.scope);
  api.selected = () => { const E = api.entities(); return state.selection.map(id => E.get(id)).filter(Boolean); };
  api.move = (d, ids = sel(), o) => api.commit(D.moveBy(state.doc, state.scope, ids, d), o);
  api.rotate = (deg, ids = sel(), pivot = null) => api.commit(D.rotateBy(state.doc, state.scope, ids, deg, pivot));
  // giro de 90° pelo teclado: com vários, em volta do centro deles
  api.spin = deg => { const L = api.selected(); if (!L.length) return; const n = L.length; api.rotate(deg, sel(), n > 1 ? { x: L.reduce((a, e) => a + e.x, 0) / n, z: L.reduce((a, e) => a + e.z, 0) / n } : null); };
  // axis: 'x' ou 'z' do próprio objeto, ou um eixo horizontal do mundo { x, z }
  api.tilt = (axis, deg, ids = sel()) => { for (const id of typeof axis === 'string' ? ids : []) { const e = api.entities().get(id); if (e?.tilt) api.commit(D.tiltBy(state.doc, state.scope, [id], D.turn(axis === 'x' ? 1 : 0, axis === 'z' ? 1 : 0, e.heading), deg)); } if (typeof axis !== 'string') api.commit(D.tiltBy(state.doc, state.scope, ids, axis, deg)); };
  api.setTilt = (id, i, deg) => { const e = api.entities().get(id); if (!e?.tilt) return; const t = [...e.tilt]; t[i] = deg; api.commit(D.setTilt(state.doc, state.scope, id, t), { merge: 'tilt' + i + id }); };
  api.setHeading = (id, deg) => api.commit(D.setHeading(state.doc, state.scope, id, deg), { merge: 'heading' + id });
  api.setPosition = (id, axis, v) => { const e = api.entities().get(id); if (e) api.commit(D.moveBy(state.doc, state.scope, [id], { [axis]: v - e[axis] }), { merge: 'pos' + axis + id }); };
  api.resize = (id, size, shift) => {
    const next = D.resize(state.doc, state.scope, id, size, shift); if (next === state.doc) { api.toast('Não cabe: há paredes, portas ou objetos que ficariam para fora.', 'warn'); return; }
    api.commit(next, { merge: 'size' + Object.keys(size) + id });
  };
  api.patchOptions = (patch, ids = sel()) => api.commit(D.patchOptions(state.doc, state.scope, ids, patch), { merge: 'opt' + Object.keys(patch) + ids });
  api.setOptions = (id, options) => api.commit(D.setOptions(state.doc, state.scope, id, options));
  api.patchBuilding = (id, patch) => api.commit(D.patchBuilding(state.doc, id, patch), { merge: 'bld' + Object.keys(patch) + id });
  api.patchLevel = patch => api.commit(D.patchLevel(state.doc, patch), { merge: 'lvl' + Object.keys(patch) });
  api.rename = (id, name) => api.commit(D.rename(state.doc, state.scope, id, name.trim()));
  api.remove = async (ids = sel()) => {
    const E = api.entities(), L = ids.map(id => E.get(id)).filter(Boolean); if (!L.length) return;
    if (L.some(e => e.id === 'start')) { ids = ids.filter(i => i !== 'start'); api.toast('Todo mapa precisa do jogador. Mova o marcador em vez de apagar.', 'warn'); if (!ids.length) return; }
    const full = L.filter(e => e.type === 'building' && (e.src.walls.length || e.src.objects.length));
    if (full.length && !await api.ask({ title: full.length > 1 ? `Excluir ${full.length} edificações?` : `Excluir "${full[0].name}"?`, text: 'O interior vai junto. Dá para desfazer com Ctrl+Z.', action: 'Excluir', danger: true })) return;
    api.commit(D.remove(state.doc, state.scope, ids), { selection: [] });
  };
  // devolve { original: cópia } para quem arrasta com Alt
  api.duplicate = (d, ids = sel()) => {
    const step = state.snap.step || 1, r = D.duplicate(state.doc, state.scope, ids, d || { x: step, z: step }); if (!r) return null;
    api.commit(r[0], { selection: r[1] }); return r[2];
  };
  api.copy = () => { const c = D.copy(state.doc, state.scope, sel()); if (c) { set({ clipboard: c }); api.toast(`${c.list.length} ${c.list.length > 1 ? 'objetos copiados' : 'objeto copiado'}`); } return !!c; };
  api.cut = () => { if (api.copy()) api.commit(D.remove(state.doc, state.scope, sel()), { selection: [] }); };
  api.paste = point => {
    if (!state.clipboard) return; const p = point || api.viewport?.cursor() || api.viewport?.center() || { x: 0, z: 0 }, n = state.snap.grid ? state.snap.step : 0;
    const r = D.paste(state.doc, state.scope, state.clipboard, { x: snapTo(p.x, n), z: snapTo(p.z, n) }); if (!r) { api.toast('Nada para colar aqui. Dentro da edificação, aponte para o piso.', 'warn'); return; }
    api.commit(r[0], { selection: r[1] }); set({ tool: { type: 'select' } });
  };
  const create = (r, error) => { if (!r) { if (error) api.toast(error, 'warn'); return null; } api.commit(r[0], { selection: [r[1]] }); return r[1]; };
  api.place = (kind, p, options) => create(D.addPrefab(state.doc, state.scope, kind, p, options), 'Posicione o objeto dentro da edificação.');
  api.addBuilding = r => { const id = create(D.addBuilding(state.doc, r)); set({ tool: { type: 'select' } }); return id; };
  api.addWall = (a, b) => create(D.addWall(state.doc, state.scope, a, b));
  api.addOpening = (kind, p) => create(D.addOpening(state.doc, state.scope, kind, p), 'Aponte para uma parede com espaço livre.');
  api.setMarker = (m, p) => api.commit(D.patchLevel(state.doc, { [m]: { x: Math.round(p.x * 100) / 100, z: Math.round(p.z * 100) / 100 } }), { selection: state.scope ? [] : [m] });
  api.setRepeat = (id, patch) => { const next = D.setRepeat(state.doc, state.scope, id, patch); if (next === state.doc) return; api.commit(next, { merge: patch && 'rep' + Object.keys(patch) + id }); };
  api.explodeRepeat = id => { const [doc, ids] = D.explodeRepeat(state.doc, state.scope, id); api.commit(doc, { selection: ids }); };

  /* ---------- camadas ---------- */
  api.activateLayer = id => quiet({ ...state.doc, activeLayer: id });
  api.addLayer = () => api.commit(D.addLayer(state.doc));
  api.patchLayer = (id, patch) => {
    const doc = D.patchLayer(state.doc, id, patch), E = D.entitiesOf(doc, state.scope);
    api.commit(doc, { selection: state.selection.filter(i => E.has(i) && D.editable(doc, E.get(i))) });
  };
  api.moveLayer = (id, d) => api.commit(D.moveLayer(state.doc, id, d));
  api.removeLayer = id => api.commit(D.removeLayer(state.doc, id));
  api.setLayer = (layer, ids = sel()) => api.commit(D.setLayer(state.doc, state.scope, ids, layer));

  /* ---------- arquivos ---------- */
  async function request(url, options) { const r = await fetch(url, options), data = await r.json().catch(() => ({})); if (!r.ok) throw Object.assign(new Error(data.error || `O servidor respondeu ${r.status}.`), { status: r.status }); return data; }
  function load(doc, fileId) { undo = []; redo = []; mergeKey = null; set({ doc, saved: doc, fileId, scope: null, selection: [], hover: null, live: null, tool: { type: 'select' } }); api.viewport?.focus([]); }
  const discard = async () => !api.dirty() || api.ask({ title: 'Descartar alterações?', text: `"${state.doc.level.name || state.doc.level.id}" tem alterações que não foram salvas.`, action: 'Descartar', danger: true });
  api.listFiles = async () => (await request(projectApi())).levels;
  api.newFile = async () => { if (await discard()) load(D.newDocument(), null); };
  api.openFile = async id => {
    try { const data = await request(projectApi('/levels/' + encodeURIComponent(id))), doc = D.fromFile(data); if (!await discard()) return false; load(doc, id); set({ dialog: null }); return true; }
    catch (e) { api.toast('Não foi possível abrir: ' + e.message, 'error'); return false; }
  };
  api.save = async () => { if (!state.fileId) { set({ dialog: { type: 'save' } }); return false; } return api.saveAs(state.fileId, state.doc.level.name, true); };
  api.saveAs = async (id, name, overwrite = false) => {
    if (!VALID_ID.test(id || '')) { api.toast('Use até 80 letras sem acento, números, hífen ou sublinhado no nome do arquivo.', 'error'); return false; }
    if (state.busy) return false; let doc = state.doc; if (doc.level.id !== id || (name && doc.level.name !== name)) doc = D.patchLevel(doc, { id, ...(name ? { name } : {}) });
    const send = force => request(projectApi(`/levels/${encodeURIComponent(id)}${force ? '?overwrite=true' : ''}`), { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(D.toFile(doc)) });
    const before = state.doc; set({ busy: true });
    try {
      try { await send(overwrite); }
      catch (e) { if (e.status !== 409) throw e; set({ busy: false }); if (!await api.ask({ title: `Substituir ${id}.json?`, text: 'Já existe um mapa com esse nome.', action: 'Substituir', danger: true })) return false; set({ busy: true }); await send(true); }
      // quem editou durante o envio continua com alterações pendentes
      if (state.doc === before) set({ doc, saved: doc }); else set({ saved: before }); set({ fileId: id, dialog: null }); api.toast(`Salvo em projects/${PROJECT}/levels/${id}.json`, 'ok'); return true;
    } catch (e) { api.toast('Não foi possível salvar: ' + e.message, 'error'); return false; }
    finally { set({ busy: false }); }
  };
  // abre o jogo em outra aba com o mapa como está, sem salvar. A aba nova herda uma cópia do sessionStorage
  api.play = start => {
    try {
      const data = D.toFile(state.doc); if (start) data.start = { ...data.start, x: start.x, z: start.z };
      sessionStorage.setItem('level-editor-preview', JSON.stringify(data)); const tab = window.open(withProject('/jogo.html?editorPreview=1'), '_blank'); sessionStorage.removeItem('level-editor-preview');
      if (!tab) api.toast('O navegador bloqueou a janela. Permita pop-ups para testar o mapa.', 'error');
    } catch (e) { api.toast('Não foi possível testar: ' + e.message, 'error'); }
  };

  /* ---------- rascunho (por aba; não altera o arquivo) ---------- */
  function saveDraft() { const { place, ...level } = state.doc.level; write('sessionStorage', DRAFT, { level, editor: D.toEditor(state.doc), currentFile: state.fileId, dirty: api.dirty(), insideId: state.scope }); }
  api.saveDraft = saveDraft;
  // only: aceita só o rascunho deste arquivo (a IDE abriu um level específico)
  api.restoreDraft = only => {
    const d = read('sessionStorage', DRAFT); if (only && (d?.currentFile !== only || !d.dirty)) return false; if (!d?.level?.start || !d.level.exit || !Array.isArray(d.editor?.basePlace)) return false;
    try { const doc = D.fromEditor(d.level, d.editor); load(doc, d.currentFile || null); if (d.dirty) set({ saved: null }); if (D.buildingOf(doc, d.insideId)?.interior) set({ scope: d.insideId }); return true; }
    catch (e) { console.warn('rascunho do editor', e); return false; }
  };
  return api;
}

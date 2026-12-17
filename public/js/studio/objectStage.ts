// Prévia 3D da definição de objeto, carregando somente os assets necessários.
import { makeStage } from '../editor/stage.js';
import { getManifest, has, loadOne, register, spawn } from '../assets/library.js';

const DEFAULT_MODELS = {
  crate: 'objetos/caixote', barrel: 'objetos/barril', lamp: 'rua/poste', tree: 'rua/arvore',
  barrier: 'objetos/barreira', pillar: 'estrutura/pilar', door: 'estrutura/porta_1m', wall: 'estrutura/parede', cwall: 'estrutura/concreto', window: 'estrutura/janela',
  fence: 'rua/cerca', shelf: 'objetos/prateleira', container: 'objetos/container', cache: 'objetos/bau', pump: 'objetos/bomba_gasolina', roadblock: 'rua/cavalete',
  dump: 'objetos/cacamba', seat: 'moveis/seat', plat: 'estrutura/plataforma', stairs: 'estrutura/escada', rail: 'estrutura/guarda_corpo', porch: 'estrutura/degrau', car: 'veiculos/car_police'
};
const manifest = getManifest();
let stage = null, host = null, serial = 0;
export async function listModels() { const m = await manifest; return Object.keys(m.assets).sort(); }
export function modelFor(doc, prefabs) {
  if (doc.visualModel) return doc.visualModel;
  if (doc.base?.startsWith('asset:')) return doc.base.slice(6);
  const p = prefabs[doc.base]; if (!p) return null;
  if (p.model && p.t === 'car') return 'veiculos/' + p.model;
  if (p.use && p.t === 'furniture') return 'moveis/' + p.use;
  return DEFAULT_MODELS[p.t] || null;
}
export async function openStage(el) {
  if (!stage) { host = document.createElement('div'); host.className = 'avatar-host'; document.body.append(host); stage = makeStage(host); stage.man.visible = stage.guide.visible = false; }
  el.append(host);
  return {
    async show(parts) {
      const token = ++serial, m = await manifest;
      await Promise.all(parts.map(async p => { if (!p.model || has(p.model) || !m.assets[p.model]) return; const a = m.assets[p.model]; try { register(p.model, await loadOne(p.model, a), a.json); } catch (e) { console.error('prévia do asset', p.model, e); } }));
      if (token !== serial) return;
      stage.root.clear();
      for (const p of parts) { if (!p.model || !has(p.model)) continue; const model = spawn(p.model); model.position.set(p.x || 0, p.y || 0, p.z || 0); model.rotation.y = -(p.rot || 0) * Math.PI / 2; stage.root.add(model); }
      stage.frame(stage.root, 1.25); stage.man.visible = false;
    },
    close() { serial++; stage.root.clear(); host.remove(); }
  };
}

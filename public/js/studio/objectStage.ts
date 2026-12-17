// Prévia 3D da definição de objeto, carregando somente os assets necessários.
import { makeStage } from '../editor/stage.js';
import { getManifest, has, loadOne, register, spawn } from '../assets/library.js';
import * as THREE from 'three';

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
  el.append(host); let selected = -1, onMove = null, partsById = new Map();
  const moved = e => { if (!e.value && selected >= 0 && onMove) { const p = partsById.get(selected); if (p) onMove({ x: p.position.x, y: p.position.y, z: p.position.z }); } };
  stage.giz.addEventListener('dragging-changed', moved);
  return {
    async show(parts) {
      const token = ++serial, m = await manifest;
      await Promise.all(parts.map(async p => { if (!p.model || has(p.model) || !m.assets[p.model]) return; const a = m.assets[p.model]; try { register(p.model, await loadOne(p.model, a), a.json); } catch (e) { console.error('prévia do asset', p.model, e); } }));
      if (token !== serial) return;
      stage.giz.detach(); stage.root.clear(); partsById = new Map();
      for (const p of parts) {
        const group = new THREE.Group(); group.position.set(p.x || 0, p.y || 0, p.z || 0); group.rotation.y = -(p.rot || 0) * Math.PI / 2;
        if (p.model && has(p.model)) group.add(spawn(p.model));
        if (p.light) { const l = p.light, light = l.type === 'directional' ? new THREE.DirectionalLight(l.color, l.intensity) : l.type === 'spot' ? new THREE.SpotLight(l.color, l.intensity, l.range, (l.angle || 45) * Math.PI / 180, .3) : new THREE.PointLight(l.color, l.intensity, l.range); group.add(light); if (light.target) { light.target.position.set(0, -1, -.35); group.add(light.target); } group.add(new THREE.Mesh(new THREE.SphereGeometry(.15, 12, 8), new THREE.MeshBasicMaterial({ color: l.color, wireframe: true }))); }
        stage.root.add(group); if (p.index !== undefined) partsById.set(p.index, group);
      }
      if (selected >= 0 && partsById.has(selected)) stage.giz.attach(partsById.get(selected));
      stage.frame(stage.root, 1.25); stage.man.visible = false;
    },
    select(index, callback) { selected = index; onMove = callback; stage.giz.detach(); if (index >= 0 && partsById.has(index)) stage.giz.attach(partsById.get(index)); },
    close() { serial++; stage.giz.removeEventListener('dragging-changed', moved); stage.giz.detach(); stage.root.clear(); host.remove(); }
  };
}

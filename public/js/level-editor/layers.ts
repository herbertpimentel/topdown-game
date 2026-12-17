import { validRepeat } from './repeat.js';
export const DEFAULT_LAYER = 'default';
export function normalizeLayers(editor, meta = editor) {
  const layers = Array.isArray(meta.layers) ? meta.layers.filter(l => l && typeof l.id === 'string' && l.id && typeof l.name === 'string') : [];
  editor.layers = layers.length ? layers.map(l => ({ id:l.id, name:l.name, visible:l.visible !== false, locked:!!l.locked })) : [{id:DEFAULT_LAYER,name:'Camada 1',visible:true,locked:false}];
  const valid = new Set(editor.layers.map(l => l.id)), fallback = editor.layers[0].id;
  editor.activeLayer = valid.has(meta.activeLayer) ? meta.activeLayer : fallback;
  editor.baseRepeats = editor.basePlace.map((_,i) => validRepeat(meta.baseRepeats?.[i]) ? structuredClone(meta.baseRepeats[i]) : null);
  editor.baseNames = editor.basePlace.map((_,i) => typeof meta.baseNames?.[i] === 'string' ? meta.baseNames[i] : '');
  editor.baseLayers = editor.basePlace.map((_,i) => valid.has(meta.baseLayers?.[i]) ? meta.baseLayers[i] : fallback);
  for (const b of editor.buildings) { if (!valid.has(b.layer)) b.layer = fallback; for (const o of b.objects || []) if (!valid.has(o.layer)) o.layer = b.layer; }
  editor.markerLayers = Object.fromEntries(['start','exit'].map(k => [k,valid.has(meta.markerLayers?.[k]) ? meta.markerLayers[k] : fallback]));
  return editor;
}
export function layerMetadata(editor) {
  return { layers:structuredClone(editor.layers), activeLayer:editor.activeLayer, baseLayers:[...editor.baseLayers], ...(editor.baseNames?.some(Boolean) ? {baseNames:[...editor.baseNames]} : {}), baseRepeats:structuredClone(editor.baseRepeats), markerLayers:{...editor.markerLayers} };
}

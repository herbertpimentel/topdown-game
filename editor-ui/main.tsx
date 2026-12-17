import { createRoot } from 'react-dom/client';
import { projectApi, withProject } from '/js/core/project.js';
import { setCast } from '/js/level-editor/prefabInfo.js';
import { defineAsset, setProjectObjects } from '/shared/prefabs.js';
import { PROJECT_OBJECTS } from '/js/level-editor/prefabInfo.js';
import './style.css';

// modelos que só existem neste projeto viram objetos da biblioteca. Peças de personagem e armas têm uso próprio, não vão para o mapa
async function projectAssets() {
  try { const M = await (await fetch(withProject('/models/manifest.json'), { cache: 'no-cache' })).json(); for (const [n, a] of Object.entries<any>(M.assets)) if (a.own && !a.override && !/^(personagem|armas)\//.test(n)) defineAsset(n, a.json.size); }
  catch (e) { console.error('assets do projeto', e); }
}
// classes e personagens que podem ser postos no mapa
async function projectCast() { try { setCast(await (await fetch(projectApi(), { cache: 'no-store' })).json()); } catch (e) { console.error('classes do projeto', e); } }
await Promise.all([projectAssets(), projectCast()]);
setProjectObjects(Object.fromEntries(PROJECT_OBJECTS.map(o => [o.id, o])));
const { App } = await import('./components/app');
createRoot(document.getElementById('root')!).render(<App/>);

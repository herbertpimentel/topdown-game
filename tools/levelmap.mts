// Gera um SVG da planta da fase (vista de cima) para conferir o layout: node .build/tools/levelmap.mjs topdown cidade > mapa.svg
import { loadContent } from '../server/projects.js';
const [, , project = 'topdown', name = 'cidade'] = process.argv, L = loadContent(project).levels[name](1), B = L.bounds || { x0: -20, x1: 20, z0: -82, z1: 82 };
const K = 4, W = (B.x1 - B.x0) * K, H = (B.z1 - B.z0) * K, X = x => (x - B.x0) * K, Z = z => (B.z1 - z) * K;
const COL = { bldg: '#6b5f73', wall: '#b0805a', cwall: '#9a958c', window: '#7ab8e8', door: '#e0b050', fence: '#d0d0d0', car: '#4a7ab8', wreck: '#c0502a', bus: '#e0a020', container: '#4aa07a', crate: '#b08a50', barrier: '#a0a0a0', tree: '#3a8a4a', lamp: '#ffd870' };
const out = [`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><rect width="100%" height="100%" fill="#2a2a30"/>`];
for (const z of L.zoneZ || []) out.push(`<line x1="0" x2="${W}" y1="${Z(z.z1)}" y2="${Z(z.z1)}" stroke="#ff5a5a" stroke-dasharray="6 6"/><text x="6" y="${Z(z.z0) + 16}" fill="#ffb0b0" font-size="14" font-family="sans-serif">${z.n}</text>`);
for (const o of L.obs) out.push(`<rect x="${X(o.x - o.w / 2)}" y="${Z(o.z + o.d / 2)}" width="${o.w * K}" height="${o.d * K}" fill="${COL[o.t] || '#888'}"/>`);
for (const e of L.enemies) out.push(`<circle cx="${X(e.x)}" cy="${Z(e.z)}" r="2.5" fill="${e.inf ? '#7cff6a' : '#ff4a4a'}"/>`);
for (const p of L.pickups) out.push(`<circle cx="${X(p.x)}" cy="${Z(p.z)}" r="3" fill="#ffe14a"/>`);
out.push(`<circle cx="${X(L.start.x)}" cy="${Z(L.start.z)}" r="7" fill="#4af"/><rect x="${X(L.exit.x) - 7}" y="${Z(L.exit.z) - 7}" width="14" height="14" fill="#4f4"/></svg>`);
console.log(out.join(''));

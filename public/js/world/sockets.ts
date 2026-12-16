// Pontos do JSON que fazem alguma coisa no mundo: luz, brilho, poça de luz no chão e efeito contínuo (fumaça, vapor, faísca...).
import { S } from '../core/state.js';
import * as THREE from 'three';
import { asset } from '../assets/library.js';
import { runFx, FX_PRESETS } from '../assets/fxPresets.js';
import { FX, SM } from '../render/particles.js';
import { planeGeo } from '../render/materials.js';
import { view } from '../net/net.js';
import { wAdd } from './worldState.js';

export const glowTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.4, 'rgba(255,255,255,.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
S.emitters = []; S.lampGlows = []; S.lampSpots = []; S.blinkers = [];
export const resetSockets = () => { S.emitters = []; };
const add = (map, color, opacity) => ({ map, color: new THREE.Color(color), transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false });
// g: modelo já posicionado; o: prop dono (some com ele) ou null; L: malhas do prop
export function attachSockets(g, o = null, L = null) {
  const a = g && asset(g.userData.asset); if (!a) return; g.updateMatrixWorld(true); const v = new THREE.Vector3();
  for (const s of Object.values(a.sockets)) {
    if (!s.light && !s.glow && !s.fx && !s.pool) continue; v.set(...s.pos).applyMatrix4(g.matrixWorld); const { x, y, z } = v, c = s.glow?.color || s.light?.color || '#ffc070';
    if (s.light) S.lampSpots.push({ x, y, z, o, color: s.light.color, range: s.light.range, k: s.light.intensity ?? 1 });
    if (s.glow) { const h = new THREE.Sprite(new THREE.SpriteMaterial(add(glowTex, c, s.glow.blink ? .7 : .55))); h.scale.set(s.glow.size || 1, s.glow.size || 1, 1); h.position.set(x, y, z); wAdd(h); if (L) L.push(h); (s.glow.blink ? S.blinkers : S.lampGlows).push(h); }
    if (s.pool) {   // reflexo comprido no asfalto molhado e poça de luz embaixo
      for (const [w, d, dz, op, dy] of [[1.6, 6.5, 2.6, .5, .03], [7, 7, 0, .35, .025]]) { const m = new THREE.Mesh(planeGeo, new THREE.MeshBasicMaterial(add(glowTex, c, op))); m.rotation.x = -Math.PI / 2; m.scale.set(w, d, 1); m.position.set(x, dy, z + dz); m.userData.mark = 1; wAdd(m); S.lampGlows.push(m); if (o) (o.floorGlow || (o.floorGlow = [])).push(m); }
    }
    if (s.fx) S.emitters.push({ fx: s.fx, x, y, z, o, rate: s.rate, size: s.size });
  }
}
const gone = k => k.o && S.obsMap.get(k.o.id) !== k.o;
let sweep = 0;
export function updateSockets(dt) {
  if ((sweep -= dt) <= 0) { sweep = .5; S.lampSpots = S.lampSpots.filter(k => { if (!gone(k)) return true; for (const m of k.o.floorGlow || []) { S.world.remove(m); S.lampGlows = S.lampGlows.filter(q => q !== m); } return false; }); S.emitters = S.emitters.filter(k => !gone(k)); }
  for (const k of S.emitters) { if (Math.hypot(k.x - view.x, k.z - view.z) > 32) continue; runFx(k, dt, (p, v, life, z) => (p.add ? FX : SM).emit(k.x, k.y, k.z, ...v, life, p.s[0] * z, p.s[1] * z, p.c0, p.c1, p.a, p.drag, p.g)); }
}
export { FX_PRESETS };

// Visão real (inimigo atrás da parede some) e pegadas de passos ouvidos.
import { S } from '../core/state.js';
import * as THREE from 'three';
import { PI, TAU, los, shotClear } from '/shared/core.js';
import { scene } from '../render/renderer.js';
import { view } from '../net/net.js';
import { tucked } from './roofs.js';

/* ---------- visão real e passos ouvidos ---------- */
// Inimigo só aparece se você tem linha de visão até ele (parede, prédio e porta fechada escondem; vidro e alambrado não).
// Quem está escondido mas fazendo barulho perto deixa pegadas brilhando no chão: é o som dos passos.
const footTex = (() => {
  const c = document.createElement('canvas'); c.width = 64; c.height = 128; const x = c.getContext('2d');
  const g = x.createRadialGradient(32, 64, 4, 32, 64, 60); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = 'rgba(255,255,255,.95)'; x.beginPath(); x.ellipse(32, 44, 17, 30, 0, 0, TAU); x.fill(); x.beginPath(); x.ellipse(32, 100, 13, 17, 0, 0, TAU); x.fill();
  const t = new THREE.CanvasTexture(c); return t;
})();
const footGeo = new THREE.PlaneGeometry(.2, .4), feet = [];
function footprint(x, y, z, ang, side, col, k) {
  let f = feet.find(q => q.t <= 0);
  if (!f) { if (feet.length > 90) return; const m = new THREE.Mesh(footGeo, new THREE.MeshBasicMaterial({ map: footTex, color: col, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); m.rotation.order = 'YXZ'; m.renderOrder = 3; scene.add(m); f = { m, t: 0 }; feet.push(f); }
  const s = Math.sin(ang), co = Math.cos(ang); f.m.position.set(x + co * side * .14, y + .03, z - s * side * .14); f.m.rotation.set(-PI / 2, ang + PI, 0); f.m.material.color.setHex(col); f.m.scale.setScalar(.9 + k * .4); f.t = f.d = 1.7; f.k = k; f.m.visible = true;
}
function updateFeet(dt) { for (const f of feet) { if (f.t <= 0) continue; f.t -= dt; const a = Math.max(0, f.t / f.d); f.m.material.opacity = a * (.35 + .55 * f.k); if (f.t <= 0) f.m.visible = false; } }
let visT = 0; const EYE = 1.65;
function updateVis(dt, mine) {
  visT -= dt; const check = visT <= 0; if (check) visT = .08;
  const px = mine ? mine.x : view.x, pz = mine ? mine.z : view.z, py = mine ? mine.y || 0 : 0;
  for (const c of S.charMap.values()) {
    if (c === mine || c.kind === 0 || c.kind === 3 || (S.me && S.me[13])) { c.seen = true; c.hideT = 0; continue; }
    if (check) {
      const dx = c.x - px, dz = c.z - pz, d = Math.hypot(dx, dz), ux = d > .01 ? -dz / d * .32 : 0, uz = d > .01 ? dx / d * .32 : 0, cy = c.y || 0;
      // olho de quem vê a 1,65 m; do alvo basta aparecer o alto da cabeça (de pé, agachado ou caído).
      // Antes as duas pontas ficavam a 1,3 m: um carro de 1,4 m escondia quem atirava por cima dele, bem na sua frente.
      const th = c.flags & (512 | 262144) ? .5 : c.flags & 32 ? 1.15 : 1.65, L = (x, z, h) => los(px, pz, x, z, S.obsList, py, cy, EYE, h);
      const see = c.dead || d < 2.2 || (d < 42 && (L(c.x, c.z, th) || L(c.x, c.z, th * .7) || L(c.x + ux, c.z + uz, th) || L(c.x - ux, c.z - uz, th) || (mine && !c.dead && shotClear({ x: c.x, z: c.z, y: cy, down: c.flags & (512 | 262144) }, { x: px, z: pz, y: py, prone: mine.flags & 262144, crouch: mine.flags & 32 }, S.obsList))));   // corpo não some; quem tem linha de tiro até você também é visto
      if (see) { c.seen = true; c.hideT = .2; } else if ((c.hideT -= .08) <= 0) c.seen = false;
    }
    // passos: quem anda escondido e perto o bastante para ouvir
    if (!c.seen && !c.dead) {
      const sp = Math.hypot(c.vx || 0, c.vz || 0), d = Math.hypot(c.x - px, c.z - pz), crouch = c.flags & 32, run = (c.flags & 256) || sp > 4.2;
      const hear = crouch ? 4 : run ? 19 : c.kind === 1 && c.col === 2 ? 11 : 13;
      if (sp > .5 && d < hear) {
        c.stepD = (c.stepD || 0) + sp * dt; const stride = run ? 1.05 : .72;
        if (c.stepD > stride) { c.stepD = 0; c.side = -(c.side || 1); const k = 1 - d / hear; footprint(c.x, c.floorY ?? c.y ?? 0, c.z, Math.atan2(c.vx, c.vz), c.side, c.kind === 1 ? (c.col === 2 ? 0x9cff6a : 0xff6a4a) : 0xfff0c0, k); if (run && k > .5) S.stress += .6; }
      }
    }
  }
}
// c.tucked: dentro de um ambiente fechado cujo conteúdo está escondido (roofs.js)
function applyVis() { for (const c of S.charMap.values()) { c.tucked = c.id !== S.myChar && tucked(c.x, c.z, c.y || 0); const v = c.seen !== false && !c.tucked && !(c.flags & 16384 && !c.dead);   /* 16384: dentro do carro */ c.g.visible = v; if (!v) c.blob.visible = false; } }

export { updateFeet, updateVis, applyVis };

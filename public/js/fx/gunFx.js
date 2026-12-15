// "Juice" do tiro, no espírito dos arcades de tiro: clarão em estrela no cano, projétil brilhante que viaja,
// rastro de fumaça que abre e some, faísca em estrela e anel de choque no impacto.
// Tudo usa pools de malhas (nada é criado nem destruído durante o tiroteio).
import * as THREE from 'three';
import { S } from '../core/state.js';
import { R } from '../core/util.js';
import { wAdd } from '../world/worldState.js';

/* ---------- texturas desenhadas em canvas ---------- */
function canvasTex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }
// estrela de 4 e 6 pontas com miolo branco (clarão do cano e da faísca)
const starTex = canvasTex(128, 128, (g, w) => {
  const c = w / 2, ray = (a, L, W) => { g.save(); g.translate(c, c); g.rotate(a); const gr = g.createLinearGradient(0, 0, L, 0); gr.addColorStop(0, 'rgba(255,255,230,1)'); gr.addColorStop(.5, 'rgba(255,190,80,.8)'); gr.addColorStop(1, 'rgba(255,120,20,0)'); g.fillStyle = gr; g.beginPath(); g.moveTo(0, -W); g.lineTo(L, 0); g.lineTo(0, W); g.fill(); g.restore(); };
  for (let i = 0; i < 4; i++) ray(i * Math.PI / 2, 62, 11);
  for (let i = 0; i < 4; i++) ray(Math.PI / 4 + i * Math.PI / 2, 38, 7);
  const r = g.createRadialGradient(c, c, 0, c, c, 30); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(.5, 'rgba(255,230,150,.9)'); r.addColorStop(1, 'rgba(255,160,40,0)'); g.fillStyle = r; g.fillRect(0, 0, w, w);
});
// labareda comprida para a frente do cano (vista de cima)
const flameTex = canvasTex(64, 256, (g, w, h) => {
  const gr = g.createLinearGradient(0, h, 0, 0); gr.addColorStop(0, 'rgba(255,255,240,1)'); gr.addColorStop(.25, 'rgba(255,220,120,.95)'); gr.addColorStop(.7, 'rgba(255,120,30,.5)'); gr.addColorStop(1, 'rgba(255,80,0,0)');
  g.fillStyle = gr; g.beginPath(); g.moveTo(w / 2, 0); g.quadraticCurveTo(w, h * .6, w / 2, h); g.quadraticCurveTo(0, h * .6, w / 2, 0); g.fill();
});
// faixa de fumaça: borda macia e manchas
const smokeTex = canvasTex(64, 256, (g, w, h) => {
  for (let i = 0; i < 70; i++) { const y = Math.random() * h, x = w / 2 + (Math.random() - .5) * w * .35, r = 6 + Math.random() * 14, gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, 'rgba(255,255,255,.22)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2); }
});
smokeTex.wrapT = THREE.RepeatWrapping;
const ringTex = canvasTex(128, 128, (g, w) => { const c = w / 2, r = g.createRadialGradient(c, c, 34, c, c, 62); r.addColorStop(0, 'rgba(255,255,255,0)'); r.addColorStop(.6, 'rgba(255,240,200,.9)'); r.addColorStop(1, 'rgba(255,240,200,0)'); g.fillStyle = r; g.fillRect(0, 0, w, w); });

const add = (map, color, op = 1) => new THREE.MeshBasicMaterial({ map, color, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
const plane = new THREE.PlaneGeometry(1, 1), planeFwd = new THREE.PlaneGeometry(1, 1).translate(0, .5, 0);

/* ---------- pools ---------- */
function pool(n, make) { const a = []; for (let i = 0; i < n; i++) a.push({ t: 0, ...make() }); let k = 0; return { a, next: () => a[k++ % n] }; }
let P = null;
function ensure() {
  if (P && P.root.parent === S.world) return P;
  const root = new THREE.Group(); wAdd(root);
  const mk = (geo, mat, rot = true) => { const m = new THREE.Mesh(geo, mat); if (rot) m.rotation.order = 'YXZ'; m.visible = false; m.frustumCulled = false; m.renderOrder = 4; root.add(m); return m; };
  P = {
    root,
    flash: pool(16, () => ({ star: mk(plane, add(starTex, 0xffffff)), flame: mk(planeFwd, add(flameTex, 0xffffff)) })),
    bolt: pool(40, () => ({ head: mk(planeFwd, add(flameTex, 0xfff2b0)), trail: mk(planeFwd, new THREE.MeshBasicMaterial({ map: smokeTex, color: 0xd8d2c8, transparent: true, opacity: .3, depthWrite: false, side: THREE.DoubleSide })) })),
    spark: pool(24, () => ({ star: mk(plane, add(starTex, 0xffffff)), ring: mk(plane, add(ringTex, 0xffe0a0)) }))
  };
  return P;
}
const lay = (m, x, y, z, ang, len, wid) => { m.position.set(x, y, z); m.rotation.set(-Math.PI / 2, ang, 0); m.scale.set(wid, len, 1); };

/* ---------- API ---------- */
// clarão no cano: estrela + labareda para a frente; s = intensidade da arma
export function flashFx(x, y, z, a, s = 1) {
  const f = ensure().flash.next(); f.t = f.d = .045 + s * .02;
  lay(f.star, x, y, z, R(0, 6.28), .9 * s * R(.8, 1.2), .9 * s * R(.8, 1.2)); f.star.visible = true; f.star.material.opacity = 1;
  lay(f.flame, x, y + .01, z, a + Math.PI, 1.3 * s * R(.8, 1.25), .45 * s * R(.8, 1.2)); f.flame.rotation.set(-Math.PI / 2, a + Math.PI, 0); f.flame.visible = true; f.flame.material.opacity = 1;
}
// projétil: cabeça brilhante que viaja até o fim e deixa uma faixa de fumaça que abre e some
export function boltFx(x1, z1, x2, z2, y, w = 1, y2 = y) {
  const L = Math.hypot(x2 - x1, z2 - z1); if (L < .4) return;
  const b = ensure().bolt.next(), a = Math.atan2(x2 - x1, z2 - z1);
  Object.assign(b, { x1, z1, dx: (x2 - x1) / L, dz: (z2 - z1) / L, L, y, sl: (y2 - y) / L, w, a, d: 0, sp: 95, t: .75, life: .75 });
  b.head.visible = b.trail.visible = true;
  b.trail.material.opacity = .32 * Math.min(1.4, w); b.trail.material.map.offset.y = Math.random();
}
// impacto: estrela curta e anel de choque
export function sparkFx(x, y, z, s = 1, col = 0xffffff) {
  const k = ensure().spark.next(); k.t = k.d = .09 + s * .03; k.s = s;
  lay(k.star, x, y, z, R(0, 6.28), .8 * s, .8 * s); k.star.material.color.setHex(col); k.star.visible = true;
  lay(k.ring, x, S.FY + .06, z, 0, .3, .3); k.ring.visible = true;
}

export function updateGunFx(dt) {
  dt *= window.__fxSlow || 1;   // depuração: câmera lenta dos efeitos
  if (!P || P.root.parent !== S.world) return;
  for (const f of P.flash.a) { if (f.t <= 0) continue; f.t -= dt; const k = Math.max(0, f.t / f.d); f.star.material.opacity = f.flame.material.opacity = k; f.flame.scale.y *= 1 + dt * 6; if (f.t <= 0) f.star.visible = f.flame.visible = false; }
  for (const b of P.bolt.a) {
    if (b.t <= 0) continue; b.t -= dt;
    const was = b.d; b.d = Math.min(b.L, b.d + b.sp * dt);
    // cabeça: risco de 1,4 m que corre pelo caminho
    if (b.d < b.L) { const hl = Math.min(1.4 * b.w, b.d), hx = b.x1 + b.dx * (b.d - hl), hz = b.z1 + b.dz * (b.d - hl); b.head.position.set(hx, b.y + b.sl * (b.d - hl) + .01, hz); b.head.rotation.set(-Math.PI / 2 + Math.atan(b.sl), b.a + Math.PI, 0); b.head.scale.set(.16 * b.w, hl * Math.hypot(1, b.sl), 1); }
    else b.head.visible = false;
    // fumaça: cobre do cano até a cabeça, abre e desbota
    const age = 1 - b.t / b.life; b.trail.position.set(b.x1, b.y - .02, b.z1); b.trail.rotation.set(-Math.PI / 2 + Math.atan(b.sl), b.a + Math.PI, 0);
    b.trail.scale.set((.12 + age * .55) * b.w, b.d * Math.hypot(1, b.sl), 1); b.trail.material.opacity = .3 * Math.min(1.4, b.w) * (1 - age) * (1 - age);
    if (b.t <= 0) b.head.visible = b.trail.visible = false;
  }
  for (const k of P.spark.a) {
    if (k.t <= 0) continue; k.t -= dt; const q = Math.max(0, k.t / k.d), r = (1 - q) * 1.6 * k.s + .2;
    k.star.material.opacity = q; k.ring.scale.set(r, r, 1); k.ring.material.opacity = q * .8;
    if (k.t <= 0) k.star.visible = k.ring.visible = false;
  }
}

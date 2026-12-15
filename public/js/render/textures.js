// Texturas geradas em canvas: piso, asfalto, manchas (sangue, sujeira, poças, fuligem, entulho).
import * as THREE from 'three';
import { TAU } from '/shared/core.js';
import { R } from '../core/util.js';

/* ---------- texturas ---------- */
function floorTex() {
  const s = 512, c = document.createElement('canvas'); c.width = c.height = s; const g = c.getContext('2d');
  g.fillStyle = '#7a7068'; g.fillRect(0, 0, s, s); const n = 4, t = s / n;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const v = 178 + Math.random() * 14 | 0; g.fillStyle = `rgb(${v},${v - 6},${v - 14})`; g.fillRect(i * t + 2, j * t + 2, t - 4, t - 4); }
  for (let k = 0; k < 9000; k++) { g.fillStyle = `rgba(0,0,0,${Math.random() * .05})`; g.fillRect(Math.random() * s, Math.random() * s, 2, 2); }
  const tx = new THREE.CanvasTexture(c); tx.wrapS = tx.wrapT = THREE.RepeatWrapping; tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 8; return tx;
}
function asphaltTex() {
  const s = 512, c = document.createElement('canvas'); c.width = c.height = s; const g = c.getContext('2d');
  g.fillStyle = '#34363e'; g.fillRect(0, 0, s, s);
  for (let k = 0; k < 26000; k++) { const v = 40 + Math.random() * 40 | 0; g.fillStyle = `rgba(${v},${v},${v + 4},.5)`; g.fillRect(Math.random() * s, Math.random() * s, 2, 2); }
  for (let k = 0; k < 8; k++) { g.strokeStyle = 'rgba(15,15,16,.5)'; g.lineWidth = 1.5; g.beginPath(); let x = Math.random() * s, y = Math.random() * s; g.moveTo(x, y); for (let i = 0; i < 6; i++) { x += (Math.random() - .5) * 90; y += (Math.random() - .5) * 90; g.lineTo(x, y); } g.stroke(); }
  const tx = new THREE.CanvasTexture(c); tx.wrapS = tx.wrapT = THREE.RepeatWrapping; tx.colorSpace = THREE.SRGBColorSpace; tx.repeat.set(60 / 8, 184 / 8); tx.anisotropy = 8; return tx;
}
function splatTex(rgb, a, drops) {
  const s = 128, c = document.createElement('canvas'); c.width = c.height = s; const g = c.getContext('2d');
  const blob = (x, y, r, al) => { const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, `rgba(${rgb},${al})`); gr.addColorStop(.65, `rgba(${rgb},${al * .85})`); gr.addColorStop(1, `rgba(${rgb},0)`); g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); };
  for (let i = 0; i < 7; i++) blob(64 + R(-14, 14), 64 + R(-14, 14), R(12, 26), a);
  for (let i = 0; i < drops; i++) { const an = R(0, TAU), d = R(28, 58); blob(64 + Math.cos(an) * d, 64 + Math.sin(an) * d, R(2, 6), a); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const decalMat = t => new THREE.MeshStandardMaterial({ map: t, transparent: true, depthWrite: false, roughness: .25, polygonOffset: true, polygonOffsetFactor: -2 });
const bloodMats = [0, 1, 2, 3].map(() => decalMat(splatTex('105,6,6', .92, 14)));
const ichorMats = [0, 1, 2].map(() => decalMat(splatTex('58,54,14', .9, 14)));   // sangue escuro dos infectados
const grimeMats = [0, 1, 2].map(() => { const m = decalMat(splatTex('35,32,30', .12, 22)); m.roughness = .9; return m; });
const puddleMats = [0, 1, 2].map(() => { const m = new THREE.MeshStandardMaterial({ map: splatTex('40,46,56', .32, 18), transparent: true, depthWrite: false, roughness: .04, metalness: .3, polygonOffset: true, polygonOffsetFactor: -2 }); return m; });
const scorchMats = [0, 1].map(() => { const m = decalMat(splatTex('14,12,11', .85, 26)); m.roughness = 1; return m; });
const rubbleMats = [0, 1].map(() => { const m = decalMat(splatTex('120,112,100', .8, 34)); m.roughness = 1; return m; });
const glassChip = new THREE.MeshPhongMaterial({ color: 0xdff4ff, shininess: 120, specular: 0xffffff, transparent: true, opacity: .8 });

export { floorTex, asphaltTex, bloodMats, ichorMats, grimeMats, puddleMats, scorchMats, rubbleMats, glassChip };

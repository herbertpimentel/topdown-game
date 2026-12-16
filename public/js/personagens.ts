// Vitrine dos personagens montados por peças: base para o futuro editor de personagem.
import * as THREE from 'three';

import { loadAssets, spawn, sizeOf } from '/js/assets/library.js';
import { buildAvatar, poseAvatar, specFor } from '/js/characters/avatar.js';
const R = new THREE.WebGLRenderer({ antialias: true }); R.setPixelRatio(Math.min(2, devicePixelRatio)); R.setSize(innerWidth, innerHeight); R.shadowMap.enabled = true; document.body.appendChild(R.domElement);
const S = new THREE.Scene(); S.background = new THREE.Color('#2a2622');
const cam = new THREE.PerspectiveCamera(30, innerWidth / innerHeight, .1, 100);
S.add(new THREE.HemisphereLight(0xfff0dd, 0x4a3a30, 1.6)); const sun = new THREE.DirectionalLight(0xffd7a8, 2.4); sun.position.set(4, 8, 6); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -10, right: 10, top: 10, bottom: -10 }); S.add(sun);
const GRAD = (() => { const t = new THREE.DataTexture(new Uint8Array([95, 95, 95, 255, 175, 175, 175, 255, 255, 255, 255, 255]), 3, 1); t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return t; })();
const fl = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.MeshToonMaterial({ color: '#6a625a', gradientMap: GRAD })); fl.rotation.x = -Math.PI / 2; fl.receiveShadow = true; S.add(fl);
await loadAssets(); const list = [...Array(8)].map((_, i) => [0, i, i]).concat([[1, 0, 101], [1, 1, 102], [1, 2, 103], [1, 2, 104], [2, 0, 105], [2, 0, 106]]);
const chars = list.map(([k, c, id], i) => { const A = buildAvatar(specFor(k, c, id), GRAD); const g = new THREE.Group(); g.add(A.root); g.position.set((i % 7 - 3) * 1.3, 0, -Math.floor(i / 7) * 1.8); S.add(g); return { A, g, k, c }; });
for (const c of chars) if (c.k !== 1 || c.c !== 2) { c.A.gunHold.add(spawn('armas/rifle')); c.gun = .8; }
let mode = 'idle'; const modes = { idle: 'Parado', walk: 'Andando', strafe: 'De lado', back: 'De costas', run: 'Correndo', crouch: 'Agachado', punch: 'Soco', kick: 'Chute' };
for (const [k, n] of Object.entries(modes)) { const b = document.createElement('button'); b.textContent = n; b.onclick = () => { mode = k; document.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); }; document.getElementById('ui').appendChild(b); }
let yaw = .5, drag = null; addEventListener('pointerdown', e => drag = e.clientX); addEventListener('pointerup', () => drag = null); addEventListener('pointermove', e => { if (drag !== null) { yaw += (e.clientX - drag) * .01; drag = e.clientX; } });
let dist = 13, look = [0, .9, -1]; window.__cam = (d, x, y, z) => { dist = d; look = [x, y, z]; };
window.__set = m => mode = m; window.__yaw = y => yaw = y;
let last = performance.now(), at = 0;
function loop(t) {
  requestAnimationFrame(loop); const dt = Math.min(.05, (t - last) / 1000); last = t; at = (at + dt) % 1;
  const sp = { walk: 3, strafe: 3, back: 3, run: 6.8 }[mode] || 0, dir = mode === 'strafe' ? [sp, 0] : mode === 'back' ? [0, -sp] : [0, sp];
  for (const c of chars) poseAvatar(c.A, { vx: dir[0], vz: dir[1], aim: 0, gun: c.gun || 0, crouch: mode === 'crouch' ? 1 : 0, sprint: mode === 'run', act: mode === 'punch' ? 'punch' : mode === 'kick' ? 'kick' : null, actT: at, zombie: c.A.S.zombie }, dt);
  cam.position.set(look[0] + Math.sin(yaw) * dist, look[1] + dist * .3, look[2] + Math.cos(yaw) * dist); cam.lookAt(...look); R.render(S, cam);
}
requestAnimationFrame(loop);

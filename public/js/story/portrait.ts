// Retratos e ícones: desenha o boneco do personagem ou o modelo do item numa imagem, uma vez só cada.
import * as THREE from 'three';
import { renderer } from '../render/renderer.js';
import { GRAD } from '../render/materials.js';
import { buildAvatar } from '../characters/avatar.js';
import { storyModel } from './models.js';
import { spawn } from '../assets/library.js';
import { throwMesh } from '../fx/effects.js';
import { THROWS, WD, MELEE } from '/shared/core.js';

const N = 256, cache = new Map(); let studio = null;
function setup() {
  const scene = new THREE.Scene(), key = new THREE.DirectionalLight(0xfff0dc, 1.9), rim = new THREE.DirectionalLight(0x8fb8ff, 1.6); key.position.set(1.2, 1.6, 2); rim.position.set(-2, 1.2, -1.4);
  scene.add(new THREE.HemisphereLight(0xdfe8ff, 0x5a4a44, 1.1), key, rim); return { scene, cam: new THREE.PerspectiveCamera(26, 1, .05, 20), rt: new THREE.WebGLRenderTarget(N, N, { samples: 4 }) };
}
function shoot(obj, from, at) {
  studio ||= setup(); const { scene, cam, rt } = studio; scene.add(obj); cam.position.copy(from); cam.lookAt(at);
  const old = renderer.getRenderTarget(), color = renderer.getClearColor(new THREE.Color()), alpha = renderer.getClearAlpha(); renderer.setRenderTarget(rt); renderer.setClearColor(0, 0); renderer.clear(); renderer.render(scene, cam);
  const px = new Uint8Array(N * N * 4); renderer.readRenderTargetPixels(rt, 0, 0, N, N, px); renderer.setRenderTarget(old); renderer.setClearColor(color, alpha); scene.remove(obj);
  const c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d'), im = g.createImageData(N, N), lin = v => 255 * Math.pow(v / 255, 1 / 2.2);   // a imagem sai linear e de cabeça para baixo
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const a = ((N - 1 - y) * N + x) * 4, b = (y * N + x) * 4; for (let k = 0; k < 3; k++) im.data[b + k] = lin(px[a + k]); im.data[b + 3] = px[a + 3]; }
  g.putImageData(im, 0, 0); return c.toDataURL();
}
const V = (x, y, z) => new THREE.Vector3(x, y, z);
function cached(key, f) { if (!cache.has(key)) { let u = ''; try { u = f() || ''; } catch (e) { console.error('retrato', key, e); } cache.set(key, u); } return cache.get(key); }
export const face = look => cached('r' + JSON.stringify(look), () => { const A = buildAvatar(look, GRAD); A.root.updateMatrixWorld(true); const b = new THREE.Box3().setFromObject(A.head), c = b.getCenter(V(0, 0, 0)); A.root.rotation.y = .28; return shoot(A.root, V(0, c.y + .06, 1.75), V(0, c.y - .02, 0)); });
// arma ou item carregado, de lado: o menu radial e a mochila usam
const GEAR = { grenade: 'armas/granada', med: 'itens/med' };
export const gearIcon = id => cached('g' + id, () => {
  const t = THROWS.findIndex(q => q.id === id), m = id === 'fist' ? fistMesh() : t >= 0 ? throwMesh(t) : spawn(GEAR[id] || 'armas/' + id); if (!m) return '';
  const G = new THREE.Group(), H = new THREE.Group(), long = WD[id] || MELEE[id] && id !== 'fist'; H.rotation.y = long ? Math.PI / 2 : -.5; H.add(m); G.add(H); G.rotation.z = long ? .3 : 0; G.updateMatrixWorld(true);
  const b = new THREE.Box3().setFromObject(G), s = b.getSize(V(0, 0, 0)), c = b.getCenter(V(0, 0, 0)), k = 1 / Math.max(s.x, s.y, s.z * .8); G.scale.setScalar(k); G.position.copy(c).multiplyScalar(-k); const R = new THREE.Group(); R.add(G); return shoot(R, V(0, .45, 2.45), V(0, 0, 0));
});
// punho fechado, só para o ícone
function fistMesh() { const g = new THREE.Group(), M = new THREE.MeshToonMaterial({ color: '#e8b48e', gradientMap: GRAD }), add = (w, h, d, x, y, z) => { const q = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), M); q.position.set(x, y, z); g.add(q); }; for (let i = 0; i < 4; i++) add(.2, .2, .34, -.33 + i * .22, .1 - Math.abs(i - 1.2) * .03, .12); add(.86, .5, .4, 0, -.1, -.1); add(.5, .18, .2, -.05, -.1, .3); add(.5, .5, .36, 0, -.5, -.12); return g; }
export const icon = model => cached('i' + model, () => { const m = storyModel(model); if (!m) return ''; const G = new THREE.Group(), b = new THREE.Box3().setFromObject(m), s = b.getSize(V(0, 0, 0)), c = b.getCenter(V(0, 0, 0)); m.position.sub(c); G.add(m); G.scale.setScalar(1 / Math.max(s.x, s.y, s.z)); G.rotation.y = -.35; return shoot(G, V(0, 1.6, 2), V(0, 0, 0)); });

// Retratos e ícones: desenha o boneco do personagem ou o modelo do item numa imagem, uma vez só cada.
import * as THREE from 'three';
import { renderer } from '../render/renderer.js';
import { GRAD } from '../render/materials.js';
import { buildAvatar } from '../characters/avatar.js';
import { storyModel } from './models.js';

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
export const icon = model => cached('i' + model, () => { const m = storyModel(model); if (!m) return ''; const G = new THREE.Group(), b = new THREE.Box3().setFromObject(m), s = b.getSize(V(0, 0, 0)), c = b.getCenter(V(0, 0, 0)); m.position.sub(c); G.add(m); G.scale.setScalar(1 / Math.max(s.x, s.y, s.z)); G.rotation.y = -.35; return shoot(G, V(0, 1.6, 2), V(0, 0, 0)); });

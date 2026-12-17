// Miniaturas da biblioteca: cada prefab é montado como na cena, fotografado uma vez e guardado.
import * as THREE from 'three';
import { buildRows, disposeView, hash } from './views.js';
import { defaultOptions, isGround } from '../prefabInfo.js';

const W = 224, H = 160, cache = new Map(), queue = []; let kit = null, busy = false;
function studio(renderer, aspect) {
  renderer.setClearColor(0, 0); renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.15;
  const scene = new THREE.Scene(), sun = new THREE.DirectionalLight(0xffffff, 3); sun.position.set(3, 6, 4.5); scene.add(new THREE.HemisphereLight(0xe6ecff, 0x6b665e, 1.7), sun);
  return { renderer, scene, sun, camera: new THREE.PerspectiveCamera(26, aspect, .05, 600) };
}
function setup() { const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true }); renderer.setSize(W, H, false); return studio(renderer, W / H); }
// o prefab sozinho, com as opções de fábrica, e a caixa do que se vê
function model(kind, scene) {
  const o = defaultOptions(kind), v = buildRows([[kind, 0, 0, { ...o, ...(isGround(kind) && kind !== 'tall_grass' ? { w: 3, d: 3 } : {}) }]], hash(kind));
  if (v.roof && kind !== 'room') v.roof.visible = false; const box = new THREE.Box3(); scene.add(v.group); v.group.updateMatrixWorld(true);
  v.group.traverse(m => { if (m.isSprite || m.userData.mark && !m.isInstancedMesh) m.visible = false; }); v.group.traverse(m => { if (m.isMesh && m.visible && (m.parent !== v.roof || v.roof.visible)) box.expandByObject(m); });
  return { group: v.group, box, center: box.getCenter(new THREE.Vector3()), radius: Math.max(.2, box.getSize(new THREE.Vector3()).length() / 2) };
}
function aim(camera, { center, radius }, dir, zoom = .92) {
  const far = radius / Math.sin(Math.min(camera.fov, camera.fov * camera.aspect) * Math.PI / 360) * zoom;
  camera.position.copy(center).addScaledVector(dir, far); camera.near = Math.max(.02, far - radius * 2); camera.far = far + radius * 3; camera.lookAt(center); camera.updateProjectionMatrix();
}
function shoot(kind) {
  kit ||= setup(); const { renderer, scene, camera } = kit, m = model(kind, scene);
  aim(camera, m, new THREE.Vector3(.8, .72, 1.15).normalize()); renderer.render(scene, camera);
  const url = renderer.domElement.toDataURL('image/png'); scene.remove(m.group); disposeView(m.group); return url;
}

// Preview grande: o modelo de verdade girando; arrastar gira à mão, a roda aproxima.
export function createPreview(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true }), { scene, camera } = studio(renderer, 1), dir = new THREE.Vector3(), still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let m = null, yaw = .6, tilt = .5, zoom = 1, auto = !still, drag = null, last = 0, raf = 0, dead = false; renderer.setPixelRatio(Math.min(2, devicePixelRatio));
  const fit = new ResizeObserver(() => { const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return; renderer.setSize(w, h, false); camera.aspect = w / h; draw(); }); fit.observe(canvas);
  function draw() { if (!m) { renderer.clear(); return; } dir.set(Math.sin(yaw) * Math.cos(tilt), Math.sin(tilt), Math.cos(yaw) * Math.cos(tilt)); aim(camera, m, dir, zoom); renderer.render(scene, camera); }
  function tick(t) { raf = 0; if (dead || !m || !auto || drag) return; yaw += Math.min(.05, (t - last) / 1000) * .6; last = t; draw(); raf = requestAnimationFrame(tick); }
  const run = () => { if (!raf && auto && m) { last = performance.now(); raf = requestAnimationFrame(tick); } };
  const clear = () => { if (m) { scene.remove(m.group); disposeView(m.group); m = null; } };
  const on = { pointerdown(e) { drag = { x: e.clientX, y: e.clientY }; canvas.setPointerCapture(e.pointerId); }, pointermove(e) { if (!drag) return; yaw -= (e.clientX - drag.x) * .012; tilt = Math.max(-.2, Math.min(1.5, tilt + (e.clientY - drag.y) * .01)); drag = { x: e.clientX, y: e.clientY }; draw(); }, pointerup() { drag = null; run(); }, pointercancel() { drag = null; run(); }, wheel(e) { e.preventDefault(); zoom = Math.max(.35, Math.min(2, zoom * Math.exp(e.deltaY * .001))); draw(); } };
  for (const k in on) canvas.addEventListener(k, on[k], { passive: false });
  return {
    show(kind) {
      clear(); zoom = 1; try { m = model(kind, scene); } catch (e) { console.warn('preview', kind, e); draw(); return null; } draw(); run(); let tris = 0; const s = m.box.getSize(new THREE.Vector3());
      m.group.traverse(o => { if (o.isMesh && o.visible) tris += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position?.count || 0) / 3 * (o.isInstancedMesh ? o.count : 1); });
      return { w: s.x, h: s.y, d: s.z, tris: Math.round(tris) };
    },
    auto(v) { auto = v; run(); },
    dispose() { dead = true; cancelAnimationFrame(raf); fit.disconnect(); for (const k in on) canvas.removeEventListener(k, on[k]); clear(); renderer.dispose(); }
  };
}
function work(deadline) {
  do { const job = queue.shift(); if (!job) break; let url = ''; try { url = shoot(job.kind); } catch (e) { console.warn('miniatura', job.kind, e); } job.done(url); } while (deadline.timeRemaining() > 12);
  if (queue.length) idle(work); else busy = false;
}
const idle = f => (window.requestIdleCallback || (g => setTimeout(() => g({ timeRemaining: () => 0 }), 16)))(f, { timeout: 300 });
export function thumbnail(kind) {
  if (!cache.has(kind)) cache.set(kind, new Promise(done => { queue.push({ kind, done }); if (!busy) { busy = true; idle(work); } }));
  return cache.get(kind);
}

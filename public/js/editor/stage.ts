// Palco do editor: câmera, luz parecida com a do jogo, guia de tamanho, boneco de escala, pontos e partículas de prévia.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import { runFx } from '../assets/fxPresets.js';

export function makeStage(el) {
  const R = new THREE.WebGLRenderer({ antialias: true }); R.setPixelRatio(Math.min(2, devicePixelRatio)); R.shadowMap.enabled = true; el.prepend(R.domElement);
  const scene = new THREE.Scene(); scene.background = new THREE.Color('#1b1c1f'); const cam = new THREE.PerspectiveCamera(35, 1, .02, 200); cam.position.set(3, 3, 5);
  scene.add(new THREE.HemisphereLight(0xfff0dd, 0x4a3a30, 1.6)); const sun = new THREE.DirectionalLight(0xffe2bd, 2.4); sun.position.set(4, 9, 6); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8 }); scene.add(sun);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.MeshStandardMaterial({ color: '#3a3c42' })); floor.rotation.x = -Math.PI / 2; floor.position.y = -.002; floor.receiveShadow = true; scene.add(floor);
  const gridL = new THREE.GridHelper(20, 20, 0xffb224, 0x55585f); scene.add(gridL); const front = new THREE.ArrowHelper(new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, .01, 0), 1, 0x66ccff, .2, .12); scene.add(front);
  const orbit = new OrbitControls(cam, R.domElement); orbit.enableDamping = true; const giz = new TransformControls(cam, R.domElement); giz.setSize(.7); scene.add(giz); giz.addEventListener('dragging-changed', e => orbit.enabled = !e.value);
  const root = new THREE.Group(), guide = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1)), new THREE.LineBasicMaterial({ color: 0x6fdc8c })), marks = new THREE.Group(); scene.add(root, guide, marks);
  const man = new THREE.Mesh(new THREE.CapsuleGeometry(.24, 1.36, 4, 12), new THREE.MeshStandardMaterial({ color: '#9a9288', transparent: true, opacity: .5 })); scene.add(man);
  /* partículas */
  const dot = (() => { const c = document.createElement('canvas'); c.width = c.height = 32; const g = c.getContext('2d'), q = g.createRadialGradient(16, 16, 0, 16, 16, 16); q.addColorStop(0, '#fff'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, 0, 32, 32); return new THREE.CanvasTexture(c); })();
  let emit = [], live = [];
  const tick = dt => {
    for (const k of emit) runFx(k, dt, (p, v, life, z) => { if (live.length > 400) return; const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: dot, transparent: true, depthWrite: false, blending: p.add ? THREE.AdditiveBlending : THREE.NormalBlending })); s.position.set(...k.pos); scene.add(s); live.push({ s, v, p, t: 0, life, z }); });
    live = live.filter(q => { q.t += dt; const k = q.t / q.life; if (k >= 1) { scene.remove(q.s); q.s.material.dispose(); return false; } const f = Math.exp(-q.p.drag * dt); q.v = [q.v[0] * f, q.v[1] * f - q.p.g * dt, q.v[2] * f]; q.s.position.x += q.v[0] * dt; q.s.position.y += q.v[1] * dt; q.s.position.z += q.v[2] * dt; q.s.scale.setScalar((q.p.s[0] + (q.p.s[1] - q.p.s[0]) * k) * q.z * 1.6); q.s.material.color.setRGB(...q.p.c0.map((c, i) => c + (q.p.c1[i] - c) * k)); q.s.material.opacity = q.p.a * (1 - k); return true; });
  };
  const size = () => { const w = el.clientWidth, h = el.clientHeight; R.setSize(w, h); cam.aspect = w / h; cam.updateProjectionMatrix(); }; new ResizeObserver(size).observe(el); size();
  const hooks = []; let last = performance.now(); R.setAnimationLoop(t => { const dt = Math.min(.05, (t - last) / 1000); last = t; tick(dt); for (const f of hooks) f(dt); orbit.update(); R.render(scene, cam); });
  return {
    scene, cam, orbit, giz, root, guide, marks, man, hooks, dom: R.domElement, setEmitters: L => { emit = L; },
    frame(obj, pad = 1.5) { const b = new THREE.Box3().setFromObject(obj); if (b.isEmpty()) return; const c = b.getCenter(new THREE.Vector3()), r = Math.max(.3, b.getSize(new THREE.Vector3()).length() / 2); orbit.target.copy(c); cam.position.copy(c).add(new THREE.Vector3(.55, .5, .9).normalize().multiplyScalar(r * pad / Math.sin(cam.fov * Math.PI / 360))); const u = r < 1 ? .1 : 1; gridL.scale.setScalar(u); front.setLength(u, u * .2, u * .12); man.position.set(b.min.x - .6, .92, 0); man.visible = r > .7; }
  };
}

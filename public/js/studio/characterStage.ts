// Palco do editor de personagem da IDE: o boneco do jogo com as animações, e o retrato pequeno das listas.
// É um só por página: a tela que abre recebe o mesmo palco de volta, sem recarregar modelos nem criar outro WebGL.
import * as THREE from 'three';
import { makeStage } from '../editor/stage.js';
import { loadAssets } from '../assets/library.js';
import { buildAvatar, normSpec, poseAvatar, OPTIONS } from '../characters/avatar.js';
import { strike, applyAction } from '../characters/action.js';

export const MODES = { idle: 'Parado', walk: 'Andando', run: 'Correndo', crouch: 'Agachado', punch: 'Soco', kick: 'Chute' };
export { OPTIONS, normSpec };
const loading = loadAssets(null, n => n.startsWith('personagem/'));
let stage = null, host = null, avatar = null, actor = null, mode = 'idle', delay = 0, combo = 0;

function build() {
  host = document.createElement('div'); host.className = 'avatar-host'; document.body.append(host); stage = makeStage(host); stage.man.visible = stage.guide.visible = false;
  stage.hooks.push(dt => {
    if (!avatar) return;
    const attack = mode === 'punch' || mode === 'kick';
    poseAvatar(avatar, { vx: 0, vz: { walk: 3, run: 6.8 }[mode] || 0, aim: 0, gun: 0, rl: -1, eq: 1, crouch: mode === 'crouch' ? 1 : 0, sprint: mode === 'run', act: null, actT: 1 }, dt);
    if (attack && !actor.mo && (delay -= dt) <= 0) { strike(actor, mode === 'kick', mode === 'punch' ? combo++ % 3 : 0, 0, null); delay = .2; }
    applyAction(actor, dt, false);
  });
}
// põe o palco dentro de el. Devolve { show(aparência), mode(nome), close() }
export async function openStage(el) {
  await loading; if (!stage) build(); el.append(host); let framed = false;
  return {
    show(look) { stage.root.clear(); avatar = buildAvatar(look); actor = { A: avatar, mel: 0, flags: 0 }; delay = 0; combo = 0; stage.root.add(avatar.root); if (!framed) { framed = true; stage.frame(stage.root, 1.25); stage.man.visible = false; } },
    mode(m) { mode = m; delay = 0; combo = 0; if (actor) actor.mo = null; }, close() { avatar = null; actor = null; mode = 'idle'; stage.root.clear(); host.remove(); }
  };
}

/* ---------- retratos ---------- */
const shots = new Map(); let kit = null;
export async function portrait(look) {
  const key = JSON.stringify(look); if (shots.has(key)) return shots.get(key); await loading;
  if (!kit) {
    const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true }), scene = new THREE.Scene(), sun = new THREE.DirectionalLight(0xffffff, 2.6); renderer.setSize(112, 112, false);
    sun.position.set(2, 4, 5); scene.add(new THREE.HemisphereLight(0xe6ecff, 0x6b665e, 1.7), sun); kit = { renderer, scene, camera: new THREE.PerspectiveCamera(24, 1, .05, 20) };
  }
  const A = buildAvatar(look), { renderer, scene, camera } = kit; scene.add(A.root); A.root.updateMatrixWorld(true);
  const c = new THREE.Box3().setFromObject(A.head).getCenter(new THREE.Vector3()); camera.position.set(c.x + .55, c.y + .2, c.z + 1.75); camera.lookAt(c.x, c.y - .06, c.z); renderer.render(scene, camera);
  const url = renderer.domElement.toDataURL('image/png'); scene.remove(A.root); shots.set(key, url); return url;
}

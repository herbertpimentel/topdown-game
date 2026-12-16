// O que fica entre a câmera e o personagem fica translúcido; o resto continua sólido.
// Cada peça que pode tapar a visão é um "oclusor" (um prédio do quarteirão, um toldo, uma parede). O teste é de verdade:
// raios da câmera até o corpo do personagem, primeiro contra a caixa da peça e depois contra a malha. Assim ela só some
// quando o personagem está mesmo escondido, e sempre que estiver.
import { S } from '../core/state.js';
import * as THREE from 'three';
import { camera } from '../render/renderer.js';

const ray = new THREE.Raycaster(); ray.camera = camera;   // sprites (clarão de lâmpada) precisam da câmera no teste de raio
const P = new THREE.Vector3(), D = new THREE.Vector3(), H = new THREE.Vector3();
// pontos do corpo testados: [de lado, altura]
const BODY = [[0, 1.75], [-.28, 1.3], [.28, 1.3], [0, .9], [-.22, .3], [.22, .3]];
const FADED = .16;
let t = { x: 0, y: 0, z: 0 };   // personagem
// o: prop (ou null, para decoração); meshes: malhas da peça
// roof: a peça é o telhado desse ambiente (some de vez com o personagem dentro); room: a peça é conteúdo do ambiente e some com ele
export function addOccluder(o, meshes, { roof = null, room = null } = {}) {
  const box = new THREE.Box3(); for (const m of meshes) box.expandByObject(m); if (box.isEmpty() || (box.max.y < 1.6 && !room)) return null;
  if (o && o.piv) box.expandByScalar(1.2);   // porta: cabe o painel aberto
  // a: transparência da oclusão; op: a que vale (com a do ambiente)
  const k = { o, meshes, box, roof, room, low: box.max.y < 1.6, a: 1, op: 1, hide: false }; S.fadeList.push(k); if (o) (o.occ || (o.occ = [])).push(k); return k;
}
function hides(k) {
  let n = 0;
  for (const [sx, y] of BODY) {
    P.set(t.x + sx, t.y + y, t.z); D.subVectors(P, camera.position); const L = D.length(); D.divideScalar(L); ray.set(camera.position, D); ray.far = L - .25;
    if (!k.box.containsPoint(camera.position)) { if (!ray.ray.intersectBox(k.box, H) || H.distanceTo(camera.position) > ray.far) continue; }
    let hit = false; for (const m of k.meshes) if (!hit) hit = ray.intersectObject(m, true).some(h => h.object.visible && !h.object.isSprite && !h.object.userData.mark); if (hit) n++;
  }
  return n;
}
function setOpacity(k) {
  const see = k.op < .99;
  for (const r of k.meshes) { if ((k.roof || k.room) && !(k.o && r === k.o.ring)) r.visible = k.op > .01; r.traverse(m => {
    if (!m.material || m.userData.mark) return;
    if (!m.userData.own) { const q = m.material; m.userData.own = { tr: q.transparent, op: q.opacity, dw: q.depthWrite, sh: m.castShadow }; m.material = q.clone(); }
    const own = m.userData.own, tr = see || own.tr;
    // trocar "transparent" depois do primeiro desenho exige recompilar: sem isso o three ignora a opacidade e o prédio fica opaco
    if (m.material.transparent !== tr) { m.material.transparent = tr; m.material.needsUpdate = true; }
    m.material.opacity = own.op * k.op; m.material.depthWrite = own.dw && k.op > .9; if (k.roof) m.castShadow = own.sh && k.op > .5;
  }); }
}
let wait = 0;
export function updateOcclusion(dt, x, y, z) {
  t = { x, y, z }; wait -= dt; const check = wait <= 0; if (check) wait = .06;
  for (let i = S.fadeList.length - 1; i >= 0; i--) {
    const k = S.fadeList[i]; if (k.gone || (k.o && S.obsMap.get(k.o.id) !== k.o)) { if (k.op < 1) { k.op = 1; setOpacity(k); } S.fadeList.splice(i, 1); continue; }   // destruído ou derrubado: o que tomba volta a ser sólido
    if (check && k.o && k.o.yaw !== undefined) { k.box.makeEmpty(); for (const m of k.meshes) k.box.expandByObject(m); if (k.o === S.drive) k.hide = false; }   // carro anda; o que você dirige não some
    if (check && !k.low && !(k.o && k.o === S.drive)) {
      // só interessa o que está entre o personagem e a câmera (ela fica ao sul e acima)
      const b = k.box, near = b.max.z > z - .4 && b.min.z < camera.position.z + .5 && b.min.x < Math.max(x, camera.position.x) + 1 && b.max.x > Math.min(x, camera.position.x) - 1;
      const n = near ? hides(k) : 0; k.hide = n >= (k.hide ? 1 : 2);   // entra com dois pontos tapados, sai quando nenhum está: não pisca na quina
    }
    const tgt = k.roof && k.roof.in ? 0 : k.hide ? FADED : 1;
    if (k.a !== tgt) { k.a += (tgt - k.a) * Math.min(1, dt * (k.roof ? 7 : 12)); if (Math.abs(k.a - tgt) < .02) k.a = tgt; }
    const op = k.a * (k.room ? k.room.vis : 1); if (op === k.op) continue;
    k.op = op; setOpacity(k);
    if (k.o) k.o.op = Math.min(...k.o.occ.map(q => q.op));   // a mira ignora o que está translúcido
  }
}

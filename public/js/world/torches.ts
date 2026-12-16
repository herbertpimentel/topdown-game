// Lanterna na mão: o corpo da lanterna, o brilho na ponta e o facho no ar. A luz de verdade fica em render/lights.js.
import * as THREE from 'three';
import { S } from '../core/state.js';
import { mat } from '../render/materials.js';
import { glowTex } from './sockets.js';

export const LIT = 524288;   // marca do personagem com a lanterna acesa
const tube = new THREE.CylinderGeometry(.022, .022, .16, 8).rotateX(Math.PI / 2), head = new THREE.CylinderGeometry(.036, .026, .05, 10).rotateX(Math.PI / 2), L = 5;
const cone = new THREE.CylinderGeometry(.04, 1.35, L, 20, 1, true).rotateX(-Math.PI / 2).translate(0, 0, L / 2);
{ const p = cone.attributes.position, c = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) c.fill(Math.max(0, 1 - p.getZ(i) / L) ** 1.6, i * 3, i * 3 + 3); cone.setAttribute('color', new THREE.BufferAttribute(c, 3)); }
const add = { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }, beamM = new THREE.MeshBasicMaterial({ ...add, color: 0xffe9c4, opacity: .1, vertexColors: true, side: THREE.DoubleSide, fog: false }), glowM = new THREE.SpriteMaterial({ ...add, map: glowTex, color: 0xfff0d0, opacity: .9 });
function build() {
  const g = new THREE.Group(), b = new THREE.Mesh(tube, mat('#22262c')), h = new THREE.Mesh(head, mat('#3a4048')), s = new THREE.Sprite(glowM), f = new THREE.Mesh(cone, beamM);
  h.position.z = .1; s.position.z = f.position.z = .13; s.scale.setScalar(.34); f.renderOrder = 2; g.add(b, h, s, f); return g;
}
// presa embaixo do cano; com as mãos ocupadas ou sem arma, presa ao peito
export function updateTorches(dark) {
  beamM.opacity = .03 + .11 * dark;
  for (const c of S.charMap.values()) {
    const on = !!(c.flags & LIT) && !c.dead && !(c.flags & 16384); if (!on) { if (c.torch) c.torch.visible = false; continue; }
    const t = c.torch || (c.torch = build()), gun = c.gun && c.gun.visible, to = gun ? c.gunHold : c.A.chest; if (t.parent !== to) { to.add(t); t.position.set(...(gun ? [.045, -.005, .2] : [.16, .34, .2])); }
    t.visible = true;
  }
}

// O que o personagem tem na mão além de arma de fogo (kit, granada, pedra, arma branca) e o curativo: faixa, rolo e som.
import * as THREE from 'three';
import { S } from '../core/state.js';
import { DIM } from './avatar.js';
import { THROWS, MELEE } from '/shared/core.js';
import { has, spawn } from '../assets/library.js';
import { throwMesh } from '../fx/effects.js';
import { healSfx } from '../audio/sfx.js';
import { dv, pv } from '../audio/audio.js';
import { mat } from '../render/materials.js';

// tamanho e giro de cada um no punho (o antebraço aponta para -y)
const FIT = { med: [.3, 0, -.12, .05], grenade: [.17, 0, -.06, .03], rock: [.15, 0, -.06, .03], bottle: [.3, 0, -.04, .06], can: [.17, 0, -.06, .03] };
const meshOf = id => { const t = THROWS.findIndex(q => q.id === id); if (t >= 0) return throwMesh(t); const n = id === 'grenade' ? 'armas/granada' : 'itens/' + id; return has(n) ? spawn(n) : null; };
// id: o que passou a estar na mão. Arma de fogo e arma branca têm o seu próprio modelo (characterView, action)
export function holdItem(c, id) {
  c.item?.removeFromParent(); c.item = null; c.melHeld = MELEE[id] && id !== 'fist' ? id : null; const f = FIT[id], m = f && c.A.arms && meshOf(id); if (!m) return;
  const g = new THREE.Group(), b = new THREE.Box3().setFromObject(m), s = b.getSize(new THREE.Vector3()), q = b.getCenter(new THREE.Vector3()), k = f[0] / Math.max(s.x, s.y, s.z); m.position.sub(q); g.add(m); g.scale.setScalar(k); g.position.set(f[1], -DIM.fore + f[2], f[3]); g.rotation.x = Math.PI / 2; c.A.arms[1].el.add(g); c.item = g;
}

/* ---------- curativo ---------- */
const white = mat('#f3eee4'), red = mat('#d8392f'), bandG = new THREE.CylinderGeometry(.075, .068, 1, 12), rollG = new THREE.CylinderGeometry(.05, .05, .075, 12).rotateZ(Math.PI / 2), crossA = new THREE.BoxGeometry(.05, .016, .004), crossB = new THREE.BoxGeometry(.016, .05, .004);
function kit(c) {
  if (c.kit) return c.kit; const [AL, AR] = c.A.arms, band = new THREE.Mesh(bandG, white), roll = new THREE.Mesh(rollG, white), cross = new THREE.Group(); band.castShadow = true;
  cross.add(new THREE.Mesh(crossA, red), new THREE.Mesh(crossB, red)); cross.position.set(0, -DIM.fore * .55, .078); roll.position.set(0, -DIM.fore - .05, .05); AL.el.add(band, cross); AR.el.add(roll); return c.kit = { band, roll, cross };
}
// on: fazendo o curativo agora; k: 0..1. A faixa cresce enquanto enrola e fica um tempo no braço de quem terminou
export function stepBandage(c, on, k, dt) {
  if (on && !c.healS) c.healS = healSfx(dv(c.x, c.z), pv(c.x)) || { stop() { } }; if (!on && c.healS) { if (!(c.bandT > 0)) c.healS.stop(); c.healS = null; }
  if (!on && !c.kit) return; const q = kit(c); c.bandT = on ? 0 : (c.bandT || 0) - dt; const done = c.bandT > 0, g = on ? Math.max(0, Math.min(1, (k - .16) / .56)) : done ? 1 : 0;
  q.band.visible = g > .02; q.band.scale.y = .03 + .13 * g; q.band.position.y = -DIM.fore * .3 - .065 * g; q.cross.visible = on ? k > .84 : done; q.roll.visible = on && k > .06 && k < .86; q.roll.scale.setScalar(1 - .45 * g);
}
export const bandaged = c => { c.bandT = 25; };
export const dropHeld = c => { c.item?.removeFromParent(); c.item = null; };

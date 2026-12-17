// Objetos que saem do lugar (empurrados, carregados, arremessados): aplica o estado do servidor, refaz o empurrão previsto
// e desenha com suavidade. As regras são as de shared/carry.js. Um prop só ganha o grupo próprio (rig) quando se mexe.
import { S } from '../core/state.js';
import * as THREE from 'three';
import { PI, angDiff, setBase, turnProp, holdSpot, carryW, liftTime, clamp } from '/shared/core.js';
import { holdY } from '../characters/load.js';
import { R } from '../core/util.js';
import { C } from '../render/particles.js';
import { overWater } from '../fx/waterBlood.js';
import { puff, plopFx } from '../fx/effects.js';
import { marksOn } from '../fx/marks.js';
import { thudSfx, dragSfx, dropSfx } from '../audio/sfx.js';
import { dv, pv } from '../audio/audio.js';
import { roomOf } from './roofs.js';

const movers = new Set(), H = PI / 2;
export const resetMovables = () => movers.clear();
// junta as malhas do prop num grupo com a origem no centro da base: daí em diante só o grupo se mexe
export function rigProp(o) {
  if (o.rig) return o.rig;
  const g = o.rig = new THREE.Group(); g.position.set(o.x, o.y0, o.z); S.world.add(g); g.updateMatrixWorld(true);
  for (const m of [...o.meshes, ...marksOn(o)]) g.attach(m); o.meshes = [g];
  o.sx = o.x; o.sz = o.z; o.vis = { x: o.x, y: o.y0, z: o.z, yaw: 0 }; o.off = { x: 0, y: 0, z: 0, yaw: 0 }; o.boxAt = { x: o.x, y: o.y0, z: o.z }; movers.add(o); return g;
}
// prop que já tinha sido girado quando você entrou: o modelo é montado como era no começo e o grupo dá as voltas
export function rigTurned(o, turn) { rigProp(o); turnProp(o, turn); o.vis.yaw = turn * H; }

// linhas do snapshot: [id, x, z, base, quem carrega (-1 no ar), quartos de volta]
export function syncProps(rows) {
  for (const o of movers) if (o.local && !o.held) { o.x = o.sx; o.z = o.sz; o.local = false; o.jump = true; }   // volta ao que o servidor disse; as entradas pendentes refazem o empurrão
  for (const [id, x, z, y, held, turn, attachmentYaw] of rows || []) {
    const o = S.obsMap.get(id); if (!o) continue; rigProp(o);
    o.x = o.sx = x; o.z = o.sz = z; setBase(o, y); if (held > 0 && o.held !== held) { const c = S.charMap.get(held); o.grab = o.vis.yaw - (c ? c.ang : 0); o.ha = c ? c.ang : 0; o.ease = { t: 0, T: liftTime(o) }; }   // pesado demora mais para sair do chão
    if (o.held > 0 && !(held > 0)) {
      const c = S.charMap.get(o.held), W = carryW(o);
      if (held) { o.ease = { t: 0, T: .1 }; if (c) { c.actN = 'heave'; c.actD = .3 + .25 * W; c.actT = 0; c.heaveW = W; } }   // arremessou
      else { o.ease = { t: 0, T: .2 + .25 * W }; if (c) { c.putO = o; c.putT = o.ease.T; } }                                // pousou
    }
    o.kick = null; o.held = held; turnProp(o, (turn - (o.turn || 0)) & 3); if (attachmentYaw !== undefined) o.attachmentYaw = attachmentYaw; o.jump = true;
  }
}
// personagens que seguram o que eu empurro (a mesma regra do servidor)
export const bodies = () => [...S.charMap.values()].filter(c => c.id !== S.myChar && !(c.flags & 16384));
// empurrão previsto num passo do meu jogador
export function pushedLocal(o) { if (o) { rigProp(o); o.local = true; } }

// arremessado, balança na direção em que vai, e assenta quando para
const AX = new THREE.Vector3(), RQ = new THREE.Quaternion();
function rock(o, dt) {
  const v = o.vis, w = o.rk || (o.rk = { x: v.x, z: v.z, a: 0, ph: 0, ux: 0, uz: 1 }), dx = v.x - w.x, dz = v.z - w.z, sp = dt > 0 ? Math.hypot(dx, dz) / dt : 0; w.x = v.x; w.z = v.z;
  const air = o.held === -1 || o.kick; if (air && sp > 1) { w.ux = dx / (sp * dt); w.uz = dz / (sp * dt); w.ph += dt * 11; } const tgt = air ? clamp(sp * .05, 0, .5) : 0; w.a += (tgt - w.a) * Math.min(1, dt * 9); if (w.a < .004) { w.a = w.ph = 0; return; }
  const a = w.a * Math.sin(w.ph); o.rig.quaternion.premultiply(RQ.setFromAxisAngle(AX.set(w.uz, 0, -w.ux), a)); o.rig.position.y += Math.abs(Math.sin(a)) * Math.max(o.w, o.d) / 2;
}
export function updateMovables(dt) {
  const k = Math.exp(-dt * 14);
  for (const o of movers) {
    if (S.obsMap.get(o.id) !== o) { movers.delete(o); continue; }
    let { x, z } = o, y = o.y0, yaw = o.parentId ? o.attachmentYaw || 0 : (o.turn || 0) * H; const c = o.held > 0 ? S.charMap.get(o.held) : null, f = o.off, v = o.vis;
    if (o.kick) { const K = o.kick; K.t += dt; if (K.t > .5) { o.kick = null; o.jump = true; } else { x += K.vx * K.t; y += Math.max(0, K.vy * K.t - 10 * K.t * K.t); z += K.vz * K.t; } }   // pancada do meu carro, até o servidor confirmar
    if (c) {   // nas mãos: o pesado custa a acompanhar o giro do corpo e balança com o passo
      const W = carryW(o), A = c.A; o.ha += angDiff(c.ang, o.ha) * (1 - Math.exp(-dt * (26 - 17 * W))); o.ha = c.ang - clamp(angDiff(c.ang, o.ha), -.45, .45);
      const h = holdSpot(c, o.ha, o), sw = A.ldSway || 0, near = .17;   // na mão, encostado no corpo (a distância da regra é a folga para soltar)
      x = h.x - Math.sin(o.ha) * near + Math.cos(c.ang) * sw; y = (c.y || 0) + holdY(o) + (A.ldBob || 0) + (c.flags & 32 ? -.25 : 0); z = h.z - Math.cos(o.ha) * near - Math.sin(c.ang) * sw; yaw = o.ha + o.grab;
    }
    const E = o.ease, left = E ? 1 - (q => q * q * (3 - 2 * q))(Math.min(1, E.t / E.T)) : 1;   // levantar e pousar: começa e termina devagar
    if (o.jump) { o.jump = false; f.x = v.x - x; f.y = v.y - y; f.z = v.z - z; f.yaw = angDiff(v.yaw, yaw); if (Math.hypot(f.x, f.y, f.z) > 4) f.x = f.y = f.z = 0; if (E && left > .05) for (const a of ['x', 'y', 'z', 'yaw']) f[a] /= left; }   // o salto vira um deslocamento que some
    let m = 1; if (E) { E.t += dt; const q = Math.min(1, E.t / E.T); m = 1 - q * q * (3 - 2 * q); if (q >= 1) { o.ease = null; f.x = f.y = f.z = f.yaw = 0; } } else for (const a of ['x', 'y', 'z', 'yaw']) f[a] *= k;
    const mv = Math.hypot(x + f.x * m - v.x, z + f.z * m - v.z); v.x = x + f.x * m; v.y = y + f.y * m; v.z = z + f.z * m; v.yaw = yaw + f.yaw * m;
    o.rig.position.set(v.x, v.y, v.z); o.rig.rotation.set(0, v.yaw, 0); rock(o, dt); o.rig.visible = !c || c.g.visible;
    // a caixa da oclusão e o ambiente a que o objeto pertence acompanham
    if (o.occ) { const b = o.boxAt, d = new THREE.Vector3(v.x - b.x, v.y - b.y, v.z - b.z); if (d.lengthSq() > 1e-6) { for (const q of o.occ) { q.box.translate(d); if (q.room) q.room = roomOf(o) || null; } o.boxAt = { x: v.x, y: v.y, z: v.z }; } }
    // arrastando no chão: raspa e levanta poeira
    if (!o.held && !o.ease && mv > .004 && (o.scrape = (o.scrape || 0) + mv) > .32) { o.scrape = 0; dragSfx(dv(v.x, v.z), pv(v.x)); puff(v.x + R(-.5, .5) * o.w, v.y + .08, v.z + R(-.5, .5) * o.d, 1, C.dust0, C.dust1, .2, .8, .6, .3, .4); }
  }
  for (const q of S.fireMap.values()) { const o = q.o && S.obsMap.get(q.o); if (o && o.rig) { q.x = o.vis.x; q.z = o.vis.z; } }   // o fogo anda com o objeto
}
// bateu no chão ou em alguma coisa
export function bumpFx(id, x, z, v, y) {
  const o = S.obsMap.get(id), d = dv(x, z); if (overWater(x, z, y, o)) return plopFx(x, z, o ? Math.max(o.w, o.d) / 2 : .4, v); thudSfx(o ? o.m : 'wood', d, pv(x)); dropSfx(v, d, pv(x)); if (v > 3) puff(x, y + .1, z, 4, C.dust0, C.dust1, .3, 1.2, .8, .4, 1.2);
}

// Atualização dos efeitos a cada quadro (partículas, cápsulas, decalques).
import { S } from '../core/state.js';
import { casingSfx, vestSfx } from '../audio/sfx.js';
import { R, isTouch } from '../core/util.js';
import { fl } from '../render/lights.js';
import { FX, SM, C } from '../render/particles.js';
import { decal, ICHOR, plopFx, waterFall } from './effects.js';
import { ichorMats } from '../render/textures.js';
import { updateGunFx } from './gunFx.js';
import { WATER } from '/shared/core.js';
import { updateWaterBlood } from './waterBlood.js';
import { updateMarks } from './marks.js';
import { updateGore } from '../characters/gore.js';
import { dv, pv } from '../audio/audio.js';
import { view } from '../net/net.js';

let casN = 0; setInterval(() => casN = 0, 1000);
function updateFx(dt) {
  updateGunFx(dt); updateMarks(dt); updateGore(dt); updateWaterBlood(dt);
  for (let i = S.tracers.length - 1; i >= 0; i--) { const t = S.tracers[i]; t.t -= dt; t.m.material.opacity = Math.max(0, t.t / t.d); if (t.t <= 0) { S.world.remove(t.m); t.m.material.dispose(); S.tracers.splice(i, 1); } }
  for (let i = S.parts.length - 1; i >= 0; i--) {
    const p = S.parts[i], m = p.m, y0 = m.position.y; p.vy -= 18 * dt; m.position.x += p.vx * dt; m.position.y += p.vy * dt; m.position.z += p.vz * dt; m.rotation.x += p.sx * dt; m.rotation.z += p.sz * dt;
    if (p.k !== 'blood') waterFall(p, m.position, y0, p.k === 'helmet' ? .16 : Math.max(.04, Math.min(.2, Math.max(m.scale.x, m.scale.y, m.scale.z) / 2)));
    const fl = p.k === 'blood' && p.fl < 0 ? WATER.level : p.fl || 0, fy = fl + (p.k === 'casing' ? .025 : p.k === 'blood' ? .02 : p.k === 'helmet' ? .03 : Math.min(m.scale.x, m.scale.y, m.scale.z) / 2);
    if (m.position.y < fy) {
      if (p.k === 'blood') { if (Math.random() < .35) { S.FY = fl; decal(m.position.x, m.position.z, R(.12, .3), false, m.material === ICHOR ? ichorMats : undefined); S.FY = 0; } S.world.remove(m); S.parts.splice(i, 1); continue; }
      if (p.k === 'casing' && !p.snd && casN < 8) { p.snd = 1; casN++; casingSfx(p.shell, Math.min(1, -p.vy / 6), dv(m.position.x, m.position.z), pv(m.position.x)); }
      if (p.k === 'helmet' && !p.snd) { p.snd = 1; vestSfx(dv(m.position.x, m.position.z) + 8, pv(m.position.x)); }
      m.position.y = fy; p.vy = -p.vy * .32; p.vx *= .55; p.vz *= .55; p.sx *= .5; p.sz *= .5;
      if (Math.abs(p.vy) < .9 && Math.hypot(p.vx, p.vz) < .6) { m.rotation.x = 0; m.rotation.z = 0; m.position.y = fl + (p.k === 'casing' ? .02 : p.k === 'helmet' ? 0 : m.scale.y / 2); S.parts.splice(i, 1); p.dieAt = performance.now() + (p.k === 'casing' ? R(4, 6) : R(9, 12)) * 1000; p.s0 = m.scale.clone(); S.rested.push(p); if (S.rested.length > (isTouch ? 120 : 260)) { const q = S.rested.shift(); S.world.remove(q.m); } }
    }
  }
  // o que parou no chão (cápsulas, entulho) some depois de um tempo: encolhe e sai da cena
  const nowMs = performance.now();
  for (let i = S.rested.length - 1; i >= 0; i--) { const p = S.rested[i], left = (p.dieAt - nowMs) / 1000; if (!(left < .4)) continue; if (left <= 0) { S.world.remove(p.m); S.rested.splice(i, 1); continue; } p.m.scale.copy(p.s0).multiplyScalar(left / .4); }
  // segurança: nada fica voando para sempre
  if (S.parts.length > 400) for (const q of S.parts.splice(0, S.parts.length - 400)) S.world.remove(q.m);
  for (let i = S.grows.length - 1; i >= 0; i--) { const g = S.grows[i]; g.t += dt * .35; const s = Math.min(1, .1 + g.t); g.m.scale.set(s, 1, s); if (g.t >= .9) S.grows.splice(i, 1); }
  for (let i = S.rings.length - 1; i >= 0; i--) { const r = S.rings[i]; r.t += dt; const k = r.t / r.dur; r.m.scale.setScalar(.5 + r.r * Math.sqrt(k)); r.m.material.opacity = r.op * (1 - k); if (k >= 1) { S.world.remove(r.m); r.m.geometry.dispose(); r.m.material.dispose(); S.rings.splice(i, 1); } }
  let best = null, bd = 1e9;
  for (const f of S.fireMap.values()) {
    const d = Math.hypot(f.x - view.x, f.z - view.z); if (d < bd) { bd = d; best = f; } if (d > 40) continue;
    f.acc = (f.acc || 0) + dt;
    while (f.acc > .035) {
      f.acc -= .035; FX.emit(f.x + R(-.7, .7) * f.s * 1.6, R(.3, 1.6), f.z + R(-.7, .7) * f.s * 1.6, R(-.3, .3), R(1.5, 3), R(-.3, .3), R(.3, .6), R(.5, .9) * f.s, .2, C.fire0, C.fire1, .9, 1);
      if (Math.random() < .4) SM.emit(f.x + R(-.5, .5), 1.6, f.z + R(-.5, .5), R(-.3, .3), R(1, 2), R(-.3, .3), R(1.5, 2.8), .6 * f.s, R(2, 3) * f.s, C.smoke0, C.smoke1, .5, .5, -.4);
      if (Math.random() < .1) FX.emit(f.x, 1.5, f.z, R(-1, 1), R(2, 4), R(-1, 1), R(.6, 1.2), .1, .04, C.spark0, C.spark1, 1, .3, 2);
    }
  }
  if (best && bd < 30) { fl.position.set(best.x, 2, best.z); fl.intensity = 8 + Math.random() * 5; } else fl.intensity = 0;
  for (const g of S.gMap.values()) { g.t += dt; const p = g.m.position; g.ring.position.x = p.x; g.ring.position.z = p.z; g.ring.material.opacity = (.25 + .25 * Math.sin(g.t * (12 + g.t * 14))) * (p.y < 1 ? 1 : .4); if (!g.thr && p.y > .3 && Math.random() < .5) SM.emit(p.x, p.y, p.z, 0, 0, 0, .5, .1, .35, C.trail0, C.trail1, .35); }
  for (const r of S.rMap.values()) { const p = r.m.position, a = r.m.rotation.y, dx = Math.sin(a), dz = Math.cos(a); for (let k = 0; k < 2; k++) SM.emit(p.x - dx * R(.3, .9), 1.2, p.z - dz * R(.3, .9), R(-.4, .4), R(-.1, .3), R(-.4, .4), R(1.6, 2.8), .35, R(1.6, 2.6), C.trail0, C.trail1, .55, 1.5, -.15); FX.emit(p.x - dx * .35, 1.2, p.z - dz * .35, -dx * 3, 0, -dz * 3, .08, .6, .25, C.fire0, C.fire1, 1); }
  for (const p of S.pickMap.values()) {
    if (p.toss) {
      const q = p.toss, k = Math.min(1, (q.t += dt) / .5); p.ring.visible = k >= 1; p.item.rotation.z = k < 1 ? q.r * (1 - k) : 0;
      p.g.position.set(q.x + (p.x - q.x) * k, p.y, q.z + (p.z - q.z) * k); p.item.position.y = p.lift + 1.1 * (1 - k) + Math.sin(k * Math.PI) * .7; p.item.rotation.y += dt * 7; if (k > .6 && !q.wet && p.y < -.1) { q.wet = 1; plopFx(p.x, p.z, .18); } if (k >= 1) p.toss = null; continue;
    }
    p.t += dt; p.ring.material.opacity = .35 + .3 * Math.sin(p.t * 4); p.item.position.y = p.lift + .05 + .05 * Math.sin(p.t * 3); p.item.rotation.y += dt * .8; }
  FX.update(dt); SM.update(dt);
}
// prévia da granada: arco pontilhado + área da explosão no ponto de queda

export { updateFx };

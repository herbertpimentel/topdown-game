// Peças da narrativa no cenário: teclado, alavanca, quadro de força, bilhetes e o cadeado das portas trancadas.
// O modelo é o do prefab; aqui fica só o que se mexe ou acende quando a parte muda de estado.
import { S } from '../core/state.js';
import * as THREE from 'three';
import { PI } from '/shared/core.js';
import { wAdd } from '../world/worldState.js';
import { movePart } from '../world/openables.js';
import { sparks, puff } from '../fx/effects.js';
import { C } from '../render/particles.js';
import { dv, pv } from '../audio/audio.js';
import { unlockSfx, powerSfx } from '../audio/sfx.js';
import { storyModel } from './models.js';

const node = (g, n) => g.getObjectByName(n), show = (g, n, v) => { const q = node(g, n); if (q) q.visible = v; };
// pose de 0 (repouso) a 1 (usado, ligado), por modelo
const POSES = {
  alavanca: g => a => { node(g, 'cabo').rotation.x = -.55 + a * 1.15; },
  teclado: g => a => { show(g, 'luz_on', a > .5); show(g, 'luz_off', a <= .5); },
  quadro_forca: g => a => { show(g, 'fusivel', a > .5); show(g, 'luz_on', a > .5); show(g, 'luz_off', a <= .5); }
};
export function buildGadget(o, L) {
  const g = storyModel(o.model, o.tint || null); if (!g) return;
  g.position.set(o.x, o.y0, o.z); g.rotation.y = -o.rot * PI / 2; wAdd(g); L.push(g);
  const P = POSES[o.model]; if (P) { const pose = P(g); pose(0); movePart(o, 0, pose); }
}
// cadeado na ponta da folha, dos dois lados (a tranca eletrônica, lock 2, não tem: quem mostra é o teclado)
export function padlock(o) {
  if (o.lock !== 1 || !o.piv) return; const hz = o.w > o.d, len = hz ? o.w : o.d, g = new THREE.Group(); o.padlock = g; g.position.y = 1.1; g.position[hz ? 'x' : 'z'] = -o.hinge * (len - .3);
  for (const s of [-1, 1]) { const m = storyModel('cadeado'); if (!m) return; m.scale.setScalar(1.5); m.position[hz ? 'z' : 'x'] = s * .14; m.rotation.y = hz ? (s > 0 ? 0 : PI) : s * PI / 2; g.add(m); }
  o.piv.add(g);
}
export function unlocked(id) {
  const o = S.obsMap.get(id); if (!o) return; o.lock = 0; unlockSfx(dv(o.x, o.z), pv(o.x)); if (!o.padlock) return;
  o.padlock.removeFromParent(); o.padlock = null; puff(o.x, 1.1, o.z, 4, C.dust0, C.dust1, .2, .7, .5, .4, .8);
}
// algo ligou: faíscas
export function powerFx(x, z) { for (let i = 0; i < 4; i++) sparks(x + (i - 1.5) * .8, 1.4, z, 0, -.5, 12); powerSfx(dv(x, z), pv(x)); S.shake = Math.min(1, S.shake + .25); }

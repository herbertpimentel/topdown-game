// Gestos de comunicação (evento 'an'): o braço esquerdo, que está livre, sinaliza por cima da pose normal.
import { S } from '../core/state.js';

// código do servidor -> [duração, pose(t 0..1) = [ombro x, ombro z, cotovelo x]]
const GEST = {
  1: [.8, () => [-1.5, .12, -.05]],                                             // aponta
  2: [.9, t => [-2.55, .35 + Math.sin(t * 22) * .28, -.5]],                     // chama o grupo, braço no alto
  3: [.5, t => [t < .5 ? -2.4 * t * 2 : -2.4 + (t - .5) * 3, .2, -.5]]          // armar o arremesso
};
export function gesture(c, code) { if (GEST[code] && !c.dead && !c.downMode) { c.gest = code; c.gestT = 0; } }
export function applyGesture(c, dt) {
  if (!c.gest) return; const [dur, pose] = GEST[c.gest], t = (c.gestT += dt) / dur; if (t >= 1 || c.downMode) { c.gest = 0; return; }
  const AL = c.A.arms[0]; if (!AL || (c.gone || 0) & 2) return; const k = Math.min(1, t * 7, (1 - t) * 5), [x, z, e] = pose(t);
  const a = AL.sh.rotation, b = AL.el.rotation; a.set(a.x + (x - a.x) * k, a.y * (1 - k), a.z + (z - a.z) * k); b.set(b.x + (e - b.x) * k, b.y * (1 - k), b.z * (1 - k));
}

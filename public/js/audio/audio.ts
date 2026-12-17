// Áudio: inicialização e distância até quem ouve (os sons ficam em sfx.js).
import { initSfx, explosionSfx, engineSound } from './sfx.js';
import { view } from '../net/net.js';

let AC = null;
function initAudio() {
  try {
    AC = new (window.AudioContext || window.webkitAudioContext)(); initSfx(AC);
    if (AC.state === 'suspended') { const resume = () => { if (AC?.state === 'suspended') AC.resume(); }; window.addEventListener('pointerdown', resume, { once: true }); window.addEventListener('keydown', resume, { once: true }); }
  } catch (e) { AC = null; }
}
const dv = (x, z) => Math.hypot(x - view.x, z - view.z), pv = x => (x - view.x) / 12;
const boom = explosionSfx;

export { engineSound, initAudio, dv, pv, boom };

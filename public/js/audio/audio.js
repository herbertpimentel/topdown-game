// Áudio: inicialização e sons posicionais simples (os sons gravados ficam em sfx.js).
import { initSfx, explosionSfx } from './sfx.js';
import { R } from '../core/util.js';
import { view } from '../net/net.js';

/* ---------- áudio ---------- */
let AC = null, noise = null;
function initAudio() { try { AC = new (window.AudioContext || window.webkitAudioContext)(); const n = AC.sampleRate * .6 | 0; noise = AC.createBuffer(1, n, AC.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 3; initSfx(AC); } catch (e) { AC = null; } }
const dv = (x, z) => Math.hypot(x - view.x, z - view.z), pv = x => (x - view.x) / 12;
function sound(sd, dist) {
  if (!AC || !sd) return; const vol = sd[0] * Math.max(0, 1 - dist / 45); if (vol < .03) return;
  const s = AC.createBufferSource(); s.buffer = noise; s.playbackRate.value = sd[2] * R(.9, 1.1); const f = AC.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = sd[1];
  const g = AC.createGain(); g.gain.value = vol * .5; s.connect(f).connect(g).connect(AC.destination); s.start(); s.stop(AC.currentTime + .6);
}
function boom(dist, big = 1) {
  if (!AC) return; if (explosionSfx(dist, big)) { if (dist < 25) { const t = AC.currentTime, o = AC.createOscillator(), og = AC.createGain(); o.frequency.setValueAtTime(70, t); o.frequency.exponentialRampToValueAtTime(25, t + .5); og.gain.setValueAtTime(.6 * Math.max(0, 1 - dist / 25) * big, t); og.gain.exponentialRampToValueAtTime(.001, t + .6); o.connect(og).connect(AC.destination); o.start(); o.stop(t + .65); } return; } const vol = Math.min(1.3, Math.max(0, 1 - dist / 60) * big); if (vol < .03) return; const t = AC.currentTime;
  const s = AC.createBufferSource(); s.buffer = noise; s.playbackRate.value = .28; const f = AC.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 700; const g = AC.createGain(); g.gain.value = vol * 1.1; s.connect(f).connect(g).connect(AC.destination); s.start();
  const o = AC.createOscillator(), og = AC.createGain(); o.frequency.setValueAtTime(90, t); o.frequency.exponentialRampToValueAtTime(28, t + .5); og.gain.setValueAtTime(vol * .9, t); og.gain.exponentialRampToValueAtTime(.001, t + .6); o.connect(og).connect(AC.destination); o.start(); o.stop(t + .65);
}

export { initAudio, dv, pv, sound, boom };

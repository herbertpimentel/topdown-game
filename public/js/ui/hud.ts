// HUD: vida, munição, ECG/BPM, avisos e marcadores.
import { S } from '../core/state.js';
import * as THREE from 'three';
import { WD, ORDER, BAG, gearName, PI, carSpeed, specOf, val } from '/shared/core.js';
import { $ } from '../core/util.js';
import { camera } from '../render/renderer.js';
import { nameEls } from '../world/worldState.js';
import { view, teamKills, pred } from '../net/net.js';
import { roofed } from '../world/roofs.js';
import { handId, countOf, summary } from './gear.js';

/* ---------- hud ---------- */
const ecg = $('ecg'), ex = ecg.getContext('2d'); ecg.width = 192; ecg.height = 52; const ecgBuf = new Array(96).fill(0); let ecgPh = 0, ecgAcc = 0;
function wave(p) { if (p < .06) return Math.sin(p / .06 * PI) * .12; if (p < .1) return 0; if (p < .12) return -.18; if (p < .15) return 1; if (p < .18) return -.32; if (p < .3) return 0; if (p < .4) return Math.sin((p - .3) / .1 * PI) * .22; return 0; }
let toastT = 0; function toast(t) { $('toast').textContent = t; $('toast').style.opacity = 1; toastT = 1.8; }
const hudC = {}; const set = (id, v) => { if (hudC[id] !== v) { hudC[id] = v; $(id).textContent = v; } };
const v3 = new THREE.Vector3();
function toScreen(x, y, z) { v3.set(x, y, z).project(camera); return [(v3.x + 1) / 2 * innerWidth, (1 - v3.y) / 2 * innerHeight]; }
S.stress = 0; S.bpm = 72; S.hurtV = 0; S.shake = 0; S.hitstop = 0; S.flashV = 0; S.hitmark = 0; S.killmark = 0; S.sector = 0; S.maxSector = 0; S.localCd = 0; S.wasFiring = false; S.lastShot = -1e9;
function hud(dt) {
  const prev = ecgPh; ecgPh = (ecgPh + S.bpm / 60 * dt) % 1; if (ecgPh < prev) $('heart').style.transform = 'scale(1.25)'; else if (ecgPh > .12) $('heart').style.transform = '';
  ecgAcc += dt * 70; while (ecgAcc >= 1) { ecgAcc--; ecgBuf.shift(); ecgBuf.push(wave(ecgPh)); }
  ex.clearRect(0, 0, 192, 52); ex.strokeStyle = 'rgba(255,240,235,.9)'; ex.lineWidth = 2.4; ex.beginPath(); ecgBuf.forEach((v, i) => { const x = i * 2, y = 32 - v * 24; i ? ex.lineTo(x, y) : ex.moveTo(x, y); }); ex.stroke();
  set('bpm', String(Math.round(S.bpm))); set('rnd', String(S.sector + 1)); set('kil', String(teamKills));
  if (S.me) {
    const inv = S.me[9], w = inv[S.me[8]] || inv[0], id = handId(), gun = !!WD[id], heal = S.me[40];
    set('hpv', String(S.me[7])); set('wn', gearName(id)); set('am', gun ? S.me[10] >= 0 ? '…' : String(w[1]) : BAG[id] ? String(countOf(id)) : ''); set('res', gun ? '/ ' + (w[2] < 0 ? '∞' : w[2]) : BAG[id] ? 'de ' + BAG[id].max : ''); set('gn', summary());
    if (S.drive && S.me[27]) { { const n = specOf(S.drive).n; set('wn', n[0].toUpperCase() + n.slice(1) + ' ' + S.me[27][6] + '%'); }; set('am', String(Math.round(Math.abs(carSpeed(S.drive)) * 3.6))); set('res', 'km/h'); set('gn', 'E sai'); }
    const chip = $('chip');
    chip.className = heal >= 0 ? 'heal' : '';
    if (!S.me[13] && heal >= 0) { const p = toScreen(view.x, 0, view.z); chip.style.display = 'block'; chip.style.transform = `translate(${p[0] + 28}px,${p[1] + 6}px)`; chip.innerHTML = 'Fazendo curativo<i style="width:' + Math.round(heal * 100) + '%"></i>'; }
    else if (!S.me[13] && gun && !S.drive && !S.me[28] && (S.me[10] >= 0 || w[1] === 0)) { const p = toScreen(view.x, 0, view.z); chip.style.display = 'block'; chip.style.transform = `translate(${p[0] + 28}px,${p[1] + 6}px)`; chip.innerHTML = S.me[10] >= 0 ? 'Recarregando<i style="width:' + Math.round(S.me[10] * 100) + '%"></i>' : '<b>0</b>Recarregar'; }
    else if (S.me[13]) { const p = toScreen(view.x, 0, view.z); chip.style.display = 'block'; chip.style.transform = `translate(${p[0] - 50}px,${p[1] + 20}px)`; chip.textContent = 'Voltando em ' + Math.ceil(S.me[14]) + 's'; }
    else chip.style.display = 'none';
    $('hurt').style.opacity = Math.min(1, S.hurtV + (1 - S.me[7] / val(pred, 'corpo', 'vida', 100)) * .45);
  }
  $('flash').style.opacity = S.flashV; $('xh').className = S.killmark > 0 ? 'kill' : S.hitmark > 0 ? 'hit' : '';
  if (toastT > 0) { toastT -= dt; if (toastT <= 0) $('toast').style.opacity = 0; }
  for (let i = S.labels.length - 1; i >= 0; i--) {
    const L = S.labels[i]; L.t -= dt; if (L.t <= 0 || (L.f && L.f.dead)) { L.el.remove(); S.labels.splice(i, 1); continue; }
    const x = L.f ? L.f.x : L.x, z = L.f ? L.f.z : L.z, ally = L.f && L.f.kind === 0;
    L.el.style.visibility = !ally && (L.f && L.f.seen === false || roofed(x, L.f ? (L.f.y || 0) + 1 : 1, z)) ? 'hidden' : 'visible';   // telhado fechado também cala o balão
    const p = toScreen(x, 2.2 + (1 - L.t / L.d) * .6, z); L.el.style.transform = `translate(${p[0]}px,${p[1]}px) translate(-50%,-100%)`; L.el.style.opacity = Math.min(1, L.t / .3);
  }
  for (const el of nameEls.values()) { const c = S.charMap.get(el.cid); if (!c || c.dead) { el.style.display = 'none'; continue; } el.style.display = 'block'; const p = toScreen(c.x, 1.9, c.z); el.style.transform = `translate(${p[0]}px,${p[1]}px) translate(-50%,-100%)`; }
}

export { toast, v3, toScreen, hud };

// Ambiente: hora do dia, clima (neblina, chuva, tempestade com raios) e postes acesos.
import { S } from '../core/state.js';
import * as THREE from 'three';
import { R, isTouch } from '../core/util.js';
import { renderer, scene } from './renderer.js';
import { sun, SUN_DIR, spot, head2, lamp, mates } from './lights.js';
import { SM, C } from './particles.js';
import { thunderSfx } from '../audio/sfx.js';
import { atmosphereExposure, atmosphereFog, validateAtmosphere } from '/shared/atmosphere.js';

/* ---------- ambiente: hora do dia e clima ---------- */
// Presets por hora; entre eles tudo é interpolado, então dá para girar o relógio ou mudar o clima em tempo real.
const ENV_KEYS = [
  { h: 0, sky: '#4c5c94', gnd: '#1c1822', hemi: .9, sun: '#a4b8ff', sunI: 1.15, dir: [.5, 1.4, .6], bg: '#0e1120', fog: '#141a2a', fogN: 24, fogF: 62, exp: 1.3, torch: 9 },
  { h: 4.5, sky: '#4c5c94', gnd: '#1c1822', hemi: .9, sun: '#a4b8ff', sunI: 1.15, dir: [.5, 1.4, .6], bg: '#0e1120', fog: '#141a2a', fogN: 24, fogF: 62, exp: 1.3, torch: 9 },
  { h: 6.5, sky: '#e8b9c8', gnd: '#5a4a52', hemi: 1, sun: '#ffb89a', sunI: 2.1, dir: [1, .55, -.35], bg: '#6b5a70', fog: '#8a7080', fogN: 32, fogF: 80, exp: 1.08, torch: 1 },
  { h: 12, sky: '#d4e6ff', gnd: '#7c6c5a', hemi: 1.35, sun: '#fff3dc', sunI: 3.1, dir: [-.35, 1.7, -.45], bg: '#a6c0dc', fog: '#bccbd8', fogN: 45, fogF: 100, exp: 1.08, torch: 0 },
  { h: 17.5, sky: '#c9b3e8', gnd: '#6a4a36', hemi: 1.25, sun: '#ffb36b', sunI: 3.1, dir: [-1, 1.05, -.55], bg: '#3a2a22', fog: '#4a3428', fogN: 38, fogF: 75, exp: 1.15, torch: 2.2 },
  { h: 19.5, sky: '#6a4f8a', gnd: '#2a1c22', hemi: .75, sun: '#ff7a4a', sunI: 1.3, dir: [-1, .45, -.3], bg: '#1e1420', fog: '#2a1c26', fogN: 28, fogF: 65, exp: 1.18, torch: 6 },
  { h: 21, sky: '#4c5c94', gnd: '#1c1822', hemi: .9, sun: '#a4b8ff', sunI: 1.15, dir: [.5, 1.4, .6], bg: '#0e1120', fog: '#141a2a', fogN: 24, fogF: 62, exp: 1.3, torch: 9 },
  { h: 24, sky: '#4c5c94', gnd: '#1c1822', hemi: .9, sun: '#a4b8ff', sunI: 1.15, dir: [.5, 1.4, .6], bg: '#0e1120', fog: '#141a2a', fogN: 24, fogF: 62, exp: 1.3, torch: 9 }
];
const WEATHER = {
  clear: { n: 'Céu limpo', fog: 1, sun: 1, hemi: 1, rain: 0, tint: null },
  fog: { n: 'Neblina', fog: .4, sun: .55, hemi: .95, rain: 0, tint: '#9aa0a8' },
  wet: { n: 'Pós-chuva', fog: .95, sun: .85, hemi: 1.05, rain: .12, tint: null },
  rain: { n: 'Chuva', fog: .6, sun: .4, hemi: .8, rain: 1, tint: '#5a6470' },
  storm: { n: 'Tempestade', fog: .45, sun: .25, hemi: .65, rain: 1.8, tint: '#3c4450', lightning: 1 }
};
const envState = { hour: 17.5, weather: 'clear', atmosphere: null }, envCur = {}, envTmp = new THREE.Color(), envTmp2 = new THREE.Color();
function envTarget(hour, weather, atmosphere = null) {
  hour = ((hour % 24) + 24) % 24; let i = 0; while (i < ENV_KEYS.length - 2 && ENV_KEYS[i + 1].h <= hour) i++;
  const A = ENV_KEYS[i], B = ENV_KEYS[i + 1], k = (hour - A.h) / Math.max(1e-3, B.h - A.h), W = WEATHER[weather] || WEATHER.clear, T = {};
  const col = key => { envTmp.set(A[key]).lerp(envTmp2.set(B[key]), k); if (W.tint && (key === 'fog' || key === 'bg' || key === 'sky')) envTmp.lerp(envTmp2.set(W.tint), key === 'sky' ? .25 : .45 * Math.min(1, A.hemi + .3)); return envTmp.clone(); };
  for (const key of ['sky', 'gnd', 'sun', 'bg', 'fog']) T[key] = col(key);
  for (const key of ['hemi', 'sunI', 'fogN', 'fogF', 'exp', 'torch']) T[key] = A[key] + (B[key] - A[key]) * k;
  T.dir = new THREE.Vector3(...A.dir).lerp(new THREE.Vector3(...B.dir), k).normalize();
  T.sunI *= W.sun; T.hemi *= W.hemi; T.fogN *= W.fog; T.fogF *= .5 + .5 * W.fog; T.rain = W.rain; T.lightning = W.lightning || 0;
  if (atmosphere && validateAtmosphere(atmosphere)) {
    if (atmosphere.color) T.bg.set(atmosphere.color);
    if (atmosphere.fogColor || atmosphere.color) T.fog.set(atmosphere.fogColor || atmosphere.color);
    const f = atmosphereFog(T.fogN, T.fogF, atmosphere); T.fogN = f.near; T.fogF = f.far;
    T.exp = atmosphereExposure(T.exp, atmosphere);
  }
  return T;
}
function setEnv(hour, weather, instant, atmosphere = envState.atmosphere) { envState.hour = hour; envState.weather = weather; envState.atmosphere = atmosphere; const T = envTarget(hour, weather, atmosphere); if (instant || !envCur.sky) Object.assign(envCur, T, { sky: T.sky.clone(), gnd: T.gnd.clone(), sun: T.sun.clone(), bg: T.bg.clone(), fog: T.fog.clone(), dir: T.dir.clone() }); envCur.T = T; }
const isDark = () => (envCur.torch || 0) > 3.5;   // hora de acender farol
const hemi = scene.children.find(o => o.isHemisphereLight);
// chuva: riscos em volta da câmera, reciclados
const RAIN_N = isTouch ? 500 : 1100, rainPos = new Float32Array(RAIN_N * 6), rainGeo = new THREE.BufferGeometry(); rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
const rain = new THREE.LineSegments(rainGeo, new THREE.LineBasicMaterial({ color: 0xbfd0e8, transparent: true, opacity: .45, depthWrite: false })); rain.frustumCulled = false; scene.add(rain);
const rainV = new Float32Array(RAIN_N); for (let i = 0; i < RAIN_N; i++) { rainV[i] = R(16, 24); const x = R(-22, 22), y = R(0, 18), z = R(-22, 22); rainPos.set([x, y, z, x + .08, y + .7, z + .05], i * 6); }
let flashT = 0, boltT = 4;
function updateEnv(dt, cx, cz) {
  const T = envCur.T; if (!T) return; const k = Math.min(1, dt * 1.5);
  for (const key of ['sky', 'gnd', 'sun', 'bg', 'fog']) envCur[key].lerp(T[key], k);
  for (const key of ['hemi', 'sunI', 'fogN', 'fogF', 'exp', 'torch', 'rain']) envCur[key] += ((T[key] || 0) - (envCur[key] || 0)) * k;
  envCur.dir.lerp(T.dir, k).normalize();
  // relâmpago na tempestade
  if (T.lightning) { boltT -= dt; if (boltT <= 0) { boltT = R(4, 11); flashT = .35; setTimeout(thunderSfx, R(300, 1400)); } }
  flashT = Math.max(0, flashT - dt); const fl2 = flashT > 0 ? (Math.sin(flashT * 60) > 0 ? 2.5 : .8) * (flashT / .35) : 0;
  hemi.color.copy(envCur.sky); hemi.groundColor.copy(envCur.gnd); hemi.intensity = envCur.hemi + fl2;
  sun.color.copy(envCur.sun); sun.intensity = envCur.sunI; SUN_DIR.copy(envCur.dir);
  scene.background.copy(envCur.bg); scene.fog.color.copy(envCur.fog); scene.fog.near = envCur.fogN; scene.fog.far = envCur.fogF; renderer.toneMappingExposure = envCur.exp;
  spot.intensity = (S.drive ? envCur.torch : Math.max(1.6, envCur.torch * 1.15)) * lamp.own; head2.intensity = envCur.torch * lamp.head2; const wantSh = envCur.torch > 4; if (spot.castShadow !== wantSh) { spot.castShadow = wantSh; spot.shadow.mapSize.set(1024, 1024); }
  for (const m of mates) if (m.intensity > 0) m.intensity = envCur.torch * .55;
  const li = Math.max(0, envCur.torch - 1.5) * 1.6;
  // só 8 luzes de verdade: vão para os postes mais perto da câmera
  if (S.lampSpots.length) { const near = S.lampSpots.map(p => [Math.hypot(p.x - (cx || 0), p.z - (cz || 0)), p]).sort((a, b) => a[0] - b[0]); S.lampLights.forEach((l, i) => { const p = near[i]; if (p) { l.position.set(p[1].x, p[1].y, p[1].z); l.color.set(p[1].color || '#ffc27a'); l.distance = p[1].range || 14; l.intensity = li * 1.4 * (p[1].k ?? 1) * (.95 + Math.random() * .05); } else l.intensity = 0; }); }
  const gk = Math.min(1, li / 3); for (const g of S.lampGlows) g.visible = gk > .05; for (const b of S.blinkers) b.material.opacity = (.55 + .35 * Math.sin(performance.now() / 160 + b.id)) * Math.max(.35, gk);
  const rn = envCur.rain || 0; rain.visible = rn > .02; rain.material.opacity = .4 * Math.min(1, rn);
  if (rain.visible) {
    const n = Math.floor(RAIN_N * Math.min(1, rn)); rainGeo.setDrawRange(0, n * 2);
    for (let i = 0; i < n; i++) {
      const o = i * 6; let y = rainPos[o + 1] - rainV[i] * dt;
      if (y < 0 || Math.abs(rainPos[o] - cx) > 24 || Math.abs(rainPos[o + 2] - cz) > 24) {
        if (y < 0 && Math.random() < .08) SM.emit(rainPos[o], .05, rainPos[o + 2], 0, .3, 0, .25, .05, .25, C.trail0, C.trail1, .25);
        const x = cx + R(-22, 22), z = cz + R(-22, 22); y = R(10, 18); rainPos[o] = x; rainPos[o + 2] = z; rainPos[o + 3] = x + .08; rainPos[o + 5] = z + .05;
      }
      rainPos[o + 1] = y; rainPos[o + 4] = y + .7;
    }
    rainGeo.attributes.position.needsUpdate = true;
  }
}
setEnv(17.5, 'clear', true);

export { envCur, isDark, WEATHER, envState, setEnv, updateEnv };

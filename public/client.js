// Cliente: renderiza o que o servidor manda, prevê o próprio movimento e toca os efeitos a partir de eventos.
import * as THREE from 'three';
import { buildAvatar, poseAvatar, deadPose, specFor } from './avatar.js';
import { initSfx, gunSfx, casingSfx, impactSfx, fleshSfx, whizSfx, crumbleSfx, reloadSfx, dryFire, explosionSfx, meleeSfx } from './sfx.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { io } from '/socket.io/socket.io.esm.min.js';
import { WD, WIDS, ORDER, GR, G, ZONES, PI, TAU, rng, los, stepPlayer, angDiff, isLow, boxDist, grenadeVel, GMAX, groundAt, topAt, passable, findVault } from '/shared/core.js';

const $ = id => document.getElementById(id), R = (a, b) => a + Math.random() * (b - a), pick = a => a[Math.random() * a.length | 0];
const isTouch = matchMedia('(pointer:coarse)').matches;
if (isTouch) document.body.classList.add('touch');
const SKULL = '<svg viewBox="0 0 24 24"><path d="M12 2C6.5 2 3 5.8 3 10.5c0 2.6 1.2 4.5 3 5.6V19c0 .8.7 1.5 1.5 1.5H9v-2h1.5v2h3v-2H15v2h1.5c.8 0 1.5-.7 1.5-1.5v-2.9c1.8-1.1 3-3 3-5.6C21 5.8 17.5 2 12 2zM8.5 14a2 2 0 1 1 0-4 2 2 0 0 1 0 4zm7 0a2 2 0 1 1 0-4 2 2 0 0 1 0 4z"/></svg>';
const PCOLS = ['#e0b84a', '#4aa3e0', '#e05a4a', '#5ae08a', '#c06ae0', '#e08a3a', '#e8e8e8', '#3ae0d0'];

/* ---------- renderer ---------- */
const cv = $('c');
const renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: !isTouch, powerPreference: 'high-performance' });
const DPR = Math.min(devicePixelRatio, isTouch ? 1.25 : 2); renderer.setPixelRatio(DPR);
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.15;
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x3a2a22); scene.fog = new THREE.Fog(0x4a3428, 38, 75);
const camera = new THREE.PerspectiveCamera(40, 1, .5, 140);
const PSCALE = { value: 1 };
function resize() { renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); PSCALE.value = innerHeight * DPR / (2 * Math.tan(camera.fov * PI / 360)); }
addEventListener('resize', resize); resize();

/* ---------- texturas ---------- */
function floorTex() {
  const s = 512, c = document.createElement('canvas'); c.width = c.height = s; const g = c.getContext('2d');
  g.fillStyle = '#7a7068'; g.fillRect(0, 0, s, s); const n = 4, t = s / n;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const v = 178 + Math.random() * 14 | 0; g.fillStyle = `rgb(${v},${v - 6},${v - 14})`; g.fillRect(i * t + 2, j * t + 2, t - 4, t - 4); }
  for (let k = 0; k < 9000; k++) { g.fillStyle = `rgba(0,0,0,${Math.random() * .05})`; g.fillRect(Math.random() * s, Math.random() * s, 2, 2); }
  const tx = new THREE.CanvasTexture(c); tx.wrapS = tx.wrapT = THREE.RepeatWrapping; tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 8; return tx;
}
function asphaltTex() {
  const s = 512, c = document.createElement('canvas'); c.width = c.height = s; const g = c.getContext('2d');
  g.fillStyle = '#34363e'; g.fillRect(0, 0, s, s);
  for (let k = 0; k < 26000; k++) { const v = 40 + Math.random() * 40 | 0; g.fillStyle = `rgba(${v},${v},${v + 4},.5)`; g.fillRect(Math.random() * s, Math.random() * s, 2, 2); }
  for (let k = 0; k < 8; k++) { g.strokeStyle = 'rgba(15,15,16,.5)'; g.lineWidth = 1.5; g.beginPath(); let x = Math.random() * s, y = Math.random() * s; g.moveTo(x, y); for (let i = 0; i < 6; i++) { x += (Math.random() - .5) * 90; y += (Math.random() - .5) * 90; g.lineTo(x, y); } g.stroke(); }
  const tx = new THREE.CanvasTexture(c); tx.wrapS = tx.wrapT = THREE.RepeatWrapping; tx.colorSpace = THREE.SRGBColorSpace; tx.repeat.set(60 / 8, 184 / 8); tx.anisotropy = 8; return tx;
}
function splatTex(rgb, a, drops) {
  const s = 128, c = document.createElement('canvas'); c.width = c.height = s; const g = c.getContext('2d');
  const blob = (x, y, r, al) => { const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, `rgba(${rgb},${al})`); gr.addColorStop(.65, `rgba(${rgb},${al * .85})`); gr.addColorStop(1, `rgba(${rgb},0)`); g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); };
  for (let i = 0; i < 7; i++) blob(64 + R(-14, 14), 64 + R(-14, 14), R(12, 26), a);
  for (let i = 0; i < drops; i++) { const an = R(0, TAU), d = R(28, 58); blob(64 + Math.cos(an) * d, 64 + Math.sin(an) * d, R(2, 6), a); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const decalMat = t => new THREE.MeshStandardMaterial({ map: t, transparent: true, depthWrite: false, roughness: .25, polygonOffset: true, polygonOffsetFactor: -2 });
const bloodMats = [0, 1, 2, 3].map(() => decalMat(splatTex('105,6,6', .92, 14)));
const grimeMats = [0, 1, 2].map(() => { const m = decalMat(splatTex('35,32,30', .12, 22)); m.roughness = .9; return m; });
const puddleMats = [0, 1, 2].map(() => { const m = new THREE.MeshStandardMaterial({ map: splatTex('40,46,56', .32, 18), transparent: true, depthWrite: false, roughness: .04, metalness: .3, polygonOffset: true, polygonOffsetFactor: -2 }); return m; });
const scorchMats = [0, 1].map(() => { const m = decalMat(splatTex('14,12,11', .85, 26)); m.roughness = 1; return m; });
const rubbleMats = [0, 1].map(() => { const m = decalMat(splatTex('120,112,100', .8, 34)); m.roughness = 1; return m; });
const glassChip = new THREE.MeshPhongMaterial({ color: 0xdff4ff, shininess: 120, specular: 0xffffff, transparent: true, opacity: .8 });

/* ---------- luzes ---------- */
// fim de tarde: sol baixo e quente com sombras longas, céu lilás preenchendo, lanterna fraca só para dar foco
scene.add(new THREE.HemisphereLight(0xc9b3e8, 0x6a4a36, 1.25));
const sun = new THREE.DirectionalLight(0xffb36b, 3.1);
sun.castShadow = true; sun.shadow.mapSize.set(isTouch ? 1024 : 2048, isTouch ? 1024 : 2048);
Object.assign(sun.shadow.camera, { left: -26, right: 26, top: 26, bottom: -26, near: 1, far: 90 }); sun.shadow.bias = -.0005; sun.shadow.normalBias = .04;
const SUN_DIR = new THREE.Vector3(-1, 1.05, -.55).normalize(); scene.add(sun, sun.target);
const spot = new THREE.SpotLight(0xfff0d8, 2.2, 22, .6, .6, 0); scene.add(spot, spot.target);
const mates = [0, 1, 2].map(() => { const s = new THREE.SpotLight(0xfff0d8, 0, 18, .55, .6, 0); scene.add(s, s.target); return s; });
const aura = new THREE.PointLight(0xffd9b0, .6, 6, 0); scene.add(aura);
const pf = new THREE.PointLight(0xffc878, 0, 10, 0), ef = new THREE.PointLight(0xffb060, 0, 10, 0), xf = new THREE.PointLight(0xff8a30, 0, 22, 0), fl = new THREE.PointLight(0xff7a2a, 0, 12, 0); scene.add(pf, ef, xf, fl);
const exitLight = new THREE.PointLight(0x58ff9a, 0, 10, 0); scene.add(exitLight);

/* ---------- partículas na GPU ---------- */
const VS = `attribute vec3 pcol;attribute float palpha;attribute float psize;uniform float scale;varying vec3 vC;varying float vA;
void main(){vC=pcol;vA=palpha;vec4 mv=modelViewMatrix*vec4(position,1.0);gl_PointSize=psize*scale/-mv.z;gl_Position=projectionMatrix*mv;}`;
const FSA = `varying vec3 vC;varying float vA;void main(){float d=length(gl_PointCoord-.5)*2.;float a=1.-smoothstep(0.,1.,d);a=a*a*vA;if(a<.004)discard;gl_FragColor=vec4(vC,a);}`;
const FSN = `varying vec3 vC;varying float vA;void main(){vec2 p=gl_PointCoord-.5;float d=length(p)*2.;float n=sin(p.x*17.+p.y*11.)*.06;float a=(1.-smoothstep(.25+n,1.,d))*vA;if(a<.004)discard;gl_FragColor=vec4(vC*(1.-d*.25),a);}`;
function PSys(max, add) {
  const S = 19, D = new Float32Array(max * S); let n = 0;
  const pos = new Float32Array(max * 3), col = new Float32Array(max * 3), al = new Float32Array(max), sz = new Float32Array(max), g = new THREE.BufferGeometry();
  const A = (a, k) => { const b = new THREE.BufferAttribute(a, k); b.setUsage(THREE.DynamicDrawUsage); return b; };
  g.setAttribute('position', A(pos, 3)); g.setAttribute('pcol', A(col, 3)); g.setAttribute('palpha', A(al, 1)); g.setAttribute('psize', A(sz, 1)); g.setDrawRange(0, 0);
  const m = new THREE.ShaderMaterial({ uniforms: { scale: PSCALE }, vertexShader: VS, fragmentShader: add ? FSA : FSN, transparent: true, depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending });
  const pts = new THREE.Points(g, m); pts.frustumCulled = false; pts.renderOrder = add ? 4 : 3; scene.add(pts);
  return {
    emit(x, y, z, vx, vy, vz, life, s0, s1, c0, c1, a, drag = 0, grav = 0) { if (n >= max) return; D.set([x, y, z, vx, vy, vz, 0, life, s0, s1, c0[0], c0[1], c0[2], c1[0], c1[1], c1[2], a, drag, grav], n * S); n++; },
    update(dt) {
      for (let i = 0; i < n; i++) {
        const o = i * S; D[o + 6] += dt; if (D[o + 6] >= D[o + 7]) { n--; if (i < n) D.copyWithin(o, n * S, n * S + S); i--; continue; }
        const dr = Math.max(0, 1 - D[o + 17] * dt); D[o + 3] *= dr; D[o + 5] *= dr; D[o + 4] = D[o + 4] * dr - D[o + 18] * dt;
        D[o] += D[o + 3] * dt; D[o + 1] += D[o + 4] * dt; D[o + 2] += D[o + 5] * dt; if (D[o + 1] < .03) { D[o + 1] = .03; D[o + 4] *= -.3; }
        const t = D[o + 6] / D[o + 7], i3 = i * 3; pos[i3] = D[o]; pos[i3 + 1] = D[o + 1]; pos[i3 + 2] = D[o + 2];
        col[i3] = D[o + 10] + (D[o + 13] - D[o + 10]) * t; col[i3 + 1] = D[o + 11] + (D[o + 14] - D[o + 11]) * t; col[i3 + 2] = D[o + 12] + (D[o + 15] - D[o + 12]) * t;
        sz[i] = D[o + 8] + (D[o + 9] - D[o + 8]) * (1 - (1 - t) * (1 - t)); al[i] = D[o + 16] * Math.min(1, t * 10) * (1 - t);
      }
      g.setDrawRange(0, n); for (const k of ['position', 'pcol', 'palpha', 'psize']) g.attributes[k].needsUpdate = true;
    }, clear() { n = 0; }
  };
}
const FX = PSys(3000, true), SM = PSys(2200, false);
const C = { fire0: [1, .85, .45], fire1: [.75, .18, .02], white: [1, .95, .8], spark0: [1, .8, .4], spark1: [1, .3, .05], smoke0: [.13, .11, .1], smoke1: [.42, .4, .38], dust0: [.58, .56, .52], dust1: [.5, .48, .45], gun0: [.5, .48, .45], gun1: [.35, .34, .33], blood0: [.4, 0, 0], blood1: [.22, 0, 0], trail0: [.78, .76, .72], trail1: [.5, .49, .47] };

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
  rain: { n: 'Chuva', fog: .6, sun: .4, hemi: .8, rain: 1, tint: '#5a6470' },
  storm: { n: 'Tempestade', fog: .45, sun: .25, hemi: .65, rain: 1.8, tint: '#3c4450', lightning: 1 }
};
const envState = { hour: 17.5, weather: 'clear' }, envCur = {}, envTmp = new THREE.Color(), envTmp2 = new THREE.Color();
function envTarget(hour, weather) {
  hour = ((hour % 24) + 24) % 24; let i = 0; while (i < ENV_KEYS.length - 2 && ENV_KEYS[i + 1].h <= hour) i++;
  const A = ENV_KEYS[i], B = ENV_KEYS[i + 1], k = (hour - A.h) / Math.max(1e-3, B.h - A.h), W = WEATHER[weather] || WEATHER.clear, T = {};
  const col = key => { envTmp.set(A[key]).lerp(envTmp2.set(B[key]), k); if (W.tint && (key === 'fog' || key === 'bg' || key === 'sky')) envTmp.lerp(envTmp2.set(W.tint), key === 'sky' ? .25 : .45 * Math.min(1, A.hemi + .3)); return envTmp.clone(); };
  for (const key of ['sky', 'gnd', 'sun', 'bg', 'fog']) T[key] = col(key);
  for (const key of ['hemi', 'sunI', 'fogN', 'fogF', 'exp', 'torch']) T[key] = A[key] + (B[key] - A[key]) * k;
  T.dir = new THREE.Vector3(...A.dir).lerp(new THREE.Vector3(...B.dir), k).normalize();
  T.sunI *= W.sun; T.hemi *= W.hemi; T.fogN *= W.fog; T.fogF *= .5 + .5 * W.fog; T.rain = W.rain; T.lightning = W.lightning || 0;
  return T;
}
function setEnv(hour, weather, instant) { envState.hour = hour; envState.weather = weather; const T = envTarget(hour, weather); if (instant || !envCur.sky) Object.assign(envCur, T, { sky: T.sky.clone(), gnd: T.gnd.clone(), sun: T.sun.clone(), bg: T.bg.clone(), fog: T.fog.clone(), dir: T.dir.clone() }); envCur.T = T; }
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
  if (T.lightning) { boltT -= dt; if (boltT <= 0) { boltT = R(4, 11); flashT = .35; setTimeout(() => sound([.9, 300, .35], 30), R(300, 1400)); } }
  flashT = Math.max(0, flashT - dt); const fl2 = flashT > 0 ? (Math.sin(flashT * 60) > 0 ? 2.5 : .8) * (flashT / .35) : 0;
  hemi.color.copy(envCur.sky); hemi.groundColor.copy(envCur.gnd); hemi.intensity = envCur.hemi + fl2;
  sun.color.copy(envCur.sun); sun.intensity = envCur.sunI; SUN_DIR.copy(envCur.dir);
  scene.background.copy(envCur.bg); scene.fog.color.copy(envCur.fog); scene.fog.near = envCur.fogN; scene.fog.far = envCur.fogF; renderer.toneMappingExposure = envCur.exp;
  spot.intensity = envCur.torch; const wantSh = envCur.torch > 4; if (spot.castShadow !== wantSh) { spot.castShadow = wantSh; spot.shadow.mapSize.set(1024, 1024); }
  for (const m of mates) if (m.intensity > 0) m.intensity = envCur.torch * .55;
  const li = Math.max(0, envCur.torch - 1.5) * 1.6;
  // só 8 luzes de verdade: vão para os postes mais perto da câmera
  if (lampSpots.length) { const near = lampSpots.map(p => [Math.hypot(p.x - (cx || 0), p.z - (cz || 0)), p]).sort((a, b) => a[0] - b[0]); lampLights.forEach((l, i) => { const p = near[i]; if (p) { l.position.set(p[1].x, p[1].y, p[1].z); l.intensity = li * 1.4 * (.95 + Math.random() * .05); } else l.intensity = 0; }); }
  const gk = Math.min(1, li / 3); for (const g of lampGlows) g.visible = gk > .05; for (const b of blinkers) b.material.opacity = (.55 + .35 * Math.sin(performance.now() / 160 + b.id)) * Math.max(.35, gk);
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

/* ---------- materiais e geometrias ---------- */
const geoBox = new THREE.BoxGeometry(1, 1, 1), planeGeo = new THREE.PlaneGeometry(1, 1), cylGeo = new THREE.CylinderGeometry(.34, .34, 1, 14);
const GRAD = (() => { const t = new THREE.DataTexture(new Uint8Array([95, 95, 95, 255, 175, 175, 175, 255, 255, 255, 255, 255]), 3, 1); t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return t; })();
const matCache = {};
const mat = (c, o = {}) => { const k = c + JSON.stringify(o); return matCache[k] || (matCache[k] = new THREE.MeshToonMaterial({ color: c, gradientMap: GRAD, ...o })); };
const PM = {
  blood: new THREE.MeshStandardMaterial({ color: 0x6e0808, roughness: .3 }), casing: new THREE.MeshStandardMaterial({ color: 0xe0b450, metalness: .6, roughness: .3, emissive: 0x4a3008 }), shell: new THREE.MeshStandardMaterial({ color: 0xb02a1e, roughness: .5 }),
  dark: mat('#2a2826'), wood: mat('#8d6c45'), grey: mat('#6f7173'), glass: mat('#9fd0e8')
};
const CRC = ['#a9814f', '#bf955f', '#8d6c45', '#d7d0c2', '#cfc6b4'], PC = ['#c23b2a', '#e0c341', '#3a6fb0', '#e8e8e8', '#3d8a4f', '#d77a2b', '#8a3b8f'];
const blobGeo = new THREE.CircleGeometry(.42, 20), blobMat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: .3, depthWrite: false });
const ringGeo = new THREE.RingGeometry(.52, .62, 28), gGeo = new THREE.SphereGeometry(.13, 10, 8), rGeo = new THREE.BoxGeometry(.13, .13, .55), trGeo = new THREE.BoxGeometry(.035, .035, 1);
const floorT = floorTex(); floorT.repeat.set(60 / 4, 184 / 4);
const tileM = new THREE.MeshToonMaterial({ map: floorT, gradientMap: GRAD }), asphaltM = new THREE.MeshToonMaterial({ map: asphaltTex(), gradientMap: GRAD });
let ZN = ZONES.map(z => z.n), LEVEL = 'galpao', lampLights = [];
const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 184), tileM);
floor.rotation.x = -PI / 2; floor.receiveShadow = true; scene.add(floor);
const carpetM = new THREE.MeshToonMaterial({ color: 0x9c3a2a, gradientMap: GRAD }), paintM = new THREE.MeshToonMaterial({ color: 0xf0c23a, gradientMap: GRAD });
const glassMat = new THREE.MeshPhongMaterial({ color: 0x9fd0e8, transparent: true, opacity: .28, shininess: 90, specular: 0xffffff, depthWrite: false });
const fenceMat = new THREE.MeshBasicMaterial({ color: 0xb8c0c8, transparent: true, opacity: .22, depthWrite: false });
const exitMat = new THREE.MeshBasicMaterial({ color: 0x58ff9a, transparent: true, opacity: .35, depthWrite: false });

/* ---------- estado do mundo no cliente ---------- */
let world = new THREE.Group(); scene.add(world); let doorList = [], fadeList = [];
let obsMap = new Map(), obsList = [], charMap = new Map(), pickMap = new Map(), fireMap = new Map(), gMap = new Map(), rMap = new Map();
let parts = [], rested = [], decals = [], grows = [], rings = [], tracers = [], labels = [], EXIT = { x: 0, z: -75 };
let myId = 0, myChar = 0, roster = [], nameEls = new Map();
function wAdd(m) { world.add(m); return m; }
function cube(x, y, z, w, h, d, c, o, list) { const m = new THREE.Mesh(geoBox, mat(c, o)); m.scale.set(w, h, d); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; wAdd(m); if (list) list.push(m); return m; }
function flat(x, z, w, d, m, y) { const p = new THREE.Mesh(planeGeo, m); p.scale.set(w, d, 1); p.rotation.x = -PI / 2; p.position.set(x, y, z); p.receiveShadow = true; return wAdd(p); }
/* ---------- cidade com kits 3D ---------- */
function kitPlace(src, x, y, z, k, ry, L) {
  // centraliza pelo bbox (x/z) e apoia a base no chão; k pode ser escalar ou [kx, ky, kz]
  if (!src) return null; const m = src.clone(true), K = Array.isArray(k) ? k : [k, k, k], S = src.userData.size, mn = src.userData.min; ry = ry || 0;
  m.scale.set(K[0], K[1], K[2]); m.rotation.y = ry;
  const cx = (mn.x + S.x / 2) * K[0], cz = (mn.z + S.z / 2) * K[2], c = Math.cos(ry), s = Math.sin(ry);
  m.position.set(x - (cx * c + cz * s), y - mn.y * K[1], z - (-cx * s + cz * c)); wAdd(m); if (L) L.push(m); return m;
}
// encaixa o modelo numa caixa w×h×d (já girada): base no chão, centro no meio
const KA = n => ASSETS.kit[n];
function kitFit(src, x, y, z, w, h, d, ry, L, keep) {
  if (!src) return null; const S = src.userData.size, q = Math.abs(Math.sin(ry || 0)) > .5, W = q ? d : w, D = q ? w : d;
  let kx = W / S.x, kz = D / S.z, ky = h ? h / S.y : Math.min(kx, kz);
  if (keep) { const u = Math.min(kx, kz); kx = kz = u; if (!h) ky = u; }
  return kitPlace(src, x, y, z, [kx, ky, kz], ry, L);
}
// quarteirão: preenche a área do prédio com prédios do kit (alturas variadas); bordas finas do mapa crescem para fora
function skyline(o, L, r0) {
  let { x, z, w, d } = o; const pk = arr => arr[r0() * arr.length | 0];
  if (w < 1.6 && Math.abs(x) > 15) { x += Math.sign(x) * 4.5; w = 10; }
  if (d < 1.6 && Math.abs(z) > 70) { z += Math.sign(z) * 4.5; d = 10; }
  cube(x, .08, z, w, .16, d, '#34323a', null, L);
  const nx = Math.max(1, Math.round(w / 6)), nz = Math.max(1, Math.round(d / 6)), cw = w / nx, cd = d / nz, ind = r0() < .35;
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
    const src = ASSETS.kit[pk(ind ? KIT.ind : KIT.com)]; if (!src) continue; const S = src.userData.size;
    let k = Math.min(cw / S.x, cd / S.z) * .97; k = Math.min(k, 11 / S.y); const ry = (r0() < .5 ? 0 : PI) * (S.x > S.z * 1.2 || S.z > S.x * 1.2 ? 1 : (r0() * 4 | 0) / 2);
    kitPlace(src, x - w / 2 + cw * (i + .5), 0, z - d / 2 + cd * (j + .5), k, ry, L);
  }
}
// poste com braço apontando para a rua, lâmpada acesa e reflexo no chão molhado
const glowTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.4, 'rgba(255,255,255,.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
let lampGlows = [], lampSpots = [];
function streetLamp(o, L, r0) {
  const dx = Math.abs(o.x) > 3 ? -Math.sign(o.x) : 0, dz = dx ? 0 : 1, ry = Math.atan2(-dx, -dz), src = ASSETS.kit[r0() < .5 ? 'roads/light-curved' : 'roads/light-square'];
  const k = 6.4; kitPlace(src, o.x, 0, o.z, k, ry, L);
  const tx = o.x + dx * 1.15, tz = o.z + dz * 1.15, ty = src ? src.userData.size.y * k - .35 : 4;
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(.18, 10, 8), new THREE.MeshBasicMaterial({ color: 0xfff0c8 })); bulb.position.set(tx, ty, tz); wAdd(bulb); L.push(bulb);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffc070, transparent: true, opacity: .55, blending: THREE.AdditiveBlending, depthWrite: false })); halo.scale.set(2.2, 2.2, 1); halo.position.set(tx, ty, tz); wAdd(halo); L.push(halo);
  // reflexo comprido no asfalto molhado (estica na direção da câmera)
  const ref = new THREE.Mesh(planeGeo, new THREE.MeshBasicMaterial({ map: glowTex, color: 0xffb860, transparent: true, opacity: .5, blending: THREE.AdditiveBlending, depthWrite: false })); ref.rotation.x = -PI / 2; ref.scale.set(1.6, 6.5, 1); ref.position.set(tx, .03, tz + 2.6); wAdd(ref);
  const pool = new THREE.Mesh(planeGeo, new THREE.MeshBasicMaterial({ map: glowTex, color: 0xffa850, transparent: true, opacity: .35, blending: THREE.AdditiveBlending, depthWrite: false })); pool.rotation.x = -PI / 2; pool.scale.set(7, 7, 1); pool.position.set(tx, .025, tz); wAdd(pool);
  lampGlows.push(halo, ref, pool); lampSpots.push({ x: tx, y: ty - .2, z: tz });
}
// decoração sem colisão: cones, luz de obra, arbustos, bueiro, papéis, calçada com meio-fio, toldos, letreiros e neon
const texCache = {};
function signTex(text, neon, bg) {
  const key = text + neon + bg; if (texCache[key]) return texCache[key];
  const c = document.createElement('canvas'); c.width = 512; c.height = 128; const g = c.getContext('2d');
  if (bg !== 'none') { g.fillStyle = bg || '#2a2420'; g.fillRect(0, 0, 512, 128); g.strokeStyle = '#e8d8b0'; g.lineWidth = 8; g.strokeRect(6, 6, 500, 116); }
  let fs = 74; g.font = `bold ${fs}px Arial Black, Impact, sans-serif`; while (g.measureText(text).width > 460 && fs > 20) { fs -= 4; g.font = `bold ${fs}px Arial Black, Impact, sans-serif`; } g.textAlign = 'center'; g.textBaseline = 'middle';
  if (neon) { g.shadowColor = neon; g.shadowBlur = 26; g.fillStyle = neon; g.fillText(text, 256, 68); g.shadowBlur = 8; g.fillStyle = '#ffffff'; g.globalAlpha = .7; g.fillText(text, 256, 68); }
  else { g.fillStyle = '#f4efe2'; g.fillText(text, 256, 68); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return texCache[key] = t;
}
const stripeTex = (c1, c2) => { const k = 'st' + c1 + c2; if (texCache[k]) return texCache[k]; const c = document.createElement('canvas'); c.width = 128; c.height = 8; const g = c.getContext('2d'); for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? c2 : c1; g.fillRect(i * 16, 0, 16, 8); } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; return texCache[k] = t; };
const walkTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); g.fillStyle = '#8f8a82'; g.fillRect(0, 0, 128, 128); for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) { const v = 128 + Math.random() * 30 | 0; g.fillStyle = `rgb(${v},${v - 4},${v - 10})`; g.fillRect(i * 64 + 3, j * 64 + 3, 58, 58); } const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return t; })();
const manholeTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); g.fillStyle = '#26262a'; g.beginPath(); g.arc(64, 64, 62, 0, TAU); g.fill(); g.strokeStyle = '#4a4a50'; g.lineWidth = 5; for (let i = -40; i <= 40; i += 16) { g.beginPath(); g.moveTo(64 + i, 14); g.lineTo(64 + i, 114); g.stroke(); g.beginPath(); g.moveTo(14, 64 + i); g.lineTo(114, 64 + i); g.stroke(); } g.lineWidth = 7; g.beginPath(); g.arc(64, 64, 58, 0, TAU); g.stroke(); return new THREE.CanvasTexture(c); })();
function buildDeco(D) {
  const { k, x, z, y = 0, a = 0 } = D, w = D.w || 1, d = D.d || 1;
  const rotXZ = (lx, lz) => [x + lx * Math.cos(a) + lz * Math.sin(a), z - lx * Math.sin(a) + lz * Math.cos(a)];
  if (k === 'cone') kitPlace(ASSETS.kit['roads/construction-cone'], x, y, z, 6.5, a);
  else if (k === 'work_light') { kitPlace(ASSETS.kit['roads/construction-light'], x, y, z, 6.5, a); const h = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffa020, transparent: true, opacity: .7, blending: THREE.AdditiveBlending, depthWrite: false })); h.scale.set(1.2, 1.2, 1); h.position.set(x, y + 1.45, z); wAdd(h); blinkers.push(h); }
  else if (k === 'bush') { const src = ASSETS.kit[pick(['nature/plant_bushLarge', 'nature/plant_bush', 'nature/plant_bushDetailed'])]; kitPlace(src, x, y, z, (D.s || 1) * 1.4 / src.userData.size.x, R(0, TAU)); }
  else if (k === 'planter_box') { const src = ASSETS.kit['suburban/planter']; kitPlace(src, x, y, z, (D.s || 1) * 1.6 / src.userData.size.x, a); }
  else if (k === 'manhole') { const m = new THREE.Mesh(new THREE.CircleGeometry(.55, 24), new THREE.MeshToonMaterial({ map: manholeTex, gradientMap: GRAD })); m.rotation.x = -PI / 2; m.position.set(x, y + .012, z); m.receiveShadow = true; wAdd(m); }
  else if (k === 'paper') { for (let i = 0; i < (D.s || 3); i++) { const m = new THREE.Mesh(planeGeo, mat('#e8e2d4')); m.scale.set(.32, .42, 1); m.rotation.set(-PI / 2, 0, R(0, TAU)); m.position.set(x + R(-1.5, 1.5), y + .015, z + R(-1.5, 1.5)); m.receiveShadow = true; wAdd(m); } }
  else if (k === 'sidewalk') {
    // calçada elevada com ladrilhos e meio-fio
    const t = walkTex.clone(); t.needsUpdate = true; t.repeat.set(w / 1.6, d / 1.6); const top = new THREE.Mesh(geoBox, new THREE.MeshToonMaterial({ map: t, gradientMap: GRAD })); top.scale.set(w, .14, d); top.position.set(x, y + .07, z); top.receiveShadow = true; wAdd(top);
    const hz = w >= d; for (const sd of [-1, 1]) { if (D.c === 'one' && sd < 0) continue; const m = cube(hz ? x : x + sd * (w / 2 - .09), y + .09, hz ? z + sd * (d / 2 - .09) : z, hz ? w : .18, .18, hz ? .18 : d, '#d8c060'); m.castShadow = false; }
  }
  else if (k === 'awning') {
    // toldo listrado inclinado (frente = +z local)
    const g = new THREE.Group(); g.position.set(x, y || 2.7, z); g.rotation.y = a; wAdd(g);
    const t = stripeTex(D.c || '#c8352a', '#f2ede0').clone(); t.needsUpdate = true; t.repeat.set(w / 2, 1);
    const top = new THREE.Mesh(geoBox, new THREE.MeshToonMaterial({ map: t, gradientMap: GRAD })); top.scale.set(w, .06, d); top.rotation.x = .42; top.position.set(0, -Math.sin(.42) * d / 2, d / 2 * Math.cos(.42)); top.castShadow = true; g.add(top);
    const fr = new THREE.Mesh(geoBox, new THREE.MeshToonMaterial({ map: t, gradientMap: GRAD })); fr.scale.set(w, .35, .04); fr.position.set(0, -Math.sin(.42) * d - .17, d * Math.cos(.42)); g.add(fr);
  }
  else if (k === 'sign' || k === 'neon') {
    const neon = k === 'neon' ? D.c || '#ff4a7a' : null, m = new THREE.Mesh(planeGeo, k === 'neon' ? new THREE.MeshBasicMaterial({ map: signTex(D.t || 'ABERTO', neon, 'none'), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }) : new THREE.MeshToonMaterial({ map: signTex(D.t || 'LOJA', null, D.c), gradientMap: GRAD }));
    m.scale.set(w, w / 4, 1); m.position.set(x, y || 3, z); m.rotation.set(-.35, a, 0, 'YXZ'); wAdd(m); if (neon) blinkers.push(m);
  }
  else if (k === 'bench' && ASSETS.kit['urban/detail-bench']) kitFit(ASSETS.kit['urban/detail-bench'], x, y, z, 1.7, .9, .8, a + PI);
  else if (k === 'bench') { const [bx, bz] = rotXZ(0, 0); const g = new THREE.Group(); g.position.set(bx, y, bz); g.rotation.y = a; wAdd(g); for (const [px, py, pz, sw, sh, sd, c] of [[0, .45, 0, 1.6, .08, .45, '#8a5a32'], [0, .75, -.2, 1.6, .3, .06, '#8a5a32'], [-.7, .22, 0, .08, .45, .4, '#2a2a2e'], [.7, .22, 0, .08, .45, .4, '#2a2a2e']]) { const m = new THREE.Mesh(geoBox, mat(c)); m.scale.set(sw, sh, sd); m.position.set(px, py, pz); m.castShadow = true; g.add(m); } }
  else if (k === 'hydrant') { const m = new THREE.Mesh(cylGeo, mat('#d0302a')); m.scale.set(.5, .7, .5); m.position.set(x, y + .35, z); m.castShadow = true; wAdd(m); const t = new THREE.Mesh(gGeo, mat('#d0302a')); t.scale.setScalar(1.3); t.position.set(x, y + .72, z); wAdd(t); }
  else if (k === 'trash_can') { const m = new THREE.Mesh(cylGeo, mat('#3a6a4a')); m.scale.set(.9, .95, .9); m.position.set(x, y + .47, z); m.castShadow = true; wAdd(m); }
}
let blinkers = [];
function buildObs(a) {
  const [id, x, z, w, d, h, t, vs, y0 = 0, ax = 0, dir = 0, open = 0, hinge = 0, m = 'solid'] = a, r0 = rng(vs), RR = (lo, hi) => lo + r0() * (hi - lo), pk = arr => arr[r0() * arr.length | 0], L = [];
  const o = { id, x, z, w, d, h, t, y0, ax, dir, open: !!open, hinge, m, meshes: L };
  const hh = h - y0, cy = y0 + hh / 2;
  if (t === 'wall' && m === 'solid') { if (!kitFit(KA('urban/wall-a'), x, y0, z, w, hh, d, w >= d ? 0 : PI / 2, L)) cube(x, cy, z, w, hh, d, '#c9b79c', null, L); }
  else if (t === 'wall') {
    // tijolo: fiadas alternadas em dois tons, rodapé e capa de concreto
    const hz = w >= d; if (!kitFit(KA('urban/wall-a'), x, y0, z, w, hh, d, hz ? 0 : PI / 2, L)) cube(x, cy, z, w, hh, d, '#a95a42', null, L);
  }
  else if (t === 'cwall') { if (!kitFit(KA('urban/wall-a-painted'), x, y0, z, w, hh, d, w >= d ? 0 : PI / 2, L)) cube(x, cy, z, w, hh, d, '#bdb7ac', null, L); }
  else if (t === 'window') {
    // vitrine: moldura de alumínio, vidro azulado translúcido e um parapeito baixo
    const hz = w >= d, len = hz ? w : d;
    cube(x, .25, z, w + .02, .5, d + .02, '#7a7f86', null, L); cube(x, h - .05, z, w + .02, .1, d + .02, '#7a7f86', null, L);
    for (const s of [-1, 1]) cube(hz ? x + s * (len / 2 - .04) : x, (h + .5) / 2, hz ? z : z + s * (len / 2 - .04), hz ? .08 : d + .02, h - .5, hz ? d + .02 : .08, '#7a7f86', null, L);
    const g = new THREE.Mesh(geoBox, glassMat); g.scale.set(hz ? len - .1 : .04, h - .6, hz ? .04 : len - .1); g.position.set(x, (h + .5) / 2, z); wAdd(g); L.push(g);
  }
  else if (t === 'crate') {
    // caixotes do Survival Kit (Kenney) empilhados até a altura do obstáculo
    const n = Math.max(1, Math.round(hh / 1)), sh = hh / n;
    for (let k = 0; k < n; k++) { const ww = w * (k ? RR(.86, .96) : 1), dd = d * (k ? RR(.86, .96) : 1); kitFit(KA(Math.max(ww, dd) > Math.min(ww, dd) * 1.5 ? 'survival/box-large' : 'survival/box'), x + (k ? RR(-.08, .08) : 0), y0 + sh * k, z + (k ? RR(-.08, .08) : 0), ww, sh, dd, (ww > dd * 1.5 ? PI / 2 : 0) + (k ? RR(-.08, .08) : 0), L); }
  } else if (t === 'shelf') {
    // gôndolas do Mini Shop (Kenney), dos dois lados
    const along = w > d, len = along ? w : d, th = along ? d : w, n = Math.max(1, Math.round(len / 1.2)), sl = len / n;
    for (let i = 0; i < n; i++) for (const sd of [-1, 1]) { const of = -len / 2 + sl * (i + .5), px = along ? x + of : x + sd * th / 4, pz = along ? z + sd * th / 4 : z + of; kitFit(KA(pk(['shop/shelf-boxes', 'shop/shelf-bags'])), px, 0, pz, along ? sl : th / 2, hh, along ? th / 2 : sl, (along ? (sd > 0 ? 0 : PI) : (sd > 0 ? PI / 2 : -PI / 2)), L); }
  } else if (t === 'pillar') { cube(x, cy, z, w, hh, d, '#d8cbb3', null, L); cube(x, 1.2, z, w + .04, .25, d + .04, '#d9822b', null, L); }
  else if (t === 'barrier' && w > 2.5 && d > 2.5) {
    // canteiro: borda de pedra e terra
    cube(x, hh / 2, z, w, hh, d, '#9a948a', null, L); cube(x, hh + .01, z, w - .4, .04, d - .4, '#3a2e24', null, L);
  }
  else if (t === 'barrier' && m === 'wood') { cube(x, hh / 2, z, w, hh, d, '#8a5a32', null, L); cube(x, hh + .02, z, w + .06, .05, d + .06, '#d8cbb3', null, L); kitPlace(KA('shop/cash-register'), x + (w > d ? w / 2 - .6 : 0), hh + .04, z + (w > d ? 0 : d / 2 - .6), .9, w > d ? 0 : PI / 2, L); }
  else if (t === 'barrier' && KA('urban/detail-barrier-strong-type-a')) { const hz = w > d, len = hz ? w : d, n = Math.max(1, Math.round(len / 1.5)); for (let i = 0; i < n; i++) { const of = -len / 2 + (i + .5) * len / n; kitFit(KA(pk(['urban/detail-barrier-strong-type-a', 'urban/detail-barrier-strong-type-b'])), hz ? x + of : x, 0, hz ? z : z + of, hz ? len / n : w, hh, hz ? d : len / n, hz ? 0 : PI / 2, L); } }
  else if (t === 'barrier') { const hz = w > d, len = hz ? w : d, n = Math.ceil(len / 1.1); for (let i = 0; i < n; i++) { const of = -len / 2 + (i + .5) * len / n, sw = hz ? len / n - .04 : w, sd = hz ? d : len / n - .04; cube(hz ? x + of : x, hh / 2 - .02, hz ? z : z + of, sw, hh - .05, sd, '#d6d0c4', null, L); cube(hz ? x + of : x, hh - .03, hz ? z : z + of, sw * .98, .07, sd * .98, '#e0482f', null, L); } }
  else if (t === 'cooler') { const hz = w > d; if (!kitFit(KA('shop/freezers-standing'), x, 0, z, w, hh, d, hz ? 0 : (x < 0 ? PI / 2 : -PI / 2), L)) cube(x, 1, z, w, 2, d, '#3a77c8', null, L); }
  else if (t === 'car' || t === 'wreck') {
    const src = ASSETS.kit[pk(KIT.cars)], m = src.clone(true), b = new THREE.Box3().setFromObject(src), sz = b.getSize(new THREE.Vector3()), hz = w > d;
    const len = hz ? w : d, wid = hz ? d : w, k = Math.min(len / sz.z, wid / sz.x) * 1.02; m.scale.setScalar(k); m.rotation.y = hz ? PI / 2 : 0; if (r0() < .5) m.rotation.y += PI;
    m.position.set(x, -b.min.y * k, z); wAdd(m); L.push(m);
    if (t === 'wreck') m.traverse(q => { if (q.isMesh) q.material = mat('#2a2522'); });
  }
  else if (t === 'container') { const c = pk(['#c0533a', '#3a78a8', '#6f8a3e']); cube(x, 1.3, z, w, 2.6, d, c, null, L); const hz = w > d, len = hz ? w : d; for (let i = 1; i < 6; i++) { const of = -len / 2 + i * len / 6; hz ? cube(x + of, 2.62, z, .08, .04, d * .96, '#2a2a2a', null, L) : cube(x, 2.62, z + of, w * .96, .04, .08, '#2a2a2a', null, L); } }
  else if (t === 'barrel') { if (!kitFit(KA('survival/barrel'), x, 0, z, w, hh, d, RR(0, TAU), L)) { const m = new THREE.Mesh(cylGeo, mat('#d23a24')); m.position.set(x, .5, z); wAdd(m); L.push(m); } }
  else if (t === 'cache') {
    o.lid = kitFit(KA('survival/box-large'), x, 0, z, 1, .7, .7, PI / 2, L) || cube(x, .35, z, 1, .7, .7, '#5f7a3a', null, L);
    o.ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0x7dffae, transparent: true, opacity: .5, depthWrite: false })); o.ring.rotation.x = -PI / 2; o.ring.scale.setScalar(1.5); o.ring.position.set(x, .03, z); wAdd(o.ring);
  }
  else if (t === 'plat') {
    // mezanino: laje com piso de chapa, viga de borda; o material é próprio para poder ficar translúcido quando você está embaixo
    o.fade = new THREE.MeshToonMaterial({ color: '#8f8a80', gradientMap: GRAD, transparent: true, opacity: 1 });
    const m = new THREE.Mesh(geoBox, o.fade); m.scale.set(w, hh, d); m.position.set(x, cy, z); m.castShadow = m.receiveShadow = true; wAdd(m); L.push(m);
    for (let i = 0; i < Math.floor(d / 1.2); i++) { const s = new THREE.Mesh(geoBox, o.fade); s.scale.set(w * .98, .02, .05); s.position.set(x, h + .01, z - d / 2 + .6 + i * 1.2); s.receiveShadow = true; wAdd(s); L.push(s); }
    const beam = new THREE.Mesh(geoBox, o.fade2 = new THREE.MeshToonMaterial({ color: '#d9822b', gradientMap: GRAD, transparent: true })); beam.scale.set(w + .05, .12, d + .05); beam.position.set(x, y0 + .06, z); wAdd(beam); L.push(beam);
  }
  else if (t === 'rail') {
    const hz = w > d, len = hz ? w : d, n = Math.max(2, Math.round(len / 1.4));
    cube(x, h - .04, z, hz ? w : .08, .08, hz ? .08 : d, '#e3b23c', null, L); cube(x, y0 + .5, z, hz ? w : .05, .05, hz ? .05 : d, '#e3b23c', null, L);
    for (let i = 0; i <= n; i++) { const of = -len / 2 + i * len / n; cube(hz ? x + of : x, y0 + .5, hz ? z : z + of, .07, 1, .07, '#e3b23c', null, L); }
  }
  else if (t === 'stairs') {
    const along = ax === 'z', len = along ? d : w, n = Math.max(3, Math.round(h / .25)), sl = len / n;
    for (let i = 0; i < n; i++) {
      const top = h * (i + 1) / n, off = (i + .5) * sl, pos = dir > 0 ? -len / 2 + off : len / 2 - off;
      along ? cube(x, top / 2, z + pos, w, top, sl + .01, i % 2 ? '#9a948a' : '#a49e93', null, L) : cube(x + pos, top / 2, z, sl + .01, top, d, i % 2 ? '#9a948a' : '#a49e93', null, L);
    }
    const hz = !along; for (const s of [-1, 1]) cube(hz ? x : x + s * (w / 2 - .03), h / 2 + .6, hz ? z + s * (d / 2 - .03) : z, hz ? w : .06, .06, hz ? .06 : d, '#e3b23c', null, L).rotation[hz ? 'z' : 'x'] = Math.atan2(h, len) * (dir > 0 ? (hz ? 1 : -1) : (hz ? -1 : 1));
  }
  else if (t === 'door') {
    // porta com dobradiça numa ponta; o painel gira 90° ao abrir
    const hz = w > d, len = hz ? w : d, piv = new THREE.Group();
    piv.position.set(hz ? x + hinge * len / 2 : x, 0, hz ? z : z + hinge * len / 2); wAdd(piv);
    const add = (px, py, pz, sw, sh, sd, c) => { const m = new THREE.Mesh(geoBox, mat(c)); m.scale.set(sw, sh, sd); m.position.set(px, py, pz); m.castShadow = m.receiveShadow = true; piv.add(m); return m; };
    const off = -hinge * len / 2, th = hz ? d : w;
    const dm = KA(pk(['urban/door-type-a', 'urban/door-type-b']));
    if (dm) { const pm = kitFit(dm, hz ? off : 0, 0, hz ? 0 : off, hz ? len - .04 : Math.max(th, .12), hh, hz ? Math.max(th, .12) : len - .04, hz ? 0 : PI / 2); world.remove(pm); piv.add(pm); }
    else add(hz ? off : 0, hh / 2, hz ? 0 : off, hz ? len - .04 : th, hh, hz ? th : len - .04, '#7c5a3a');
    o.piv = piv; o.ang = open ? 1 : 0; o.axis = hz ? 1 : -1; L.push(piv);
  }
  else if (t === 'bldg') skyline(o, L, r0);
  else if (t === 'tree') { const src = ASSETS.kit[pk(['nature/tree_oak', 'nature/tree_default', 'nature/tree_detailed', 'suburban/tree-large'])]; kitPlace(src, x, 0, z, 4.6 / src.userData.size.y, RR(0, TAU), L); }
  else if (t === 'roadblock') { const hz = w > d; kitPlace(ASSETS.kit['roads/construction-barrier'], x, 0, z, 8.3, hz ? PI / 2 : 0, L); }
  else if (t === 'fence') {
    // alambrado: postes e tela translúcida
    const hz = w > d, len = hz ? w : d, n = Math.max(1, Math.round(len / 2));
    for (let i = 0; i <= n; i++) { const of = -len / 2 + i * len / n; cube(hz ? x + of : x, h / 2, hz ? z : z + of, .08, h, .08, '#8a8f94', null, L); }
    const m = new THREE.Mesh(geoBox, fenceMat); m.scale.set(hz ? w : .03, h * .92, hz ? .03 : d); m.position.set(x, h * .5, z); wAdd(m); L.push(m);
    cube(x, h, z, hz ? w : .06, .06, hz ? .06 : d, '#8a8f94', null, L);
  }
  else if (t === 'pump') { cube(x, .08, z, w + .5, .16, d + .5, '#c9c2b6', null, L); cube(x, .8, z, w, 1.5, d, '#d8382a', null, L); cube(x, 1.2, z + d / 2 + .01, w * .7, .35, .03, '#1f2a36', { emissive: '#3a9a6a', emissiveIntensity: .6 }, L); cube(x, 1.58, z, w * 1.05, .1, d * 1.05, '#f2f2f2', null, L); }
  else if (t === 'dump') { if (!kitFit(KA('urban/detail-dumpster-closed'), x, 0, z, w, hh, d, w >= d ? 0 : PI / 2, L)) cube(x, hh / 2, z, w, hh, d, '#2f6a45', null, L); }
  else if (t === 'seat') { cube(x, .25, z, w, .5, d, '#2f4f7a', null, L); cube(x, .7, z + (z > -20 ? -d / 2 + .08 : d / 2 - .08), w, .5, .12, '#2f4f7a', null, L); }
  else if (t === 'bus') { cube(x, hh / 2 + .15, z, w, hh - .3, d, '#e8b830', null, L); cube(x, 1.9, z, w + .02, .7, d + .02, '#2a3542', null, L); cube(x, .12, z, w, .24, d, '#3a3a3a', null, L); }
  else if (t === 'lamp') { streetLamp(o, L, r0); }
  else if (t === 'lamp_old') { cube(x, h / 2, z, .14, h, .14, '#3a3d42', null, L); cube(x, h, z, .5, .12, .3, '#3a3d42', null, L); o.bulb = cube(x, h - .08, z, .36, .06, .2, '#fff2c8', { emissive: '#ffcf7a', emissiveIntensity: 1.2 }, L); }
  else if (t === 'porch') { cube(x, h / 2, z, w, h, d, '#b8b0a2', null, L); }
  obsMap.set(id, o); obsList.push(o); return o;
}
function initWorld(d) {
  scene.remove(world); world = new THREE.Group(); scene.add(world);
  for (const el of labels) el.el.remove(); labels = [];
  obsMap = new Map(); obsList = []; charMap = new Map(); pickMap = new Map(); fireMap = new Map(); gMap = new Map(); rMap = new Map();
  parts = []; rested = []; decals = []; grows = []; rings = []; tracers = []; snaps = []; pending = []; FX.clear(); SM.clear();
  EXIT = d.exit; myId = d.you; myChar = d.char; me = null;
  for (const c of d.carpets) flat(c.x, c.z, c.w, c.d, carpetM, .004);
  const city = d.floor === 'asphalt'; floor.material = city ? asphaltM : tileM; ZN = d.zones || ZONES.map(z => z.n); LEVEL = d.level || 'galpao';
  if (!city) for (let i = 0; i < 8; i++) { flat(-12, -4 - i * 4.4, 6, .12, paintM, .004); flat(12, -4 - i * 4.4, 6, .12, paintM, .004); }
  for (const f of d.flats || []) flat(f.x, f.z, f.w, f.d, mat(f.c), .006);
  lampLights.forEach(l => scene.remove(l)); lampLights = []; lampGlows = []; lampSpots = []; blinkers = [];
  for (let i = 0; i < 8; i++) { const pl = new THREE.PointLight(0xffc27a, 0, 14, 1.3); scene.add(pl); lampLights.push(pl); }
  if (city) for (let i = 0; i < 40; i++) { const m = new THREE.Mesh(planeGeo, pick(puddleMats)); const s = R(1.5, 4.5); m.scale.set(s, s * R(.5, 1), 1); m.rotation.set(-PI / 2, 0, R(0, TAU)); m.position.set(R(-17, 17), .01, R(-79, 79)); m.renderOrder = 1; wAdd(m); }
  maxSector = 0; sector = 0; setTimeout(() => toast(LEVEL === 'cidade' ? 'Objetivo: chegar à delegacia' : 'Galpão de testes'), 600);
  flat(EXIT.x, EXIT.z, 4, 4, exitMat, .02); exitLight.position.set(EXIT.x, 2.5, EXIT.z); exitLight.intensity = 3;
  for (let i = 0; i < 35; i++) { const m = new THREE.Mesh(planeGeo, pick(grimeMats)); const s = R(1.2, 3.5); m.scale.set(s, s, 1); m.rotation.set(-PI / 2, 0, R(0, TAU)); m.position.set(R(-17, 17), .008, R(-79, 79)); m.receiveShadow = true; wAdd(m); }
  for (const o of d.obs) buildObs(o);
  for (const D of d.decos || []) buildDeco(D);
  for (const [id, open] of d.caches) if (open) openCacheFx(id, true);
  for (const p of d.pickups) addPickup(...p);
  doorList = obsList.filter(o => o.t === 'door'); fadeList = obsList.filter(o => o.t !== 'stairs' && (o.y0 > .5 || o.h > 1.7));
  for (const f of d.fires) fireMap.set(f[0], { x: f[1], z: f[2], s: f[3] });
  for (const [id, x, z, ang, kind, col, y = 0, skin = 0] of d.dead) { const c = makeChar(id, kind, kind === 0 ? col : skin); Object.assign(c, { x, z, y, px: x, pz: z, ang }); killChar(c, 0); c.fvy = 0; c.fy = 0; }
  setRoster(d.roster); $('over').style.display = 'none';
}

/* ---------- personagens: bonecos cartunescos montados por peças (avatar.js); armas e carros Kenney (CC0) ---------- */
// armas: Weapon Pack da Kenney (CC0), low-poly de armas reais
const GUN = { pistol: 'pistol', smg: 'uzi', rifle: 'machinegun', shotgun: 'shotgun', sniper: 'sniper', lmg: 'machinegunLauncher', rpg: 'rocketlauncher', enemy: 'uziLong', ally: 'machinegun' };
const GUN_FLIP = window.GUN_FLIP ?? 0, GUN_DY = .55;
const GUN_LEN = { pistol: .42, smg: .55, rifle: .8, shotgun: .75, sniper: 1.05, lmg: .95, rpg: 1, enemy: .75, ally: .75 };
const CARS = [];
// kits de cidade da Kenney (CC0): prédios, carros, postes, obras, árvores
const KIT = {
  com: [...'abcdefghijklmn'].map(k => 'commercial/building-' + k).concat(['commercial/building-skyscraper-a', 'commercial/building-skyscraper-b', 'commercial/building-skyscraper-c']),
  ind: [...'abcdfhkmpq'].map(k => 'industrial/building-' + k),
  cars: ['police', 'taxi', 'sedan', 'suv', 'van', 'delivery', 'hatchback-sports', 'sedan-sports', 'suv-luxury', 'truck', 'garbage-truck', 'ambulance'].map(k => 'parked/' + k),
  props: ['roads/light-curved', 'roads/light-square', 'roads/construction-cone', 'roads/construction-barrier', 'roads/construction-light', 'suburban/tree-large', 'suburban/tree-small', 'nature/tree_oak', 'nature/tree_default', 'nature/tree_detailed', 'nature/plant_bushLarge', 'nature/plant_bush', 'nature/plant_bushDetailed', 'suburban/planter', 'suburban/fence-1x4',
    'urban/wall-a', 'urban/wall-b', 'urban/wall-a-painted', 'urban/wall-a-low', 'urban/door-type-a', 'urban/door-type-b', 'urban/detail-dumpster-closed', 'urban/detail-barrier-strong-type-a', 'urban/detail-barrier-strong-type-b', 'urban/detail-bench', 'urban/pallet', 'urban/truck-grey', 'urban/truck-green',
    'shop/shelf-boxes', 'shop/shelf-bags', 'shop/freezers-standing', 'shop/cash-register', 'shop/display-cans',
    'survival/box', 'survival/box-large', 'survival/box-large-open', 'survival/barrel', 'survival/chest', 'survival/fence', 'survival/metal-panel']
};
const ASSETS = { guns: {}, cars: {}, kit: {} }; let assetsReady = false;
const toonCache = new Map();
function toonify(root) {
  root.traverse(o => {
    if (!o.isMesh) return; o.castShadow = true; o.receiveShadow = true;
    const m = o.material; let t = toonCache.get(m.uuid);
    if (!t) { t = new THREE.MeshToonMaterial({ map: m.map || null, color: m.color ? m.color.clone() : 0xffffff, gradientMap: GRAD }); toonCache.set(m.uuid, t); }
    o.material = t;
  });
  return root;
}
async function loadAssets() {
  const loader = new GLTFLoader(), load = u => loader.loadAsync(u);
  await Promise.all([
    ...Object.entries(GUN).map(async ([w, b]) => { const g = await load(`/assets/kenney/weapons/${b}.glb`), sc = toonify(g.scene), grp = new THREE.Group(); if (GUN_FLIP) sc.rotation.y = PI; const bb = new THREE.Box3().setFromObject(sc); sc.position.y = -bb.min.y - (bb.max.y - bb.min.y) * GUN_DY; grp.add(sc); ASSETS.guns[w] = grp; }),
    load('/assets/kenney/weapons/grenade.glb').then(g => { const sc = toonify(g.scene), k = .28 / new THREE.Box3().setFromObject(sc).getSize(new THREE.Vector3()).y; sc.scale.setScalar(k / .9); const gg = new THREE.Group(); gg.add(sc); ASSETS.grenade = gg; }),
    ...Object.values(KIT).flat().map(async v => { const g = await load(`/assets/kenney/${v}.glb`); toonify(g.scene); const b = new THREE.Box3().setFromObject(g.scene); g.scene.userData.size = b.getSize(new THREE.Vector3()); g.scene.userData.min = b.min.clone(); ASSETS.kit[v] = g.scene; })
  ]);
  for (const [w, g] of Object.entries(ASSETS.guns)) { const b = new THREE.Box3().setFromObject(g); g.userData.s = GUN_LEN[w] / (b.max.z - b.min.z); g.userData.z0 = b.min.z * g.userData.s; }
  assetsReady = true;
}
function makeChar(id, kind, col) {
  const g = new THREE.Group(); g.rotation.order = 'YXZ';
  const A = buildAvatar(specFor(kind, col, id), GRAD); g.add(A.root);
  const ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: kind === 0 ? PCOLS[col % 8] : kind === 3 ? 0x6fdc8c : 0xffffff, transparent: true, opacity: kind === 0 ? .55 : kind === 3 ? .55 : kind === 2 ? .3 : 0, depthWrite: false }));
  ring.rotation.x = -PI / 2; ring.position.y = .04; g.add(ring);
  // sombra de contato: ajuda a ler a posição real quando o personagem está pulando ou no alto
  const blob = new THREE.Mesh(blobGeo, blobMat); blob.rotation.x = -PI / 2; wAdd(blob);
  wAdd(g);
  const c = { id, g, A, gunHold: A.gunHold, gun: null, ring, blob, kind, col, x: 0, z: 0, y: 0, px: 0, pz: 0, ang: 0, hp: 100, pop: 0, dead: false, wid: -1, flags: 0, act: 0 };
  charMap.set(id, c); return c;
}
function setKind(c, kind) {
  if (c.kind === kind) return; c.kind = kind;
  if (kind === 3) { c.ring.material.color.set(0x6fdc8c); c.ring.material.opacity = .55; c.ringBase = undefined; }
}
function setGun(c, wid) {
  if (c.wid === wid) return; c.wid = wid; const w = WIDS[wid];
  if (c.gun) c.gunHold.remove(c.gun); c.gun = null; c.gunLen = 0;
  const src = ASSETS.guns[w]; if (!src || c.kind === 2) return;
  const m = src.clone(true); m.scale.setScalar(src.userData.s || 1); m.position.z = -(src.userData.z0 || 0) - .12; c.gun = m; c.gunLen = GUN_LEN[w] || .6; c.gunHold.add(m);
}
// ações curtas (soco, chute, arremesso, usar)
const ACT = { 'attack-melee-right': ['punch', .32], 'attack-kick-right': ['kick', .45], 'interact-right': ['throw', .5] };
function playOnce(c, name) { const a = ACT[name]; if (!a || c.dead) return; c.actN = a[0]; c.actD = a[1]; c.actT = 0; }
function killChar(c, force = 1) {
  if (c.dead) return; c.dead = true; c.deathT = 0; c.ring.visible = false; c.fy = .01; c.fvy = Math.min(4, (force || 1) * .45);
  if (c.gun) { c.gunHold.remove(c.gun); FY = c.y || 0; particle('chunk', c.x, FY + 1, c.z, R(-2, 2), R(2, 4), R(-2, 2), mat('#2a2a2a'), .2); FY = 0; }
}
const ST = {};
function animChar(c, dt) {
  const ivx = (c.x - c.px) / Math.max(dt, 1e-4), ivz = (c.z - c.pz) / Math.max(dt, 1e-4); c.px = c.x; c.pz = c.z;
  const gy = c.y || 0;
  c.blob.position.set(c.x, (c.floorY ?? gy) + .02, c.z); c.blob.material.opacity = .3;
  if (c.dead) {
    c.deathT = Math.min(3, (c.deathT || 0) + dt);
    if (c.fy > 0 || c.fvy > 0) { c.fvy -= 20 * dt; c.fy = Math.max(0, c.fy + c.fvy * dt); if (c.fy === 0) c.fvy = 0; }
    if (c.deathT < 1) deadPose(c.A, c.deathT / .42);
    c.g.scale.set(1, 1, 1); c.g.rotation.set(0, c.ang, 0); c.g.position.set(c.x, gy + c.fy, c.z); c.blob.visible = false; return;
  }
  // velocidade suavizada: guia passos, inclinação e balanço do corpo
  const kv = 1 - Math.exp(-dt * 12); c.vx = (c.vx || 0) + (Math.max(-12, Math.min(12, ivx)) - (c.vx || 0)) * kv; c.vz = (c.vz || 0) + (Math.max(-12, Math.min(12, ivz)) - (c.vz || 0)) * kv;
  const sp = Math.hypot(c.vx, c.vz), s = Math.sin(c.ang), co = Math.cos(c.ang), fw = c.vx * s + c.vz * co, sd = c.vx * co - c.vz * s;
  c.cr = (c.cr || 0) + (((c.flags & 32) && !(c.flags & 128) ? 1 : 0) - (c.cr || 0)) * Math.min(1, dt * 12);
  const sprint = (c.flags & 256) && sp > 3, slide = c.flags & 128, shoot = (c.shotT || 0) > 0; c.shotT = (c.shotT || 0) - dt;
  if (c.actN) { c.actT += dt; if (c.actT >= c.actD) c.actN = null; }
  ST.vx = c.vx; ST.vz = c.vz; ST.aim = 0; ST.gun = c.gun ? c.gunLen : 0; ST.crouch = c.cr; ST.sprint = sprint; ST.slide = slide; ST.vault = c.flags & 64; ST.shoot = shoot;
  ST.act = c.actN; ST.actT = c.actN ? c.actT / c.actD : 1; ST.zombie = c.A.S.zombie; ST.recoil = c.recoil || 0; ST.dead = false;
  // a pose é calculada no espaço do personagem (que já olha para a mira): a velocidade vai para o espaço local
  const lvx = c.vx * co - c.vz * s, lvz = c.vx * s + c.vz * co; ST.vx = lvx; ST.vz = lvz;
  poseAvatar(c.A, ST, dt);
  c.pop = Math.max(0, c.pop - dt * 1.2); const p = c.pop;
  c.g.scale.set(1 + p, 1 - p, 1 + p);
  c.lean = (c.lean || 0) + (Math.max(-.12, Math.min(.12, fw * .02)) - (c.lean || 0)) * Math.min(1, dt * 8);
  c.tilt = (c.tilt || 0) + (Math.max(-.1, Math.min(.1, -sd * .02)) - (c.tilt || 0)) * Math.min(1, dt * 8);
  c.g.position.set(c.x, gy, c.z); c.g.rotation.set(slide ? -.2 : c.lean, c.ang, c.tilt);
  if (c.flags & 2) { c.rollT = (c.rollT || 0) + dt; const k = Math.min(1, c.rollT / .34); c.g.rotation.x = k * TAU; c.g.position.y = gy + Math.sin(k * PI) * .35; c.g.scale.y = 1; } else c.rollT = 0;
  if (c.ringBase === undefined) c.ringBase = c.ring.material.color.getHex();
  c.ring.material.color.setHex((c.flags & 16) ? 0x56c8ff : c.ringBase); c.ring.position.y = .04 + ((c.floorY ?? gy) - gy);
  c.blob.visible = true; const air = Math.max(0, gy - (c.floorY ?? gy)); c.blob.scale.setScalar(Math.max(.4, 1 - air * .25));
}

/* ---------- efeitos ---------- */
let FY = 0; // altura do chão onde o efeito acontece (mezanino, caixotes)
function tracer(x1, z1, x2, z2, w = 1) {
  const len = Math.hypot(x2 - x1, z2 - z1); if (len < .3) return;
  const m = new THREE.Mesh(trGeo, new THREE.MeshBasicMaterial({ color: 0xfff0c0, transparent: true, opacity: .95, blending: THREE.AdditiveBlending, depthWrite: false }));
  m.position.set((x1 + x2) / 2, FY + 1.2, (z1 + z2) / 2); m.scale.set(w, w, len); m.lookAt(x2, FY + 1.2, z2); wAdd(m); tracers.push({ m, t: .06 + w * .02, d: .06 + w * .02 });
}
function particle(k, x, y, z, vx, vy, vz, material, size) {
  const m = new THREE.Mesh(geoBox, material || PM[k]);
  if (k === 'casing') m.scale.set(.055, .055, .15); else if (k === 'shell') m.scale.set(.09, .09, .2); else if (size) m.scale.set(size * R(.6, 1.4), size * R(.5, 1), size * R(.6, 1.4)); else m.scale.setScalar(R(.04, .08));
  m.castShadow = k !== 'blood'; m.position.set(x, y, z); m.rotation.set(R(0, TAU), R(0, TAU), 0); wAdd(m);
  parts.push({ m, k: k === 'shell' ? 'casing' : k, shell: k === 'shell', vx, vy, vz, sx: R(-12, 12), sz: R(-12, 12), fl: groundAt(x, z, y - .2, obsList, 0) });
}
let decalN = 0;
function decal(x, z, s, grow, mats = bloodMats) {
  const m = new THREE.Mesh(planeGeo, pick(mats)); m.rotation.set(-PI / 2, 0, R(0, TAU)); m.position.set(x, FY + .012 + (decalN++ % 40) * .0003, z);
  m.scale.set(grow ? .1 : s, grow ? .1 : s, 1); m.receiveShadow = true; m.renderOrder = 1; wAdd(m); decals.push(m);
  if (grow) grows.push({ m, s, t: 0 }); if (decals.length > 260) world.remove(decals.shift());
}
function sparks(x, y, z, dx, dz, n = 5) { for (let i = 0; i < n; i++) FX.emit(x, y, z, -dx * R(2, 7) + R(-2.5, 2.5), R(0, 4), -dz * R(2, 7) + R(-2.5, 2.5), R(.12, .3), .16, .05, C.spark0, C.spark1, 1, 1, 12); }
function puff(x, y, z, n, c0, c1, s0, s1, life, a = .5, spd = 1) { for (let i = 0; i < n; i++) SM.emit(x + R(-.1, .1), y, z + R(-.1, .1), R(-spd, spd), R(0, spd * .6), R(-spd, spd), R(life * .7, life * 1.3), s0, s1, c0, c1, a, 2.2, -.2); }
function muzzleFx(x, z, a, s) {
  const dx = Math.sin(a), dz = Math.cos(a);
  FX.emit(x, FY + 1.2, z, 0, 0, 0, .05, 1.1 * s, .7 * s, C.white, C.fire0, 1);
  for (let i = 0; i < 3; i++) FX.emit(x, FY + 1.2, z, dx * R(6, 14) + R(-1, 1), R(-.3, .3), dz * R(6, 14) + R(-1, 1), R(.04, .08), .35 * s, .15, C.fire0, C.fire1, 1, 6);
  SM.emit(x + dx * .2, FY + 1.2, z + dz * .2, dx * R(1, 2.5), R(.2, .6), dz * R(1, 2.5), R(.4, .8), .2 * s, R(.8, 1.3) * s, C.gun0, C.gun1, .3, 3, -.3);
}
function ringFx(x, z, r, op = .9, col = 0xffc890, dur = .32) {
  const m = new THREE.Mesh(new THREE.RingGeometry(.85, 1, 48), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false }));
  m.rotation.x = -PI / 2; m.position.set(x, FY + .1, z); wAdd(m); rings.push({ m, t: 0, r, op, dur });
}
function casingFx(x, z, a, shell) { const rx = Math.cos(a), rz = -Math.sin(a); particle(shell ? 'shell' : 'casing', x + rx * .2 + Math.sin(a) * .3, FY + 1.2, z + rz * .2 + Math.cos(a) * .3, rx * R(1.8, 3.4) + R(-.4, .4), R(2, 3.2), rz * R(1.8, 3.4) + R(-.4, .4)); }
function label(text, follow, x, z, dur, cls) {
  const el = document.createElement('div'); el.className = 'lbl' + (cls ? ' ' + cls : ''); if (cls === 'sk') el.innerHTML = SKULL; else el.textContent = text;
  document.body.appendChild(el); labels.push({ el, f: follow, x, z, t: dur, d: dur });
}
// impacto de bala conforme o material atingido
const DEB = { wood: ['#8d6c45', '#a8763f'], brick: ['#a95a42', '#c27358'], concrete: ['#b9b4aa', '#8f8a80'], metal: ['#4a5058', '#7d838a'], sheet: ['#5b6168', '#2f6a45'], glass: ['#cfeaf6', '#9fd0e8'], chain: ['#8a8f94'], solid: ['#8a8480', '#6f6a66'] };
function impactFx(m, x, z, dx, dz) {
  const deb = DEB[m] || DEB.solid, chip = (n, s, up = 3) => { for (let i = 0; i < n; i++) particle('chunk', x, FY + R(.5, 1.5), z, -dx * R(1, 4) + R(-1.5, 1.5), R(1, up), -dz * R(1, 4) + R(-1.5, 1.5), mat(pick(deb)), s); };
  if (m === 'wood') { chip(2, .09); puff(x, FY + 1, z, 2, C.dust0, C.dust1, .3, 1, .6, .4); }
  else if (m === 'brick' || m === 'concrete' || m === 'solid') { chip(m === 'solid' ? 1 : 2, .07); puff(x, FY + 1.2, z, 3, C.dust0, C.dust1, .3, 1.3, .8, .5, .8); sparks(x, FY + 1.2, z, dx, dz, 2); }
  else if (m === 'glass') { chip(5, .05, 4); }
  else { sparks(x, FY + 1.1, z, dx, dz, 6); chip(1, .05); }
  impactSfx(m, dv(x, z), pv(x));
}
function explodeFx(x, z, r, sc) {
  FX.emit(x, FY + .8, z, 0, 0, 0, .14, r * 2.2 * sc, r * 2.8 * sc, C.white, C.fire0, 1);
  for (let i = 0; i < 30 * sc; i++) { const a = R(0, TAU), s = R(1.5, 7) * sc; FX.emit(x + R(-.3, .3), FY + R(.3, 1), z + R(-.3, .3), Math.sin(a) * s, R(1, 6), Math.cos(a) * s, R(.35, .85), R(.8, 1.5) * sc, R(2, 3.6) * sc, C.fire0, C.fire1, 1, 3.2, -1); }
  for (let i = 0; i < 36 * sc; i++) { const a = R(0, TAU), s = R(4, 13); FX.emit(x, FY + .8, z, Math.sin(a) * s, R(2, 9), Math.cos(a) * s, R(.5, 1.5), .16, .05, C.spark0, C.spark1, 1, .6, 10); }
  for (let i = 0; i < 24 * sc; i++) { const a = R(0, TAU), s = R(.4, 3.2); SM.emit(x + R(-.5, .5), FY + R(.4, 1.4), z + R(-.5, .5), Math.sin(a) * s, R(.4, 2), Math.cos(a) * s, R(2.2, 4.5), R(1, 2) * sc, R(3.5, 6.5) * sc, C.smoke0, C.smoke1, .78, 1.1, -.35); }
  for (let i = 0; i < 10; i++) { const a = R(0, TAU), s = R(3, 9); particle('chunk', x, FY + .5, z, Math.sin(a) * s, R(3, 9), Math.cos(a) * s, PM.dark, R(.08, .2)); }
  ringFx(x, z, r * 1.6); decal(x, z, r * .9, false, scorchMats);
  xf.position.set(x, FY + 2.5, z); xf.intensity = 110 * sc;
  const dp = Math.hypot(x - view.x, z - view.z); flashV = Math.min(.35, flashV + .25 * sc * Math.max(0, 1 - dp / 25));
  shake = Math.min(1.4, shake + Math.max(.1, 1.2 - dp / 20) * sc); if (dp < 20) hitstop = Math.max(hitstop, .06); boom(dp, sc); stress += Math.max(0, 10 - dp / 3);
  for (let i = rested.length - 1; i >= 0; i--) { const p = rested[i], dx = p.m.position.x - x, dz = p.m.position.z - z, d = Math.hypot(dx, dz); if (d < r * 1.3) { const k = (1 - d / (r * 1.3)) * 9 + 1; rested.splice(i, 1); parts.push({ m: p.m, k: p.k, vx: dx / (d || 1) * k + R(-1, 1), vy: R(2, 6) * k / 6 + 2, vz: dz / (d || 1) * k + R(-1, 1), sx: R(-12, 12), sz: R(-12, 12) }); } }
}
function destroyFx(id, dx, dz) {
  const o = obsMap.get(id); if (!o) return; obsMap.delete(id); const i = obsList.indexOf(o); if (i >= 0) obsList.splice(i, 1);
  if (o.ring) world.remove(o.ring);
  for (const m of o.meshes) {
    const big = Math.max(m.scale.x, m.scale.y, m.scale.z) > 1.2;
    const vx = () => dx * R(1, 5) + (m.position.x - o.x) * R(1, 3) + R(-2, 2), vz = () => dz * R(1, 5) + (m.position.z - o.z) * R(1, 3) + R(-2, 2);
    if (big || o.t === 'barrel' || o.t === 'car') { world.remove(m); const n = o.t === 'car' ? 3 : Math.min(8, 2 + Math.round(m.scale.x * m.scale.y * m.scale.z * 3)); for (let k = 0; k < n; k++) particle('chunk', m.position.x + R(-.5, .5) * m.scale.x, m.position.y, m.position.z + R(-.5, .5) * m.scale.z, vx(), R(2, 6), vz(), m.material, R(.15, .4)); }
    else parts.push({ m, k: 'chunk', vx: vx(), vy: R(2, 6), vz: vz(), sx: R(-9, 9), sz: R(-9, 9) });
  }
  // destroços conforme o material: tijolo e concreto viram entulho e muita poeira, vidro estilhaça, metal solta faísca
  const deb = DEB[o.m] || DEB.solid, dist = Math.hypot(o.x - view.x, o.z - view.z), vol = Math.max(.3, o.w * o.d * (o.h - (o.y0 || 0)));
  if (o.m === 'brick' || o.m === 'concrete') {
    const n = Math.min(26, 8 + vol * 4); for (let k = 0; k < n; k++) particle('chunk', o.x + R(-.5, .5) * o.w, R(o.y0 || 0, o.h), o.z + R(-.5, .5) * o.d, dx * R(1, 6) + R(-2, 2), R(1, 5), dz * R(1, 6) + R(-2, 2), mat(pick(deb)), R(.12, .32));
    puff(o.x, 1.2, o.z, 18, C.dust0, C.dust1, 1, 3.4, 2.2, .7, 2.6); FY = o.y0 || 0; decal(o.x, o.z, Math.max(o.w, o.d) * .9, false, rubbleMats); FY = 0;
    crumbleSfx(o.m, dist, pv(o.x));
  } else if (o.m === 'glass') {
    for (let k = 0; k < 30; k++) particle('chunk', o.x + R(-.5, .5) * o.w, R(.6, o.h), o.z + R(-.5, .5) * o.d, dx * R(1, 4) + R(-1.5, 1.5), R(.5, 3), dz * R(1, 4) + R(-1.5, 1.5), glassChip, R(.04, .1));
    crumbleSfx('glass', dist, pv(o.x));
  } else if (o.m === 'metal' || o.m === 'sheet') { sparks(o.x, 1, o.z, -dx, -dz, 14); puff(o.x, .8, o.z, 8, C.dust0, C.dust1, .8, 2.4, 1.2, .5, 2); crumbleSfx(o.m, dist, pv(o.x)); }
  else { puff(o.x, .8, o.z, 10, C.dust0, C.dust1, .8, 2.6, 1.4, .55, 2.2); crumbleSfx(o.m, dist, pv(o.x)); }
  shake = Math.min(1, shake + .12);
}
function openCacheFx(id, silent) { const o = obsMap.get(id); if (!o || !o.lid) return; const op = ASSETS.kit['survival/box-large-open']; if (op && o.lid.parent) { const L = o.meshes, n = kitFit(op, o.x, 0, o.z, 1, .78, .7, PI / 2, L); o.lid.parent.remove(o.lid); L.splice(L.indexOf(o.lid), 1); o.lid = n; } else { o.lid.position.y = .9; o.lid.rotation.z = .9; } o.ring.visible = false; o.open = true; if (!silent) puff(o.x, .7, o.z, 4, C.dust0, C.dust1, .3, 1, .7, .4, .8); }
function addPickup(id, kind, x, z, y = 0) {
  const g = new THREE.Group(); const col = WD[kind] ? 0xffd36b : { ammo: 0xb7dc7a, med: 0xff7a7a, scrap: 0x9fc8e8, grenade: 0xc8e07a }[kind];
  const ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: .6, depthWrite: false })); ring.rotation.x = -PI / 2; ring.position.y = .03; g.add(ring);
  const item = new THREE.Group(); g.add(item);
  const add = (x, y, z, w, h, d, c) => { const m = new THREE.Mesh(geoBox, mat(c)); m.scale.set(w, h, d); m.position.set(x, y, z); m.castShadow = true; item.add(m); return m; };
  if (WD[kind] && ASSETS.guns[kind]) { const m = ASSETS.guns[kind].clone(true); m.scale.setScalar(ASSETS.guns[kind].userData.s * 1.25); m.position.y = .22; m.rotation.z = .25; item.add(m); }
  else if (kind === 'grenade' && ASSETS.grenade) { for (const sx of [-1, 1]) { const m = ASSETS.grenade.clone(true); m.scale.setScalar(.9); m.position.set(sx * .16, .05, 0); item.add(m); } }
  else if (kind === 'ammo') add(0, .15, 0, .45, .3, .3, '#4f5534');
  else if (kind === 'grenade') { for (const s of [-1, 1]) { const m = new THREE.Mesh(gGeo, mat('#3c4a2a')); m.position.set(s * .15, .14, 0); item.add(m); } }
  else if (kind === 'scrap') { add(0, .08, 0, .34, .1, .22, '#8a9096'); add(.08, .14, .05, .14, .08, .3, '#6c7278').rotation.y = .6; }
  else { add(0, .13, 0, .42, .26, .32, '#e8e4dc'); add(0, .27, 0, .3, .02, .08, '#c0392b'); add(0, .27, 0, .08, .02, .22, '#c0392b'); }
  g.rotation.y = R(0, TAU); g.position.set(x, y, z); wAdd(g); pickMap.set(id, { g, ring, item, x, z, y, t: R(0, 6) });
}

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

/* ---------- rede ---------- */
const sock = io({ autoConnect: false, transports: ['websocket', 'polling'] });
let joined = false, myName = '', snaps = [], timeOff = null, me = null, pending = [], seq = 0, rtt = 0;
const pred = { x: 0, z: 76, roll: 0, rollCd: 0, rdx: 0, rdz: 1, r: .42 }, vOff = { x: 0, z: 0 }, view = { x: 0, z: 76 };
sock.on('connect', () => { $('net').style.display = 'none'; if (myName) sock.emit('join', myName); });
sock.on('disconnect', () => { $('net').textContent = 'Reconectando…'; $('net').style.display = 'block'; });
sock.on('full', () => { $('net').textContent = 'Partida cheia (8 jogadores)'; $('net').style.display = 'block'; });
sock.on('init', d => { initWorld(d); joined = true; if (d.env) setEnv(d.env[0], d.env[1], true); });
sock.on('env', ([h, w]) => { setEnv(h, w); toast(`${String(Math.floor(h)).padStart(2, '0')}:${String(Math.round(h % 1 * 60)).padStart(2, '0')} · ${(WEATHER[w] || WEATHER.clear).n}`); });
sock.on('you', id => { myChar = id; me = null; pending = []; });
sock.on('roster', setRoster);
sock.on('toast', t => toast(t));
setInterval(() => { if (sock.connected) { const t0 = performance.now(); sock.emit('ping2', t0, () => { rtt = performance.now() - t0; $('ping').textContent = Math.round(rtt) + ' ms'; }); } }, 2000);
function setRoster(r) {
  roster = r; const keep = new Set();
  for (const [pid, name, col, cid] of r) { if (pid === myId) continue; keep.add(pid); let el = nameEls.get(pid); if (!el) { el = document.createElement('div'); el.className = 'lbl nm'; document.body.appendChild(el); nameEls.set(pid, el); } el.textContent = name; el.style.color = PCOLS[col % 8]; el.cid = cid; }
  for (const [pid, el] of nameEls) if (!keep.has(pid)) { el.remove(); nameEls.delete(pid); }
}
sock.on('s', s => {
  if (!joined) return;
  const now = performance.now() / 1000, est = s.t - now; timeOff = timeOff === null ? est : Math.abs(est - timeOff) > 1 ? est : timeOff + (est - timeOff) * .05;
  const cm = new Map(); for (const a of s.c) cm.set(a[0], a);
  snaps.push({ t: s.t, cm, gm: new Map(s.g.map(a => [a[0], a])), rm: new Map(s.r.map(a => [a[0], a])) }); if (snaps.length > 40) snaps.shift();
  for (const a of s.c) {
    let c = charMap.get(a[0]); if (!c) { c = makeChar(a[0], a[6], a[7]); c.x = c.px = a[1]; c.z = c.pz = a[2]; c.y = a[9] || 0; }
    setKind(c, a[6]); c.hp = a[4]; c.flags = a[5]; if (!c.dead) setGun(c, a[8]); if (a[5] & 1 && !c.dead) killChar(c, 1);
  }
  teamKills = s.k;
  for (const e of s.e) handleEvent(e);
  const m = s.me; const prevMe = me; me = m;
  if (m && prevMe && m[10] >= 0 && prevMe[10] < 0) { const w = m[9][m[8]] || m[9][0]; reloadSfx(ORDER[w[0]], WD[ORDER[w[0]]].rl); }
  // reconciliação do próprio movimento
  if (m && !m[13]) {
    const ox = pred.x + vOff.x, oz = pred.z + vOff.z;
    Object.assign(pred, { x: m[1], z: m[2], roll: m[3], rollCd: m[4], rdx: m[5], rdz: m[6], vx: m[15], vz: m[16], sta: m[17], staD: m[18], ex: m[19], y: m[20], vy: m[21], slideCd: m[24] });
    const v = m[22]; pred.vault = v ? { t: v[0], x0: v[1], z0: v[2], y0: v[3], x1: v[4], z1: v[5], y1: v[6] } : null;
    const sl = m[23]; if (sl) { pred.slide = sl[0]; pred.sdx = sl[1]; pred.sdz = sl[2]; } else pred.slide = 0;
    pending = pending.filter(p => p.s > m[0]);
    const slow = WD[ORDER[(m[9][m[8]] || [0])[0]]].slow || 1; pred.slow = slow;
    for (const p of pending) stepPlayer(pred, p, p.dt, obsList);
    vOff.x = ox - pred.x; vOff.z = oz - pred.z; if (Math.hypot(vOff.x, vOff.z) > 3 || pred.vault) vOff.x = vOff.z = 0;
    if (prevMe && prevMe[13]) { vOff.x = vOff.z = 0; }
  }
});
let teamKills = 0;
function handleEvent(e) {
  const k = e[0]; FY = 0;
  if (k === 'f') {
    const [, cid, wi, mx, mz, a, y = 0] = e, w = WIDS[wi], wd = WD[w] || WD.enemy, c = charMap.get(cid);
    if (c) c.shotT = .15;
    if (cid === myChar) return; // o próprio tiro já foi tocado localmente
    FY = y; muzzleFx(mx, mz, a, wd.fx || 1); if (!wd.rocket) casingFx(mx - Math.sin(a) * .9, mz - Math.cos(a) * .9, a, wd.shell);
    const L = c && c.kind === 1 ? ef : pf; L.position.set(mx, y + 1.3, mz); L.intensity = 18 * (wd.fx || 1);
    gunSfx(w || 'enemy', dv(mx, mz), pv(mx));
  } else if (k === 's') {
    const [, mx, mz, ex, ez, tw, hit, dx, dz, y = 0] = e; FY = y; tracer(mx, mz, ex, ez, tw); if (hit && hit !== 1) impactFx(hit, ex, ez, dx, dz);
    // bala de outro passando perto de você: zunido
    if (dv(mx, mz) > 3 && me && !me[13]) { const lx = ex - mx, lz = ez - mz, L2 = lx * lx + lz * lz || 1, k = Math.max(0, Math.min(1, ((view.x - mx) * lx + (view.z - mz) * lz) / L2)), d = Math.hypot(mx + lx * k - view.x, mz + lz * k - view.z); if (d < 1.8 && k > .05 && k < .98) whizSfx(pv(mx + lx * k)); }
    // rastro de fumaça fino que fica pairando um instante no caminho da bala
    const L = Math.hypot(ex - mx, ez - mz), n = Math.min(14, Math.ceil(L / 1.4 * (.6 + tw * .4)));
    for (let i = 0; i < n; i++) { const t = (i + Math.random()) / n, x = mx + (ex - mx) * t, z = mz + (ez - mz) * t; SM.emit(x, y + 1.2 + R(-.05, .05), z, R(-.15, .15), R(.05, .3), R(-.15, .15), R(.5, 1.1) * (1 - t * .4), .1 * tw, R(.35, .6) * tw, C.gun0, C.gun1, .16 * (1 - t * .5), 2, -.1); }
  }
  else if (k === 'h') {
    const [, id, hx, hz, dx, dz, src] = e, c = charMap.get(id), y = c ? c.y || 0 : 0; FY = y;
    for (let i = 0; i < 5; i++) particle('blood', hx, y + 1.1, hz, dx * R(1, 4) + R(-1, 1), R(.5, 2.5), dz * R(1, 4) + R(-1, 1));
    for (let i = 0; i < 2; i++) SM.emit(hx, y + 1.1, hz, dx * R(.5, 2) + R(-.4, .4), R(0, .5), dz * R(.5, 2) + R(-.4, .4), R(.3, .5), .25, R(.7, 1.1), C.blood0, C.blood1, .75, 3);
    if (Math.random() < .6) decal(hx + dx * R(.4, 1.4), hz + dz * R(.4, 1.4), R(.35, .8));
    if (c) { c.pop = .14; c.hitT = .2; }
    if (src === myChar && id !== myChar) hitmark = .1;
    if (id === myChar) { hurtV = Math.min(1, hurtV + .35); stress += 8; shake = Math.min(1, shake + .15); }
  } else if (k === 'u') { const c = charMap.get(e[1]); if (c) c.pop = .08; if (e[1] === myChar) { hurtV = Math.min(1, hurtV + .15); stress += 3; } }
  else if (k === 'k') {
    const [, id, dx, dz, force, src] = e, c = charMap.get(id); if (!c) return;
    killChar(c, force);
    const y = c.y || 0; setTimeout(() => { FY = y; decal(c.x, c.z, R(1.4, 2), true); FY = 0; }, 350);
    if (c.kind === 1) { label('', null, c.x, c.z, 1.4, 'sk'); if (src === myChar) { killmark = .22; hitstop = Math.max(hitstop, .05); } }
    if (id === myChar) toast('Você caiu');
  } else if (k === 'a') { const c = charMap.get(e[1]); if (c) label('!', c, 0, 0, .9, 'al'); }
  else if (k === 'q') { const c = charMap.get(e[1]); if (c) label('?', c, 0, 0, 1.1, 'q'); }
  else if (k === 'tk') {
    const a = charMap.get(e[1]), v = charMap.get(e[2]);
    if (v) { FY = v.y || 0; for (let i = 0; i < 8; i++) particle('blood', v.x, FY + 1.2, v.z, R(-1.5, 1.5), R(.5, 2), R(-1.5, 1.5)); decal(v.x, v.z, R(.6, 1)); fleshSfx(dv(v.x, v.z), pv(v.x)); }
    if (e[1] === myChar) { killmark = .3; hitstop = Math.max(hitstop, .09); toast('Abate silencioso'); }
    if (a) { a.pop = .1; playOnce(a, 'attack-melee-right'); }
  }
  else if (k === 'ml') {
    const c = charMap.get(e[1]); if (!c) return; playOnce(c, e[2] ? 'attack-kick-right' : 'attack-melee-right');
    const d = Math.hypot(c.x - view.x, c.z - view.z); meleeSfx(!!e[3], d, pv(c.x));
    if (e[3] && e[1] === myChar) { shake = Math.min(1, shake + .2); hitstop = Math.max(hitstop, .05); }
    if (e[3] === 2) { FY = c.y || 0; puff(c.x + Math.sin(c.ang) * .9, FY + 1, c.z + Math.cos(c.ang) * .9, 4, C.dust0, C.dust1, .3, 1, .6, .45, 1); }
  }
  else if (k === 'dr') { const o = obsMap.get(e[1]); if (o) { o.open = !!e[2]; if (e[3]) { o.kick = 1; puff(o.x, 1.2, o.z, 8, C.dust0, C.dust1, .4, 1.6, .9, .5, 2); sound([.9, 600, .5], Math.hypot(o.x - view.x, o.z - view.z)); if (Math.hypot(o.x - view.x, o.z - view.z) < 8) shake = Math.min(1, shake + .25); } else sound([.25, 1200, .6], Math.hypot(o.x - view.x, o.z - view.z)); } }
  else if (k === 'b') { const c = charMap.get(e[1]); if (c) label(e[2], c, 0, 0, 1.5); }
  else if (k === 'x') { FY = e[5] || 0; explodeFx(e[1], e[2], e[3], e[4]); }
  else if (k === 'd') { const o = obsMap.get(e[1]); FY = o ? o.y0 || 0 : 0; destroyFx(e[1], e[2], e[3]); }
  else if (k === 'o+') { buildObs(e[1]); decal(e[1][1], e[1][2], 4.5, false, scorchMats); }
  else if (k === 'f+') fireMap.set(e[1], { x: e[2], z: e[3], s: e[4] });
  else if (k === 'f-') fireMap.delete(e[1]);
  else if (k === 'p+') addPickup(e[1], e[2], e[3], e[4], e[5] || 0);
  else if (k === 'p-') { const p = pickMap.get(e[1]); if (p) { puff(p.x, p.y + .3, p.z, 3, C.dust0, C.dust1, .2, .8, .5, .35, .6); world.remove(p.g); pickMap.delete(e[1]); } }
  else if (k === 'c') openCacheFx(e[1]);
  else if (k === 'g') { const c = charMap.get(e[1]); if (c) { sound([.3, 4000, 2], Math.hypot(c.x - view.x, c.z - view.z)); playOnce(c, 'interact-right'); } }
  else if (k === 'rm') { const c = charMap.get(e[1]); if (c) { world.remove(c.g); charMap.delete(e[1]); } }
  else if (k === 'end') { $('ovt').textContent = e[1] ? 'Extração concluída' : 'Esquadrão abatido'; $('ovs').textContent = e[2]; $('over').style.display = 'flex'; }
  FY = 0;
}

/* ---------- entrada ---------- */
const keys = {}, mouse = { x: innerWidth / 2, y: innerHeight / 2, down: false }; let mode = isTouch ? 'touch' : 'mouse', aimAng = PI, rollReq = false; const aimPt = { x: 0, z: 70, ok: false };
let moveRel = 'screen', moveBasis = null, aimDist = 9, faceAng = 0; try { moveRel = localStorage.getItem('gtd-move2') || 'screen'; } catch (e) { }
const act = a => { if (joined && me && !me[13]) sock.emit('act', a); };
const reload = () => act({ k: 'rl' }), swap = i => act({ k: 'sw', i }), interact = () => act({ k: 'it' });
// granada: segurar mira (arco + área de explosão), soltar lança
let gAim = null, crouch = false, sprintKey = false;
function gTarget() {
  let d = gAim && gAim.d !== undefined ? gAim.d : 9, a = gAim && gAim.a !== undefined ? gAim.a : aimAng;
  if (mode === 'mouse' && aimPt.ok && (!gAim || gAim.d === undefined)) { const dx = aimPt.x - pred.x, dz = aimPt.z - pred.z; d = Math.hypot(dx, dz); a = Math.atan2(dx, dz); }
  d = Math.max(1.5, Math.min(GMAX, d)); return { x: pred.x + Math.sin(a) * d, z: pred.z + Math.cos(a) * d };
}
const grenadeStart = src => { if (!me || me[13] || me[11] <= 0 || gAim) return; gAim = { src }; };
const grenadeEnd = src => { if (!gAim || gAim.src !== src) return; const t = gTarget(); gAim = null; act({ k: 'gr', x: t.x, z: t.z }); };
const grenadeCancel = () => { gAim = null; };
const grenade = () => { grenadeStart('tap'); grenadeEnd('tap'); };
const roll = () => { rollReq = true; };
let slideReq = false; const lastMv = { x: 0, z: 0 };
const melee = () => act({ k: 'ml' }), kick = () => act({ k: 'kk' });
// agachar enquanto corre vira deslize; parado ou andando, alterna agachado
function crouchOrSlide() { if (pred.sprint) { slideReq = true; return; } crouch = !crouch; const b = $('bCr'); if (b) b.classList.toggle('on', crouch); }
addEventListener('keydown', e => {
  if (e.target && e.target.tagName === 'INPUT') return;
  keys[e.code] = true; if (e.repeat) return;
  if (e.code === 'KeyR') reload(); if (e.code === 'KeyQ') swap(); if (e.code === 'KeyE') interact(); if (e.code === 'KeyG') grenadeStart('g');
  if (e.code === 'KeyC' || e.code === 'ControlLeft') { e.preventDefault(); crouchOrSlide(); }
  if (e.code === 'KeyF') melee(); if (e.code === 'KeyV') kick();
  if (e.code === 'Space') { e.preventDefault(); roll(); }
  if (e.code === 'Escape') grenadeCancel();
  // teste de ambiente: [ e ] mudam a hora, L troca o clima
  if (e.code === 'BracketLeft' || e.code === 'BracketRight') act({ k: 'env', h: envState.hour + (e.code === 'BracketRight' ? 1.5 : -1.5) });
  if (e.code === 'KeyK') act({ k: 'lvl' });
  if (e.code === 'KeyM') { moveRel = moveRel === 'aim' ? 'screen' : 'aim'; try { localStorage.setItem('gtd-move2', moveRel); } catch (er) { } toast(moveRel === 'aim' ? 'Movimento alternativo: W vai para onde você mira' : 'Movimento padrão: W para cima, mouse mira'); }
  if (e.code === 'KeyL') { const ks = Object.keys(WEATHER); act({ k: 'env', w: ks[(ks.indexOf(envState.weather) + 1) % ks.length] }); }
  const d = +e.key; if (d >= 1 && d <= 7) swap(d - 1);
});
addEventListener('keyup', e => { keys[e.code] = false; if (e.code === 'KeyG') grenadeEnd('g'); });
addEventListener('contextmenu', e => e.preventDefault());
addEventListener('wheel', e => { if (!me) return; const n = me[9].length; if (n < 2) return; swap((me[8] + (e.deltaY > 0 ? 1 : n - 1)) % n); }, { passive: true });
const joyEl = { L: $('jl'), R: $('jr') }, joy = { L: null, R: null };
cv.addEventListener('pointerdown', e => {
  if (e.pointerType === 'touch') { const s = e.clientX < innerWidth / 2 ? 'L' : 'R'; if (joy[s]) return; joy[s] = { id: e.pointerId, ox: e.clientX, oy: e.clientY, dx: 0, dy: 0 }; const el = joyEl[s]; el.style.display = 'block'; el.style.left = e.clientX + 'px'; el.style.top = e.clientY + 'px'; el.firstElementChild.style.transform = ''; mode = 'touch'; }
  else { mode = 'mouse'; if (e.button === 0) { if (gAim) grenadeCancel(); else mouse.down = true; } else if (e.button === 2) grenadeStart('m'); }
});
addEventListener('pointermove', e => {
  if (e.pointerType === 'touch') { for (const s of ['L', 'R']) { const j = joy[s]; if (!j || j.id !== e.pointerId) continue; let dx = e.clientX - j.ox, dy = e.clientY - j.oy; const m = Math.hypot(dx, dy), mx = 55; if (m > mx) { dx *= mx / m; dy *= mx / m; } j.dx = dx / mx; j.dy = dy / mx; joyEl[s].firstElementChild.style.transform = `translate(${dx}px,${dy}px)`; } }
  else { mouse.x = e.clientX; mouse.y = e.clientY; mode = 'mouse'; }
});
const up = e => { if (e.pointerType === 'touch') { for (const s of ['L', 'R']) if (joy[s] && joy[s].id === e.pointerId) { joy[s] = null; joyEl[s].style.display = 'none'; } } else if (e.button === 0) mouse.down = false; else if (e.button === 2) grenadeEnd('m'); };
addEventListener('pointerup', up); addEventListener('pointercancel', up);
const tapBtn = (id, f) => $(id).addEventListener('pointerdown', e => { e.stopPropagation(); e.preventDefault(); f(); });
let fireTap = false, touchFire = null, fo = { x: 0, y: 0 }; const bF = $('bFire');
bF.addEventListener('pointerdown', e => { e.stopPropagation(); e.preventDefault(); touchFire = e.pointerId; fireTap = true; fo = { x: e.clientX, y: e.clientY }; bF.classList.add('on'); });
addEventListener('pointermove', e => { if (e.pointerId !== touchFire) return; const dx = e.clientX - fo.x, dy = e.clientY - fo.y; if (Math.hypot(dx, dy) > 12) { aimAng = Math.atan2(dx, dy); mode = 'touch'; } });
const fUp = e => { if (e.pointerId === touchFire) { touchFire = null; bF.classList.remove('on'); } }; addEventListener('pointerup', fUp); addEventListener('pointercancel', fUp);
tapBtn('bRl', reload); tapBtn('bSw', () => swap()); tapBtn('bRec', interact); tapBtn('bRo', roll);
tapBtn('bCr', crouchOrSlide); tapBtn('bMl', melee); tapBtn('bKk', kick);
// celular: segura o botão Granada e arrasta para escolher direção e distância; solta para lançar
const bG = $('bGr'); let gTouch = null, go = { x: 0, y: 0 };
bG.addEventListener('pointerdown', e => { e.stopPropagation(); e.preventDefault(); if (gTouch !== null) return; gTouch = e.pointerId; go = { x: e.clientX, y: e.clientY }; grenadeStart('t'); if (gAim) { gAim.a = aimAng; gAim.d = 7; } });
addEventListener('pointermove', e => { if (e.pointerId !== gTouch || !gAim) return; const dx = e.clientX - go.x, dy = e.clientY - go.y, m = Math.hypot(dx, dy); if (m > 14) { gAim.a = Math.atan2(dx, dy); gAim.d = 2 + Math.min(1, (m - 14) / 130) * (GMAX - 2); } });
const gUp = e => { if (e.pointerId !== gTouch) return; gTouch = null; grenadeEnd('t'); }; addEventListener('pointerup', gUp); addEventListener('pointercancel', gUp);
const padPrev = []; let padSprint = false;
function readPad(mv) {
  const gp = [...(navigator.getGamepads ? navigator.getGamepads() : [])].find(Boolean); if (!gp) return false;
  const dz = v => Math.abs(v) < .2 ? 0 : v, lx = dz(gp.axes[0] || 0), ly = dz(gp.axes[1] || 0), rx = gp.axes[2] || 0, ry = gp.axes[3] || 0;
  if (lx || ly) { mv.x += lx; mv.z += ly; mode = 'pad'; } if (Math.hypot(rx, ry) > .3) { aimAng = Math.atan2(rx, ry); mode = 'pad'; }
  const b = i => !!(gp.buttons[i] && gp.buttons[i].pressed); let f = false; if (b(7) || b(5)) { f = true; mode = 'pad'; }
  padSprint = b(6);
  const edge = (i, fn, upFn) => { if (b(i) && !padPrev[i]) fn(); else if (!b(i) && padPrev[i] && upFn) upFn(); padPrev[i] = b(i); };
  edge(2, reload); edge(3, () => swap()); edge(0, interact); edge(1, roll); edge(10, crouchOrSlide); edge(11, melee); edge(13, kick);
  edge(4, () => { grenadeStart('p'); if (gAim) { gAim.a = aimAng; gAim.d = 9; } }, () => grenadeEnd('p'));
  if (gAim && gAim.src === 'p') { const m = Math.hypot(rx, ry); gAim.a = aimAng; if (m > .3) gAim.d = 2 + (m - .3) / .7 * (GMAX - 2); }
  return f;
}

/* ---------- hud ---------- */
const ecg = $('ecg'), ex = ecg.getContext('2d'); ecg.width = 192; ecg.height = 52; const ecgBuf = new Array(96).fill(0); let ecgPh = 0, ecgAcc = 0;
function wave(p) { if (p < .06) return Math.sin(p / .06 * PI) * .12; if (p < .1) return 0; if (p < .12) return -.18; if (p < .15) return 1; if (p < .18) return -.32; if (p < .3) return 0; if (p < .4) return Math.sin((p - .3) / .1 * PI) * .22; return 0; }
let toastT = 0; function toast(t) { $('toast').textContent = t; $('toast').style.opacity = 1; toastT = 1.8; }
const hudC = {}; const set = (id, v) => { if (hudC[id] !== v) { hudC[id] = v; $(id).textContent = v; } };
const v3 = new THREE.Vector3();
function toScreen(x, y, z) { v3.set(x, y, z).project(camera); return [(v3.x + 1) / 2 * innerWidth, (1 - v3.y) / 2 * innerHeight]; }
let stress = 0, bpm = 72, hurtV = 0, shake = 0, hitstop = 0, flashV = 0, recoil = 0, hitmark = 0, killmark = 0, sector = 0, maxSector = 0, localCd = 0, wasFiring = false, lastShot = -1e9;
function hud(dt) {
  const prev = ecgPh; ecgPh = (ecgPh + bpm / 60 * dt) % 1; if (ecgPh < prev) $('heart').style.transform = 'scale(1.25)'; else if (ecgPh > .12) $('heart').style.transform = '';
  ecgAcc += dt * 70; while (ecgAcc >= 1) { ecgAcc--; ecgBuf.shift(); ecgBuf.push(wave(ecgPh)); }
  ex.clearRect(0, 0, 192, 52); ex.strokeStyle = 'rgba(255,240,235,.9)'; ex.lineWidth = 2.4; ex.beginPath(); ecgBuf.forEach((v, i) => { const x = i * 2, y = 32 - v * 24; i ? ex.lineTo(x, y) : ex.moveTo(x, y); }); ex.stroke();
  set('bpm', String(Math.round(bpm))); set('rnd', String(sector + 1)); set('kil', String(teamKills));
  if (me) {
    const inv = me[9], w = inv[me[8]] || inv[0], wid = ORDER[w[0]];
    set('scr', String(me[12])); set('hpv', String(me[7])); set('wn', WD[wid].n); set('am', me[10] >= 0 ? '…' : String(w[1])); set('res', '/ ' + (w[2] < 0 ? '∞' : w[2])); set('gn', 'Granadas ' + me[11]);
    const chip = $('chip');
    if (!me[13] && (me[10] >= 0 || w[1] === 0)) { const p = toScreen(view.x, 0, view.z); chip.style.display = 'block'; chip.style.transform = `translate(${p[0] + 28}px,${p[1] + 6}px)`; chip.innerHTML = me[10] >= 0 ? 'Recarregando<i style="width:' + Math.round(me[10] * 100) + '%"></i>' : '<b>0</b>Recarregar'; }
    else if (me[13]) { const p = toScreen(view.x, 0, view.z); chip.style.display = 'block'; chip.style.transform = `translate(${p[0] - 50}px,${p[1] + 20}px)`; chip.textContent = 'Voltando em ' + Math.ceil(me[14]) + 's'; }
    else chip.style.display = 'none';
    $('hurt').style.opacity = Math.min(1, hurtV + (1 - me[7] / 100) * .45);
  }
  $('flash').style.opacity = flashV; $('xh').className = killmark > 0 ? 'kill' : hitmark > 0 ? 'hit' : '';
  if (toastT > 0) { toastT -= dt; if (toastT <= 0) $('toast').style.opacity = 0; }
  for (let i = labels.length - 1; i >= 0; i--) {
    const L = labels[i]; L.t -= dt; if (L.t <= 0 || (L.f && L.f.dead)) { L.el.remove(); labels.splice(i, 1); continue; }
    L.el.style.visibility = L.f && L.f.seen === false ? 'hidden' : 'visible';
    const x = L.f ? L.f.x : L.x, z = L.f ? L.f.z : L.z, p = toScreen(x, 2.2 + (1 - L.t / L.d) * .6, z); L.el.style.transform = `translate(${p[0]}px,${p[1]}px) translate(-50%,-100%)`; L.el.style.opacity = Math.min(1, L.t / .3);
  }
  for (const el of nameEls.values()) { const c = charMap.get(el.cid); if (!c || c.dead) { el.style.display = 'none'; continue; } el.style.display = 'block'; const p = toScreen(c.x, 1.9, c.z); el.style.transform = `translate(${p[0]}px,${p[1]}px) translate(-50%,-100%)`; }
}

/* ---------- loop ---------- */
const ray = new THREE.Raycaster(), aimPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -1.2), floorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit3 = new THREE.Vector3(), ndc = new THREE.Vector2();
const camLook = new THREE.Vector3(0, 0, 76), camKick = new THREE.Vector3();
// portas girando, mezanino translúcido quando você está embaixo
function worldAnim(dt, mine) {
  for (const o of doorList) { if (!o.piv) continue; const tgt = o.open ? 1 : 0; o.ang += (tgt - o.ang) * Math.min(1, dt * (o.kick ? 18 : 8)); if (Math.abs(tgt - o.ang) < .01) o.kick = 0; o.piv.rotation.y = o.ang * PI / 2 * o.hinge * o.axis; }
  const py = mine ? mine.y || 0 : 0, px = mine ? mine.x : view.x, pz = mine ? mine.z : view.z;
  // o que fica entre a câmera e o personagem (paredes, mezanino em cima, caixotes altos) fica translúcido
  for (const o of fadeList) {
    const under = py < (o.y0 || 0) - .5 && Math.abs(px - o.x) < o.w / 2 + 2.5 && Math.abs(pz - o.z) < o.d / 2 + 4;
    const front = o.h > py + 1.7 && o.z + o.d / 2 > pz + .3 && o.z - o.d / 2 < pz + 7 && Math.abs(px - o.x) < o.w / 2 + 3.5;
    const tgt = under || front ? .2 : 1; if (o.op === undefined) o.op = 1; if (Math.abs(o.op - tgt) < .01) continue;
    o.op += (tgt - o.op) * Math.min(1, dt * 8); if (Math.abs(o.op - tgt) < .02) o.op = tgt;
    if (o.fade) { o.fade.opacity = o.op; o.fade.depthWrite = o.op > .9; if (o.fade2) o.fade2.opacity = o.op; }
    else for (const m0 of o.meshes) m0.traverse(m => { if (!m.material) return; if (!m.userData.own) { m.material = m.material.clone(); m.material.transparent = true; m.userData.own = 1; } m.material.opacity = o.op; m.material.depthWrite = o.op > .9; m.castShadow = true; });
  }
}
/* ---------- visão real e passos ouvidos ---------- */
// Inimigo só aparece se você tem linha de visão até ele (parede, prédio e porta fechada escondem; vidro e alambrado não).
// Quem está escondido mas fazendo barulho perto deixa pegadas brilhando no chão: é o som dos passos.
const footTex = (() => {
  const c = document.createElement('canvas'); c.width = 64; c.height = 128; const x = c.getContext('2d');
  const g = x.createRadialGradient(32, 64, 4, 32, 64, 60); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = 'rgba(255,255,255,.95)'; x.beginPath(); x.ellipse(32, 44, 17, 30, 0, 0, TAU); x.fill(); x.beginPath(); x.ellipse(32, 100, 13, 17, 0, 0, TAU); x.fill();
  const t = new THREE.CanvasTexture(c); return t;
})();
const footGeo = new THREE.PlaneGeometry(.2, .4), feet = [];
function footprint(x, y, z, ang, side, col, k) {
  let f = feet.find(q => q.t <= 0);
  if (!f) { if (feet.length > 90) return; const m = new THREE.Mesh(footGeo, new THREE.MeshBasicMaterial({ map: footTex, color: col, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); m.rotation.order = 'YXZ'; m.renderOrder = 3; scene.add(m); f = { m, t: 0 }; feet.push(f); }
  const s = Math.sin(ang), co = Math.cos(ang); f.m.position.set(x + co * side * .14, y + .03, z - s * side * .14); f.m.rotation.set(-PI / 2, ang + PI, 0); f.m.material.color.setHex(col); f.m.scale.setScalar(.9 + k * .4); f.t = f.d = 1.7; f.k = k; f.m.visible = true;
}
function updateFeet(dt) { for (const f of feet) { if (f.t <= 0) continue; f.t -= dt; const a = Math.max(0, f.t / f.d); f.m.material.opacity = a * (.35 + .55 * f.k); if (f.t <= 0) f.m.visible = false; } }
let visT = 0;
function updateVis(dt, mine) {
  visT -= dt; const check = visT <= 0; if (check) visT = .08;
  const px = mine ? mine.x : view.x, pz = mine ? mine.z : view.z, py = mine ? mine.y || 0 : 0;
  for (const c of charMap.values()) {
    if (c === mine || c.kind === 0 || c.kind === 3 || (me && me[13])) { c.seen = true; c.hideT = 0; continue; }
    if (check) {
      const dx = c.x - px, dz = c.z - pz, d = Math.hypot(dx, dz), ux = d > .01 ? -dz / d * .32 : 0, uz = d > .01 ? dx / d * .32 : 0, cy = c.y || 0;
      const see = d < 2.2 || (d < 42 && (los(px, pz, c.x, c.z, obsList, py, cy) || los(px, pz, c.x + ux, c.z + uz, obsList, py, cy) || los(px, pz, c.x - ux, c.z - uz, obsList, py, cy)));
      if (see) { c.seen = true; c.hideT = .2; } else if ((c.hideT -= .08) <= 0) c.seen = false;
    }
    // passos: quem anda escondido e perto o bastante para ouvir
    if (!c.seen && !c.dead) {
      const sp = Math.hypot(c.vx || 0, c.vz || 0), d = Math.hypot(c.x - px, c.z - pz), crouch = c.flags & 32, run = (c.flags & 256) || sp > 4.2;
      const hear = crouch ? 4 : run ? 19 : c.kind === 1 && c.col === 2 ? 11 : 13;
      if (sp > .5 && d < hear) {
        c.stepD = (c.stepD || 0) + sp * dt; const stride = run ? 1.05 : .72;
        if (c.stepD > stride) { c.stepD = 0; c.side = -(c.side || 1); const k = 1 - d / hear; footprint(c.x, c.floorY ?? c.y ?? 0, c.z, Math.atan2(c.vx, c.vz), c.side, c.kind === 1 ? (c.col === 2 ? 0x9cff6a : 0xff6a4a) : 0xfff0c0, k); if (run && k > .5) stress += .6; }
      }
    }
  }
}
function applyVis() { for (const c of charMap.values()) { const v = c.seen !== false; c.g.visible = v; if (!v) c.blob.visible = false; } }
function interpChars(rt) {
  if (!snaps.length) return;
  let a = snaps[0], b = snaps[0];
  for (let i = snaps.length - 1; i >= 0; i--) if (snaps[i].t <= rt) { a = snaps[i]; b = snaps[i + 1] || a; break; }
  const k = b === a ? 0 : Math.max(0, Math.min(1, (rt - a.t) / (b.t - a.t)));
  const last = snaps[snaps.length - 1];
  for (const [id, L] of last.cm) {
    if (id === myChar && !(L[5] & 1)) continue; const c = charMap.get(id); if (!c) continue;
    const B = b.cm.get(id) || L, A = a.cm.get(id) || B;
    c.x = A[1] + (B[1] - A[1]) * k; c.z = A[2] + (B[2] - A[2]) * k; c.ang = A[3] + angDiff(B[3], A[3]) * k; c.y = (A[9] || 0) + ((B[9] || 0) - (A[9] || 0)) * k; c.floorY = groundAt(c.x, c.z, c.y, obsList);
  }
  const seenG = new Set();
  for (const [id, L] of last.gm) {
    seenG.add(id); let g = gMap.get(id);
    if (!g) { const m = new THREE.Mesh(gGeo, mat('#3c4a2a')); m.castShadow = true; wAdd(m); const ring = new THREE.Mesh(new THREE.RingGeometry(GR - .12, GR, 48), new THREE.MeshBasicMaterial({ color: 0xff3a2a, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending })); ring.rotation.x = -PI / 2; ring.position.y = .05; wAdd(ring); g = { m, ring, t: 0 }; gMap.set(id, g); }
    const B = b.gm.get(id) || L, A = a.gm.get(id) || B; g.m.position.set(A[1] + (B[1] - A[1]) * k, A[2] + (B[2] - A[2]) * k, A[3] + (B[3] - A[3]) * k);
  }
  for (const [id, g] of gMap) if (!seenG.has(id)) { world.remove(g.m); world.remove(g.ring); gMap.delete(id); }
  const seenR = new Set();
  for (const [id, L] of last.rm) {
    seenR.add(id); let r = rMap.get(id);
    if (!r) { const m = new THREE.Mesh(rGeo, mat('#4a5530')); wAdd(m); r = { m }; rMap.set(id, r); }
    const B = b.rm.get(id) || L, A = a.rm.get(id) || B; r.m.position.set(A[1] + (B[1] - A[1]) * k, 1.2, A[2] + (B[2] - A[2]) * k); r.m.rotation.y = B[3];
  }
  for (const [id, r] of rMap) if (!seenR.has(id)) { world.remove(r.m); rMap.delete(id); }
}
let casN = 0; setInterval(() => casN = 0, 1000);
function updateFx(dt) {
  for (let i = tracers.length - 1; i >= 0; i--) { const t = tracers[i]; t.t -= dt; t.m.material.opacity = Math.max(0, t.t / t.d); if (t.t <= 0) { world.remove(t.m); t.m.material.dispose(); tracers.splice(i, 1); } }
  for (let i = parts.length - 1; i >= 0; i--) {
    const p = parts[i], m = p.m; p.vy -= 18 * dt; m.position.x += p.vx * dt; m.position.y += p.vy * dt; m.position.z += p.vz * dt; m.rotation.x += p.sx * dt; m.rotation.z += p.sz * dt;
    const fl = p.fl || 0, fy = fl + (p.k === 'casing' ? .025 : p.k === 'blood' ? .02 : Math.min(m.scale.x, m.scale.y, m.scale.z) / 2);
    if (m.position.y < fy) {
      if (p.k === 'blood') { if (Math.random() < .35) { FY = fl; decal(m.position.x, m.position.z, R(.12, .3)); FY = 0; } world.remove(m); parts.splice(i, 1); continue; }
      if (p.k === 'casing' && !p.snd && casN < 8) { p.snd = 1; casN++; casingSfx(p.shell, Math.min(1, -p.vy / 6), dv(m.position.x, m.position.z), pv(m.position.x)); }
      m.position.y = fy; p.vy = -p.vy * .32; p.vx *= .55; p.vz *= .55; p.sx *= .5; p.sz *= .5;
      if (Math.abs(p.vy) < .9 && Math.hypot(p.vx, p.vz) < .6) { m.rotation.x = 0; m.rotation.z = 0; m.position.y = fl + (p.k === 'casing' ? .02 : m.scale.y / 2); parts.splice(i, 1); rested.push(p); if (rested.length > (isTouch ? 350 : 650)) { const q = rested.shift(); world.remove(q.m); } }
    }
  }
  for (let i = grows.length - 1; i >= 0; i--) { const g = grows[i]; g.t += dt * .35; const s = g.s * Math.min(1, .1 + g.t); g.m.scale.set(s, s, 1); if (g.t >= .9) grows.splice(i, 1); }
  for (let i = rings.length - 1; i >= 0; i--) { const r = rings[i]; r.t += dt; const k = r.t / r.dur; r.m.scale.setScalar(.5 + r.r * Math.sqrt(k)); r.m.material.opacity = r.op * (1 - k); if (k >= 1) { world.remove(r.m); r.m.geometry.dispose(); r.m.material.dispose(); rings.splice(i, 1); } }
  let best = null, bd = 1e9;
  for (const f of fireMap.values()) {
    const d = Math.hypot(f.x - view.x, f.z - view.z); if (d < bd) { bd = d; best = f; } if (d > 40) continue;
    f.acc = (f.acc || 0) + dt;
    while (f.acc > .035) {
      f.acc -= .035; FX.emit(f.x + R(-.7, .7) * f.s * 1.6, R(.3, 1.6), f.z + R(-.7, .7) * f.s * 1.6, R(-.3, .3), R(1.5, 3), R(-.3, .3), R(.3, .6), R(.5, .9) * f.s, .2, C.fire0, C.fire1, .9, 1);
      if (Math.random() < .4) SM.emit(f.x + R(-.5, .5), 1.6, f.z + R(-.5, .5), R(-.3, .3), R(1, 2), R(-.3, .3), R(1.5, 2.8), .6 * f.s, R(2, 3) * f.s, C.smoke0, C.smoke1, .5, .5, -.4);
      if (Math.random() < .1) FX.emit(f.x, 1.5, f.z, R(-1, 1), R(2, 4), R(-1, 1), R(.6, 1.2), .1, .04, C.spark0, C.spark1, 1, .3, 2);
    }
  }
  if (best && bd < 30) { fl.position.set(best.x, 2, best.z); fl.intensity = 8 + Math.random() * 5; } else fl.intensity = 0;
  for (const g of gMap.values()) { g.t += dt; const p = g.m.position; g.ring.position.x = p.x; g.ring.position.z = p.z; g.ring.material.opacity = (.25 + .25 * Math.sin(g.t * (12 + g.t * 14))) * (p.y < 1 ? 1 : .4); if (p.y > .3 && Math.random() < .5) SM.emit(p.x, p.y, p.z, 0, 0, 0, .5, .1, .35, C.trail0, C.trail1, .35); }
  for (const r of rMap.values()) { const p = r.m.position, a = r.m.rotation.y, dx = Math.sin(a), dz = Math.cos(a); for (let k = 0; k < 2; k++) SM.emit(p.x - dx * R(.3, .9), 1.2, p.z - dz * R(.3, .9), R(-.4, .4), R(-.1, .3), R(-.4, .4), R(1.6, 2.8), .35, R(1.6, 2.6), C.trail0, C.trail1, .55, 1.5, -.15); FX.emit(p.x - dx * .35, 1.2, p.z - dz * .35, -dx * 3, 0, -dz * 3, .08, .6, .25, C.fire0, C.fire1, 1); }
  for (const p of pickMap.values()) { p.t += dt; p.ring.material.opacity = .35 + .3 * Math.sin(p.t * 4); p.item.position.y = .05 + .05 * Math.sin(p.t * 3); p.item.rotation.y += dt * .8; }
  FX.update(dt); SM.update(dt);
}
// prévia da granada: arco pontilhado + área da explosão no ponto de queda
const ARC_N = 34, arcGeo = new THREE.BufferGeometry(); arcGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(ARC_N * 3), 3));
const arcPts = new THREE.Points(arcGeo, new THREE.PointsMaterial({ color: 0xffe2a0, size: .13, transparent: true, opacity: .9, depthWrite: false })); arcPts.visible = false; arcPts.frustumCulled = false; scene.add(arcPts);
const arcRing = new THREE.Mesh(new THREE.RingGeometry(GR - .1, GR, 56), new THREE.MeshBasicMaterial({ color: 0xff5a3a, transparent: true, opacity: .5, depthWrite: false }));
const arcDisc = new THREE.Mesh(new THREE.CircleGeometry(GR, 56), new THREE.MeshBasicMaterial({ color: 0xff5a3a, transparent: true, opacity: .08, depthWrite: false }));
arcRing.rotation.x = arcDisc.rotation.x = -PI / 2; arcRing.position.y = .06; arcDisc.position.y = .05; arcRing.visible = arcDisc.visible = false; scene.add(arcRing, arcDisc);
function drawArc(t) {
  const vis = !!gAim && !!me && !me[13]; arcPts.visible = arcRing.visible = arcDisc.visible = vis; if (!vis) return;
  const a = Math.atan2(t.x - pred.x, t.z - pred.z), sx = pred.x + Math.sin(a) * .4, sz = pred.z + Math.cos(a) * .4, v = grenadeVel(sx, sz, t.x, t.z), P = arcGeo.attributes.position.array;
  let x = sx, y = v.sy, z = sz, lx = t.x, lz = t.z, hit = false; const dt = v.T / (ARC_N - 1);
  for (let i = 0; i < ARC_N; i++) {
    const tt = i * dt, nx = sx + v.vx * tt, nz = sz + v.vz * tt, ny = v.sy + v.vy * tt - .5 * G * tt * tt;
    if (!hit && obsList.some(o => ny < o.h && Math.abs(nx - o.x) < o.w / 2 + .13 && Math.abs(nz - o.z) < o.d / 2 + .13)) { hit = true; lx = x; lz = z; }
    if (!hit) { x = nx; y = ny; z = nz; } P[i * 3] = x; P[i * 3 + 1] = Math.max(.1, y); P[i * 3 + 2] = z;
  }
  arcGeo.attributes.position.needsUpdate = true;
  const pulse = .4 + .15 * Math.sin(performance.now() / 90); arcRing.position.x = arcDisc.position.x = lx; arcRing.position.z = arcDisc.position.z = lz; arcRing.material.opacity = pulse;
}
function nearInteract() {
  for (const c of charMap.values()) if (c.kind === 1 && !c.dead && (c.flags & 4) && Math.hypot(c.x - pred.x, c.z - pred.z) < 2) return { t: 'Abater', x: c.x, z: c.z };
  for (const c of charMap.values()) if (c.kind === 2 && !c.dead && Math.hypot(c.x - pred.x, c.z - pred.z) < 2.4) return { t: 'Recrutar', x: c.x, z: c.z };
  for (const o of obsList) if (o.t === 'cache' && !o.open && Math.hypot(o.x - pred.x, o.z - pred.z) < 1.9) return { t: 'Abrir', x: o.x, z: o.z };
  for (const o of doorList) if (obsMap.has(o.id) && Math.abs(pred.y || 0) < 1 && boxDist(o, pred.x, pred.z) < 1.6) return { t: o.open ? 'Fechar porta' : 'Abrir porta', x: o.x, z: o.z, y: 1.6 };
  const m = Math.hypot(lastMv.x, lastMv.z), dx = m > .1 ? lastMv.x / m : Math.sin(aimAng), dz = m > .1 ? lastMv.z / m : Math.cos(aimAng), v = findVault(pred, dx, dz, obsList);
  if (v) return { t: 'Escalar', x: v.x1, z: v.z1, y: v.y1 + .6, key: 'Espaço', pad: 'B', touch: 'Rolar' };
  return null;
}
function frame(now) {
  requestAnimationFrame(frame);
  const rdt = Math.min(.1, (now - (frame.last || now)) / 1000); frame.last = now;
  let dt = rdt; if (hitstop > 0) { hitstop -= rdt; dt = rdt * .12; }
  if (joined && timeOff !== null) {
    const mv = { x: 0, z: 0 }; let firing = false;
    {
      // teclado: W anda para onde o personagem mira, S recua, A/D andam de lado em volta da mira (como em shooters 2.5D de mira livre).
      // M troca para o modo "tela" (W sempre para cima). Controle e toque continuam pela tela, como em twin-stick.
      let f = 0, r = 0; if (keys.KeyW || keys.ArrowUp) f += 1; if (keys.KeyS || keys.ArrowDown) f -= 1; if (keys.KeyD || keys.ArrowRight) r += 1; if (keys.KeyA || keys.ArrowLeft) r -= 1;
      if (moveRel === 'aim' && mode === 'mouse') {
        if (aimDist > 1.1 || moveBasis === null) moveBasis = aimAng;
        const fx = Math.sin(moveBasis), fz = Math.cos(moveBasis); mv.x += fx * f - fz * r; mv.z += fz * f + fx * r;
      } else { mv.z -= f; mv.x += r; }
    }
    if (readPad(mv)) firing = true;
    if (joy.L) { mv.x += joy.L.dx; mv.z += joy.L.dy; }
    const sprint = keys.ShiftLeft || keys.ShiftRight || padSprint || (joy.L && Math.hypot(joy.L.dx, joy.L.dy) > .97);
    if (joy.R) { const m = Math.hypot(joy.R.dx, joy.R.dy); if (m > .15) aimAng = Math.atan2(joy.R.dx, joy.R.dy); }
    if (touchFire !== null || fireTap) firing = true;
    const px = pred.x + vOff.x, pz = pred.z + vOff.z;
    if (mode === 'mouse') {
      aimPlane.constant = -((pred.y || 0) + 1.2); floorPlane.constant = -(pred.y || 0); ndc.set(mouse.x / innerWidth * 2 - 1, -(mouse.y / innerHeight) * 2 + 1); ray.setFromCamera(ndc, camera);
      if (ray.ray.intersectPlane(aimPlane, hit3)) { aimAng = Math.atan2(hit3.x - px, hit3.z - pz); aimDist = Math.hypot(hit3.x - px, hit3.z - pz); }
      if (ray.ray.intersectPlane(floorPlane, hit3)) { aimPt.x = hit3.x; aimPt.z = hit3.z; aimPt.ok = true; }
      if (mouse.down) firing = true;
    }
    const m = Math.hypot(mv.x, mv.z); if (m > 1) { mv.x /= m; mv.z /= m; } lastMv.x = mv.x; lastMv.z = mv.z;
    const alive = me && !me[13];
    if (gAim) firing = false;
    if (sprint && crouch && Math.hypot(mv.x, mv.z) > .3) { crouch = false; $('bCr').classList.remove('on'); }
    // padrão de twin-stick: o corpo olha para a mira; correndo (sem atirar), vira para onde está indo
    const runFace = sprint && Math.hypot(mv.x, mv.z) > .3 && !firing && !gAim && pred.sta > 0 && !pred.ex;
    faceAng = runFace ? faceAng + Math.max(-rdt * 14, Math.min(rdt * 14, angDiff(Math.atan2(mv.x, mv.z), faceAng))) : aimAng;
    const inp = { s: ++seq, dt: rdt, mx: mv.x, mz: mv.z, a: faceAng, f: firing && alive, r: rollReq && alive, c: crouch && alive, sp: !!sprint && alive, sl: slideReq && alive };
    rollReq = false; fireTap = false; slideReq = false;
    if (alive) { stepPlayer(pred, inp, rdt, obsList); if (pred.sprint) stress += rdt * 5; pending.push(inp); if (pending.length > 120) pending.shift(); }
    sock.emit('in', inp);
    // tiro previsto localmente: efeito imediato, dano decidido pelo servidor
    localCd -= rdt;
    if (alive && me) {
      const w = me[9][me[8]] || me[9][0], wd = WD[ORDER[w[0]]];
      if (firing && !wasFiring && w[1] === 0 && me[10] < 0) dryFire();
      if (firing && w[1] > 0 && me[10] < 0 && !(pred.roll > 0)) {
        if (!wasFiring) localCd = Math.min(localCd, 0);
        while (localCd <= 0) {
          localCd += wd.rate; lastShot = now; const s = Math.sin(aimAng), co = Math.cos(aimAng), mx2 = pred.x + .1 * co + (.2 + wd.len) * s, mz2 = pred.z - .1 * s + (.2 + wd.len) * co;
          muzzleFx(mx2, mz2, aimAng, wd.fx || 1); if (!wd.rocket) casingFx(pred.x, pred.z, aimAng, wd.shell); pf.position.set(mx2, 1.3, mz2); pf.intensity = 30 * (wd.fx || 1);
          gunSfx(ORDER[w[0]], 0, 0); shake = Math.min(1, shake + wd.shake); camKick.x -= s * wd.kick * 3; camKick.z -= co * wd.kick * 3; stress += 2; recoil = Math.min(.25, recoil + .06 + wd.kick * .3);
          if (noiseT <= 0) { noiseT = .45; ringFx(pred.x, pred.z, wd.noise || 16, .12, 0xffffff, .6); }
        }
      } else localCd = Math.max(localCd, 0);
    }
    wasFiring = firing; noiseT -= rdt;
    vOff.x *= Math.exp(-rdt * 10); vOff.z *= Math.exp(-rdt * 10);
    interpChars(now / 1000 + timeOff - .1);
    const mine = charMap.get(myChar);
    if (mine && alive) {
      mine.x = pred.x + vOff.x; mine.z = pred.z + vOff.z; mine.ang = faceAng; const peek = now - lastShot < 500, cov = crouch && !peek && obsList.some(o => isLow(o, pred.y || 0) && boxDist(o, pred.x, pred.z) < .9);
      mine.flags = (pred.roll > 0 ? 2 : 0) | ((crouch || pred.slide > 0) && !(pred.roll > 0) ? 32 : 0) | (cov ? 16 : 0) | (pred.slide > 0 ? 128 : 0) | (pred.sprint ? 256 : 0) | (pred.vault ? 64 : 0);
      mine.y = pred.y || 0; mine.floorY = groundAt(mine.x, mine.z, mine.y, obsList); if (firing && !gAim && me && me[10] < 0) mine.shotT = .15;
      if (pred.roll > 0) mine.g.rotation.y = Math.atan2(pred.rdx, pred.rdz);
    }
    if (mine) { view.x = mine.x; view.z = mine.z; }
    updateVis(rdt, mine);
    for (const c of charMap.values()) animChar(c, dt);
    applyVis(); updateFeet(rdt);
    if (mine && alive && pred.roll > 0) mine.g.rotation.y = Math.atan2(pred.rdx, pred.rdz);
    if (mine) { recoil = Math.max(0, recoil - dt * 1.6); mine.recoil = recoil; }
    updateFx(dt);
    const zi = ZONES.findIndex(Z => view.z <= Z.z0 && view.z > Z.z1); if (zi >= 0 && zi !== sector) { sector = zi; if (zi > maxSector) { maxSector = zi; toast(`Setor ${zi + 1} · ${ZN[zi] || ZONES[zi].n}`); } }
    // luzes e câmera
    const s = Math.sin(aimAng), co = Math.cos(aimAng);
    const vy = mine ? mine.y || 0 : 0; spot.position.set(view.x + s * .6, vy + 2.3, view.z + co * .6); spot.target.position.set(view.x + s * 12, 0, view.z + co * 12); aura.position.set(view.x, vy + 2.2, view.z);
    sun.position.set(view.x + SUN_DIR.x * 40, SUN_DIR.y * 40, view.z + SUN_DIR.z * 40); sun.target.position.set(view.x, 0, view.z);
    let mi = 0; for (const el of nameEls.values()) { const c = charMap.get(el.cid); if (!c || c.dead || mi >= 3) continue; const L = mates[mi++], a = c.ang; L.intensity = 1.6; L.position.set(c.x + Math.sin(a) * .6, 2.3, c.z + Math.cos(a) * .6); L.target.position.set(c.x + Math.sin(a) * 10, 0, c.z + Math.cos(a) * 10); }
    for (; mi < 3; mi++) mates[mi].intensity = 0;
    const port = camera.aspect < 1, H = (port ? 21 : 15) * (window.__dbgZoom || 1), look = window.__dbgZoom ? 0 : port ? 2 : 3;
    // câmera adianta na direção do cursor (quanto mais longe o cursor, mais ela mostra à frente), como nos shooters de mira livre
    let lx = s * look, lz = co * look; if (mode === 'mouse' && aimPt.ok && !window.__dbgZoom) { lx = Math.max(-5, Math.min(5, (aimPt.x - view.x) * .28)); lz = Math.max(-4, Math.min(4.5, (aimPt.z - view.z) * .28)); }
    camLook.lerp(v3.set(view.x + lx, vy * .6, view.z + lz), Math.min(1, rdt * 4)); camKick.multiplyScalar(Math.exp(-rdt * 12));
    shake = Math.max(0, shake - rdt * 2.2); const sh = shake * shake * .9;
    camera.position.set(camLook.x + camKick.x + R(-1, 1) * sh, camLook.y + H, camLook.z + H * .82 + camKick.z + R(-1, 1) * sh); camera.lookAt(camLook.x + camKick.x * .5, camLook.y, camLook.z + camKick.z * .5);
    worldAnim(rdt, mine); updateEnv(rdt, view.x, view.z);
    pf.intensity = Math.max(0, pf.intensity - rdt * 600); ef.intensity = Math.max(0, ef.intensity - rdt * 400); xf.intensity = Math.max(0, xf.intensity * Math.exp(-rdt * 7) - rdt * 20);
    hurtV = Math.max(0, hurtV - rdt * 1.5); flashV = Math.max(0, flashV - rdt * 2.5); hitmark -= rdt; killmark -= rdt; stress = Math.max(0, stress - rdt * 4);
    const alerted = snaps.length && [...snaps[snaps.length - 1].cm.values()].some(a => a[6] === 1 && !(a[5] & 5));
    const target = 72 + Math.min(70, stress) + (100 - (me ? me[7] : 100)) * .4 + (alerted ? 12 : 0); bpm += (target - bpm) * Math.min(1, rdt * .8); bpm = Math.max(55, Math.min(190, bpm));
    const xh = $('xh'); xh.style.display = 'block'; const p = mode === 'mouse' ? [mouse.x, mouse.y] : toScreen(view.x + s * 6, 1.2, view.z + co * 6); xh.style.left = p[0] + 'px'; xh.style.top = p[1] + 'px';
    const n = alive ? nearInteract() : null, tip = $('tip');
    if (n) { const q = toScreen(n.x, (n.y ?? 2), n.z); tip.style.display = 'block'; tip.style.left = q[0] + 'px'; tip.style.top = q[1] + 'px'; tip.textContent = isTouch ? (n.touch ? n.touch + ' · ' : '') + n.t : (mode === 'pad' ? (n.pad || 'A') + ' · ' : (n.key || 'E') + ' · ') + n.t; } else tip.style.display = 'none';
    $('bRec').style.display = n && !n.key ? 'block' : 'none'; if (n) $('bRec').textContent = n.t;
    exitMat.opacity = .25 + .15 * Math.sin(now / 250); const ee = $('ext'); if (maxSector >= 3) { const q = toScreen(EXIT.x, 2.5, EXIT.z); ee.style.display = 'block'; ee.style.left = q[0] + 'px'; ee.style.top = q[1] + 'px'; } else ee.style.display = 'none';
    drawArc(gTarget());
    const stn = $('stn');
    if (mine && alive) {
      const sta = pred.sta ?? 1, stxt = mine.flags & 16 ? 'Coberto' : crouch ? 'Agachado' : '';
      if (sta < .99 || stxt) { const q = toScreen(mine.x, 0, mine.z); stn.style.display = 'block'; stn.style.transform = `translate(${q[0] - 35}px,${q[1] + 14}px)`; stn.firstChild.textContent = stxt; stn.lastChild.style.visibility = sta < .99 ? 'visible' : 'hidden'; stn.lastChild.firstChild.style.width = Math.round(sta * 100) + '%'; stn.className = pred.ex ? 'ex' : ''; stn.style.color = mine.flags & 16 ? '#7fd4ff' : '#e8e2d8'; }
      else stn.style.display = 'none';
    } else stn.style.display = 'none';
    hud(rdt);
  }
  renderer.render(scene, camera);
}
let noiseT = 0;
requestAnimationFrame(frame);

/* ---------- entrar ---------- */
try { $('name').value = localStorage.getItem('gtd-name') || ''; } catch (e) { }
const noteTxt = isTouch ? 'Dica: no celular, segure o celular deitado ou em pé, os dois funcionam.' : 'Abra o mesmo link em outra aba ou aparelho para jogar junto.';
$('go').disabled = true; document.querySelector('.note').textContent = 'Carregando modelos…';
loadAssets().then(() => { $('go').disabled = false; document.querySelector('.note').textContent = noteTxt; }).catch(e => { console.error(e); document.querySelector('.note').textContent = 'Falha ao carregar modelos: ' + e.message; });
$('go').onclick = () => {
  myName = ($('name').value || '').trim() || 'Jogador ' + (Math.random() * 90 + 10 | 0);
  try { localStorage.setItem('gtd-name', myName); } catch (e) { }
  initAudio(); $('start').style.display = 'none'; $('net').textContent = 'Conectando…'; $('net').style.display = 'block';
  if (sock.connected) sock.emit('join', myName); else sock.connect();
};
window.__game = { get me() { return me; }, get pred() { return pred; }, get charMap() { return charMap; }, get snaps() { return snaps.length; }, sock };

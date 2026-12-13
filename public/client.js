// Cliente: renderiza o que o servidor manda, prevê o próprio movimento e toca os efeitos a partir de eventos.
import * as THREE from '/vendor/three.module.js';
import { io } from '/socket.io/socket.io.esm.min.js';
import { WD, WIDS, ORDER, GR, G, ZONES, PI, TAU, rng, stepPlayer, angDiff, isLow, boxDist, grenadeVel, GMAX } from '/shared/core.js';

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
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.1;
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x120808); scene.fog = new THREE.Fog(0x120c0c, 34, 70);
const camera = new THREE.PerspectiveCamera(40, 1, .5, 140);
const PSCALE = { value: 1 };
function resize() { renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); PSCALE.value = innerHeight * DPR / (2 * Math.tan(camera.fov * PI / 360)); }
addEventListener('resize', resize); resize();

/* ---------- texturas ---------- */
function floorTex() {
  const s = 512, c = document.createElement('canvas'); c.width = c.height = s; const g = c.getContext('2d');
  g.fillStyle = '#8c8f92'; g.fillRect(0, 0, s, s); const n = 4, t = s / n;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const v = 192 + Math.random() * 16 | 0; g.fillStyle = `rgb(${v},${v + 2},${v + 5})`; g.fillRect(i * t + 2, j * t + 2, t - 4, t - 4); }
  for (let k = 0; k < 9000; k++) { g.fillStyle = `rgba(0,0,0,${Math.random() * .05})`; g.fillRect(Math.random() * s, Math.random() * s, 2, 2); }
  const tx = new THREE.CanvasTexture(c); tx.wrapS = tx.wrapT = THREE.RepeatWrapping; tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 8; return tx;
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
const grimeMats = [0, 1, 2].map(() => { const m = decalMat(splatTex('35,32,30', .28, 22)); m.roughness = .9; return m; });
const scorchMats = [0, 1].map(() => { const m = decalMat(splatTex('14,12,11', .85, 26)); m.roughness = 1; return m; });

/* ---------- luzes ---------- */
scene.add(new THREE.HemisphereLight(0x8e9096, 0x241616, .6));
const spot = new THREE.SpotLight(0xfff0d8, 9, 36, .6, .5, 0);
spot.castShadow = true; spot.shadow.mapSize.set(isTouch ? 1024 : 2048, isTouch ? 1024 : 2048); spot.shadow.camera.near = .3; spot.shadow.camera.far = 36; spot.shadow.bias = -.0004; spot.shadow.normalBias = .03;
scene.add(spot, spot.target);
const mates = [0, 1, 2].map(() => { const s = new THREE.SpotLight(0xfff0d8, 0, 26, .55, .5, 0); scene.add(s, s.target); return s; });
const aura = new THREE.PointLight(0xffd9b0, .9, 6, 0); scene.add(aura);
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

/* ---------- materiais e geometrias ---------- */
const geoBox = new THREE.BoxGeometry(1, 1, 1), planeGeo = new THREE.PlaneGeometry(1, 1), cylGeo = new THREE.CylinderGeometry(.34, .34, 1, 14);
const matCache = {};
const mat = (c, o = {}) => { const k = c + JSON.stringify(o); return matCache[k] || (matCache[k] = new THREE.MeshStandardMaterial({ color: c, roughness: .85, ...o })); };
const PM = {
  blood: new THREE.MeshStandardMaterial({ color: 0x6e0808, roughness: .3 }), casing: new THREE.MeshStandardMaterial({ color: 0xc9a046, metalness: .75, roughness: .35 }), shell: new THREE.MeshStandardMaterial({ color: 0xb02a1e, roughness: .5 }),
  dark: mat('#2a2826'), wood: mat('#8d6c45'), grey: mat('#6f7173'), glass: new THREE.MeshStandardMaterial({ color: 0x9fc4d8, roughness: .1, metalness: .3 })
};
const CRC = ['#a9814f', '#bf955f', '#8d6c45', '#d7d0c2', '#cfc6b4'], PC = ['#c23b2a', '#e0c341', '#3a6fb0', '#e8e8e8', '#3d8a4f', '#d77a2b', '#8a3b8f'];
const ringGeo = new THREE.RingGeometry(.52, .62, 28), gGeo = new THREE.SphereGeometry(.13, 10, 8), rGeo = new THREE.BoxGeometry(.13, .13, .55), trGeo = new THREE.BoxGeometry(.035, .035, 1);
const floorT = floorTex(); floorT.repeat.set(60 / 4, 184 / 4);
const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 184), new THREE.MeshStandardMaterial({ map: floorT, roughness: .45 }));
floor.rotation.x = -PI / 2; floor.receiveShadow = true; scene.add(floor);
const carpetM = new THREE.MeshStandardMaterial({ color: 0x5e1712, roughness: .95 }), paintM = new THREE.MeshStandardMaterial({ color: 0xc9a227, roughness: .8 });
const exitMat = new THREE.MeshBasicMaterial({ color: 0x58ff9a, transparent: true, opacity: .35, depthWrite: false });

/* ---------- estado do mundo no cliente ---------- */
let world = new THREE.Group(); scene.add(world);
let obsMap = new Map(), obsList = [], charMap = new Map(), pickMap = new Map(), fireMap = new Map(), gMap = new Map(), rMap = new Map();
let parts = [], rested = [], decals = [], grows = [], rings = [], tracers = [], labels = [], EXIT = { x: 0, z: -75 };
let myId = 0, myChar = 0, roster = [], nameEls = new Map();
function wAdd(m) { world.add(m); return m; }
function cube(x, y, z, w, h, d, c, o, list) { const m = new THREE.Mesh(geoBox, mat(c, o)); m.scale.set(w, h, d); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; wAdd(m); if (list) list.push(m); return m; }
function flat(x, z, w, d, m, y) { const p = new THREE.Mesh(planeGeo, m); p.scale.set(w, d, 1); p.rotation.x = -PI / 2; p.position.set(x, y, z); p.receiveShadow = true; return wAdd(p); }
function buildObs(a) {
  const [id, x, z, w, d, h, t, vs] = a, r0 = rng(vs), RR = (lo, hi) => lo + r0() * (hi - lo), pk = arr => arr[r0() * arr.length | 0], L = [];
  const o = { id, x, z, w, d, h, t, meshes: L };
  if (t === 'wall') cube(x, 1.5, z, w, 3, d, '#1b1515', null, L);
  else if (t === 'crate') {
    cube(x, .06, z, 2.5, .12, 2.2, '#5d4a33', null, L);
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) { let y = .12; const n = 1 + (r0() * 3 | 0); for (let k = 0; k < n; k++) { const s = RR(.62, .74), hh = RR(.4, .55); cube(x - .8 + i * .8, y + hh / 2, z - .7 + j * .7, s, hh, s * .9, pk(CRC), null, L).rotation.y = RR(-.12, .12); y += hh; } }
  } else if (t === 'shelf') {
    cube(x, .8, z, w, 1.6, d, '#2a2c30', null, L); const along = w > d, len = along ? w : d, n = Math.floor(len / .36);
    for (let i = 0; i < n; i++) for (const s of [-1, 1]) { if (r0() < .22) continue; const of = -len / 2 + .2 + i * .36, hh = RR(.12, .34), c = pk(PC); along ? cube(x + of, 1.6 + hh / 2, z + s * d / 4, .28, hh, d / 2.5, c, null, L) : cube(x + s * w / 4, 1.6 + hh / 2, z + of, w / 2.5, hh, .28, c, null, L); }
    for (let i = 0; i < 7; i++) { const m = new THREE.Mesh(geoBox, mat(pk(PC))); const s = RR(.14, .26); m.scale.set(s, s * RR(.6, 1.4), s); const an = RR(0, TAU), r = RR(.9, 1.8); m.position.set(x + Math.sin(an) * (w / 2 + r * .5), m.scale.y / 2, z + Math.cos(an) * (d / 2 + r * .5)); m.rotation.y = RR(0, TAU); m.castShadow = true; wAdd(m); rested.push({ m, k: 'chunk' }); }
  } else if (t === 'pillar') { cube(x, 2, z, .9, 4, .9, '#cfc8b8', null, L); cube(x, 1.2, z, .94, .25, .94, '#c0612b', null, L); }
  else if (t === 'barrier') { const hz = w > d, len = hz ? w : d, n = Math.ceil(len / 1.1); for (let i = 0; i < n; i++) { const of = -len / 2 + (i + .5) * len / n, sw = hz ? len / n - .04 : w, sd = hz ? d : len / n - .04; cube(hz ? x + of : x, .47, hz ? z : z + of, sw, .95, sd, '#7a7c7e', null, L); cube(hz ? x + of : x, .97, hz ? z : z + of, sw * .98, .06, sd * .98, '#a5261e', null, L); } }
  else if (t === 'cooler') { cube(x, 1, z, w, 2, d, '#1e3f7d', null, L); cube(x, 2.01, z, w * .9, .02, d * .85, '#2a5fb8', { emissive: '#3f86ff', emissiveIntensity: .45 }, L); }
  else if (t === 'car') { const c = pk(['#3b4a5c', '#6b2420', '#c9c4b8', '#2d3a2c', '#8a7a3a']), hz = w > d; cube(x, .55, z, w, .8, d, c, null, L); cube(x, 1.15, z, hz ? w * .5 : w * .85, .45, hz ? d * .85 : d * .5, '#1a1d22', null, L); }
  else if (t === 'container') { const c = pk(['#7a3424', '#2c4e6e', '#56603a']); cube(x, 1.3, z, w, 2.6, d, c, null, L); const hz = w > d, len = hz ? w : d; for (let i = 1; i < 6; i++) { const of = -len / 2 + i * len / 6; hz ? cube(x + of, 2.62, z, .08, .04, d * .96, '#222', null, L) : cube(x, 2.62, z + of, w * .96, .04, .08, '#222', null, L); } }
  else if (t === 'barrel') { const m = new THREE.Mesh(cylGeo, mat('#a3241b', { roughness: .5, metalness: .3 })); m.position.set(x, .5, z); m.castShadow = m.receiveShadow = true; wAdd(m); L.push(m); cube(x, 1.01, z, .4, .02, .12, '#e8c33a', null, L); }
  else if (t === 'cache') {
    cube(x, .32, z, 1, .64, .7, '#3f5130', null, L); o.lid = cube(x, .68, z, 1.04, .08, .74, '#33421f', null, L);
    o.ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0x7dffae, transparent: true, opacity: .5, depthWrite: false })); o.ring.rotation.x = -PI / 2; o.ring.scale.setScalar(1.5); o.ring.position.set(x, .03, z); wAdd(o.ring);
  } else if (t === 'wreck') { cube(x, .38, z, w, .55, d, '#161413', null, L); cube(x, .8, z, w * .63, .3, d * .63, '#0f0e0d', null, L); }
  obsMap.set(id, o); obsList.push(o); return o;
}
function initWorld(d) {
  scene.remove(world); world = new THREE.Group(); scene.add(world);
  for (const el of labels) el.el.remove(); labels = [];
  obsMap = new Map(); obsList = []; charMap = new Map(); pickMap = new Map(); fireMap = new Map(); gMap = new Map(); rMap = new Map();
  parts = []; rested = []; decals = []; grows = []; rings = []; tracers = []; snaps = []; pending = []; FX.clear(); SM.clear();
  EXIT = d.exit; myId = d.you; myChar = d.char; me = null;
  for (const c of d.carpets) flat(c.x, c.z, c.w, c.d, carpetM, .004);
  for (let i = 0; i < 8; i++) { flat(-12, -4 - i * 4.4, 6, .12, paintM, .004); flat(12, -4 - i * 4.4, 6, .12, paintM, .004); }
  flat(EXIT.x, EXIT.z, 4, 4, exitMat, .02); exitLight.position.set(EXIT.x, 2.5, EXIT.z); exitLight.intensity = 3;
  for (let i = 0; i < 130; i++) { const m = new THREE.Mesh(planeGeo, pick(grimeMats)); const s = R(1.2, 3.5); m.scale.set(s, s, 1); m.rotation.set(-PI / 2, 0, R(0, TAU)); m.position.set(R(-17, 17), .008, R(-79, 79)); m.receiveShadow = true; wAdd(m); }
  for (const o of d.obs) buildObs(o);
  for (const [id, open] of d.caches) if (open) openCacheFx(id, true);
  for (const p of d.pickups) addPickup(...p);
  for (const f of d.fires) fireMap.set(f[0], { x: f[1], z: f[2], s: f[3] });
  for (const [id, x, z, ang, kind, col] of d.dead) { const c = makeChar(id, kind, col); Object.assign(c, { x, z, ang, dead: true, deathT: 1, fy: 0, fvy: 0 }); }
  setRoster(d.roster); $('over').style.display = 'none';
}

/* ---------- personagens ---------- */
const PAL = { 0: { u: '#6b6a4a', v: '#4c5034', s: '#c9a07a', h: '#575a3b' }, 3: { u: '#5d6650', v: '#3f4a3a', s: '#b88d68', h: '#4b5640', b: '#2f6fd1' }, 2: { u: '#7d6b5a', v: '#5e5248', s: '#c49a74', h: '#3d3a36', b: '#d8d8d8' }, 1: { u: '#34363a', v: '#1f2124', s: '#a78466', h: '#26282a', b: '#a01818' } };
const helmGeo = new THREE.SphereGeometry(.19, 10, 6, 0, TAU, 0, PI / 2), headGeo = new THREE.SphereGeometry(.15, 10, 8);
function makeChar(id, kind, col) {
  const pal = PAL[kind] || PAL[1], band = kind === 0 ? PCOLS[col % 8] : pal.b;
  const g = new THREE.Group(); g.rotation.order = 'YXZ'; const P = {};
  const add = (par, x, y, z, w, h, d, c) => { const m = new THREE.Mesh(geoBox, mat(c)); m.scale.set(w, h, d); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; par.add(m); return m; };
  const leg = sx => { const p = new THREE.Group(); p.position.set(sx, .72, 0); g.add(p); add(p, 0, -.36, 0, .17, .72, .2, pal.u); add(p, 0, -.68, .05, .18, .1, .28, '#1c1a18'); return p; };
  P.lL = leg(-.12); P.lR = leg(.12);
  add(g, 0, 1.0, 0, .5, .58, .3, pal.u); add(g, 0, 1.05, 0, .56, .42, .36, pal.v);
  const head = new THREE.Mesh(headGeo, mat(pal.s)); head.position.y = 1.45; head.castShadow = true; g.add(head);
  const helm = new THREE.Mesh(helmGeo, mat(pal.h)); helm.position.y = 1.48; helm.castShadow = true; g.add(helm);
  const arms = new THREE.Group(); arms.position.y = 1.18; g.add(arms); P.arms = arms;
  add(arms, .24, 0, .18, .13, .13, .42, pal.u); add(arms, -.2, 0, .26, .13, .13, .48, pal.u).rotation.y = .5; P.band = add(arms, -.3, .02, .02, .15, .15, .12, band);
  P.gun = add(arms, .1, .02, .55, .07, .09, .75, '#161616');
  const ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: kind === 0 ? PCOLS[col % 8] : kind === 3 ? 0x6fdc8c : 0xffffff, transparent: true, opacity: kind === 0 ? .45 : kind === 3 ? .5 : kind === 2 ? .3 : 0, depthWrite: false }));
  ring.rotation.x = -PI / 2; ring.position.y = .03; g.add(ring);
  wAdd(g);
  const c = { id, g, P, ring, kind, col, x: 0, z: 0, px: 0, pz: 0, ang: 0, hp: 100, walk: 0, pop: 0, dead: false, deathT: 0, fy: 0, fvy: 0, wid: -1, flags: 0 };
  charMap.set(id, c); return c;
}
function setKind(c, kind) {
  if (c.kind === kind) return; c.kind = kind;
  if (kind === 3) { c.P.band.material = mat(PAL[3].b); c.ring.material.color.set(0x6fdc8c); c.ring.material.opacity = .5; }
}
function setGun(c, wid) {
  if (c.wid === wid) return; c.wid = wid; const d = WD[WIDS[wid]] || WD.enemy, t = d.th || 1;
  c.P.gun.scale.set(.07 * t, .09 * t, d.len || .75); c.P.gun.position.z = .2 + (d.len || .75) / 2; c.P.gun.material = mat(WIDS[wid] === 'rpg' ? '#4a5530' : '#161616');
}
function animChar(c, dt) {
  const ivx = (c.x - c.px) / Math.max(dt, 1e-4), ivz = (c.z - c.pz) / Math.max(dt, 1e-4); c.px = c.x; c.pz = c.z;
  if (c.dead) {
    if (c.deathT < 1) c.deathT = Math.min(1, c.deathT + dt * 3.5);
    if (c.fy > 0 || c.fvy > 0) { c.fvy -= 20 * dt; c.fy = Math.max(0, c.fy + c.fvy * dt); if (c.fy === 0) c.fvy = 0; }
    c.g.scale.set(1, 1, 1); c.g.rotation.set(-PI / 2 * c.deathT * c.deathT, c.ang, 0); c.g.position.set(c.x, .2 * c.deathT + c.fy, c.z); return;
  }
  // velocidade suavizada: guia passos, inclinação e balanço do corpo
  const kv = 1 - Math.exp(-dt * 12); c.vx = (c.vx || 0) + (Math.max(-12, Math.min(12, ivx)) - (c.vx || 0)) * kv; c.vz = (c.vz || 0) + (Math.max(-12, Math.min(12, ivz)) - (c.vz || 0)) * kv;
  const sp = Math.hypot(c.vx, c.vz), s = Math.sin(c.ang), co = Math.cos(c.ang), fw = c.vx * s + c.vz * co, sd = c.vx * co - c.vz * s;
  c.cr = (c.cr || 0) + (((c.flags & 32) ? 1 : 0) - (c.cr || 0)) * Math.min(1, dt * 12);
  c.walk += sp * dt * (2.6 - c.cr * .8); const amt = Math.min(1, sp / 3), sw = Math.sin(c.walk);
  // pernas balançam na direção do movimento, mesmo andando de lado ou de costas
  const ld = sp > .2 ? Math.atan2(sd, fw) : 0, lAmp = .7 * amt;
  c.P.lL.rotation.set(sw * lAmp * Math.cos(ld), 0, -sw * lAmp * Math.sin(ld) * .6); c.P.lR.rotation.set(-sw * lAmp * Math.cos(ld), 0, sw * lAmp * Math.sin(ld) * .6);
  c.P.arms.rotation.y = Math.sin(c.walk) * .06 * amt; c.P.arms.position.y = 1.18 + Math.cos(c.walk * 2) * .02 * amt;
  c.pop = Math.max(0, c.pop - dt * 1.2); const p = c.pop, crs = 1 - c.cr * .3;
  c.g.scale.set(1 + p, (1 - p) * crs, 1 + p);
  c.lean = (c.lean || 0) + (Math.max(-.2, Math.min(.2, fw * .035)) - (c.lean || 0)) * Math.min(1, dt * 8);
  c.tilt = (c.tilt || 0) + (Math.max(-.15, Math.min(.15, -sd * .03)) - (c.tilt || 0)) * Math.min(1, dt * 8);
  c.g.position.set(c.x, Math.abs(Math.sin(c.walk)) * .06 * amt, c.z); c.g.rotation.set(c.lean + c.cr * .12, c.ang, c.tilt);
  if (c.flags & 2) { c.rollT = (c.rollT || 0) + dt; const k = Math.min(1, c.rollT / .34); c.g.rotation.x = k * TAU; c.g.position.y = Math.sin(k * PI) * .35; c.g.scale.y = 1; } else c.rollT = 0;
  if (c.ringBase === undefined) c.ringBase = c.ring.material.color.getHex();
  c.ring.material.color.setHex((c.flags & 16) ? 0x56c8ff : c.ringBase);
}

/* ---------- efeitos ---------- */
function tracer(x1, z1, x2, z2, w = 1) {
  const len = Math.hypot(x2 - x1, z2 - z1); if (len < .3) return;
  const m = new THREE.Mesh(trGeo, new THREE.MeshBasicMaterial({ color: 0xfff0c0, transparent: true, opacity: .95, blending: THREE.AdditiveBlending, depthWrite: false }));
  m.position.set((x1 + x2) / 2, 1.2, (z1 + z2) / 2); m.scale.set(w, w, len); m.lookAt(x2, 1.2, z2); wAdd(m); tracers.push({ m, t: .06 + w * .02, d: .06 + w * .02 });
}
function particle(k, x, y, z, vx, vy, vz, material, size) {
  const m = new THREE.Mesh(geoBox, material || PM[k]);
  if (k === 'casing') m.scale.set(.04, .04, .11); else if (k === 'shell') m.scale.set(.07, .07, .14); else if (size) m.scale.set(size * R(.6, 1.4), size * R(.5, 1), size * R(.6, 1.4)); else m.scale.setScalar(R(.04, .08));
  m.castShadow = k !== 'blood'; m.position.set(x, y, z); m.rotation.set(R(0, TAU), R(0, TAU), 0); wAdd(m);
  parts.push({ m, k: k === 'shell' ? 'casing' : k, vx, vy, vz, sx: R(-12, 12), sz: R(-12, 12) });
}
let decalN = 0;
function decal(x, z, s, grow, mats = bloodMats) {
  const m = new THREE.Mesh(planeGeo, pick(mats)); m.rotation.set(-PI / 2, 0, R(0, TAU)); m.position.set(x, .012 + (decalN++ % 40) * .0003, z);
  m.scale.set(grow ? .1 : s, grow ? .1 : s, 1); m.receiveShadow = true; m.renderOrder = 1; wAdd(m); decals.push(m);
  if (grow) grows.push({ m, s, t: 0 }); if (decals.length > 260) world.remove(decals.shift());
}
function sparks(x, y, z, dx, dz, n = 5) { for (let i = 0; i < n; i++) FX.emit(x, y, z, -dx * R(2, 7) + R(-2.5, 2.5), R(0, 4), -dz * R(2, 7) + R(-2.5, 2.5), R(.12, .3), .16, .05, C.spark0, C.spark1, 1, 1, 12); }
function puff(x, y, z, n, c0, c1, s0, s1, life, a = .5, spd = 1) { for (let i = 0; i < n; i++) SM.emit(x + R(-.1, .1), y, z + R(-.1, .1), R(-spd, spd), R(0, spd * .6), R(-spd, spd), R(life * .7, life * 1.3), s0, s1, c0, c1, a, 2.2, -.2); }
function muzzleFx(x, z, a, s) {
  const dx = Math.sin(a), dz = Math.cos(a);
  FX.emit(x, 1.2, z, 0, 0, 0, .05, 1.1 * s, .7 * s, C.white, C.fire0, 1);
  for (let i = 0; i < 3; i++) FX.emit(x, 1.2, z, dx * R(6, 14) + R(-1, 1), R(-.3, .3), dz * R(6, 14) + R(-1, 1), R(.04, .08), .35 * s, .15, C.fire0, C.fire1, 1, 6);
  SM.emit(x + dx * .2, 1.2, z + dz * .2, dx * R(1, 2.5), R(.2, .6), dz * R(1, 2.5), R(.4, .8), .2 * s, R(.8, 1.3) * s, C.gun0, C.gun1, .3, 3, -.3);
}
function ringFx(x, z, r, op = .9, col = 0xffc890, dur = .32) {
  const m = new THREE.Mesh(new THREE.RingGeometry(.85, 1, 48), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false }));
  m.rotation.x = -PI / 2; m.position.set(x, .1, z); wAdd(m); rings.push({ m, t: 0, r, op, dur });
}
function casingFx(x, z, a, shell) { const rx = Math.cos(a), rz = -Math.sin(a); particle(shell ? 'shell' : 'casing', x + rx * .2 + Math.sin(a) * .3, 1.2, z + rz * .2 + Math.cos(a) * .3, rx * R(1.8, 3.4) + R(-.4, .4), R(2, 3.2), rz * R(1.8, 3.4) + R(-.4, .4)); }
function label(text, follow, x, z, dur, cls) {
  const el = document.createElement('div'); el.className = 'lbl' + (cls ? ' ' + cls : ''); if (cls === 'sk') el.innerHTML = SKULL; else el.textContent = text;
  document.body.appendChild(el); labels.push({ el, f: follow, x, z, t: dur, d: dur });
}
function impactFx(t, x, z, dx, dz) {
  if (t === 'crate') { for (let i = 0; i < 2; i++) particle('chunk', x, R(.4, 1.2), z, -dx * R(1, 3) + R(-1.5, 1.5), R(1, 3), -dz * R(1, 3) + R(-1.5, 1.5), PM.wood, .1); puff(x, 1, z, 2, C.dust0, C.dust1, .3, 1, .6, .4); }
  else if (t === 'shelf') { for (let i = 0; i < 2; i++) particle('chunk', x, R(1, 1.8), z, -dx * R(1, 4) + R(-1.5, 1.5), R(1.5, 4), -dz * R(1, 4) + R(-1.5, 1.5), mat(pick(PC)), .18); sparks(x, 1.2, z, dx, dz, 3); }
  else if (t === 'car' || t === 'cooler') { sparks(x, 1, z, dx, dz, 6); particle('chunk', x, 1, z, -dx * R(1, 3), R(1, 3), -dz * R(1, 3), PM.glass, .06); }
  else { sparks(x, 1.2, z, dx, dz, 5); puff(x, 1.2, z, 2, C.dust0, C.dust1, .3, 1.1, .7, .45, .6); }
}
function explodeFx(x, z, r, sc) {
  FX.emit(x, .8, z, 0, 0, 0, .14, r * 2.2 * sc, r * 2.8 * sc, C.white, C.fire0, 1);
  for (let i = 0; i < 30 * sc; i++) { const a = R(0, TAU), s = R(1.5, 7) * sc; FX.emit(x + R(-.3, .3), R(.3, 1), z + R(-.3, .3), Math.sin(a) * s, R(1, 6), Math.cos(a) * s, R(.35, .85), R(.8, 1.5) * sc, R(2, 3.6) * sc, C.fire0, C.fire1, 1, 3.2, -1); }
  for (let i = 0; i < 36 * sc; i++) { const a = R(0, TAU), s = R(4, 13); FX.emit(x, .8, z, Math.sin(a) * s, R(2, 9), Math.cos(a) * s, R(.5, 1.5), .16, .05, C.spark0, C.spark1, 1, .6, 10); }
  for (let i = 0; i < 24 * sc; i++) { const a = R(0, TAU), s = R(.4, 3.2); SM.emit(x + R(-.5, .5), R(.4, 1.4), z + R(-.5, .5), Math.sin(a) * s, R(.4, 2), Math.cos(a) * s, R(2.2, 4.5), R(1, 2) * sc, R(3.5, 6.5) * sc, C.smoke0, C.smoke1, .78, 1.1, -.35); }
  for (let i = 0; i < 10; i++) { const a = R(0, TAU), s = R(3, 9); particle('chunk', x, .5, z, Math.sin(a) * s, R(3, 9), Math.cos(a) * s, PM.dark, R(.08, .2)); }
  ringFx(x, z, r * 1.6); decal(x, z, r * .9, false, scorchMats);
  xf.position.set(x, 2.5, z); xf.intensity = 110 * sc;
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
  puff(o.x, .8, o.z, 10, C.dust0, C.dust1, .8, 2.6, 1.4, .55, 2.2); sound([.7, 900, .5], Math.hypot(o.x - view.x, o.z - view.z)); shake = Math.min(1, shake + .12);
}
function openCacheFx(id, silent) { const o = obsMap.get(id); if (!o || !o.lid) return; o.lid.position.y = .9; o.lid.rotation.z = .9; o.ring.visible = false; o.open = true; if (!silent) puff(o.x, .7, o.z, 4, C.dust0, C.dust1, .3, 1, .7, .4, .8); }
function addPickup(id, kind, x, z) {
  const g = new THREE.Group(); const col = WD[kind] ? 0xffd36b : { ammo: 0xb7dc7a, med: 0xff7a7a, scrap: 0x9fc8e8, grenade: 0xc8e07a }[kind];
  const ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: .6, depthWrite: false })); ring.rotation.x = -PI / 2; ring.position.y = .03; g.add(ring);
  const item = new THREE.Group(); g.add(item);
  const add = (x, y, z, w, h, d, c) => { const m = new THREE.Mesh(geoBox, mat(c)); m.scale.set(w, h, d); m.position.set(x, y, z); m.castShadow = true; item.add(m); return m; };
  if (WD[kind]) { const L = WD[kind].len + .2, t = WD[kind].th || 1; add(0, .12, 0, .12 * t, .1 * t, L, kind === 'rpg' ? '#4a5530' : '#1a1a1a'); add(0, .12, -L * .15, .1, .22, .1, '#2c2c2c'); if (kind === 'shotgun') add(0, .12, -L * .42, .13, .12, .3, '#6b4a2a'); }
  else if (kind === 'ammo') add(0, .15, 0, .45, .3, .3, '#4f5534');
  else if (kind === 'grenade') { for (const s of [-1, 1]) { const m = new THREE.Mesh(gGeo, mat('#3c4a2a')); m.position.set(s * .15, .14, 0); item.add(m); } }
  else if (kind === 'scrap') { add(0, .08, 0, .34, .1, .22, '#8a9096'); add(.08, .14, .05, .14, .08, .3, '#6c7278').rotation.y = .6; }
  else { add(0, .13, 0, .42, .26, .32, '#e8e4dc'); add(0, .27, 0, .3, .02, .08, '#c0392b'); add(0, .27, 0, .08, .02, .22, '#c0392b'); }
  g.rotation.y = R(0, TAU); g.position.set(x, 0, z); wAdd(g); pickMap.set(id, { g, ring, item, x, z, t: R(0, 6) });
}

/* ---------- áudio ---------- */
let AC = null, noise = null;
function initAudio() { try { AC = new (window.AudioContext || window.webkitAudioContext)(); const n = AC.sampleRate * .6 | 0; noise = AC.createBuffer(1, n, AC.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 3; } catch (e) { AC = null; } }
function sound(sd, dist) {
  if (!AC || !sd) return; const vol = sd[0] * Math.max(0, 1 - dist / 45); if (vol < .03) return;
  const s = AC.createBufferSource(); s.buffer = noise; s.playbackRate.value = sd[2] * R(.9, 1.1); const f = AC.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = sd[1];
  const g = AC.createGain(); g.gain.value = vol * .5; s.connect(f).connect(g).connect(AC.destination); s.start(); s.stop(AC.currentTime + .6);
}
function boom(dist, big = 1) {
  if (!AC) return; const vol = Math.min(1.3, Math.max(0, 1 - dist / 60) * big); if (vol < .03) return; const t = AC.currentTime;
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
sock.on('init', d => { initWorld(d); joined = true; });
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
    let c = charMap.get(a[0]); if (!c) { c = makeChar(a[0], a[6], a[7]); c.x = c.px = a[1]; c.z = c.pz = a[2]; }
    setKind(c, a[6]); c.hp = a[4]; c.flags = a[5]; setGun(c, a[8]); if (a[5] & 1 && !c.dead) { c.dead = true; }
  }
  teamKills = s.k;
  for (const e of s.e) handleEvent(e);
  const m = s.me; const prevMe = me; me = m;
  // reconciliação do próprio movimento
  if (m && !m[13]) {
    const ox = pred.x + vOff.x, oz = pred.z + vOff.z;
    Object.assign(pred, { x: m[1], z: m[2], roll: m[3], rollCd: m[4], rdx: m[5], rdz: m[6], vx: m[15], vz: m[16], sta: m[17], staD: m[18], ex: m[19] });
    pending = pending.filter(p => p.s > m[0]);
    const slow = WD[ORDER[(m[9][m[8]] || [0])[0]]].slow || 1; pred.slow = slow;
    for (const p of pending) stepPlayer(pred, p, p.dt, obsList);
    vOff.x = ox - pred.x; vOff.z = oz - pred.z; if (Math.hypot(vOff.x, vOff.z) > 3) vOff.x = vOff.z = 0;
    if (prevMe && prevMe[13]) { vOff.x = vOff.z = 0; }
  }
});
let teamKills = 0;
function handleEvent(e) {
  const k = e[0];
  if (k === 'f') {
    const [, cid, wi, mx, mz, a] = e, w = WIDS[wi], wd = WD[w] || WD.enemy, c = charMap.get(cid);
    if (cid === myChar) return; // o próprio tiro já foi tocado localmente
    muzzleFx(mx, mz, a, wd.fx || 1); if (!wd.rocket) casingFx(mx - Math.sin(a) * .9, mz - Math.cos(a) * .9, a, wd.shell);
    const L = c && c.kind === 1 ? ef : pf; L.position.set(mx, 1.3, mz); L.intensity = 18 * (wd.fx || 1);
    sound(wd.snd, Math.hypot(mx - view.x, mz - view.z));
  } else if (k === 's') {
    const [, mx, mz, ex, ez, tw, hit, dx, dz] = e; tracer(mx, mz, ex, ez, tw); if (hit && hit !== 1) impactFx(hit, ex, ez, dx, dz);
    // rastro de fumaça fino que fica pairando um instante no caminho da bala
    const L = Math.hypot(ex - mx, ez - mz), n = Math.min(14, Math.ceil(L / 1.4 * (.6 + tw * .4)));
    for (let i = 0; i < n; i++) { const t = (i + Math.random()) / n, x = mx + (ex - mx) * t, z = mz + (ez - mz) * t; SM.emit(x, 1.2 + R(-.05, .05), z, R(-.15, .15), R(.05, .3), R(-.15, .15), R(.5, 1.1) * (1 - t * .4), .1 * tw, R(.35, .6) * tw, C.gun0, C.gun1, .16 * (1 - t * .5), 2, -.1); }
  }
  else if (k === 'h') {
    const [, id, hx, hz, dx, dz, src] = e, c = charMap.get(id);
    for (let i = 0; i < 5; i++) particle('blood', hx, 1.1, hz, dx * R(1, 4) + R(-1, 1), R(.5, 2.5), dz * R(1, 4) + R(-1, 1));
    for (let i = 0; i < 2; i++) SM.emit(hx, 1.1, hz, dx * R(.5, 2) + R(-.4, .4), R(0, .5), dz * R(.5, 2) + R(-.4, .4), R(.3, .5), .25, R(.7, 1.1), C.blood0, C.blood1, .75, 3);
    if (Math.random() < .6) decal(hx + dx * R(.4, 1.4), hz + dz * R(.4, 1.4), R(.35, .8));
    if (c) c.pop = .14;
    if (src === myChar && id !== myChar) hitmark = .1;
    if (id === myChar) { hurtV = Math.min(1, hurtV + .35); stress += 8; shake = Math.min(1, shake + .15); }
  } else if (k === 'u') { const c = charMap.get(e[1]); if (c) c.pop = .08; if (e[1] === myChar) { hurtV = Math.min(1, hurtV + .15); stress += 3; } }
  else if (k === 'k') {
    const [, id, dx, dz, force, src] = e, c = charMap.get(id); if (!c) return;
    c.dead = true; c.deathT = 0; c.fy = .01; c.fvy = force * .45; c.ring.visible = false;
    setTimeout(() => decal(c.x, c.z, R(1.4, 2), true), 350);
    if (c.kind === 1) { label('', null, c.x, c.z, 1.4, 'sk'); if (src === myChar) { killmark = .22; hitstop = Math.max(hitstop, .05); } }
    if (id === myChar) toast('Você caiu');
  } else if (k === 'a') { const c = charMap.get(e[1]); if (c) label('!', c, 0, 0, .9, 'al'); }
  else if (k === 'q') { const c = charMap.get(e[1]); if (c) label('?', c, 0, 0, 1.1, 'q'); }
  else if (k === 'tk') {
    const a = charMap.get(e[1]), v = charMap.get(e[2]);
    if (v) { for (let i = 0; i < 8; i++) particle('blood', v.x, 1.2, v.z, R(-1.5, 1.5), R(.5, 2), R(-1.5, 1.5)); decal(v.x, v.z, R(.6, 1)); sound([.12, 900, .4], Math.hypot(v.x - view.x, v.z - view.z)); }
    if (e[1] === myChar) { killmark = .3; hitstop = Math.max(hitstop, .09); toast('Abate silencioso'); }
    if (a) a.pop = .1;
  }
  else if (k === 'b') { const c = charMap.get(e[1]); if (c) label(e[2], c, 0, 0, 1.5); }
  else if (k === 'x') explodeFx(e[1], e[2], e[3], e[4]);
  else if (k === 'd') destroyFx(e[1], e[2], e[3]);
  else if (k === 'o+') { buildObs(e[1]); decal(e[1][1], e[1][2], 4.5, false, scorchMats); }
  else if (k === 'f+') fireMap.set(e[1], { x: e[2], z: e[3], s: e[4] });
  else if (k === 'f-') fireMap.delete(e[1]);
  else if (k === 'p+') addPickup(e[1], e[2], e[3], e[4]);
  else if (k === 'p-') { const p = pickMap.get(e[1]); if (p) { puff(p.x, .3, p.z, 3, C.dust0, C.dust1, .2, .8, .5, .35, .6); world.remove(p.g); pickMap.delete(e[1]); } }
  else if (k === 'c') openCacheFx(e[1]);
  else if (k === 'g') { const c = charMap.get(e[1]); if (c) sound([.3, 4000, 2], Math.hypot(c.x - view.x, c.z - view.z)); }
  else if (k === 'rm') { const c = charMap.get(e[1]); if (c) { world.remove(c.g); charMap.delete(e[1]); } }
  else if (k === 'end') { $('ovt').textContent = e[1] ? 'Extração concluída' : 'Esquadrão abatido'; $('ovs').textContent = e[2]; $('over').style.display = 'flex'; }
}

/* ---------- entrada ---------- */
const keys = {}, mouse = { x: innerWidth / 2, y: innerHeight / 2, down: false }; let mode = isTouch ? 'touch' : 'mouse', aimAng = PI, rollReq = false; const aimPt = { x: 0, z: 70, ok: false };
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
addEventListener('keydown', e => {
  if (e.target && e.target.tagName === 'INPUT') return;
  keys[e.code] = true; if (e.repeat) return;
  if (e.code === 'KeyR') reload(); if (e.code === 'KeyQ') swap(); if (e.code === 'KeyE' || e.code === 'KeyF') interact(); if (e.code === 'KeyG') grenadeStart('g');
  if (e.code === 'KeyC' || e.code === 'ControlLeft') { e.preventDefault(); crouch = !crouch; }
  if (e.code === 'Space') { e.preventDefault(); roll(); }
  if (e.code === 'Escape') grenadeCancel();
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
tapBtn('bCr', () => { crouch = !crouch; $('bCr').classList.toggle('on', crouch); });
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
  edge(2, reload); edge(3, () => swap()); edge(0, interact); edge(1, roll); edge(10, () => { crouch = !crouch; });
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
    const x = L.f ? L.f.x : L.x, z = L.f ? L.f.z : L.z, p = toScreen(x, 2.2 + (1 - L.t / L.d) * .6, z); L.el.style.transform = `translate(${p[0]}px,${p[1]}px) translate(-50%,-100%)`; L.el.style.opacity = Math.min(1, L.t / .3);
  }
  for (const el of nameEls.values()) { const c = charMap.get(el.cid); if (!c || c.dead) { el.style.display = 'none'; continue; } el.style.display = 'block'; const p = toScreen(c.x, 1.9, c.z); el.style.transform = `translate(${p[0]}px,${p[1]}px) translate(-50%,-100%)`; }
}

/* ---------- loop ---------- */
const ray = new THREE.Raycaster(), aimPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -1.2), floorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit3 = new THREE.Vector3(), ndc = new THREE.Vector2();
const camLook = new THREE.Vector3(0, 0, 76), camKick = new THREE.Vector3();
function interpChars(rt) {
  if (!snaps.length) return;
  let a = snaps[0], b = snaps[0];
  for (let i = snaps.length - 1; i >= 0; i--) if (snaps[i].t <= rt) { a = snaps[i]; b = snaps[i + 1] || a; break; }
  const k = b === a ? 0 : Math.max(0, Math.min(1, (rt - a.t) / (b.t - a.t)));
  const last = snaps[snaps.length - 1];
  for (const [id, L] of last.cm) {
    if (id === myChar && !(L[5] & 1)) continue; const c = charMap.get(id); if (!c) continue;
    const B = b.cm.get(id) || L, A = a.cm.get(id) || B;
    c.x = A[1] + (B[1] - A[1]) * k; c.z = A[2] + (B[2] - A[2]) * k; c.ang = A[3] + angDiff(B[3], A[3]) * k;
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
function updateFx(dt) {
  for (let i = tracers.length - 1; i >= 0; i--) { const t = tracers[i]; t.t -= dt; t.m.material.opacity = Math.max(0, t.t / t.d); if (t.t <= 0) { world.remove(t.m); t.m.material.dispose(); tracers.splice(i, 1); } }
  for (let i = parts.length - 1; i >= 0; i--) {
    const p = parts[i], m = p.m; p.vy -= 18 * dt; m.position.x += p.vx * dt; m.position.y += p.vy * dt; m.position.z += p.vz * dt; m.rotation.x += p.sx * dt; m.rotation.z += p.sz * dt;
    const fy = p.k === 'casing' ? .025 : p.k === 'blood' ? .02 : Math.min(m.scale.x, m.scale.y, m.scale.z) / 2;
    if (m.position.y < fy) {
      if (p.k === 'blood') { if (Math.random() < .35) decal(m.position.x, m.position.z, R(.12, .3)); world.remove(m); parts.splice(i, 1); continue; }
      m.position.y = fy; p.vy = -p.vy * .32; p.vx *= .55; p.vz *= .55; p.sx *= .5; p.sz *= .5;
      if (Math.abs(p.vy) < .9 && Math.hypot(p.vx, p.vz) < .6) { m.rotation.x = 0; m.rotation.z = 0; m.position.y = p.k === 'casing' ? .02 : m.scale.y / 2; parts.splice(i, 1); rested.push(p); if (rested.length > (isTouch ? 350 : 650)) { const q = rested.shift(); world.remove(q.m); } }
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
  return null;
}
function frame(now) {
  requestAnimationFrame(frame);
  const rdt = Math.min(.1, (now - (frame.last || now)) / 1000); frame.last = now;
  let dt = rdt; if (hitstop > 0) { hitstop -= rdt; dt = rdt * .12; }
  if (joined && timeOff !== null) {
    const mv = { x: 0, z: 0 }; let firing = false;
    if (keys.KeyW || keys.ArrowUp) mv.z -= 1; if (keys.KeyS || keys.ArrowDown) mv.z += 1; if (keys.KeyA || keys.ArrowLeft) mv.x -= 1; if (keys.KeyD || keys.ArrowRight) mv.x += 1;
    if (readPad(mv)) firing = true;
    if (joy.L) { mv.x += joy.L.dx; mv.z += joy.L.dy; }
    const sprint = keys.ShiftLeft || keys.ShiftRight || padSprint || (joy.L && Math.hypot(joy.L.dx, joy.L.dy) > .97);
    if (joy.R) { const m = Math.hypot(joy.R.dx, joy.R.dy); if (m > .15) aimAng = Math.atan2(joy.R.dx, joy.R.dy); }
    if (touchFire !== null || fireTap) firing = true;
    const px = pred.x + vOff.x, pz = pred.z + vOff.z;
    if (mode === 'mouse') {
      ndc.set(mouse.x / innerWidth * 2 - 1, -(mouse.y / innerHeight) * 2 + 1); ray.setFromCamera(ndc, camera);
      if (ray.ray.intersectPlane(aimPlane, hit3)) aimAng = Math.atan2(hit3.x - px, hit3.z - pz);
      if (ray.ray.intersectPlane(floorPlane, hit3)) { aimPt.x = hit3.x; aimPt.z = hit3.z; aimPt.ok = true; }
      if (mouse.down) firing = true;
    }
    const m = Math.hypot(mv.x, mv.z); if (m > 1) { mv.x /= m; mv.z /= m; }
    const alive = me && !me[13];
    if (gAim) firing = false;
    if (sprint && crouch && Math.hypot(mv.x, mv.z) > .3) { crouch = false; $('bCr').classList.remove('on'); }
    const inp = { s: ++seq, dt: rdt, mx: mv.x, mz: mv.z, a: aimAng, f: firing && alive, r: rollReq && alive, c: crouch && alive, sp: !!sprint && alive };
    rollReq = false; fireTap = false;
    if (alive) { stepPlayer(pred, inp, rdt, obsList); if (pred.sprint) stress += rdt * 5; pending.push(inp); if (pending.length > 120) pending.shift(); }
    sock.emit('in', inp);
    // tiro previsto localmente: efeito imediato, dano decidido pelo servidor
    localCd -= rdt;
    if (alive && me) {
      const w = me[9][me[8]] || me[9][0], wd = WD[ORDER[w[0]]];
      if (firing && w[1] > 0 && me[10] < 0 && !(pred.roll > 0)) {
        if (!wasFiring) localCd = Math.min(localCd, 0);
        while (localCd <= 0) {
          localCd += wd.rate; lastShot = now; const s = Math.sin(aimAng), co = Math.cos(aimAng), mx2 = pred.x + .1 * co + (.2 + wd.len) * s, mz2 = pred.z - .1 * s + (.2 + wd.len) * co;
          muzzleFx(mx2, mz2, aimAng, wd.fx || 1); if (!wd.rocket) casingFx(pred.x, pred.z, aimAng, wd.shell); pf.position.set(mx2, 1.3, mz2); pf.intensity = 30 * (wd.fx || 1);
          sound(wd.snd, 0); shake = Math.min(1, shake + wd.shake); camKick.x -= s * wd.kick * 3; camKick.z -= co * wd.kick * 3; stress += 2; recoil = Math.min(.25, recoil + .06 + wd.kick * .3);
          if (noiseT <= 0) { noiseT = .45; ringFx(pred.x, pred.z, wd.noise || 16, .12, 0xffffff, .6); }
        }
      } else localCd = Math.max(localCd, 0);
    }
    wasFiring = firing; noiseT -= rdt;
    vOff.x *= Math.exp(-rdt * 10); vOff.z *= Math.exp(-rdt * 10);
    interpChars(now / 1000 + timeOff - .1);
    const mine = charMap.get(myChar);
    if (mine && alive) {
      mine.x = pred.x + vOff.x; mine.z = pred.z + vOff.z; mine.ang = aimAng; const peek = now - lastShot < 500, cov = crouch && !peek && obsList.some(o => isLow(o) && boxDist(o, pred.x, pred.z) < .9);
      mine.flags = (pred.roll > 0 ? 2 : 0) | (crouch && !(pred.roll > 0) ? 32 : 0) | (cov ? 16 : 0);
      if (pred.roll > 0) mine.g.rotation.y = Math.atan2(pred.rdx, pred.rdz);
    }
    if (mine) { view.x = mine.x; view.z = mine.z; }
    for (const c of charMap.values()) animChar(c, dt);
    if (mine && alive && pred.roll > 0) mine.g.rotation.y = Math.atan2(pred.rdx, pred.rdz);
    if (mine) { mine.g.traverse(o => { if (o.isMesh) o.castShadow = false; }); recoil = Math.max(0, recoil - dt * 1.6); mine.P.arms.position.z = -recoil; }
    updateFx(dt);
    const zi = ZONES.findIndex(Z => view.z <= Z.z0 && view.z > Z.z1); if (zi >= 0 && zi !== sector) { sector = zi; if (zi > maxSector) { maxSector = zi; toast(`Setor ${zi + 1} · ${ZONES[zi].n}`); } }
    // luzes e câmera
    const s = Math.sin(aimAng), co = Math.cos(aimAng);
    spot.position.set(view.x + s * .6, 2.3, view.z + co * .6); spot.target.position.set(view.x + s * 12, 0, view.z + co * 12); aura.position.set(view.x, 2.2, view.z);
    let mi = 0; for (const el of nameEls.values()) { const c = charMap.get(el.cid); if (!c || c.dead || mi >= 3) continue; const L = mates[mi++], a = c.ang; L.intensity = 5; L.position.set(c.x + Math.sin(a) * .6, 2.3, c.z + Math.cos(a) * .6); L.target.position.set(c.x + Math.sin(a) * 10, 0, c.z + Math.cos(a) * 10); }
    for (; mi < 3; mi++) mates[mi].intensity = 0;
    const port = camera.aspect < 1, H = port ? 31 : 24, look = port ? 2 : 3;
    camLook.lerp(v3.set(view.x + s * look, 0, view.z + co * look), Math.min(1, rdt * 4)); camKick.multiplyScalar(Math.exp(-rdt * 12));
    shake = Math.max(0, shake - rdt * 2.2); const sh = shake * shake * .9;
    camera.position.set(camLook.x + camKick.x + R(-1, 1) * sh, H, camLook.z + H * .28 + camKick.z + R(-1, 1) * sh); camera.lookAt(camLook.x + camKick.x * .5, 0, camLook.z + camKick.z * .5);
    pf.intensity = Math.max(0, pf.intensity - rdt * 600); ef.intensity = Math.max(0, ef.intensity - rdt * 400); xf.intensity = Math.max(0, xf.intensity * Math.exp(-rdt * 7) - rdt * 20);
    hurtV = Math.max(0, hurtV - rdt * 1.5); flashV = Math.max(0, flashV - rdt * 2.5); hitmark -= rdt; killmark -= rdt; stress = Math.max(0, stress - rdt * 4);
    const alerted = snaps.length && [...snaps[snaps.length - 1].cm.values()].some(a => a[6] === 1 && !(a[5] & 5));
    const target = 72 + Math.min(70, stress) + (100 - (me ? me[7] : 100)) * .4 + (alerted ? 12 : 0); bpm += (target - bpm) * Math.min(1, rdt * .8); bpm = Math.max(55, Math.min(190, bpm));
    const xh = $('xh'); xh.style.display = 'block'; const p = mode === 'mouse' ? [mouse.x, mouse.y] : toScreen(view.x + s * 6, 1.2, view.z + co * 6); xh.style.left = p[0] + 'px'; xh.style.top = p[1] + 'px';
    const n = alive ? nearInteract() : null, tip = $('tip');
    if (n) { const q = toScreen(n.x, 2, n.z); tip.style.display = 'block'; tip.style.left = q[0] + 'px'; tip.style.top = q[1] + 'px'; tip.textContent = isTouch ? n.t : (mode === 'pad' ? 'A · ' : 'E · ') + n.t; } else tip.style.display = 'none';
    $('bRec').style.display = n ? 'block' : 'none'; if (n) $('bRec').textContent = n.t;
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
document.querySelector('.note').textContent = isTouch ? 'Dica: no celular, segure o celular deitado ou em pé, os dois funcionam.' : 'Abra o mesmo link em outra aba ou aparelho para jogar junto.';
$('go').onclick = () => {
  myName = ($('name').value || '').trim() || 'Jogador ' + (Math.random() * 90 + 10 | 0);
  try { localStorage.setItem('gtd-name', myName); } catch (e) { }
  initAudio(); $('start').style.display = 'none'; $('net').textContent = 'Conectando…'; $('net').style.display = 'block';
  if (sock.connected) sock.emit('join', myName); else sock.connect();
};
window.__game = { get me() { return me; }, get pred() { return pred; }, get charMap() { return charMap; }, get snaps() { return snaps.length; }, sock };

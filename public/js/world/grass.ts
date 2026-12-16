// Mato alto: lâminas instanciadas num canteiro. Elas deitam em volta de quem passa, e balançam com o vento.
import * as THREE from 'three';
import { S } from '../core/state.js';
import { R, isTouch } from '../core/util.js';
import { wAdd } from './worldState.js';
import { planeGeo, GRAD } from '../render/materials.js';
import { glowTex } from './sockets.js';

// lâmina curva de três trechos, 1 m de altura
const blade = (() => {
  const P = [], C = [], rows = [[0, .05, 0], [.4, .042, .04], [.75, .028, .13], [1, 0, .27]], q = (i, s) => [rows[i][1] * s, rows[i][0], rows[i][2]];
  for (let i = 0; i < 3; i++) for (const [a, s] of [[i, -1], [i, 1], [i + 1, 1], [i, -1], [i + 1, 1], [i + 1, -1]]) { P.push(...q(a, s)); const v = .45 + rows[a][0] * .55; C.push(v, v, v); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(P.map((_, i) => i % 3 === 1 ? 1 : 0), 3)); return g;
})();
const N = 6, U = { uT: { value: 0 }, uP: { value: Array.from({ length: N }, () => new THREE.Vector3(0, 0, -1e6)) } };
const M = new THREE.MeshToonMaterial({ color: 0xffffff, gradientMap: GRAD, vertexColors: true, side: THREE.DoubleSide });
M.onBeforeCompile = s => {
  Object.assign(s.uniforms, U); s.vertexShader = `uniform float uT; uniform vec3 uP[${N}];\n` + s.vertexShader.replace('#include <project_vertex>', `
    mat4 gm = modelMatrix;
    #ifdef USE_INSTANCING
    gm = modelMatrix * instanceMatrix;
    #endif
    vec4 gw = gm * vec4(transformed, 1.); float gh = position.y * position.y; vec3 gb = gm[3].xyz;
    gw.x += gh * .09 * sin(uT * 1.7 + gb.x * .9 + gb.z * .6); gw.z += gh * .05 * sin(uT * 1.3 + gb.z);
    for (int i = 0; i < ${N}; i++) { vec2 gd = gb.xz - uP[i].xz; float gl = length(gd), gk = max(0., 1. - gl / .75) * gh; gw.xz += gd / max(gl, .05) * gk * .55; gw.y -= gk * .45; }
    vec4 mvPosition = viewMatrix * gw; gl_Position = projectionMatrix * mvPosition;`);
};
const earth = new THREE.MeshBasicMaterial({ map: glowTex, color: 0x1d2412, transparent: true, opacity: .8, depthWrite: false }), GREEN = ['#6f8f3a', '#84a044', '#5d7d34', '#a3a552'].map(c => new THREE.Color(c));
export function buildGrass({ x, z, y = 0, w, d }) {
  const n = Math.min(1600, Math.round(w * d * (isTouch ? 26 : 48))), m = new THREE.InstancedMesh(blade, M, n), o = new THREE.Object3D(), c = new THREE.Color(); m.position.set(x, y, z);
  for (let i = 0; i < n; i++) {
    const u = R(-1, 1), v = R(-1, 1), edge = 1 - Math.max(Math.abs(u), Math.abs(v)) ** 6 * .45; o.position.set(u * w / 2, 0, v * d / 2); o.rotation.set(R(-.12, .12), R(0, 6.28), 0); o.scale.set(R(.8, 1.5), R(.75, 1.12) * edge, R(.7, 1.3)); o.updateMatrix(); m.setMatrixAt(i, o.matrix);
    m.setColorAt(i, c.copy(GREEN[Math.random() * GREEN.length | 0]).multiplyScalar(R(.8, 1.1)));
  }
  m.receiveShadow = true; m.userData.mark = 1; m.computeBoundingSphere(); wAdd(m);
  const g = new THREE.Mesh(planeGeo, earth); g.rotation.x = -Math.PI / 2; g.scale.set(w * 1.35, d * 1.45, 1); g.position.set(x, y + .035, z); wAdd(g);
}
export function updateGrass(dt, view) {
  U.uT.value += dt; const near = [...S.charMap.values()].filter(c => !c.dead && c.g.visible).sort((a, b) => Math.hypot(a.x - view.x, a.z - view.z) - Math.hypot(b.x - view.x, b.z - view.z));
  U.uP.value.forEach((p, i) => near[i] ? p.set(near[i].x, 0, near[i].z) : p.set(0, 0, -1e6));
}

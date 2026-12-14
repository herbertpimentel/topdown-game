// Sistema de partículas na GPU (fogo, faíscas, fumaça).
import * as THREE from 'three';
import { scene, PSCALE } from './renderer.js';

/* ---------- partículas na GPU ---------- */
// Por que na GPU? Uma explosão solta centenas de partículas. Se cada uma fosse um objeto 3D (Mesh), seriam centenas
// de "draw calls" (pedidos de desenho) por quadro, o gargalo clássico. Aqui TODAS as partículas de um tipo são pontos
// de uma única geometria: um draw call. A CPU só atualiza arrays de números (posição, cor, tamanho, transparência)
// e a GPU desenha cada ponto como um quadradinho virado para a câmera (gl_PointSize), com o shader abaixo
// transformando o quadrado num círculo suave (distância do centro → transparência).
// psize × scale / −mv.z: o tamanho na tela cai com a distância da câmera (perspectiva), como um objeto real.
// Aditivo (FSA) para fogo e faísca: cores se SOMAM e ficam mais claras onde se sobrepõem (parece luz).
// Normal (FSN) para fumaça e poeira, que tapam o que está atrás.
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

export { FX, SM, C };

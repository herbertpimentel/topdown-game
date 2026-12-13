// Luzes: sol, lanternas, luz de tiro e de explosão, luz da saída.
import * as THREE from 'three';
import { isTouch } from '../core/util.js';
import { scene } from './renderer.js';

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

export { sun, SUN_DIR, spot, mates, aura, pf, ef, xf, fl, exitLight };

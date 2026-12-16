// Renderer, cena e câmera (three.js).
import * as THREE from 'three';
import { PI } from '/shared/core.js';
import { $, isTouch } from '../core/util.js';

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

export { cv, renderer, scene, camera, PSCALE };

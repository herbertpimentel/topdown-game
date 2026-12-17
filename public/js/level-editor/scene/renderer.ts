// Entra no lugar de render/renderer.js quando a página é o editor de níveis (import map em level-editor.html). Com a mesma
// interface, os construtores de mundo do jogo desenham na cena do editor sem saber disso.
import * as THREE from 'three';

const cv = document.createElement('canvas');
const renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x1b1c1f); scene.fog = new THREE.Fog(0x1b1c1f, 1e5, 2e5);
const camera = new THREE.PerspectiveCamera(40, 1, .3, 1200);
const PSCALE = { value: 1 };
export { cv, renderer, scene, camera, PSCALE };

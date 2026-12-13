// Utilidades do cliente: atalhos de DOM, aleatório, detecção de toque e cores dos jogadores.


const $ = id => document.getElementById(id), R = (a, b) => a + Math.random() * (b - a), pick = a => a[Math.random() * a.length | 0];
const isTouch = matchMedia('(pointer:coarse)').matches;
if (isTouch) document.body.classList.add('touch');
const SKULL = '<svg viewBox="0 0 24 24"><path d="M12 2C6.5 2 3 5.8 3 10.5c0 2.6 1.2 4.5 3 5.6V19c0 .8.7 1.5 1.5 1.5H9v-2h1.5v2h3v-2H15v2h1.5c.8 0 1.5-.7 1.5-1.5v-2.9c1.8-1.1 3-3 3-5.6C21 5.8 17.5 2 12 2zM8.5 14a2 2 0 1 1 0-4 2 2 0 0 1 0 4zm7 0a2 2 0 1 1 0-4 2 2 0 0 1 0 4z"/></svg>';
const PCOLS = ['#e0b84a', '#4aa3e0', '#e05a4a', '#5ae08a', '#c06ae0', '#e08a3a', '#e8e8e8', '#3ae0d0'];

export { $, R, pick, isTouch, SKULL, PCOLS };

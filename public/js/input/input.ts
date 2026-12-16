// Entrada: teclado, mouse, toque (joysticks e botões) e gamepad.
import { S } from '../core/state.js';
import { PI, GMAX, THROWS } from '/shared/core.js';
import { $, isTouch } from '../core/util.js';
import { cv } from '../render/renderer.js';
import { WEATHER, envState } from '../render/environment.js';
import { sock, joined, pred } from '../net/net.js';
import { toast } from '../ui/hud.js';
import { lampSfx } from '../audio/sfx.js';
import { journal } from '../story/panels.js';

/* ---------- entrada ---------- */
const keys = {}, mouse = { x: innerWidth / 2, y: innerHeight / 2, down: false }; let mode = isTouch ? 'touch' : 'mouse'; S.aimAng = PI; S.rollReq = false; const aimPt = { x: 0, z: 70, ok: false };
S.aimDist = 9; S.faceAng = 0;
const act = a => { if (joined && S.me && !S.me[13]) sock.emit('act', a); };
const reload = () => act({ k: 'rl' }), swap = i => gAim && gAim.rock ? nextThrow() : act({ k: 'sw', i }), interact = () => S.ui ? S.ui.ok() : act({ k: 'it' });   // com um painel aberto (S.ui), os comandos são dele
// granada: segurar mira (arco + área de explosão), soltar lança
let gAim = null; S.crouch = false; let sprintKey = false;
function gTarget() {
  let d = gAim && gAim.d !== undefined ? gAim.d : 9, a = gAim && gAim.a !== undefined ? gAim.a : S.aimAng;
  if (mode === 'mouse' && aimPt.ok && (!gAim || gAim.d === undefined)) { const dx = aimPt.x - pred.x, dz = aimPt.z - pred.z; d = Math.hypot(dx, dz); a = Math.atan2(dx, dz); }
  d = Math.max(1.5, Math.min(GMAX, d)); return { x: pred.x + Math.sin(a) * d, z: pred.z + Math.cos(a) * d };
}
const grenadeStart = src => { if (!S.me || S.drive || pred.carry || S.me[13] || S.me[11] <= 0 || gAim) return; gAim = { src }; };
const grenadeEnd = src => { if (!gAim || gAim.src !== src) return; const t = gTarget(), k = gAim.rock ? 'rk' : 'gr'; const n = gAim.t; gAim = null; act({ k, x: t.x, z: t.z, t: n }); };
// pedra, garrafa ou lata: mesma mira da granada, mas só faz barulho. Mirando, trocar de arma (Q, roda, Y) troca o que vai ser jogado
let thrI = 0; const has = i => S.me[THROWS[i].me] > 0;
const nextThrow = () => { for (let k = 1; k < THROWS.length; k++) { const i = (gAim.t + k) % THROWS.length; if (has(i)) { gAim.t = thrI = i; toast(THROWS[i].n); return; } } };
const rockStart = src => { if (!S.me || S.drive || pred.carry || S.me[13] || gAim) return; if (!has(thrI)) { const i = THROWS.findIndex((_, k) => has(k)); if (i < 0) return toast('Nada para arremessar'); thrI = i; } gAim = { src, rock: 1, t: thrI }; };
// lanterna: um toque liga ou desliga; segurando, fica acesa só enquanto segura
S.lamp = false; let lampT = 0;
const lampDown = () => { if (!S.me || S.me[13] || S.drive) return; lampT = S.lamp ? 0 : performance.now(); S.lamp = !S.lamp; lampSfx(S.lamp); };
const lampUp = () => { if (lampT && S.lamp && performance.now() - lampT > 350) { S.lamp = false; lampSfx(false); } lampT = 0; };
const grenadeCancel = () => { gAim = null; };
const grenade = () => { grenadeStart('tap'); grenadeEnd('tap'); };
const roll = () => { S.rollReq = true; if (S.prone) stance(true); };
S.slideReq = false; const lastMv = { x: 0, z: 0 };
const melee = () => act({ k: 'ml' }), kick = () => act({ k: 'kk' });
// agachar enquanto corre vira deslize; parado ou andando, alterna agachado
// segurar (ou B) deita: de pé, o corpo agacha e continua descendo. Deitado, um toque volta a agachar; correr ou rolar levanta
S.prone = false; const HOLD = 320; let holdT = 0, late = false;
function stance(c, p = false) { S.crouch = c || p; S.prone = p; const b = $('bCr'); if (b) { b.classList.toggle('on', S.crouch); b.textContent = p ? 'Deitado' : 'Agachar'; } }
const goProne = () => { if (S.drive || pred.carry || pred.down || pred.vault) return; stance(true, !S.prone); };
function crouchDown() {
  clearTimeout(holdT); late = false; if (S.drive) return; if (pred.sprint) { S.slideReq = true; return; }
  if (S.prone) { stance(true); return; }
  if (S.crouch) late = true; else stance(true);   // já agachado: só levanta ao soltar, para poder segurar e deitar
  holdT = setTimeout(() => { late = false; if (S.crouch && !S.prone) goProne(); }, HOLD);
}
function crouchUp() { clearTimeout(holdT); if (late) { late = false; stance(false); } }
addEventListener('keydown', e => {
  if (e.target && e.target.tagName === 'INPUT') return;
  if (S.ui) { if (e.code === 'Tab' || e.code === 'Space') e.preventDefault(); if (!e.repeat) S.ui.key(e); return; }
  keys[e.code] = true; if (e.repeat) return;
  if (e.code === 'KeyJ' || e.code === 'Tab' && S.story) { e.preventDefault(); journal(); return; }
  if (e.code === 'KeyR') reload(); if (e.code === 'KeyQ') swap(); if (e.code === 'KeyE') interact(); if (e.code === 'KeyG') grenadeStart('g'); if (e.code === 'KeyH') rockStart('h'); if (e.code === 'KeyT') lampDown();
  if (e.code === 'KeyC' || e.code === 'ControlLeft') { e.preventDefault(); crouchDown(); } if (e.code === 'KeyB') goProne();
  if (e.code === 'KeyF') melee(); if (e.code === 'KeyV') kick();
  if (e.code === 'Space') { e.preventDefault(); roll(); }
  if (e.code === 'Escape') grenadeCancel();
  // teste de ambiente: [ e ] mudam a hora, L troca o clima
  if (e.code === 'BracketLeft' || e.code === 'BracketRight') act({ k: 'env', h: envState.hour + (e.code === 'BracketRight' ? 1.5 : -1.5) });
  if (e.code === 'KeyK') act({ k: 'lvl' });
  if (e.code === 'KeyL') { const ks = Object.keys(WEATHER); act({ k: 'env', w: ks[(ks.indexOf(envState.weather) + 1) % ks.length] }); }
  const d = +e.key; if (d >= 1 && d <= 7) swap(d - 1);
});
addEventListener('keyup', e => { keys[e.code] = false; if (e.code === 'KeyC' || e.code === 'ControlLeft') crouchUp(); if (e.code === 'KeyG') grenadeEnd('g'); if (e.code === 'KeyH') grenadeEnd('h'); if (e.code === 'KeyT') lampUp(); });
addEventListener('contextmenu', e => e.preventDefault());
addEventListener('wheel', e => { if (!S.me || S.ui) return; if (gAim && gAim.rock) return nextThrow(); const n = S.me[9].length; if (n < 2) return; swap((S.me[8] + (e.deltaY > 0 ? 1 : n - 1)) % n); }, { passive: true });
const joyEl = { L: $('jl'), R: $('jr') }, joy = { L: null, R: null };
cv.addEventListener('pointerdown', e => {
  if (S.ui) return;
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
S.fireTap = false; let touchFire = null; let fo = { x: 0, y: 0 }; const bF = $('bFire');
bF.addEventListener('pointerdown', e => { e.stopPropagation(); e.preventDefault(); touchFire = e.pointerId; S.fireTap = true; fo = { x: e.clientX, y: e.clientY }; bF.classList.add('on'); });
addEventListener('pointermove', e => { if (e.pointerId !== touchFire) return; const dx = e.clientX - fo.x, dy = e.clientY - fo.y; if (Math.hypot(dx, dy) > 12) { S.aimAng = Math.atan2(dx, dy); mode = 'touch'; } });
const fUp = e => { if (e.pointerId === touchFire) { touchFire = null; bF.classList.remove('on'); } }; addEventListener('pointerup', fUp); addEventListener('pointercancel', fUp);
tapBtn('bRl', reload); tapBtn('bSw', () => swap()); tapBtn('bRec', interact); tapBtn('bRo', roll); tapBtn('bJo', journal);
tapBtn('bCr', crouchDown); for (const n of ['pointerup', 'pointercancel', 'pointerleave']) $('bCr').addEventListener(n, crouchUp); tapBtn('bMl', melee); tapBtn('bKk', kick);
// celular: segura o botão Granada e arrasta para escolher direção e distância; solta para lançar
const bG = $('bGr'); let gTouch = null, go = { x: 0, y: 0 };
const bP = $('bPe'); tapBtn('bLu', lampDown); for (const n of ['pointerup', 'pointercancel', 'pointerleave']) $('bLu').addEventListener(n, lampUp);
for (const [b, start] of [[bG, grenadeStart], [bP, rockStart]]) b.addEventListener('pointerdown', e => { e.stopPropagation(); e.preventDefault(); if (gTouch !== null) return; gTouch = e.pointerId; go = { x: e.clientX, y: e.clientY }; start('t'); if (gAim) { gAim.a = S.aimAng; gAim.d = 7; } });
addEventListener('pointermove', e => { if (e.pointerId !== gTouch || !gAim) return; const dx = e.clientX - go.x, dy = e.clientY - go.y, m = Math.hypot(dx, dy); if (m > 14) { gAim.a = Math.atan2(dx, dy); gAim.d = 2 + Math.min(1, (m - 14) / 130) * (GMAX - 2); } });
const gUp = e => { if (e.pointerId !== gTouch) return; gTouch = null; grenadeEnd('t'); }; addEventListener('pointerup', gUp); addEventListener('pointercancel', gUp);
const padPrev = []; let padSprint = false;
function readPad(mv) {
  const gp = [...(navigator.getGamepads ? navigator.getGamepads() : [])].find(Boolean); if (!gp) return false;
  const dz = v => Math.abs(v) < .2 ? 0 : v, lx = dz(gp.axes[0] || 0), ly = dz(gp.axes[1] || 0), rx = gp.axes[2] || 0, ry = gp.axes[3] || 0;
  if (lx || ly) { mv.x += lx; mv.z += ly; mode = 'pad'; } if (Math.hypot(rx, ry) > .3) { S.aimAng = Math.atan2(rx, ry); mode = 'pad'; }
  const b = i => !!(gp.buttons[i] && gp.buttons[i].pressed); let f = false; if (b(7) || b(5)) { f = true; mode = 'pad'; }
  padSprint = b(6);
  const edge = (i, fn, upFn) => { if (b(i) && !padPrev[i]) fn(); else if (!b(i) && padPrev[i] && upFn) upFn(); padPrev[i] = b(i); };
  if (S.ui) { edge(0, interact); edge(1, () => S.ui.close()); edge(12, () => S.ui?.move(-1)); edge(13, () => S.ui?.move(1)); edge(9, () => S.ui.close()); return false; }
  edge(9, journal); edge(2, reload); edge(3, () => swap()); edge(0, interact); edge(1, roll); edge(10, crouchDown, crouchUp); edge(11, melee); edge(13, kick);
  edge(4, () => { grenadeStart('p'); if (gAim) { gAim.a = S.aimAng; gAim.d = 9; } }, () => grenadeEnd('p'));
  edge(14, lampDown, lampUp); edge(15, () => { rockStart('p'); if (gAim) { gAim.a = S.aimAng; gAim.d = 9; } }, () => grenadeEnd('p'));
  if (gAim && gAim.src === 'p') { const m = Math.hypot(rx, ry); gAim.a = S.aimAng; if (m > .3) gAim.d = 2 + (m - .3) / .7 * (GMAX - 2); }
  return f;
}

export { keys, mouse, mode, aimPt, gAim, gTarget, lastMv, joy, touchFire, padSprint, readPad, stance };

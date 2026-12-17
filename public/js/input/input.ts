// Entrada: teclado, mouse, toque (joysticks e botões) e gamepad.
import { S } from '../core/state.js';
import { PI, GMAX, THROWS, isToss, handsFull, can, ABILITIES } from '/shared/core.js';
import { $, isTouch } from '../core/util.js';
import { cv } from '../render/renderer.js';
import { WEATHER, envState } from '../render/environment.js';
import { sock, joined, pred } from '../net/net.js';
import { handId, countOf, equipSlot, swapBack, toggleItem, emptyHands, nextToss, cycle, openWheel, closeWheel, dropEquipped, wheelMove, wheelStick, wheelDrag, backpack } from '../ui/gear.js';
import { lampSfx } from '../audio/sfx.js';
import { journal } from '../story/panels.js';

/* ---------- entrada ---------- */
const keys = {}, mouse = { x: innerWidth / 2, y: innerHeight / 2, down: false }; let mode = isTouch ? 'touch' : 'mouse'; S.aimAng = PI; S.jumpReq = false; const aimPt = { x: 0, z: 70, ok: false };
S.aimDist = 9; S.faceAng = 0;
const act = a => { if (joined && S.me && !S.me[13]) sock.emit('act', a); };
const reload = () => act({ k: 'rl' }), interact = () => S.ui ? S.ui.ok() : act({ k: 'it' });   // com um painel aberto (S.ui), os comandos são dele
// granada, pedra, garrafa ou lata na mão: segurar o botão de usar mira (arco + área), soltar lança
let gAim = null; S.crouch = false; let sprintKey = false;
function gTarget() {
  let d = gAim && gAim.d !== undefined ? gAim.d : 9, a = gAim && gAim.a !== undefined ? gAim.a : S.aimAng;
  if (mode === 'mouse' && aimPt.ok && (!gAim || gAim.d === undefined)) { const dx = aimPt.x - pred.x, dz = aimPt.z - pred.z; d = Math.hypot(dx, dz); a = Math.atan2(dx, dz); }
  d = Math.max(1.5, Math.min(GMAX, d)); return { x: pred.x + Math.sin(a) * d, z: pred.z + Math.cos(a) * d };
}
// on: botão de usar apertado, a cada quadro (main.js). Cancelada a mira, só vale de novo depois de soltar
let tossOn = false;
function tossStep(on) {
  const id = handId(); if (on && !tossOn && isToss(id) && countOf(id) > 0 && !handsFull(pred) && !S.drive && !pred.carry) { const t = THROWS.findIndex(q => q.id === id); gAim = { id, rock: t >= 0 ? 1 : 0, t: Math.max(0, t) }; if (mode !== 'mouse') { gAim.a = S.aimAng; gAim.d = 7; } }
  if (gAim && gAim.id !== id) gAim = null;   // trocou o que está na mão
  if (!on && tossOn && gAim) { const t = gTarget(), k = gAim.rock ? 'rk' : 'gr', n = gAim.t; gAim = null; act({ k, x: t.x, z: t.z, t: n }); }
  tossOn = on;
}
// menu radial: segurar abre, soltar equipa o que está marcado; um toque rápido volta ao que estava na mão
let wheelT = 0, wheelBy = null;
function wheelDown(by, x, y) { if (!S.me || S.me[13] || S.ui || S.drive || wheelBy) return; grenadeCancel(); wheelBy = by; clearTimeout(wheelT); wheelT = setTimeout(() => { wheelT = 0; if (!openWheel(x ?? mouse.x, y ?? mouse.y)) wheelBy = null; }, 160); }
function wheelUp(by) { if (wheelBy !== by) return; wheelBy = null; if (wheelT) { clearTimeout(wheelT); wheelT = 0; swapBack(); } else closeWheel(); }
function wheelCancel() { clearTimeout(wheelT); wheelT = 0; wheelBy = null; closeWheel(false); }
// lanterna: um toque liga ou desliga; segurando, fica acesa só enquanto segura
S.lamp = false; let lampT = 0;
const lampDown = () => { if (!S.me || S.me[13] || S.drive || !can(pred, 'lanterna')) return; lampT = S.lamp ? 0 : performance.now(); S.lamp = !S.lamp; lampSfx(S.lamp); };
const lampUp = () => { if (lampT && S.lamp && performance.now() - lampT > 350) { S.lamp = false; lampSfx(false); } lampT = 0; };
const grenadeCancel = () => { gAim = null; };
const jump = () => { if (S.prone) return stance(true); S.jumpReq = true; };   // deitado, só levanta. Perto de beirada, cabo ou borda da água, a mesma tecla sobe, agarra ou sai
S.slideReq = false; const lastMv = { x: 0, z: 0 };
const melee = () => act({ k: 'ml' }), kick = () => act({ k: 'kk' });
// agachar enquanto corre vira deslize; parado ou andando, alterna agachado
// segurar (ou B) deita: de pé, o corpo agacha e continua descendo. Deitado, um toque volta a agachar; correr ou saltar levanta
S.prone = false; const HOLD = 320; let holdT = 0, late = false;
function stance(c, p = false) { S.crouch = c || p; S.prone = p; const b = $('bCr'); if (b) { b.classList.toggle('on', S.crouch); b.textContent = p ? 'Deitado' : 'Agachar'; } }
const goProne = () => { if (S.drive || pred.carry || pred.down || handsFull(pred) || !can(pred, 'deitar')) return; stance(true, !S.prone); };
function crouchDown() {
  clearTimeout(holdT); late = false; if (S.drive) return; if (pred.sprint && can(pred, 'deslizar')) { S.slideReq = true; return; } if (!can(pred, 'agachar')) return;
  if (S.prone) { stance(true); return; }
  if (S.crouch) late = true; else stance(true);   // já agachado: só levanta ao soltar, para poder segurar e deitar
  holdT = setTimeout(() => { late = false; if (S.crouch && !S.prone) goProne(); }, HOLD);
}
function crouchUp() { clearTimeout(holdT); if (late) { late = false; stance(false); } }
addEventListener('keydown', e => {
  if (e.target && e.target.tagName === 'INPUT') return;
  if (S.ui) { if (e.code === 'Tab' || e.code === 'Space') e.preventDefault(); if (!e.repeat) S.ui.key(e); return; }
  keys[e.code] = true; if (e.repeat) return;
  if (e.code === 'F9') { e.preventDefault(); dropEquipped(); return; }
  if (e.code === 'KeyJ' || e.code === 'Tab' && S.story) { e.preventDefault(); journal(); return; }
  if (e.code === 'KeyI') { wheelCancel(); grenadeCancel(); backpack(); return; }
  if (e.code === 'KeyR') reload(); if (e.code === 'KeyQ') wheelDown('q'); if (e.code === 'KeyE') interact(); if (e.code === 'KeyG') toggleItem('grenade'); if (e.code === 'KeyH') nextToss(); if (e.code === 'KeyX') swapBack(); if (e.code === 'KeyZ') emptyHands(); if (e.code === 'KeyT') lampDown();
  if (e.code === 'KeyC' || e.code === 'ControlLeft') { e.preventDefault(); crouchDown(); } if (e.code === 'KeyB') goProne();
  if (e.code === 'KeyF') melee(); if (e.code === 'KeyV') kick();
  if (pred.kit) for (const id in pred.kit) if (ABILITIES[id]?.key === e.code) { const p = mode === 'mouse' && aimPt.ok ? aimPt : gTarget(); act({ k: 'ab', id, x: p.x, z: p.z }); }   // habilidade plugada
  if (e.code === 'Space') { e.preventDefault(); jump(); }
  if (e.code === 'Escape') { grenadeCancel(); wheelCancel(); }
  // teste de ambiente: [ e ] mudam a hora, L troca o clima
  if (e.code === 'BracketLeft' || e.code === 'BracketRight') act({ k: 'env', h: envState.hour + (e.code === 'BracketRight' ? 1.5 : -1.5) });
  if (e.code === 'KeyK') act({ k: 'lvl' });
  if (e.code === 'KeyL') { const ks = Object.keys(WEATHER); act({ k: 'env', w: ks[(ks.indexOf(envState.weather) + 1) % ks.length] }); }
  const d = /^Digit(\d)$/.exec(e.code); if (d) equipSlot((+d[1] + 9) % 10);
});
addEventListener('keyup', e => { keys[e.code] = false; if (e.code === 'KeyC' || e.code === 'ControlLeft') crouchUp(); if (e.code === 'KeyQ') wheelUp('q'); if (e.code === 'KeyT') lampUp(); });
addEventListener('blur', () => { wheelCancel(); for (const k in keys) keys[k] = false; mouse.down = false; });
addEventListener('contextmenu', e => e.preventDefault());
addEventListener('wheel', e => { if (!S.me || S.ui || S.wheel || gAim) return; cycle(e.deltaY > 0 ? 1 : -1); }, { passive: true });
const joyEl = { L: $('jl'), R: $('jr') }, joy = { L: null, R: null };
cv.addEventListener('pointerdown', e => {
  if (S.ui) return;
  if (e.pointerType === 'touch') { const s = e.clientX < innerWidth / 2 ? 'L' : 'R'; if (joy[s]) return; joy[s] = { id: e.pointerId, ox: e.clientX, oy: e.clientY, dx: 0, dy: 0 }; const el = joyEl[s]; el.style.display = 'block'; el.style.left = e.clientX + 'px'; el.style.top = e.clientY + 'px'; el.firstElementChild.style.transform = ''; mode = 'touch'; }
  else { mode = 'mouse'; if (e.button === 0) mouse.down = true; else if (e.button === 2) { if (gAim) grenadeCancel(); else wheelDown('m', e.clientX, e.clientY); } }
});
addEventListener('pointermove', e => {
  if (e.pointerType === 'touch') { for (const s of ['L', 'R']) { const j = joy[s]; if (!j || j.id !== e.pointerId) continue; let dx = e.clientX - j.ox, dy = e.clientY - j.oy; const m = Math.hypot(dx, dy), mx = 55; if (m > mx) { dx *= mx / m; dy *= mx / m; } j.dx = dx / mx; j.dy = dy / mx; joyEl[s].firstElementChild.style.transform = `translate(${dx}px,${dy}px)`; } }
  else { mouse.x = e.clientX; mouse.y = e.clientY; mode = 'mouse'; wheelMove(e.clientX, e.clientY); }
});
const up = e => { if (e.pointerType === 'touch') { for (const s of ['L', 'R']) if (joy[s] && joy[s].id === e.pointerId) { joy[s] = null; joyEl[s].style.display = 'none'; } } else if (e.button === 0) mouse.down = false; else if (e.button === 2) wheelUp('m'); };
addEventListener('pointerup', up); addEventListener('pointercancel', up);
const tapBtn = (id, f) => $(id).addEventListener('pointerdown', e => { e.stopPropagation(); e.preventDefault(); f(); });
S.fireTap = false; let touchFire = null; let fo = { x: 0, y: 0 }; const bF = $('bFire');
bF.addEventListener('pointerdown', e => { e.stopPropagation(); e.preventDefault(); touchFire = e.pointerId; S.fireTap = true; fo = { x: e.clientX, y: e.clientY }; bF.classList.add('on'); });
addEventListener('pointermove', e => { if (e.pointerId !== touchFire) return; const dx = e.clientX - fo.x, dy = e.clientY - fo.y; const m = Math.hypot(dx, dy); if (m > 12) { S.aimAng = Math.atan2(dx, dy); mode = 'touch'; if (gAim) { gAim.a = S.aimAng; gAim.d = 2 + Math.min(1, (m - 12) / 130) * (GMAX - 2); } } });
const fUp = e => { if (e.pointerId === touchFire) { touchFire = null; bF.classList.remove('on'); } }; addEventListener('pointerup', fUp); addEventListener('pointercancel', fUp);
tapBtn('bRl', reload); tapBtn('bBag', backpack); tapBtn('bRec', interact); tapBtn('bRo', jump); tapBtn('bJo', journal);
tapBtn('bCr', crouchDown); for (const n of ['pointerup', 'pointercancel', 'pointerleave']) $('bCr').addEventListener(n, crouchUp); tapBtn('bMl', melee); tapBtn('bKk', kick);
// celular: segura o botão Equipar e arrasta para o item; solta para pôr na mão
const bW = $('bSw'); let wTouch = null, wo = { x: 0, y: 0 };
tapBtn('bLu', lampDown); for (const n of ['pointerup', 'pointercancel', 'pointerleave']) $('bLu').addEventListener(n, lampUp);
bW.addEventListener('pointerdown', e => { e.stopPropagation(); e.preventDefault(); if (wTouch !== null) return; wTouch = e.pointerId; wo = { x: e.clientX, y: e.clientY }; mode = 'touch'; wheelDown('t', innerWidth / 2, innerHeight / 2); });
addEventListener('pointermove', e => { if (e.pointerId === wTouch) wheelDrag(e.clientX - wo.x, e.clientY - wo.y); });
addEventListener('pointerup', e => { if (e.pointerId === wTouch) { wTouch = null; wheelUp('t'); } }); addEventListener('pointercancel', e => { if (e.pointerId === wTouch) { wTouch = null; wheelCancel(); } });
const padPrev = []; let padSprint = false;
function readPad(mv) {
  const gp = [...(navigator.getGamepads ? navigator.getGamepads() : [])].find(Boolean); if (!gp) return false;
  const dz = v => Math.abs(v) < .2 ? 0 : v, lx = dz(gp.axes[0] || 0), ly = dz(gp.axes[1] || 0), rx = gp.axes[2] || 0, ry = gp.axes[3] || 0;
  if (lx || ly) { mv.x += lx; mv.z += ly; mode = 'pad'; } if (S.wheel) wheelStick(rx, ry); else if (Math.hypot(rx, ry) > .3) { S.aimAng = Math.atan2(rx, ry); mode = 'pad'; }
  const b = i => !!(gp.buttons[i] && gp.buttons[i].pressed); let f = false; if (b(7) || b(5)) { f = true; mode = 'pad'; }
  padSprint = b(6);
  const edge = (i, fn, upFn) => { if (b(i) && !padPrev[i]) fn(); else if (!b(i) && padPrev[i] && upFn) upFn(); padPrev[i] = b(i); };
  if (S.ui) { edge(0, interact); edge(1, () => S.ui.close()); edge(12, () => S.ui?.move(-1)); edge(13, () => S.ui?.move(1)); edge(9, () => S.ui?.close()); edge(8, () => S.ui?.close()); edge(2, () => S.ui?.alt?.()); edge(14, () => S.ui?.move(-1)); edge(15, () => S.ui?.move(1)); return false; }
  edge(9, journal); edge(2, reload); edge(3, () => { mode = 'pad'; wheelDown('p', innerWidth / 2, innerHeight / 2); }, () => wheelUp('p')); edge(8, backpack); edge(0, interact); edge(1, jump); edge(10, crouchDown, crouchUp); edge(11, melee); edge(13, kick);
  edge(4, () => toggleItem('grenade')); edge(12, () => toggleItem('med')); edge(14, lampDown, lampUp); edge(15, nextToss);
  if (gAim && mode === 'pad') { const m = Math.hypot(rx, ry); gAim.a = S.aimAng; if (m > .3) gAim.d = 2 + (m - .3) / .7 * (GMAX - 2); }
  return f;
}

export { keys, mouse, mode, aimPt, gAim, gTarget, grenadeCancel, tossStep, wheelCancel, lastMv, joy, touchFire, padSprint, readPad, stance };

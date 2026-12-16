// Ponto de entrada do cliente: laço de quadros e tela de entrada.
import { S } from './core/state.js';
import './core/util.js';
import './render/renderer.js';
import './render/textures.js';
import './render/lights.js';
import './render/particles.js';
import './render/environment.js';
import './render/materials.js';
import './world/worldState.js';
import './world/kit.js';
import './world/decoViews.js';
import './world/propViews.js';
import './world/worldView.js';
import './assets/assets.js';
import './characters/characterView.js';
import './fx/effects.js';
import './audio/audio.js';
import './net/net.js';
import './input/input.js';
import './ui/hud.js';
import './world/worldAnim.js';
import './world/visibility.js';
import './characters/interpolation.js';
import './fx/fxUpdate.js';
import './input/grenadeArc.js';
import './ui/aiDebug.js';
import { gunSfx, dryFire } from './audio/sfx.js';
import { WD, ORDER, ZONES, stepPlayer, angDiff, muzzleY, isLow, boxDist, groundAt } from '/shared/core.js';
import { $, R, isTouch } from './core/util.js';
import { renderer, scene, camera } from './render/renderer.js';
import { sun, SUN_DIR, spot, mates, aura, pf, ef, xf } from './render/lights.js';
import { updateEnv } from './render/environment.js';
import { exitMat } from './render/materials.js';
import { nameEls } from './world/worldState.js';
import { loadAssets } from './assets/assets.js';
import { animChar } from './characters/characterView.js';
import { muzzleFx, ringFx, casingFx } from './fx/effects.js';
import { SM, C } from './render/particles.js';
import { initAudio } from './audio/audio.js';
import { sock, joined, timeOff, pred, vOff, view } from './net/net.js';
import { keys, mouse, mode, aimPt, moveRel, gAim, gTarget, lastMv, joy, touchFire, padSprint, readPad } from './input/input.js';
import { toast, v3, toScreen, hud } from './ui/hud.js';
import { ray, aimPlane, floorPlane, hit3, ndc, camLook, camKick, worldAnim } from './world/worldAnim.js';
import { updateFeet, updateVis, applyVis } from './world/visibility.js';
import { interpChars } from './characters/interpolation.js';
import { updateFx } from './fx/fxUpdate.js';
import { drawArc, nearInteract } from './input/grenadeArc.js';
import { loadStoryModels } from './story/models.js';
import { updateStory } from './story/story.js';
import { aimTrace, aimInput, aimLabel } from './input/aim.js';

function frame(now) {
  requestAnimationFrame(frame);
  const rdt = Math.min(.1, (now - (frame.last || now)) / 1000); frame.last = now;
  let dt = rdt; if (S.hitstop > 0) { S.hitstop -= rdt; dt = rdt * .12; }
  if (joined && timeOff !== null) {
    const mv = { x: 0, z: 0 }; let firing = false;
    {
      // teclado: W anda para onde o personagem mira, S recua, A/D andam de lado em volta da mira (como em shooters 2.5D de mira livre).
      // M troca para o modo "tela" (W sempre para cima). Controle e toque continuam pela tela, como em twin-stick.
      let f = 0, r = 0; if (keys.KeyW || keys.ArrowUp) f += 1; if (keys.KeyS || keys.ArrowDown) f -= 1; if (keys.KeyD || keys.ArrowRight) r += 1; if (keys.KeyA || keys.ArrowLeft) r -= 1;
      if (moveRel === 'aim' && mode === 'mouse') {
        if (S.aimDist > 1.1 || S.moveBasis === null) S.moveBasis = S.aimAng;
        const fx = Math.sin(S.moveBasis), fz = Math.cos(S.moveBasis); mv.x += fx * f - fz * r; mv.z += fz * f + fx * r;
      } else { mv.z -= f; mv.x += r; }
    }
    if (readPad(mv)) firing = true;
    if (joy.L) { mv.x += joy.L.dx; mv.z += joy.L.dy; }
    const sprint = keys.ShiftLeft || keys.ShiftRight || padSprint || (joy.L && Math.hypot(joy.L.dx, joy.L.dy) > .97);
    if (joy.R) { const m = Math.hypot(joy.R.dx, joy.R.dy); if (m > .15) S.aimAng = Math.atan2(joy.R.dx, joy.R.dy); }
    if (touchFire !== null || S.fireTap) firing = true;
    const px = pred.x + vOff.x, pz = pred.z + vOff.z; let aimAt = null; if (mode !== 'mouse') { S.aimC = null; S.aimH = undefined; S.aimDist = 7; }
    if (mode === 'mouse') {
      aimPlane.constant = -((pred.y || 0) + 1.2); floorPlane.constant = -(pred.y || 0); ndc.set(mouse.x / innerWidth * 2 - 1, -(mouse.y / innerHeight) * 2 + 1); ray.setFromCamera(ndc, camera);
      if (ray.ray.intersectPlane(aimPlane, hit3)) { S.aimAng = Math.atan2(hit3.x - px, hit3.z - pz); S.aimDist = Math.hypot(hit3.x - px, hit3.z - pz); }
      if (ray.ray.intersectPlane(floorPlane, hit3)) { aimPt.x = hit3.x; aimPt.z = hit3.z; aimPt.ok = true; }
      // corpo ou cenário sob o cursor: vira para o ponto exato (no plano do peito, a mira na perna sairia meio metro ao lado)
      aimAt = aimTrace(ray.ray, pred.y || 0); if (aimAt) { const d = Math.hypot(aimAt.x - px, aimAt.z - pz); if (d > .5) { S.aimAng = Math.atan2(aimAt.x - px, aimAt.z - pz); S.aimDist = d; } }
      if (mouse.down) firing = true;
    }
    if (S.ui) { mv.x = mv.z = 0; firing = false; S.aimAng = S.uiAng ?? S.aimAng; S.rollReq = S.slideReq = false; for (const k in keys) keys[k] = false; mouse.down = false; } else S.uiAng = null;   // painel aberto: parado, de frente para quem fala
    const m = Math.hypot(mv.x, mv.z); if (m > 1) { mv.x /= m; mv.z /= m; } lastMv.x = mv.x; lastMv.z = mv.z;
    const alive = S.me && !S.me[13];
    if (gAim) firing = false;
    if (sprint && S.crouch && Math.hypot(mv.x, mv.z) > .3) { S.crouch = false; $('bCr').classList.remove('on'); }
    // padrão de twin-stick: o corpo olha para a mira; correndo (sem atirar), vira para onde está indo
    const runFace = sprint && Math.hypot(mv.x, mv.z) > .3 && !firing && !gAim && pred.sta > 0 && !pred.ex;
    S.faceAng = runFace ? S.faceAng + Math.max(-rdt * 14, Math.min(rdt * 14, angDiff(Math.atan2(mv.x, mv.z), S.faceAng))) : S.aimAng;
    const inp = { s: ++S.seq, dt: rdt, ...aimInput(aimAt, S.aimDist), mx: mv.x, mz: mv.z, a: S.faceAng, f: firing && alive, r: S.rollReq && alive, c: S.crouch && alive, sp: !!sprint && alive, sl: S.slideReq && alive };
    S.rollReq = false; S.fireTap = false; S.slideReq = false;
    if (alive) { stepPlayer(pred, inp, rdt, S.obsList); if (pred.sprint) S.stress += rdt * 5; S.pending.push(inp); if (S.pending.length > 120) S.pending.shift(); }
    sock.emit('in', inp);
    // tiro previsto localmente: efeito imediato, dano decidido pelo servidor
    S.localCd -= rdt;
    if (alive && S.me) {
      const w = S.me[9][S.me[8]] || S.me[9][0], wd = WD[ORDER[w[0]]];
      if (firing && !S.wasFiring && w[1] === 0 && S.me[10] < 0) dryFire();
      if (!firing) S.semiLock = false;
      if (firing && w[1] > 0 && S.me[10] < 0 && !(pred.roll > 0) && !(wd.semi && S.semiLock)) {
        if (!S.wasFiring) S.localCd = Math.min(S.localCd, 0);
        while (S.localCd <= 0) {
          if (wd.semi) S.semiLock = true;
          S.localCd += wd.rate; S.lastShot = now; const s = Math.sin(S.aimAng), co = Math.cos(S.aimAng), mx2 = pred.x + .1 * co + (.2 + wd.len) * s, mz2 = pred.z - .1 * s + (.2 + wd.len) * co;
          S.FY = (pred.y || 0) + (pred.down ? muzzleY(pred) - 1.2 : 0); muzzleFx(mx2, mz2, S.aimAng, wd.fx || 1); if (!wd.rocket) casingFx(pred.x, pred.z, S.aimAng, wd.shell); pf.position.set(mx2, S.FY + 1.3, mz2); S.FY = 0; pf.intensity = 30 * (wd.fx || 1);
          gunSfx(ORDER[w[0]], 0, 0); S.shake = Math.min(1, S.shake + wd.shake); camKick.x -= s * wd.kick * 3; camKick.z -= co * wd.kick * 3; S.stress += 2; S.recoil = Math.min(.25, S.recoil + .06 + wd.kick * .3);
          if (noiseT <= 0) { noiseT = .45; ringFx(pred.x, pred.z, wd.noise || 16, .12, 0xffffff, .6); }
          if (wd.semi) break;
        }
      } else S.localCd = Math.max(S.localCd, 0);
      // cano fumegando depois de uma rajada
      const since = now - S.lastShot; if (since > 120 && since < 1600 && Math.random() < rdt * 14) { const s = Math.sin(S.aimAng), co = Math.cos(S.aimAng), L = .2 + wd.len; SM.emit(pred.x + .1 * co + L * s, (pred.y || 0) + 1.3, pred.z - .1 * s + L * co, R(-.1, .1), R(.4, .9), R(-.1, .1), R(.9, 1.5), .06, R(.35, .6), C.gun0, C.gun1, .22 * (1 - since / 1600), 1.5, -.3); }
    }
    S.wasFiring = firing; noiseT -= rdt;
    vOff.x *= Math.exp(-rdt * 10); vOff.z *= Math.exp(-rdt * 10);
    interpChars(now / 1000 + timeOff - .1);
    const mine = S.charMap.get(S.myChar);
    if (mine && alive) {
      mine.x = pred.x + vOff.x; mine.z = pred.z + vOff.z; mine.ang = S.faceAng; const peek = now - S.lastShot < 500, cov = S.crouch && !peek && S.obsList.some(o => isLow(o, pred.y || 0) && boxDist(o, pred.x, pred.z) < .9);
      mine.flags = (mine.srvFlags & (512 | 1024 | 2048 | 4096)) | (pred.roll > 0 ? 2 : 0) | ((S.crouch || pred.slide > 0) && !(pred.roll > 0) ? 32 : 0) | (cov ? 16 : 0) | (pred.slide > 0 ? 128 : 0) | (pred.sprint ? 256 : 0) | (pred.vault ? 64 : 0);
      mine.y = pred.y || 0; mine.floorY = groundAt(mine.x, mine.z, mine.y, S.obsList); if (firing && !gAim && S.me && S.me[10] < 0) mine.shotT = .15;
      if (pred.roll > 0) mine.g.rotation.y = Math.atan2(pred.rdx, pred.rdz);
    }
    if (mine) { view.x = mine.x; view.z = mine.z; }
    updateVis(rdt, mine);
    for (const c of S.charMap.values()) animChar(c, dt);
    applyVis(); updateFeet(rdt);
    if (mine && alive && pred.roll > 0) mine.g.rotation.y = Math.atan2(pred.rdx, pred.rdz);
    if (mine) { S.recoil = Math.max(0, S.recoil - dt * 1.6); mine.recoil = S.recoil; }
    updateFx(dt);
    const ZZ = S.ZONEZ || ZONES, zi = ZZ.findIndex(Z => view.z <= Z.z0 && view.z > Z.z1); if (zi >= 0 && zi !== S.sector) { S.sector = zi; if (zi > S.maxSector) { S.maxSector = zi; toast(`Setor ${zi + 1} · ${S.ZN[zi] || ZZ[zi].n}`); } }
    // luzes e câmera
    const s = Math.sin(S.aimAng), co = Math.cos(S.aimAng);
    const vy = mine ? mine.y || 0 : 0; spot.position.set(view.x + s * .6, vy + 2.3, view.z + co * .6); spot.target.position.set(view.x + s * 12, 0, view.z + co * 12); aura.position.set(view.x, vy + 2.2, view.z);
    sun.position.set(view.x + SUN_DIR.x * 40, SUN_DIR.y * 40, view.z + SUN_DIR.z * 40); sun.target.position.set(view.x, 0, view.z);
    let mi = 0; for (const el of nameEls.values()) { const c = S.charMap.get(el.cid); if (!c || c.dead || mi >= 3) continue; const L = mates[mi++], a = c.ang; L.intensity = 1.6; L.position.set(c.x + Math.sin(a) * .6, 2.3, c.z + Math.cos(a) * .6); L.target.position.set(c.x + Math.sin(a) * 10, 0, c.z + Math.cos(a) * 10); }
    for (; mi < 3; mi++) mates[mi].intensity = 0;
    const port = camera.aspect < 1, H = (port ? 21 : 15) * (window.__dbgZoom || 1), look = window.__dbgZoom ? 0 : port ? 2 : 3;
    // câmera adianta na direção do cursor (quanto mais longe o cursor, mais ela mostra à frente), como nos shooters de mira livre
    let lx = s * look, lz = co * look; if (mode === 'mouse' && aimPt.ok && !window.__dbgZoom) { lx = Math.max(-5, Math.min(5, (aimPt.x - view.x) * .28)); lz = Math.max(-4, Math.min(4.5, (aimPt.z - view.z) * .28)); }
    if (S.ui) { lx = 0; lz = 2.6; }   // conversando: sobe a cena para o painel não tapar quem fala
    camLook.lerp(v3.set(view.x + lx, vy * .6, view.z + lz), Math.min(1, rdt * 4)); camKick.multiplyScalar(Math.exp(-rdt * 12));
    S.shake = Math.max(0, S.shake - rdt * 2.2); const sh = S.shake * S.shake * .9;
    camera.position.set(camLook.x + camKick.x + R(-1, 1) * sh, camLook.y + H, camLook.z + H * .82 + camKick.z + R(-1, 1) * sh); camera.lookAt(camLook.x + camKick.x * .5, camLook.y, camLook.z + camKick.z * .5);
    worldAnim(rdt, mine); updateEnv(rdt, view.x, view.z);
    pf.intensity = Math.max(0, pf.intensity - rdt * 600); ef.intensity = Math.max(0, ef.intensity - rdt * 400); xf.intensity = Math.max(0, xf.intensity * Math.exp(-rdt * 7) - rdt * 20);
    S.hurtV = Math.max(0, S.hurtV - rdt * 1.5); S.flashV = Math.max(0, S.flashV - rdt * 2.5); S.hitmark -= rdt; S.killmark -= rdt; S.stress = Math.max(0, S.stress - rdt * 4);
    const alerted = S.snaps.length && [...S.snaps[S.snaps.length - 1].cm.values()].some(a => a[6] === 1 && !(a[5] & 5));
    const target = 72 + Math.min(70, S.stress) + (100 - (S.me ? S.me[7] : 100)) * .4 + (alerted ? 12 : 0); S.bpm += (target - S.bpm) * Math.min(1, rdt * .8); S.bpm = Math.max(55, Math.min(190, S.bpm));
    const xh = $('xh'); xh.style.display = 'block'; const p = mode === 'mouse' ? [mouse.x, mouse.y] : toScreen(view.x + s * 6, 1.2, view.z + co * 6); xh.style.left = p[0] + 'px'; xh.style.top = p[1] + 'px';
    const xz = $('xz'), zt = aimLabel(); xz.style.display = zt ? 'block' : 'none'; if (zt) { xz.textContent = zt[0]; xz.className = zt[1]; xz.style.left = p[0] + 'px'; xz.style.top = p[1] + 'px'; }
    const n = alive ? nearInteract() : null, tip = $('tip');
    if (n) { const q = toScreen(n.x, (n.y ?? 2), n.z); tip.style.display = 'block'; tip.style.left = q[0] + 'px'; tip.style.top = q[1] + 'px'; tip.textContent = isTouch ? (n.touch ? n.touch + ' · ' : '') + n.t : (mode === 'pad' ? (n.pad || 'A') + ' · ' : (n.key || 'E') + ' · ') + n.t; } else tip.style.display = 'none';
    $('bRec').style.display = n && !n.key ? 'block' : 'none'; if (n) $('bRec').textContent = n.t;
    exitMat.opacity = .25 + .15 * Math.sin(now / 250); const ee = $('ext'); if (S.EXIT.z > -1e5 && S.maxSector >= (S.ZONEZ || []).length - 2) { const q = toScreen(S.EXIT.x, 2.5, S.EXIT.z); ee.style.display = 'block'; ee.style.left = q[0] + 'px'; ee.style.top = q[1] + 'px'; } else ee.style.display = 'none';
    drawArc(gTarget());
    const stn = $('stn');
    if (mine && alive) {
      const sta = pred.sta ?? 1, stxt = mine.flags & 16 ? 'Coberto' : S.crouch ? 'Agachado' : '';
      if (sta < .99 || stxt) { const q = toScreen(mine.x, 0, mine.z); stn.style.display = 'block'; stn.style.transform = `translate(${q[0] - 35}px,${q[1] + 14}px)`; stn.firstChild.textContent = stxt; stn.lastChild.style.visibility = sta < .99 ? 'visible' : 'hidden'; stn.lastChild.firstChild.style.width = Math.round(sta * 100) + '%'; stn.className = pred.ex ? 'ex' : ''; stn.style.color = mine.flags & 16 ? '#7fd4ff' : '#e8e2d8'; }
      else stn.style.display = 'none';
    } else stn.style.display = 'none';
    hud(rdt); updateStory();
  }
  renderer.render(scene, camera);
}
let noiseT = 0;
requestAnimationFrame(frame);

/* ---------- entrar ---------- */
try { $('name').value = localStorage.getItem('gtd-name') || ''; } catch (e) { }
try { const m = document.querySelector(`[name=modo][value="${localStorage.getItem('gtd-modo')}"]`); if (m) m.checked = true; } catch (e) { }
const noteTxt = isTouch ? 'Dica: no celular, segure o celular deitado ou em pé, os dois funcionam.' : 'Abra o mesmo link em outra aba ou aparelho para jogar junto.';
$('go').disabled = true; document.querySelector('.note').textContent = 'Carregando modelos…';
Promise.all([loadAssets(), loadStoryModels()]).then(() => { $('go').disabled = false; document.querySelector('.note').textContent = noteTxt; }).catch(e => { console.error(e); document.querySelector('.note').textContent = 'Falha ao carregar modelos: ' + e.message; });
$('go').onclick = () => {
  S.myName = ($('name').value || '').trim() || 'Jogador ' + (Math.random() * 90 + 10 | 0);
  try { localStorage.setItem('gtd-name', S.myName); } catch (e) { }
  S.wantLevel = document.querySelector('[name=modo]:checked').value; try { localStorage.setItem('gtd-modo', S.wantLevel); } catch (e) { }
  initAudio(); $('start').style.display = 'none'; $('net').textContent = 'Conectando…'; $('net').style.display = 'block';
  if (sock.connected) sock.emit('join', S.myName, S.wantLevel); else sock.connect();
};
window.__game = { get me() { return S.me; }, get pred() { return pred; }, get charMap() { return S.charMap; }, get snaps() { return S.snaps.length; }, get rested() { return S.rested.length; }, S, sock, renderer, toScreen };

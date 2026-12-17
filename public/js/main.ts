// Ponto de entrada do cliente: laço de quadros e tela de entrada.
import { S } from './core/state.js';
import { PROJECT, projectApi } from './core/project.js';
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
import { WD, ORDER, isToss, ZONES, stepPlayer, angDiff, isPushing, faceLock, handsFull, vaultKind, muzzleY, muzzleAt, skyLight, isLow, boxDist, groundAt, DRIVE, can, val, inDeep, drowning } from '/shared/core.js';
import { $, R, isTouch } from './core/util.js';
import { renderer, scene, camera } from './render/renderer.js';
import { sun, SUN_DIR, spot, head2, lamp, mates, aura, pf, ef, xf } from './render/lights.js';
import { LIT, updateTorches } from './world/torches.js';
import { updateGrass } from './world/grass.js';
import { envState, updateEnv, isDark } from './render/environment.js';
import { exitMat } from './render/materials.js';
import { nameEls } from './world/worldState.js';
import { loadAssets } from './assets/assets.js';
import { animChar, fireChar, gunPoint } from './characters/characterView.js';
import { muzzleFx, ringFx, casingFx, splashFx, landFx } from './fx/effects.js';
import { SM, C } from './render/particles.js';
import { initAudio } from './audio/audio.js';
import { sock, joined, timeOff, pred, vOff, view } from './net/net.js';
import { keys, mouse, mode, aimPt, gAim, gTarget, grenadeCancel, tossStep, wheelCancel, lastMv, joy, touchFire, padSprint, readPad, stance } from './input/input.js';
import { handId } from './ui/gear.js';
import { toast, v3, toScreen, hud } from './ui/hud.js';
import { ray, aimPlane, floorPlane, hit3, ndc, camLook, camKick, worldAnim } from './world/worldAnim.js';
import { updateFeet, updateVis, applyVis } from './world/visibility.js';
import { interpChars } from './characters/interpolation.js';
import { updateFx } from './fx/fxUpdate.js';
import { drawArc, nearInteract } from './input/grenadeArc.js';
import { loadStoryModels } from './story/models.js';
import { updateStory } from './story/story.js';
import { driveInput, predictCar, updateCars, beams } from './world/driving.js';
import { bodies, pushedLocal, updateMovables } from './world/movables.js';
import { updateKnocked } from './world/knocked.js';
import { updateWater } from './world/water.js';
import { aimTrace, aimInput, aimLabel } from './input/aim.js';

function frame(now) {
  requestAnimationFrame(frame);
  const rdt = Math.min(.1, (now - (frame.last || now)) / 1000); frame.last = now;
  let dt = rdt; if (S.hitstop > 0) { S.hitstop -= rdt; dt = rdt * .12; }
  if (joined && timeOff !== null) {
    const mv = { x: 0, z: 0 }; let firing = false;
    {
      // teclado: W sempre anda para cima na tela, como o controle e o toque (twin-stick); o mouse só mira
      let f = 0, r = 0; if (keys.KeyW || keys.ArrowUp) f += 1; if (keys.KeyS || keys.ArrowDown) f -= 1; if (keys.KeyD || keys.ArrowRight) r += 1; if (keys.KeyA || keys.ArrowLeft) r -= 1;
      mv.z -= f; mv.x += r;
    }
    if (readPad(mv)) firing = true;
    if (joy.L) { mv.x += joy.L.dx; mv.z += joy.L.dy; }
    const sprint = can(pred, 'correr') && (keys.ShiftLeft || keys.ShiftRight || padSprint || (joy.L && Math.hypot(joy.L.dx, joy.L.dy) > .97));
    if (joy.R) { const m = Math.hypot(joy.R.dx, joy.R.dy); if (m > .15) S.aimAng = Math.atan2(joy.R.dx, joy.R.dy); }
    if (touchFire !== null || S.fireTap) firing = true;
    const px = pred.x + vOff.x, pz = pred.z + vOff.z; let aimAt = null; if (mode !== 'mouse') { S.aimC = null; S.aimH = undefined; S.aimDist = 7; }
    if (S.wheel && (S.ui || !S.me || S.me[13] || S.drive)) wheelCancel(); if (S.wheel && mode === 'mouse') { S.aimC = null; S.aimH = undefined; }   // menu radial aberto: o cursor é dele, a mira fica onde estava
    else if (mode === 'mouse') {
      aimPlane.constant = -((pred.y || 0) + 1.2); floorPlane.constant = -(pred.y || 0); ndc.set(mouse.x / innerWidth * 2 - 1, -(mouse.y / innerHeight) * 2 + 1); ray.setFromCamera(ndc, camera);
      if (ray.ray.intersectPlane(aimPlane, hit3)) { S.aimAng = Math.atan2(hit3.x - px, hit3.z - pz); S.aimDist = Math.hypot(hit3.x - px, hit3.z - pz); }
      if (ray.ray.intersectPlane(floorPlane, hit3)) { aimPt.x = hit3.x; aimPt.z = hit3.z; aimPt.ok = true; }
      // corpo ou cenário sob o cursor: vira para o ponto exato (no plano do peito, a mira na perna sairia meio metro ao lado)
      aimAt = aimTrace(ray.ray, pred.y || 0); if (aimAt) { const d = Math.hypot(aimAt.x - px, aimAt.z - pz); if (d > .5) { S.aimAng = Math.atan2(aimAt.x - px, aimAt.z - pz); S.aimDist = d; } }
      if (mouse.down) firing = true;
    }
    if (S.ui) { mv.x = mv.z = 0; firing = false; S.aimAng = S.uiAng ?? S.aimAng; S.jumpReq = S.slideReq = false; for (const k in keys) keys[k] = false; mouse.down = false; } else S.uiAng = null;   // painel aberto: parado, de frente para quem fala
    const m = Math.hypot(mv.x, mv.z); if (m > 1) { mv.x /= m; mv.z /= m; } lastMv.x = mv.x; lastMv.z = mv.z;
    const alive = S.me && !S.me[13], car = alive ? S.drive : null;
    if (car) { S.aimAng = car.yaw; S.aimC = S.aimZone = null; firing = false; }   // dirigindo: olha para a frente do carro e não atira
    const locked = handsFull(pred), hand = handId(), gun = !!WD[hand]; if (S.wheel) firing = false; if (locked && gAim) grenadeCancel();
    if (hand !== S.handWas) { if (firing && !(gun && WD[S.handWas])) S.fireLock = true; S.handWas = hand; }   // a mão mudou com o botão apertado: só vale de novo depois de soltar
    if (!S.wheel) tossStep(firing && !S.fireLock && isToss(hand) && alive && !car && !(pred.busy > 0)); if (isToss(hand) && !pred.carry) { if (!firing) S.fireLock = false; firing = false; }   // granada, pedra...: segurar mira, soltar lança
    if (gAim || pred.busy > 0 || locked) firing = false;   // abatendo, pegando do chão, subindo, no cabo, na escada ou nadando: mãos presas
    const trigger = firing; if (pred.carry) S.fireLock = true; else if (!firing) S.fireLock = false; if (S.fireLock || pred.down && !can(pred, 'atirar_caido')) firing = false;   // mãos ocupadas: o clique arremessa (no servidor), e a arma espera soltar o botão
    if (sprint && S.crouch && Math.hypot(mv.x, mv.z) > .3) stance(false);
    if (S.prone && (!S.crouch || car || pred.carry || pred.down)) stance(S.crouch && !car);
    // padrão de twin-stick: o corpo olha para a mira; correndo (sem atirar), vira para onde está indo
    const runFace = sprint && Math.hypot(mv.x, mv.z) > .3 && !firing && !gAim && pred.sta > 0 && !pred.ex && !pred.carry || isPushing(pred) && !firing;   // empurrando, encara o objeto
    const lock = faceLock(pred, S.obsList), turn = (a, v) => S.faceAng + Math.max(-rdt * v, Math.min(rdt * v, angDiff(a, S.faceAng)));   // a parede, o cabo ou o nado mandam no corpo
    if (lock !== undefined) S.faceAng = lock === null ? S.faceAng : turn(lock, pred.swim || pred.sunk ? 7 : 18);
    else if (pred.busy > 0) S.faceAng = S.charMap.get(S.myChar)?.ang ?? S.faceAng; else if (!(pred.lift > 0)) S.faceAng = runFace ? turn(Math.atan2(mv.x, mv.z), 14) : S.aimAng;
    const inp = { s: ++S.seq, dt: rdt, ...aimInput(aimAt, S.aimDist), mx: mv.x, mz: mv.z, a: S.faceAng, f: trigger && alive, r: S.jumpReq && alive, c: S.crouch && alive, pr: S.prone && alive, sp: !!sprint && alive, sl: S.slideReq && alive, l: S.lamp && alive };
    if (car) Object.assign(inp, driveInput(mv), { mx: 0, mz: 0, r: false, sl: false, c: false, pr: false, sp: false });
    S.jumpReq = false; S.fireTap = false; S.slideReq = false;
    if (alive) { if (car) { predictCar(car, inp, rdt); pred.x = car.x; pred.z = car.z; pred.sprint = false; } else { stepPlayer(pred, inp, rdt, S.obsList, bodies()); pushedLocal(pred.pushed); if (pred.splash > 1) splashFx(pred.x, pred.z, pred.splash, true); else if (pred.fell > 1) landFx(pred.x, pred.y || 0, pred.z, pred.fell, true); } if (pred.sprint) S.stress += rdt * 5; S.pending.push(inp); if (S.pending.length > 120) S.pending.shift(); }
    sock.emit('in', inp);
    // tiro previsto localmente: efeito imediato, dano decidido pelo servidor
    S.localCd -= rdt;
    if (alive && S.me && gun) {
      const w = S.me[9][S.me[8]] || S.me[9][0], wd = WD[ORDER[w[0]]];
      if (firing && !S.wasFiring && w[1] === 0 && S.me[10] < 0) dryFire();
      if (!firing) S.semiLock = false;
      if (firing && w[1] > 0 && S.me[10] < 0 && !(wd.semi && S.semiLock)) {
        if (!S.wasFiring) S.localCd = Math.min(S.localCd, 0);
        while (S.localCd <= 0) {
          if (wd.semi) S.semiLock = true;
          S.localCd += wd.rate; S.lastShot = now; const s = Math.sin(S.aimAng), co = Math.cos(S.aimAng), [mx2, mz2] = muzzleAt(pred.x, pred.z, S.aimAng, wd), me = S.charMap.get(S.myChar);
          S.FY = (pred.y || 0) + (muzzleY(pred) - 1.2); const tip = fireChar(me, wd.kick), fx = tip ? tip.x : mx2, fz = tip ? tip.z : mz2; muzzleFx(fx, fz, S.aimAng, wd.fx || 1, tip && tip.y); if (!wd.rocket) casingFx(pred.x, pred.z, S.aimAng, wd.shell, tip && gunPoint(me, 'ejecao')); pf.position.set(fx, (tip ? tip.y : S.FY + 1.2) + .1, fz); S.FY = 0; pf.intensity = 30 * (wd.fx || 1);
          gunSfx(ORDER[w[0]], 0, 0); S.shake = Math.min(1, S.shake + wd.shake); camKick.x -= s * wd.kick * 3; camKick.z -= co * wd.kick * 3; S.stress += 2;
          if (noiseT <= 0) { noiseT = .45; ringFx(pred.x, pred.z, wd.noise || 16, .12, 0xffffff, .6); }
          if (wd.semi) break;
        }
      } else S.localCd = Math.max(S.localCd, 0);
      // cano fumegando depois de uma rajada
      const since = now - S.lastShot; if (since > 120 && since < 1600 && Math.random() < rdt * 14) { const p = gunPoint(S.charMap.get(S.myChar), 'cano'); if (p) SM.emit(p.x, p.y + .05, p.z, R(-.1, .1), R(.4, .9), R(-.1, .1), R(.9, 1.5), .06, R(.35, .6), C.gun0, C.gun1, .22 * (1 - since / 1600), 1.5, -.3); }
    }
    S.wasFiring = firing; noiseT -= rdt;
    vOff.x *= Math.exp(-rdt * 10); vOff.z *= Math.exp(-rdt * 10);
    interpChars(now / 1000 + timeOff - .1);
    updateCars(rdt, vOff, view);
    const mine = S.charMap.get(S.myChar);
    if (mine && alive) {
      mine.x = pred.x + vOff.x; mine.z = pred.z + vOff.z; mine.ang = S.faceAng; const peek = now - S.lastShot < 500, cov = S.crouch && !peek && S.obsList.some(o => isLow(o, pred.y || 0) && boxDist(o, pred.x, pred.z) < .9);
      mine.flags = (mine.srvFlags & (8 | 65536 | 512 | 1024 | 2048 | 4096)) | (car ? 16384 : 0) | (pred.jump > 0 ? 2 : 0) | ((S.crouch || pred.slide > 0) && !(pred.jump > 0) && !locked ? 32 : 0) | (cov ? 16 : 0) | (pred.slide > 0 ? 128 : 0) | (pred.sprint ? 256 : 0) | (pred.vault ? 64 : 0) | (isPushing(pred) ? 32768 : 0) | (pred.swim ? 1048576 : 0) | (pred.zip ? 2097152 : 0) | (pred.lad ? 8388608 : 0) | (pred.bal ? 4194304 : 0) | (pred.carry ? 131072 : 0) | (pred.prone ? 262144 : 0) | (pred.swim && inDeep(pred) === 'afoga' ? 16777216 : 0) | (pred.sunk ? 33554432 : 0);
      const v = pred.vault; mine.vt = v && { k: Math.min(1, v.t / v.T), ex: v.ex + vOff.x, ez: v.ez + vOff.z, y0: v.y0, y1: v.y1, kind: vaultKind(v), air: v.air };
      mine.y = pred.y || 0; mine.floorY = groundAt(mine.x, mine.z, mine.y, S.obsList); if (firing && gun && S.me[10] < 0) mine.shotT = .35; mine.wind = gAim ? 1 : 0; mine.healK = S.me[40];
    }
    if (mine) { view.x = mine.x; view.z = mine.z; }
    if (mine) mine.flags = mine.flags & ~LIT | (S.lamp && alive && !car ? LIT : 0); updateTorches(1 - skyLight(envState.hour, envState.weather)); updateGrass(rdt, view);
    updateVis(rdt, mine); updateMovables(rdt); updateKnocked(rdt);
    for (const c of S.charMap.values()) animChar(c, dt);
    applyVis(); updateFeet(rdt);
    updateFx(dt); updateWater(dt);
    const ZZ = S.ZONEZ || ZONES, zi = ZZ.findIndex(Z => view.z <= Z.z0 && view.z > Z.z1); if (zi >= 0 && zi !== S.sector) { S.sector = zi; if (zi > S.maxSector) { S.maxSector = zi; toast(`Setor ${zi + 1} · ${S.ZN[zi] || ZZ[zi].n}`); } }
    // luzes e câmera
    const s = Math.sin(S.aimAng), co = Math.cos(S.aimAng);
    const vy = mine ? mine.y || 0 : 0; if (car) {   // no carro a lanterna apaga; à noite ela e o head2 viram os dois faróis (o que quebrou não acende)
      const B = isDark() ? beams(car) : []; lamp.own = lamp.head2 = 0; spot.distance = 34; spot.angle = .42;
      for (const b of B) { const L = b.left ? spot : head2; lamp[b.left ? 'own' : 'head2'] = B.length > 1 ? .75 : 1; L.position.set(b.x, .8, b.z); L.target.position.set(b.x + s * 14, 0, b.z + co * 14); }
    } else { lamp.own = S.lamp ? 1 : 0; lamp.head2 = 0; spot.distance = 22; spot.angle = .6; spot.position.set(view.x + s * .6, vy + 2.3, view.z + co * .6); spot.target.position.set(view.x + s * 12, 0, view.z + co * 12); }
    aura.position.set(view.x, vy + 2.2, view.z);
    sun.position.set(view.x + SUN_DIR.x * 40, SUN_DIR.y * 40, view.z + SUN_DIR.z * 40); sun.target.position.set(view.x, 0, view.z);
    let mi = 0; for (const el of nameEls.values()) { const c = S.charMap.get(el.cid); if (!c || c.dead || mi >= 3) continue; const ride = c.flags & 16384 ? S.obsList.find(o => o.drv === c.id) : null, B = ride && isDark() ? beams(ride) : []; if (ride ? !B.length : !(c.flags & LIT)) continue; const L = mates[mi++], a = ride ? ride.yaw : c.ang; if (ride) { L.intensity = 1.6; const n = B.length, x = B.reduce((t, b) => t + b.x, 0) / n, z = B.reduce((t, b) => t + b.z, 0) / n; L.position.set(x, .8, z); L.target.position.set(x + Math.sin(a) * 14, 0, z + Math.cos(a) * 14); continue; } L.intensity = 1.6; L.position.set(c.x + Math.sin(a) * .6, 2.3, c.z + Math.cos(a) * .6); L.target.position.set(c.x + Math.sin(a) * 10, 0, c.z + Math.cos(a) * 10); }
    for (; mi < 3; mi++) mates[mi].intensity = 0;
    const sp = car ? Math.hypot(car.vx, car.vz) : 0; camUp += (sp / DRIVE.max - camUp) * Math.min(1, rdt * 1.5);   // correndo, a câmera sobe e mostra mais à frente
    const port = camera.aspect < 1, H = (port ? 21 : 15) * (1 + camUp * .4) * (window.__dbgZoom || 1), look = window.__dbgZoom ? 0 : port ? 2 : 3;
    // câmera adianta na direção do cursor (quanto mais longe o cursor, mais ela mostra à frente), como nos shooters de mira livre
    let lx = s * look, lz = co * look; if (mode === 'mouse' && aimPt.ok && !window.__dbgZoom) { lx = Math.max(-5, Math.min(5, (aimPt.x - view.x) * .28)); lz = Math.max(-4, Math.min(4.5, (aimPt.z - view.z) * .28)); }
    if (car) { lx = car.vx * .5; lz = car.vz * .4; }
    if (S.ui) { lx = 0; lz = 2.6; }   // conversando: sobe a cena para o painel não tapar quem fala
    camLook.lerp(v3.set(view.x + lx, vy * .6, view.z + lz), Math.min(1, rdt * 4)); camKick.multiplyScalar(Math.exp(-rdt * 12));
    S.shake = Math.max(0, S.shake - rdt * 2.2); const sh = S.shake * S.shake * .9;
    camera.position.set(camLook.x + camKick.x + R(-1, 1) * sh, camLook.y + H, camLook.z + H * .82 + camKick.z + R(-1, 1) * sh); camera.lookAt(camLook.x + camKick.x * .5, camLook.y, camLook.z + camKick.z * .5);
    worldAnim(rdt, mine); updateEnv(rdt, view.x, view.z);
    pf.intensity = Math.max(0, pf.intensity - rdt * 600); ef.intensity = Math.max(0, ef.intensity - rdt * 400); xf.intensity = Math.max(0, xf.intensity * Math.exp(-rdt * 7) - rdt * 20);
    S.hurtV = Math.max(0, S.hurtV - rdt * 1.5); S.flashV = Math.max(0, S.flashV - rdt * 2.5); S.hitmark -= rdt; S.killmark -= rdt; S.stress = Math.max(0, S.stress - rdt * 4);
    const alerted = S.snaps.length && [...S.snaps[S.snaps.length - 1].cm.values()].some(a => a[6] === 1 && !(a[5] & 5));
    const target = 72 + Math.min(70, S.stress) + (100 - (S.me ? S.me[7] / val(pred, 'corpo', 'vida', 100) * 100 : 100)) * .4 + (alerted ? 12 : 0); S.bpm += (target - S.bpm) * Math.min(1, rdt * .8); S.bpm = Math.max(55, Math.min(190, S.bpm));
    const xh = $('xh'); xh.style.display = car ? 'none' : 'block'; const p = mode === 'mouse' ? [mouse.x, mouse.y] : toScreen(view.x + s * 6, 1.2, view.z + co * 6); xh.style.left = p[0] + 'px'; xh.style.top = p[1] + 'px';
    const xz = $('xz'), zt = car ? null : aimLabel(); xz.style.display = zt ? 'block' : 'none'; if (zt) { xz.textContent = zt[0]; xz.className = zt[1]; xz.style.left = p[0] + 'px'; xz.style.top = p[1] + 'px'; }
    const n = alive ? nearInteract() : null, tip = $('tip');
    if (n) { const q = toScreen(n.x, (n.y ?? 2), n.z); tip.style.display = 'block'; tip.style.left = q[0] + 'px'; tip.style.top = q[1] + 'px'; tip.textContent = isTouch ? (n.touch ? n.touch + ' · ' : '') + n.t : (mode === 'pad' ? (n.pad || 'A') + ' · ' : (n.key || 'E') + ' · ') + n.t; } else tip.style.display = 'none';
    $('bRec').style.display = n && !n.key ? 'block' : 'none'; if (n) $('bRec').textContent = n.t;
    exitMat.opacity = .25 + .15 * Math.sin(now / 250); const ee = $('ext'); if (S.EXIT.z > -1e5 && S.maxSector >= (S.ZONEZ || []).length - 2) { const q = toScreen(S.EXIT.x, 2.5, S.EXIT.z); ee.style.display = 'block'; ee.style.left = q[0] + 'px'; ee.style.top = q[1] + 'px'; } else ee.style.display = 'none';
    drawArc(gTarget());
    const stn = $('stn');
    if (mine && alive) {
      const sta = pred.sta ?? 1, spot = S.me[31] || 0, low = S.crouch || S.prone, hid = S.me[32] || [1, 1, 0], where = S.lamp && hid[1] < .6 ? 'Lanterna acesa' : hid[2] ? 'No mato' : hid[1] < .35 ? 'No escuro' : '', stxt = !low && !where ? '' : (where || (S.prone ? 'Deitado' : mine.flags & 16 ? 'Coberto' : 'Agachado')) + (spot >= .99 ? ' · visto' : spot > .05 ? ' · notado ' + Math.round(spot * 100) + '%' : low && !S.lamp ? ' · oculto' : '');
      // se afogando: o aviso e a barra mostram o ar que resta
      const air = S.me[42] ?? 1, gasp = drowning(pred, S.obsList);
      if (gasp || air < .99) { const q = toScreen(mine.x, 0, mine.z); stn.style.display = 'block'; stn.style.transform = `translate(${q[0] - 35}px,${q[1] + 14}px)`; stn.firstChild.textContent = !gasp ? 'Recuperando o ar' : air > 0 ? pred.sunk ? 'Afundando' : 'Vá para a borda' : 'Sem ar'; stn.lastChild.style.visibility = 'visible'; stn.lastChild.firstChild.style.width = Math.round(air * 100) + '%'; stn.className = gasp && air < .35 ? 'ex' : ''; stn.style.color = gasp && air < .35 ? '#ff6a4a' : '#7fd4ff'; }
      else if (sta < .99 || stxt) { const q = toScreen(mine.x, 0, mine.z); stn.style.display = 'block'; stn.style.transform = `translate(${q[0] - 35}px,${q[1] + 14}px)`; stn.firstChild.textContent = stxt; stn.lastChild.style.visibility = sta < .99 ? 'visible' : 'hidden'; stn.lastChild.firstChild.style.width = Math.round(sta * 100) + '%'; stn.className = pred.ex ? 'ex' : ''; stn.style.color = spot >= .99 ? '#ff6a4a' : spot > .05 ? '#ffd36b' : mine.flags & 16 ? '#7fd4ff' : '#e8e2d8'; }
      else stn.style.display = 'none';
    } else stn.style.display = 'none';
    hud(rdt); updateStory();
  }
  renderer.render(scene, camera);
}
let noiseT = 0, camUp = 0;
requestAnimationFrame(frame);

/* ---------- entrar ---------- */
try { $('name').value = localStorage.getItem('gtd-name') || ''; } catch (e) { }
const editorPreview = new URLSearchParams(location.search).has('editorPreview');
const LAST = 'gtd-level:' + PROJECT, HERO = 'gtd-hero:' + PROJECT;
async function loadLevels() {
  const response = await fetch(projectApi()), data = await response.json().catch(() => ({})); if (!response.ok) throw new Error(data.error || 'projeto não carregou');
  document.title = document.querySelector('#start h1').textContent = data.project.name;
  const select = $('level-choice'); if (editorPreview) { select.replaceChildren(new Option('Teste do editor', 'editor_preview')); select.disabled = true; return; }
  const heroes = data.playables || [], hero = $('hero-choice'); hero.replaceChildren(new Option('Automático: um para cada jogador', ''), ...heroes.map(h => new Option(h.name, h.id))); $('hero-box').hidden = heroes.length < 2;
  let last; try { last = localStorage.getItem(HERO); } catch (e) { }
  hero.value = [new URLSearchParams(location.search).get('hero'), last].find(id => heroes.some(h => h.id === id)) || '';
  select.replaceChildren(...data.play.map(l => new Option(l.name, l.id))); if (!data.play.length) throw new Error('este projeto ainda não tem levels');
  let saved; try { saved = localStorage.getItem(LAST); } catch (e) { }
  select.value = [new URLSearchParams(location.search).get('level'), saved, data.project.start].find(id => data.play.some(l => l.id === id)) || data.play[0].id;
}
const noteTxt = isTouch ? 'Dica: no celular, segure o celular deitado ou em pé, os dois funcionam.' : 'Abra o mesmo link em outra aba ou aparelho para jogar junto.';
$('go').disabled = true; document.querySelector('.note').textContent = 'Carregando modelos…';
if (editorPreview) { $('start').style.display = 'none'; $('net').textContent = 'Carregando mapa...'; $('net').style.display = 'block'; }
Promise.all([loadAssets(), loadStoryModels(), loadLevels()]).then(() => { $('go').disabled = false; document.querySelector('.note').textContent = noteTxt; if (editorPreview) $('go').click(); }).catch(e => { console.error(e); const message = 'Falha ao carregar: ' + e.message; document.querySelector('.note').textContent = message; if (editorPreview) $('net').textContent = message; });
$('go').onclick = () => {
  S.myName = ($('name').value || '').trim() || 'Jogador ' + (Math.random() * 90 + 10 | 0);
  try { localStorage.setItem('gtd-name', S.myName); } catch (e) { }
  if (editorPreview) { try { S.editorPreview = JSON.parse(sessionStorage.getItem('level-editor-preview')); if (!S.editorPreview) throw Error('Mapa de teste não encontrado.'); } catch (e) { const message='Não foi possível carregar o teste: '+e.message; document.querySelector('.note').textContent=message; $('net').textContent=message; $('net').style.display='block'; return; } }
  S.wantLevel = $('level-choice').value; S.wantHero = editorPreview ? null : $('hero-choice').value || null; if (!editorPreview) try { localStorage.setItem(LAST, S.wantLevel); localStorage.setItem(HERO, S.wantHero || ''); } catch (e) { }
  initAudio(); $('start').style.display = 'none'; $('net').textContent = 'Conectando…'; $('net').style.display = 'block';
  if (sock.connected) sock.emit('join', S.myName, S.wantLevel, S.editorPreview, PROJECT, S.wantHero); else sock.connect();
};
window.__game = { get me() { return S.me; }, get pred() { return pred; }, get charMap() { return S.charMap; }, get snaps() { return S.snaps.length; }, get rested() { return S.rested.length; }, S, sock, renderer, toScreen };

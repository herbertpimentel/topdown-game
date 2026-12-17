// Rede: conexão Socket.IO, snapshots, predição do jogador local e eventos do servidor.
import { S } from '../core/state.js';
import { PROJECT } from '../core/project.js';
import { gunSfx, fleshSfx, whizSfx, reloadSfx, equipSfx, gearSfx, meleeSfx, hurtSfx, vestSfx, crashSfx, runOverSfx, throwSfx } from '../audio/sfx.js';
import { io } from '/socket.io/socket.io.esm.min.js';
import { Vector3 } from 'three';
import { WD, WIDS, ORDER, HANDS, handSlow, stepPlayer, applyMe, groundAt } from '/shared/core.js';
import { $, R, PCOLS } from '../core/util.js';
import { scorchMats } from '../render/textures.js';
import { pf, ef } from '../render/lights.js';
import { SM, C } from '../render/particles.js';
import { WEATHER, setEnv } from '../render/environment.js';
import { nameEls } from '../world/worldState.js';
import { buildObs } from '../world/propViews.js';
import { initWorld, addChunk } from '../world/worldView.js';
import { severLimb, setGone } from '../characters/gore.js';
import { smashNear, crashGlass } from '../world/vehicles.js';
import { syncProps, pushedLocal, bodies, bumpFx } from '../world/movables.js';
import { syncDrive } from '../world/driving.js';
import { openPart } from '../world/openables.js';
import { gunPoint, makeChar, setKind, setGun, fireChar, playOnce, killChar, downChar, hitChar, dropHelmet } from '../characters/characterView.js';
import { overWater } from '../fx/waterBlood.js';
import { bulletHole, bloodSpray, clearMarks } from '../fx/marks.js';
import { BODY_ZONES, muzzleY, propType, FALL } from '/shared/core.js';
import { addOccluder } from '../world/occlusion.js';
import { camKick } from '../world/worldAnim.js';
import { boltFx } from '../fx/gunFx.js';
import { bandaged } from '../characters/handheld.js';
import { strike, takedown, pickUp, dropItem, useHand, strikeTime } from '../characters/action.js';
import { sparks, bloodFx, tracer, particle, decal, puff, muzzleFx, casingFx, label, impactFx, explodeFx, destroyFx, addPickup, rockFx, splashFx, plopFx, landFx } from '../fx/effects.js';
import { dv, pv } from '../audio/audio.js';
import { toast } from '../ui/hud.js';
import { kitButtons } from '../ui/kit.js';
import { speak, hush } from '../fx/comms.js';
import { gesture } from '../characters/gestures.js';
import { initStory, bindStory } from '../story/story.js';
import { unlocked, powerFx } from '../story/gadgets.js';

/* ---------- rede ---------- */
const sock = io({ autoConnect: false, transports: ['websocket', 'polling'] });
let joined = false; S.myName = ''; S.snaps = []; let timeOff = null; S.me = null; S.pending = []; S.seq = 0; let rtt = 0;
const pred = { x: 0, z: 76, jump: 0, r: .42 }, vOff = { x: 0, z: 0 }, view = { x: 0, z: 76 };
sock.on('connect', () => { $('net').style.display = 'none'; if (S.myName) sock.emit('join', S.myName, S.wantLevel, S.editorPreview, PROJECT, S.wantHero); });
sock.on('disconnect', () => { $('net').textContent = 'Reconectando…'; $('net').style.display = 'block'; });
bindStory(sock);
sock.on('joinError', message => { $('net').textContent = 'Não foi possível entrar: ' + message; $('net').style.display = 'block'; });
sock.on('full', () => { $('net').textContent = 'Partida cheia (8 jogadores)'; $('net').style.display = 'block'; });
sock.on('chunk', d => { if (joined) addChunk(d); });
sock.on('init', d => {
  // servidor foi atualizado enquanto a página estava aberta: o código do cliente ficou velho, recarrega
  if (S.serverVer && d.ver && d.ver !== S.serverVer) { location.reload(); return; } S.serverVer = d.ver;
  S.heroes = d.heroes || []; pred.kit = d.kit || undefined; kitButtons(pred); initStory(d.story); for (const [id, look] of d.looks || []) S.looks.set(id, look); initWorld(d); joined = true; if (d.env) setEnv(d.env[0], d.env[1], true, d.atmosphere || null); });
sock.on('env', ([h, w]) => { setEnv(h, w); toast(`${String(Math.floor(h)).padStart(2, '0')}:${String(Math.round(h % 1 * 60)).padStart(2, '0')} · ${(WEATHER[w] || WEATHER.clear).n}`); });
sock.on('you', id => { S.myChar = id; S.me = null; S.pending = []; });
sock.on('roster', setRoster);
sock.on('toast', t => toast(t));
setInterval(() => { if (sock.connected) { const t0 = performance.now(); sock.emit('ping2', t0, () => { rtt = performance.now() - t0; $('ping').textContent = Math.round(rtt) + ' ms'; }); } }, 2000);
function setRoster(r) {
  S.roster = r; const keep = new Set();
  for (const [pid, name, col, cid] of r) { if (pid === S.myId) continue; keep.add(pid); let el = nameEls.get(pid); if (!el) { el = document.createElement('div'); el.className = 'lbl nm'; document.body.appendChild(el); nameEls.set(pid, el); } el.textContent = name; el.style.color = PCOLS[col % 8]; el.cid = cid; }
  for (const [pid, el] of nameEls) if (!keep.has(pid)) { el.remove(); nameEls.delete(pid); }
}
sock.on('s', s => {
  if (!joined) return;
  const now = performance.now() / 1000, est = s.t - now; timeOff = timeOff === null ? est : Math.abs(est - timeOff) > 1 ? est : timeOff + (est - timeOff) * .05;
  const cm = new Map(); for (const a of s.c) cm.set(a[0], a);
  S.snaps.push({ t: s.t, cm, gm: new Map(s.g.map(a => [a[0], a])), rm: new Map(s.r.map(a => [a[0], a])), vm: new Map(s.v.map(a => [a[0], a])) }); if (S.snaps.length > 40) S.snaps.shift(); if (!s.me || s.me[13] || !s.me[27]) S.drive = null;
  for (const e of s.e) if (e[0] === 'ap') S.looks.set(e[1], e[2]);   // aparência própria: antes de montar o boneco
  for (const a of s.c) {
    let c = S.charMap.get(a[0]); if (!c) { c = makeChar(a[0], a[6], a[7]); c.x = c.px = a[1]; c.z = c.pz = a[2]; c.y = a[9] || 0; }
    setKind(c, a[6]); c.hp = a[4]; c.flags = c.srvFlags = a[5]; c.mel = a[12]; if (!c.dead) setGun(c, a[8]); if (a[5] & 1 && !c.dead && !s.e.some(e => e[0] === 'k' && e[1] === a[0])) killChar(c, 1); if (a[11] && a[11] !== c.gone && !s.e.some(e => e[0] === 'gb' && e[1] === a[0])) setGone(c, a[11]);   // o evento de morte (com a direção do tiro) vem logo abaixo
  }
  syncProps(s.mv); teamKills = s.k;
  for (const e of s.e) handleEvent(e);
  const m = s.me; const prevMe = S.me; S.me = m;
  if (m && prevMe && m[10] >= 0 && prevMe[10] < 0) { const w = m[9][m[8]] || m[9][0]; reloadSfx(ORDER[w[0]], WD[ORDER[w[0]]].rl); }
  if (m && prevMe && m[39] !== prevMe[39] && !m[13] && !prevMe[13]) { const id = HANDS[m[39]]; if (WD[id]) equipSfx(id); else if (id !== 'fist') gearSfx(); }
  // reconciliação do próprio movimento
  if (m && !m[13]) {
    const ox = pred.x + vOff.x, oz = pred.z + vOff.z;
    applyMe(pred, m, m[28] && S.obsMap.get(m[28]) || null);
    S.pending = S.pending.filter(p => p.s > m[0]);
    pred.slow = handSlow(HANDS[m[39]], m[40] >= 0);
    if (!syncDrive(m[27], pred)) { const B = bodies(); for (const p of S.pending) { stepPlayer(pred, p, p.dt, S.obsList, B); pushedLocal(pred.pushed); } }
    vOff.x = ox - pred.x; vOff.z = oz - pred.z; if (Math.hypot(vOff.x, vOff.z) > 3) vOff.x = vOff.z = 0;
    if (prevMe && (prevMe[13] || !prevMe[27] !== !m[27])) { vOff.x = vOff.z = 0; }
  }
});
// força da batida em e[3]; na do meu carro a câmera treme
function crashFx(x, z, v, id) {
  if (v) crashGlass(S.obsMap.get(id), x, z, v);
  const d = dv(x, z), mine = S.drive && S.drive.id === id; if (mine) S.shake = Math.min(1, S.shake + (v ? Math.min(.7, v * .06) : .2));
  if (!v) { fleshSfx(d, pv(x)); runOverSfx(d, pv(x)); return; }
  crashSfx(v, d, pv(x));
  sparks(x, .6, z, R(-1, 1), R(-1, 1), Math.round(6 + v)); puff(x, .5, z, 6, C.dust0, C.dust1, .3, 1.4, .7, .4, 1.6);
}
let teamKills = 0;
let shotTip = null;   // ponta do cano do último tiro recebido
function handleEvent(e) {
  const k = e[0]; S.FY = 0;
  if (k === 'f') {
    const [, cid, wi, mx, mz, a, y = 0] = e, w = WIDS[wi], wd = WD[w] || WD.enemy, c = S.charMap.get(cid);
    if (cid === S.myChar) { shotTip = gunPoint(c, 'cano'); if (c) c.shotT = .35; return; } // o próprio tiro já foi tocado localmente
    const tip = shotTip = fireChar(c, wd.kick); if (c) c.shotT = .35;
    S.FY = y + (c && c.flags & (512 | 262144) ? muzzleY({ down: 1 }) - 1.2 : 0); muzzleFx(tip ? tip.x : mx, tip ? tip.z : mz, a, wd.fx || 1, tip && tip.y); if (!wd.rocket) casingFx(mx - Math.sin(a) * .9, mz - Math.cos(a) * .9, a, wd.shell, tip && gunPoint(c, 'ejecao'));
    const L = c && c.kind === 1 ? ef : pf; L.position.set(tip ? tip.x : mx, (tip ? tip.y : y + 1.2) + .1, tip ? tip.z : mz); L.intensity = 18 * (wd.fx || 1);
    gunSfx(w || 'enemy', dv(mx, mz), pv(mx), cid);
  } else if (k === 's') {
    const [, sx, sz, ex, ez, tw, hit, dx, dz, y = 0, ey = y + 1.2, my = y + 1.2] = e;
    // sai da ponta do cano que está na tela (a mesma do clarão, do 'f' logo antes); alvo colado no cano: só o impacto
    const tip = shotTip && Math.hypot(shotTip.x - sx, shotTip.z - sz) < 1.2 ? shotTip : null, mx = tip ? tip.x : sx, mz = tip ? tip.z : sz, sy = tip ? tip.y : my, len = Math.hypot(ex - mx, ez - mz) || 1, far = (ex - mx) * dx + (ez - mz) * dz > 0; S.FY = y; if (far) boltFx(mx, mz, ex, ez, sy, tw, ey);
    // marca e estilhaços no ponto exato do modelo, conforme o material (o chão depende da fase)
    if (hit === 'floor' && overWater(ex, ez, 0)) plopFx(ex, ez, .1, 9);   // bala na água
    else if (hit && hit !== 1) { const m = hit === 'floor' ? S.FLOOR : hit, dir = new Vector3(dx, (ey - sy) / len, dz).normalize(), h = bulletHole(ex, ey, ez, dir, m, hit === 'floor'), p = h && h.p; S.FY = groundAt(ex, ez, ey, S.obsList); impactFx(h ? h.m : m, p ? p.x : ex, p ? p.z : ez, dx, dz, p ? p.y : ey); S.FY = y; }
    // bala de outro passando perto de você: zunido
    if (dv(mx, mz) > 3 && S.me && !S.me[13]) { const lx = ex - mx, lz = ez - mz, L2 = lx * lx + lz * lz || 1, k = Math.max(0, Math.min(1, ((view.x - mx) * lx + (view.z - mz) * lz) / L2)), d = Math.hypot(mx + lx * k - view.x, mz + lz * k - view.z); if (d < 1.8 && k > .05 && k < .98) whizSfx(pv(mx + lx * k)); }
    // rastro de fumaça fino que fica pairando um instante no caminho da bala
    const L = Math.hypot(ex - mx, ez - mz), n = far ? Math.min(5, Math.ceil(L / 4)) : 0;
    for (let i = 0; i < n; i++) { const t = (i + Math.random()) / n, x = mx + (ex - mx) * t, z = mz + (ez - mz) * t; SM.emit(x, sy + (ey - sy) * t + R(-.05, .05), z, R(-.15, .15), R(.05, .3), R(-.15, .15), R(.5, 1.1) * (1 - t * .4), .1 * tw, R(.35, .6) * tw, C.gun0, C.gun1, .16 * (1 - t * .5), 2, -.1); }
  }
  else if (k === 'h') {
    const [, id, hx, hz, dx, dz, src, dmg, zi = -1, hy = 1.1, armor = 0, force = 2] = e, c = S.charMap.get(id), y = c ? c.y || 0 : 0, zone = BODY_ZONES[zi] || null; S.FY = y;
    if (armor) {
      // colete ou capacete segurou: faísca e estalo metálico, sem sangue
      sparks(hx - dx * .3, y + hy, hz - dz * .3, dx, dz, 12); vestSfx(dv(hx, hz), pv(hx));
      if (armor === 2 && c) label('colete rompido', c, 0, 0, .9, 'q');
    } else {
      const dark = c && c.kind === 1 && c.col === 2, power = Math.min(3, .7 + dmg / 40 + (force > 6 ? .6 : 0)); bloodFx(hx, y, hz, dx, dz, dark, hy, power);
      bloodSpray(hx + dx * .3, y + hy, hz + dz * .3, dx, dz, power, dark, c ? c.floorY ?? y : 0); if (c && performance.now() - (c.fleshAt || 0) > 70) { c.fleshAt = performance.now(); fleshSfx(dv(hx, hz), pv(hx)); }
    }
    if (c) { c.pop = armor ? .06 : .14; c.hitT = armor ? .08 : .2; hitChar(c, zone, dx, dz, dmg, armor); }
    if (src === S.myChar && id !== S.myChar) { S.hitmark = .1; if (dmg) label(String(dmg), null, hx + R(-.35, .35), hz + R(-.2, .2), .75, dmg >= 60 ? 'dmg big' : dmg < 14 ? 'dmg low' : 'dmg'); }
    if (id === S.myChar) { S.hurtV = Math.min(1, S.hurtV + .35); S.stress += 8; S.shake = Math.min(1, S.shake + .3); camKick.x += dx * .5; camKick.z += dz * .5; }   // a câmera leva o tranco na direção da bala
  } else if (k === 'u') { const c = S.charMap.get(e[1]); if (c) c.pop = .08; if (e[1] === S.myChar) { S.hurtV = Math.min(1, S.hurtV + .15); S.stress += 3; } }
  else if (k === 'k') {
    const [, id, dx, dz, force, src, zi = -1] = e, c = S.charMap.get(id); if (!c) return;
    killChar(c, force, { dx, dz, force, zone: BODY_ZONES[zi] || null });
    if (c.kind === 1) { label('', null, c.x, c.z, 1.4, 'sk'); if (src === S.myChar) { S.killmark = .22; S.hitstop = Math.max(S.hitstop, .05); } }
    if (id === S.myChar) toast('Você caiu');
  } else if (k === 'dn') { const c = S.charMap.get(e[1]); if (c) { downChar(c, e[2], e[3], e[5]); hurtSfx(dv(c.x, c.z), pv(c.x)); } if (e[1] === S.myChar) toast('Você está caído: continue atirando e espere ajuda (E levanta)'); }
  else if (k === 'gb') { const c = S.charMap.get(e[1]); if (c) severLimb(c, e[2], e[3], e[4], e[5], e[6]); }
  else if (k === 'hm') { const c = S.charMap.get(e[1]); if (c) dropHelmet(c, e[2], e[3]); }
  else if (k === 'up') { const c = S.charMap.get(e[1]); if (c) c.pop = .1; if (e[1] === S.myChar) toast('De pé de novo'); }
  else if (k === 'wl') { const c = S.charMap.get(e[1]); if (c) { c.wallT = .9; const s = Math.sin(c.ang), co = Math.cos(c.ang); c.wallSide = (e[2] - c.x) * co - (e[3] - c.z) * s > 0 ? 1 : 0; } }
  else if (k === 'a') { const c = S.charMap.get(e[1]); if (c) label('!', c, 0, 0, .9, 'al'); }
  else if (k === 'q') { const c = S.charMap.get(e[1]); if (c) label('?', c, 0, 0, 1.1, 'q'); }
  else if (k === 'tk') {
    const a = S.charMap.get(e[1]), v = S.charMap.get(e[2]);
    if (!a) return; const mine = e[1] === S.myChar;
    takedown(a, v, e[3], e[4], () => {   // no momento do golpe: com as mãos, só o estalo; com arma, sangue
      if (a.dead || a.downMode || !v || S.charMap.get(v.id) !== v) return;
      fleshSfx(dv(v.x, v.z), pv(v.x)); if (e[3] > 0) { S.FY = v.y || 0; for (let i = 0; i < 8; i++) particle('blood', v.x, S.FY + 1.2, v.z, R(-1.5, 1.5), R(.5, 2), R(-1.5, 1.5)); decal(v.x, v.z, R(.6, 1)); S.FY = 0; }
      if (mine) { S.killmark = .3; S.hitstop = Math.max(S.hitstop, .09); toast('Abate silencioso'); }
    });
  }
  else if (k === 'ml') {
    const c = S.charMap.get(e[1]); if (!c) return; if (e.length > 4) strike(c, e[2], e[4], e[5]); else playOnce(c, e[2] ? 'attack-kick-right' : 'attack-melee-right');   // inimigos mandam só o acerto
    if (e[1] === S.myChar) S.localCd = Math.max(S.localCd, strikeTime(e[2], e[4], e[5]));   // golpe e tiro não saem juntos
    const d = Math.hypot(c.x - view.x, c.z - view.z); meleeSfx(!!e[3], d, pv(c.x));
    if (e[3] && e[1] === S.myChar) { S.shake = Math.min(1, S.shake + .2); S.hitstop = Math.max(S.hitstop, .05); }
    if (e[3] === 2) { smashNear(c.x + Math.sin(c.ang), c.z + Math.cos(c.ang), Math.sin(c.ang), Math.cos(c.ang)); S.FY = c.y || 0; puff(c.x + Math.sin(c.ang) * .9, S.FY + 1, c.z + Math.cos(c.ang) * .9, 4, C.dust0, C.dust1, .3, 1, .6, .45, 1); }
  }
  else if (k === 'pu') { const c = S.charMap.get(e[1]); if (c) pickUp(c, e[2], e[3]); }
  else if (k === 'drop') { const c = S.charMap.get(e[1]); if (c) dropItem(c); }
  else if (k === 'hl') { const c = S.charMap.get(e[1]); if (c) { bandaged(c); c.pop = .06; label(e[2] > 0 ? '+' + e[2] : 'Curado', c, 0, 0, 1.2, 'heal'); } }   // curativo terminado
  else if (k === 'hd') { const c = S.charMap.get(e[1]); if (c) useHand(c, e[2], e[3], e[4]); }   // mão na porta, gaveta ou tampa
  else if (k === 'dr') openPart(e[1], e[2], !!e[3], !!e[4], e[5]);   // porta, gaveta, tampa: prop, parte, aberta, arrombada
  else if (k === 'cr') crashFx(e[1], e[2], e[3], e[4]);   // carro bateu (velocidade) ou atropelou alguém (0)
  else if (k === 'rk') rockFx(e[1], e[2], e[3], e[4], e[5], e[6]);
  else if (k === 'sp') splashFx(e[1], e[2], e[3]);   // alguém caiu na água
  else if (k === 'fl') { const c = S.charMap.get(e[1]); if (c && e[1] !== S.myChar) landFx(c.x, c.y || 0, c.z, e[2]); if (e[1] === S.myChar && e[2] >= FALL.hurt) toast('Queda feia: perna machucada'); }
  else if (k === 'bp') bumpFx(e[1], e[2], e[3], e[4], e[5]);   // objeto solto bateu
  else if (k === 'lk') unlocked(e[1]);
  else if (k === 'sx') powerFx(e[1], e[2]);
  else if (k === 'b') speak(e[1], e[2], e[3], e[4], e[5]);   // fala: balão, rádio e voz
  else if (k === 'bx') hush(e[1]);
  else if (k === 'an') { const c = S.charMap.get(e[1]); if (c) gesture(c, e[2]); }
  else if (k === 'x') { S.FY = e[5] || 0; explodeFx(e[1], e[2], e[3], e[4]); }
  else if (k === 'd') { const o = S.obsMap.get(e[1]); if (!o || !propType(o).falls) clearMarks(e[1]); S.FY = o ? o.y0 || 0 : 0; destroyFx(e[1], e[2], e[3], e[4]); }
  else if (k === 'o+') { const o = buildObs(e[1]); if (o.h > 1.7) addOccluder(o, o.meshes); decal(e[1][1], e[1][2], 4.5, false, scorchMats); }
  else if (k === 'f+') S.fireMap.set(e[1], { x: e[2], z: e[3], s: e[4], o: e[5] });
  else if (k === 'f-') S.fireMap.delete(e[1]);
  else if (k === 'p+') addPickup(e[1], e[2], e[3], e[4], e[5] || 0, e[6] === undefined ? null : { x: e[6], z: e[7] });
  else if (k === 'p-') { const p = S.pickMap.get(e[1]); if (p) { puff(p.x, p.y + .3, p.z, 3, C.dust0, C.dust1, .2, .8, .5, .35, .6); S.world.remove(p.g); S.pickMap.delete(e[1]); } }
  else if (k === 'g') { const c = S.charMap.get(e[1]); if (c) { throwSfx(dv(c.x, c.z), pv(c.x)); if (c.actN !== 'heave') playOnce(c, 'interact-right'); } }
  else if (k === 'rm') { const c = S.charMap.get(e[1]); if (c) { S.world.remove(c.g); S.world.remove(c.blob); S.charMap.delete(e[1]); } }
  else if (k === 'end') { $('ovt').textContent = e[3]; $('ovs').textContent = e[2]; $('over').style.display = 'flex'; }
  S.FY = 0;
}

export { sock, joined, timeOff, pred, vOff, view, setRoster, teamKills };

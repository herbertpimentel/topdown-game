// Som procedural (sem arquivos): cada arma tem estalo, corpo, grave, mecânica e cauda próprios;
// cápsulas tilintam no chão; cada material tem seu som de impacto. Toda execução varia um pouco para não ficar repetitivo.
let A = null, out = null, verb = null, verbIn = null, nz = null, pink = null;
const R = (a, b) => a + Math.random() * (b - a);

export function initSfx(ctx) {
  A = ctx; loadSamples();
  const comp = A.createDynamicsCompressor(); comp.threshold.value = -4; comp.knee.value = 2; comp.ratio.value = 12; comp.attack.value = .001; comp.release.value = .12; comp.connect(A.destination);
  out = A.createGain(); out.gain.value = .75; out.connect(comp);
  // cauda/eco gerado: ruído com decaimento exponencial (soa como rua entre prédios)
  const len = A.sampleRate * 1.6 | 0, ir = A.createBuffer(2, len, A.sampleRate);
  for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2) * (i < 900 ? i / 900 : 1); }
  verb = A.createConvolver(); verb.buffer = ir; verbIn = A.createGain(); verbIn.gain.value = .32; verbIn.connect(verb).connect(out);
  const n = A.sampleRate * 1.2 | 0; nz = A.createBuffer(1, n, A.sampleRate); const d = nz.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
  pink = A.createBuffer(1, n, A.sampleRate); const p = pink.getChannelData(0); let b0 = 0, b1 = 0, b2 = 0; for (let i = 0; i < n; i++) { const w = Math.random() * 2 - 1; b0 = .997 * b0 + w * .029; b1 = .985 * b1 + w * .032; b2 = .95 * b2 + w * .048; p[i] = (b0 + b1 + b2 + w * .02) * 2.2; }
}
// cadeia de saída de um som: volume pela distância, abafado de longe, posição estéreo e um pouco de eco
function bus(vol, dist, pan, wet = 1) {
  const g = A.createGain(); g.gain.value = vol;
  const lp = A.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = Math.max(700, 18000 / (1 + dist * .22)); lp.Q.value = .3;
  const p = A.createStereoPanner ? A.createStereoPanner() : null; if (p) p.pan.value = Math.max(-.85, Math.min(.85, pan));
  g.connect(lp); (p ? lp.connect(p) : lp).connect(out);
  const s = A.createGain(); s.gain.value = wet * Math.min(1.6, .5 + dist / 25); lp.connect(s).connect(verbIn);
  return g;
}
function noiseHit(to, t, { dur = .1, f = 2000, type = 'bandpass', q = .8, gain = 1, rate = 1, buf = nz, att = .001, fEnd }) {
  const s = A.createBufferSource(); s.buffer = buf; s.playbackRate.value = rate; const fl = A.createBiquadFilter(); fl.type = type; fl.frequency.setValueAtTime(f, t); if (fEnd) fl.frequency.exponentialRampToValueAtTime(fEnd, t + dur); fl.Q.value = q;
  const g = A.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + att); g.gain.exponentialRampToValueAtTime(.0008, t + dur);
  s.connect(fl).connect(g).connect(to); s.start(t, Math.random() * .5); s.stop(t + dur + .05);
}
function tone(to, t, { f = 200, fEnd, dur = .2, gain = .5, type = 'sine', att = .001 }) {
  const o = A.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); if (fEnd) o.frequency.exponentialRampToValueAtTime(fEnd, t + dur);
  const g = A.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + att); g.gain.exponentialRampToValueAtTime(.0008, t + dur);
  o.connect(g).connect(to); o.start(t); o.stop(t + dur + .05);
}
const click = (to, t, f = 3200, gain = .25, dur = .025) => noiseHit(to, t, { dur, f, type: 'bandpass', q: 6, gain });

// perfis das armas: crack = estalo agudo, body = corpo do tiro, thump = grave (Hz inicial), dec = duração, mech = som mecânico depois do tiro
const GUNS = {
  pistol: { v: .7, crack: 3800, body: 1500, bodyQ: 1.1, thump: 150, dec: .13, mech: 'slide' },
  smg: { v: .55, crack: 4600, body: 2100, bodyQ: 1.3, thump: 120, dec: .08, mech: 'bolt' },
  rifle: { v: .85, crack: 3200, body: 1100, bodyQ: .9, thump: 110, dec: .2, mech: 'bolt' },
  shotgun: { v: 1, crack: 2200, body: 650, bodyQ: .6, thump: 85, dec: .38, mech: 'pump', wide: 1 },
  sniper: { v: 1.1, crack: 5200, body: 900, bodyQ: .7, thump: 70, dec: .55, mech: 'boltAction', wide: 1 },
  lmg: { v: .85, crack: 3000, body: 950, bodyQ: .9, thump: 95, dec: .17, mech: 'belt' },
  rpg: { v: 1, rocket: 1 },
  enemy: { v: .6, crack: 3000, body: 1300, bodyQ: 1, thump: 120, dec: .15, mech: 'bolt' },
  ally: { v: .55, crack: 3600, body: 1600, bodyQ: 1, thump: 130, dec: .12, mech: 'bolt' }
};
const lastGun = {};
function gunSynth(w, dist = 0, pan = 0) {
  if (!A) return; const P = GUNS[w] || GUNS.enemy, t = A.currentTime, vol = P.v * Math.max(0, 1 - dist / 60); if (vol < .02) return;
  const o = bus(vol, dist, pan, P.wide ? 1.3 : 1), pv = R(.93, 1.07);
  if (P.rocket) { noiseHit(o, t, { dur: .9, f: 600, fEnd: 2400, type: 'bandpass', q: .7, gain: .9, buf: pink, att: .03 }); tone(o, t, { f: 90, fEnd: 40, dur: .4, gain: .6 }); noiseHit(o, t, { dur: .08, f: 2000, gain: .6 }); return; }
  noiseHit(o, t, { dur: .018 + Math.random() * .01, f: P.crack * pv, type: 'highpass', q: .7, gain: 1.1 });                        // estalo
  noiseHit(o, t, { dur: P.dec * R(.85, 1.15), f: P.body * pv, fEnd: P.body * .45, type: 'bandpass', q: P.bodyQ, gain: 1.4, buf: pink }); // corpo
  tone(o, t, { f: P.thump * pv, fEnd: P.thump * .32, dur: P.dec * 1.3 + .05, gain: .9, type: 'sine' });                          // grave no peito
  if (P.wide) noiseHit(o, t + .004, { dur: P.dec * 1.6, f: 380, type: 'lowpass', q: .5, gain: .8, buf: pink });
  if (dist < 25) {
    const m = A.createGain(); m.gain.value = Math.max(0, 1 - dist / 25) * .9; m.connect(o); const now = performance.now();
    if (P.mech === 'slide') { click(m, t + .045, 4200, .22); click(m, t + .07, 2600, .16); }
    else if (P.mech === 'bolt') { if (now - (lastGun[w] || 0) > 70) click(m, t + .03, R(3000, 4200), .12); }
    else if (P.mech === 'belt') { click(m, t + .035, 2400, .14); click(m, t + .05, 3600, .08); }
    else if (P.mech === 'pump') { click(m, t + .38, 1400, .4, .05); noiseHit(m, t + .4, { dur: .08, f: 900, q: 2, gain: .3 }); click(m, t + .52, 1800, .45, .05); }
    else if (P.mech === 'boltAction') { click(m, t + .45, 1800, .35, .04); noiseHit(m, t + .5, { dur: .12, f: 1500, q: 3, gain: .2 }); click(m, t + .66, 2400, .4, .04); }
    lastGun[w] = now;
  }
}
function drySynth() { if (!A) return; const o = bus(.5, 0, 0, .3); click(o, A.currentTime, 2600, .5, .03); }
function reloadSynth(dist = 0, pan = 0) { if (!A) return; const o = bus(.5 * Math.max(0, 1 - dist / 20), dist, pan, .4), t = A.currentTime; click(o, t, 1500, .4, .05); noiseHit(o, t + .05, { dur: .12, f: 800, q: 2, gain: .25 }); click(o, t + .35, 2800, .5, .04); }

// cápsulas e cartuchos quicando no chão (latão tilinta, cartucho de plástico faz "toc")
function casingSynth(shell, vol, dist, pan) {
  if (!A) return; vol *= Math.max(0, 1 - dist / 18); if (vol < .02) return; const o = bus(vol, dist, pan, .25), t = A.currentTime;
  if (shell) { tone(o, t, { f: R(520, 700), dur: .06, gain: .5, type: 'triangle' }); noiseHit(o, t, { dur: .04, f: 1400, q: 3, gain: .35 }); return; }
  const f = R(3800, 5600); for (const [k, g] of [[1, .45], [2.76, .22], [5.4, .1]]) tone(o, t, { f: f * k / 2.2, dur: R(.08, .16), gain: g, type: 'sine' });
  click(o, t, 7000, .2, .01);
}

// impacto de bala por material
function impactSynth(m, dist, pan) {
  if (!A) return; const vol = Math.max(0, 1 - dist / 40); if (vol < .03) return; const o = bus(vol * 1.4, dist, pan, .6), t = A.currentTime, pv = R(.9, 1.1);
  if (m === 'wood') { noiseHit(o, t, { dur: .07, f: 700 * pv, q: 2.5, gain: 1 }); tone(o, t, { f: 210 * pv, fEnd: 120, dur: .09, gain: .6, type: 'triangle' }); noiseHit(o, t, { dur: .02, f: 3000, type: 'highpass', gain: .4 }); }
  else if (m === 'brick' || m === 'concrete' || m === 'solid') { noiseHit(o, t, { dur: .06, f: 2400 * pv, q: 1.2, gain: 1 }); noiseHit(o, t + .01, { dur: .25, f: 900, q: .8, gain: .35, buf: pink }); if (Math.random() < .25) ricochet(o, t); }
  else if (m === 'metal' || m === 'sheet') {
    const base = (m === 'metal' ? 820 : 430) * pv; for (const [k, g, d] of [[1, .5, .35], [1.58, .35, .28], [2.33, .25, .2], [3.9, .12, .12]]) tone(o, t, { f: base * k, dur: d * (m === 'sheet' ? .6 : 1), gain: g * .8 });
    noiseHit(o, t, { dur: .03, f: 5000, type: 'highpass', gain: .7 }); if (Math.random() < .35) ricochet(o, t);
  }
  else if (m === 'glass') { noiseHit(o, t, { dur: .15, f: 7000, type: 'highpass', gain: .9 }); for (let i = 0; i < 6; i++) tone(o, t + R(.01, .2), { f: R(3000, 7000), dur: R(.05, .15), gain: R(.08, .2) }); }
  else if (m === 'chain') { for (let i = 0; i < 4; i++) noiseHit(o, t + i * R(.02, .05), { dur: .04, f: R(2500, 4500), q: 4, gain: .3 }); }
  else noiseHit(o, t, { dur: .06, f: 1800, gain: .8 });
}
function ricochet(o, t) { tone(o, t + .02, { f: R(2600, 3600), fEnd: R(900, 1400), dur: R(.18, .32), gain: .18, type: 'sine' }); }
// bala acertando carne
function fleshSynth(dist, pan) { if (!A) return; const vol = Math.max(0, 1 - dist / 35); if (vol < .03) return; const o = bus(vol * .7, dist, pan, .3), t = A.currentTime; noiseHit(o, t, { dur: .09, f: 420, type: 'lowpass', q: 1, gain: 1.1, buf: pink }); tone(o, t, { f: 110, fEnd: 60, dur: .1, gain: .5 }); noiseHit(o, t, { dur: .03, f: 1800, q: 2, gain: .25 }); }
// bala passando perto da sua cabeça
export function whizSfx(pan) { if (!A) return; const o = bus(.55, 0, pan, .2), t = A.currentTime; noiseHit(o, t, { dur: .12, f: 5200, fEnd: 2200, q: 4, gain: .9, att: .02 }); click(o, t, 6000, .3, .01); }
// pneu furado: estouro seco e o ar escapando
export function tireSfx(dist, pan) { if (!A) return; const vol = Math.max(0, 1 - dist / 45); if (vol < .03) return; const o = bus(vol, dist, pan, .5), t = A.currentTime; noiseHit(o, t, { dur: .07, f: 1300, q: .8, gain: 1.4 }); tone(o, t, { f: 170, fEnd: 60, dur: .12, gain: .9, type: 'triangle' }); noiseHit(o, t + .05, { dur: .9, f: 5200, fEnd: 2400, q: 1.5, gain: .5 }); }
// destruição grande (parede, carro)
function crumbleSynth(m, dist, pan) {
  if (!A) return; const vol = Math.max(0, 1 - dist / 55); if (vol < .03) return; const o = bus(vol, dist, pan, 1.2), t = A.currentTime;
  if (m === 'glass') { noiseHit(o, t, { dur: .5, f: 6500, type: 'highpass', gain: 1 }); for (let i = 0; i < 18; i++) tone(o, t + R(0, .6), { f: R(2500, 8000), dur: R(.05, .2), gain: R(.05, .18) }); return; }
  if (m === 'metal' || m === 'sheet') { for (const k of [1, 1.41, 2.1, 2.9]) tone(o, t, { f: 180 * k * R(.95, 1.05), dur: 1.1, gain: .25 }); noiseHit(o, t, { dur: .6, f: 1200, q: .6, gain: .7, buf: pink }); return; }
  noiseHit(o, t, { dur: 1.1, f: 400, type: 'lowpass', q: .5, gain: 1.3, buf: pink }); tone(o, t, { f: 70, fEnd: 30, dur: .7, gain: .8 });
  for (let i = 0; i < 10; i++) noiseHit(o, t + R(.05, .9), { dur: R(.04, .1), f: R(900, 2600), q: 2, gain: R(.15, .4) });   // pedaços caindo
  if (m === 'wood') for (let i = 0; i < 4; i++) noiseHit(o, t + R(0, .3), { dur: .1, f: R(1200, 2500), q: 3, gain: .5 });
}

/* ---------- sons gravados (CC0, ver public/assets/audio/CREDITS.md) ---------- */
// Cada arma usa sempre a mesma gravação (com variações do mesmo disparo) e tem versão de longe.
const AU = '/assets/audio/', Z = (n, k) => Array.from({ length: k }, (_, i) => `z/${n}_${i}.ogg`);
const FILES = {
  pistol: Z('shot_pistol', 3), pistol_far: Z('shot_pistol_far', 2), smg: Z('shot_smg', 3), smg_far: Z('shot_smg_far', 2),
  rifle: Z('shot_rifle', 3), rifle_far: Z('shot_rifle_far', 2), shotgun: Z('shot_shotgun', 4), shotgun_far: Z('shot_shotgun_far', 2),
  sniper: Z('shot_sniper', 3), sniper_far: Z('shot_sniper_far', 2), lmg: Z('shot_mg', 3), lmg_far: Z('shot_mg_far', 2),
  enemy: Z('shot_ak', 3), enemy_far: Z('shot_ak_far', 2), ally: Z('shot_rifle', 3), ally_far: Z('shot_rifle_far', 2), rpg: ['world/rpg_launch.ogg'],
  pump: Z('cycle_pump', 1), bolt: Z('cycle_bolt', 1), dry: Z('dry', 1), shellIn: Z('shell_in', 2),
  rl_pistol: [...Z('reload_pistol_out', 1), ...Z('reload_pistol_in', 1), ...Z('reload_pistol_bolt', 1)],
  rl_rifle: [...Z('reload_rifle_out', 1), ...Z('reload_rifle_in', 1), ...Z('reload_rifle_bolt', 1)],
  rl_smg: [...Z('reload_smg_out', 1), ...Z('reload_smg_in', 1), ...Z('reload_smg_bolt', 1)],
  rl_ak: [...Z('reload_ak_out', 1), ...Z('reload_ak_in', 1), ...Z('reload_ak_bolt', 1)],
  casing: Z('casing', 4), shell: Z('hull', 2),
  wood: Z('impact_wood', 4), stone: Z('impact_dirt', 3), metal: Z('impact_metal', 4), glass: Z('impact_glass', 3), flesh: Z('impact_flesh', 6), helmet: Z('helmet', 2),
  punch: Z('land', 2), whoosh: Z('whoosh', 2), hurt: Z('hurt', 3),
  boom: Z('boom', 1), boomFar: Z('boom_far', 1), boomBig: Z('boom_big', 1), boomBigFar: Z('boom_big_far', 1),
  breakGlass: ['world/glass_break.ogg'], breakStone: ['world/concrete_break.ogg'], breakWood: ['world/wood_break.ogg']
};
const BUF = {};
function loadSamples() {
  for (const f of new Set(Object.values(FILES).flat())) fetch(AU + f).then(r => r.ok ? r.arrayBuffer() : Promise.reject(r.status)).then(b => A.decodeAudioData(b)).then(d => { BUF[f] = d; }).catch(() => { });
}
const lastPick = {};
function pickBuf(k, i) { const L = FILES[k] || []; if (i !== undefined) return BUF[L[i]] || null; const ok = L.filter(f => BUF[f]); if (!ok.length) return null; let j = Math.random() * ok.length | 0; if (ok.length > 1 && ok[j] === lastPick[k]) j = (j + 1) % ok.length; lastPick[k] = ok[j]; return BUF[ok[j]]; }
// saída seca (sem eco artificial): as gravações já têm o ambiente
function dry(v, dist, pan) {
  const g = A.createGain(); g.gain.value = v; const lp = A.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = Math.max(1500, 20000 / (1 + dist * .12));
  const p = A.createStereoPanner ? A.createStereoPanner() : null; if (p) p.pan.value = Math.max(-.7, Math.min(.7, pan)); g.connect(lp); (p ? lp.connect(p) : lp).connect(out); return g;
}
function play(k, vol, dist, pan, { rate = 1, at = 0, fall = 60, i, cut } = {}) {
  const b = pickBuf(k, i); if (!b) return false; const v = vol * Math.max(0, 1 - dist / fall); if (v < .01) return true;
  const s = A.createBufferSource(); s.buffer = b; s.playbackRate.value = rate; const o = dry(v, dist, pan), t = A.currentTime + at;
  const g = A.createGain(); s.connect(g).connect(o); s.start(t);
  if (cut) { g.gain.setValueAtTime(1, t + cut * .6); g.gain.linearRampToValueAtTime(0, t + cut); s.stop(t + cut + .02); }
  return { s, g, t };
}
const GVOL = { pistol: .75, smg: .6, rifle: .75, shotgun: .95, sniper: 1, lmg: .8, enemy: .6, ally: .55, rpg: .9 };
const lastShot = {};
// Tiro: SEMPRE a mesma gravação da arma (índice 0), com variação pequena de pitch e volume.
// Cada atirador (emitter) tem uma voz: o tiro novo abafa a cauda do anterior, para não embolar e
// não mudar o timbre conforme as caudas se somam.
const voices = {};
export function gunSfx(w, dist = 0, pan = 0, emitter = 'me') {
  if (!A) return; const k = FILES[w] ? w : 'enemy', v = GVOL[k] || .7, now = A.currentTime;
  const far = Math.min(1, Math.max(0, (dist - 14) / 22)), rate = R(.975, 1.025), vv = v * R(.94, 1);
  const prev = voices[emitter];
  if (prev) for (const vo of prev) { vo.g.gain.cancelScheduledValues(now); vo.g.gain.setValueAtTime(vo.g.gain.value, now); vo.g.gain.linearRampToValueAtTime(0, now + .05); vo.s.stop(now + .06); }
  const cur = [], a = play(k, vv * (1 - far * .7), dist, pan, { rate, fall: 80, i: 0 }); if (a && a.s) cur.push(a);
  if (FILES[k + '_far'] && far > 0) { const b = play(k + '_far', vv * far, 0, pan, { rate, fall: 140, i: 0 }); if (b && b.s) cur.push(b); }
  voices[emitter] = cur;
  if (!a) return gunSynth(w, dist, pan);
  if (k === 'shotgun') play('pump', .7, dist, pan, { at: .32, fall: 25, i: 0 });
  if (k === 'sniper') play('bolt', .7, dist, pan, { at: .45, fall: 25, i: 0 });
}
// cápsula caindo: um tilintar curto e baixo, com um quique mais fraco logo depois; some com a distância
export function casingSfx(shell, vol, dist, pan) {
  if (!A || dist > 14) return; const v = (shell ? .3 : .2) * vol, k = shell ? 'shell' : 'casing', r = R(.94, 1.1);
  if (!play(k, v, dist, pan, { rate: r, fall: 10 })) return casingSynth(shell, vol * .5, dist, pan);
  play(k, v * .35, dist, pan, { rate: r * R(1.02, 1.1), at: R(.07, .12), fall: 10 });
}
const IMP = { wood: 'wood', brick: 'stone', concrete: 'stone', solid: 'stone', metal: 'metal', sheet: 'metal', glass: 'glass', chain: 'metal' };
export function impactSfx(m, dist, pan) { if (!A) return; const k = IMP[m] || 'stone'; if (!play(k, .5, dist, pan, { rate: R(.95, 1.05), fall: 35 })) impactSynth(m, dist, pan); }
export function fleshSfx(dist, pan) { if (!A) return; if (!play('flesh', .6, dist, pan, { fall: 35 })) fleshSynth(dist, pan); }
// gemido de quem cai ferido; bala no colete (estalo metálico seco)
export function hurtSfx(dist, pan) { if (!A) return; play('hurt', .55, dist, pan, { rate: R(.92, 1.06), fall: 30 }); }
export function vestSfx(dist, pan) { if (!A) return; if (!play('helmet', .6, dist, pan, { rate: R(.95, 1.08), fall: 35 })) impactSynth('metal', dist, pan); }
export function meleeSfx(hit, dist, pan) { if (!A) return; play('whoosh', .5, dist, pan, { fall: 25 }); if (hit) play(hit === 2 ? 'wood' : 'punch', .7, dist, pan, { at: .05, fall: 30 }); }
export function crumbleSfx(m, dist, pan) { if (!A) return; const k = m === 'glass' ? 'breakGlass' : m === 'wood' ? 'breakWood' : m === 'metal' || m === 'sheet' ? 'metal' : 'breakStone'; if (!play(k, .9, dist, pan, { rate: k === 'metal' ? .7 : 1, fall: 55 })) crumbleSynth(m, dist, pan); }
export function explosionSfx(dist, big = 1) { if (!A) return false; const far = dist > 28, k = big > 1.2 ? (far ? 'boomBigFar' : 'boomBig') : (far ? 'boomFar' : 'boom'); return play(k, Math.min(1.2, .95 * big), far ? 0 : dist * .5, 0, { fall: 140 }); }
// recarga: tira o pente, põe, puxa o ferrolho, espalhado pelo tempo de recarga
export function reloadSfx(w = 'rifle', dur = 1.6) {
  if (!A) return; const k = w === 'pistol' ? 'rl_pistol' : w === 'smg' ? 'rl_smg' : w === 'lmg' ? 'rl_ak' : 'rl_rifle';
  if (w === 'shotgun') { for (let i = 0; i < 3; i++) play('shellIn', .6, 0, 0, { at: .15 + i * dur / 3.5 }); play('pump', .7, 0, 0, { at: dur * .9 }); return; }
  if (w === 'sniper') { play('bolt', .6, 0, 0, { at: .1 }); play('rl_rifle', .6, 0, 0, { i: 1, at: dur * .5 }); play('bolt', .6, 0, 0, { at: dur * .85 }); return; }
  if (!play(k, .6, 0, 0, { i: 0, at: .05 })) return reloadSynth(0, 0); play(k, .6, 0, 0, { i: 1, at: dur * .5 }); play(k, .6, 0, 0, { i: 2, at: dur * .82 });
}
// saque: só o último estalo da recarga, baixinho
export function equipSfx(w = 'rifle') {
  if (!A) return; if (w === 'shotgun') { play('pump', .4, 0, 0, { at: .3 }); return; } if (w === 'sniper') { play('bolt', .4, 0, 0, { at: .3 }); return; }
  play('whoosh', .18, 0, 0, {}); play(w === 'pistol' ? 'rl_pistol' : w === 'smg' ? 'rl_smg' : w === 'lmg' ? 'rl_ak' : 'rl_rifle', .35, 0, 0, { i: 2, at: .26 });
}
// clique da lanterna
export function lampSfx(on) { if (!A) return; const o = bus(.3, 0, 0, .05), t = A.currentTime; noiseHit(o, t, { dur: .02, f: on ? 3400 : 2300, q: 3, gain: .9 }); noiseHit(o, t + .035, { dur: .02, f: on ? 4300 : 1700, q: 3, gain: .5 }); }
export function dryFire() { if (!A) return; if (!play('dry', .7, 0, 0)) drySynth(); }
// interface: confirmar, mover, tecla, certo, errado, papel, aviso
export function uiSfx(k) {
  if (!A) return; const o = bus(.4, 0, 0, .15), t = A.currentTime, T = (f, at = 0, dur = .08, gain = .35, type = 'triangle') => tone(o, t + at, { f, dur, gain, type });
  if (k === 'ok') { T(520); T(780, .05); } else if (k === 'move') T(420, 0, .04, .2); else if (k === 'key') T(880, 0, .07, .3, 'square'); else if (k === 'good') { T(523, 0, .14); T(659, .1, .14); T(784, .2, .3); }
  else if (k === 'bad') { T(180, 0, .16, .4, 'square'); T(140, .14, .22, .4, 'square'); } else if (k === 'paper') noiseHit(o, t, { dur: .16, f: 3800, q: .6, gain: .5, att: .04 }); else { T(660, 0, .12, .25); T(990, .09, .22, .25); }
}
// voz dos NPCs: balbucio sintetizado, uma sílaba a cada três letras. Pelo rádio passa numa faixa estreita, com chiado e cliques
const VOICE_F = { soldado: 108, policia: 122, rebelde: 148 };
export function voiceSfx(text, radio, voice, id, dist, pan) {
  if (!A) return; const vol = .5 * Math.max(0, 1 - dist / 32); if (vol < .02) return; const o = bus(vol, dist, pan, radio ? .15 : .5), n = Math.min(9, Math.max(2, Math.round(text.length / 3))), f0 = (VOICE_F[voice] || 120) * (.9 + (id * 37 % 10) / 45), end = /[!]$/.test(text) ? 1.25 : /\?$/.test(text) ? 1.4 : .88;
  let t = A.currentTime + .02; const step = .105;
  if (radio) { click(o, t, 2400, .5, .03); noiseHit(o, t + .02, { dur: n * step + .16, f: 2600, q: .7, gain: .05, att: .02 }); t += .05; }
  for (let i = 0; i < n; i++) {
    const ch = text.charCodeAt(i * 3 % text.length), f = f0 * (1 + (end - 1) * i / n) * R(.96, 1.05), s = A.createOscillator(); s.type = 'sawtooth'; s.frequency.setValueAtTime(f, t); s.frequency.linearRampToValueAtTime(f * .94, t + step);
    const g = A.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.32, t + .018); g.gain.exponentialRampToValueAtTime(.002, t + step * .92); s.connect(g);
    for (const [ff, q, k] of [[420 + ch % 7 * 70, 6, 1], [1100 + ch % 11 * 110, 7, .7]]) { const b = A.createBiquadFilter(); b.type = 'bandpass'; b.frequency.value = radio ? Math.max(700, ff) : ff; b.Q.value = q; const m = A.createGain(); m.gain.value = k; g.connect(b).connect(m).connect(o); }
    s.start(t); s.stop(t + step); t += step * R(.9, 1.15);
  }
  if (radio) click(o, t + .04, 1900, .45, .03);
}

// Som procedural (sem arquivos): cada arma tem estalo, corpo, grave, mecânica e cauda próprios;
// cápsulas tilintam no chão; cada material tem seu som de impacto. Toda execução varia um pouco para não ficar repetitivo.
let A = null, out = null, verb = null, verbIn = null, nz = null, pink = null;
const R = (a, b) => a + Math.random() * (b - a);

export function initSfx(ctx) {
  A = ctx; loadSamples();
  const comp = A.createDynamicsCompressor(); comp.threshold.value = -16; comp.knee.value = 10; comp.ratio.value = 5; comp.attack.value = .002; comp.release.value = .18; comp.connect(A.destination);
  out = A.createGain(); out.gain.value = .9; out.connect(comp);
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
// Se um arquivo ainda não carregou, cai no som sintetizado acima.
const AU = '/assets/audio/';
const FILES = {
  pistol: ['guns/shot_pistol_9mm_ppq', 'guns/shot_pistol_1911'], smg: ['guns/shot_smg_m45', 'guns/shot_smg_ppsh'], rifle: ['guns/shot_rifle_ar15', 'guns/shot_rifle_sks'],
  shotgun: ['guns/shot_shotgun_pump_nova', 'guns/shot_shotgun_pump_model12'], sniper: ['guns/shot_rifle_bolt_tikka', 'guns/shot_rifle_bolt_mosin'], lmg: ['guns/shot_rifle_ak47', 'guns/shot_rifle_300blk_savage'],
  enemy: ['guns/shot_rifle_ak47', 'guns/shot_rifle_sks'], ally: ['guns/shot_rifle_ar15', 'guns/shot_smg_m45'], rpg: ['guns/rpg_launch'], distant: ['guns/shot_rifle_ar15_distant'],
  pump: ['guns/shotgun_pump_cock'], reloadRifle: ['guns/reload_rifle_assault', 'guns/reload_gun'], reloadPistol: ['guns/mag_clip_load_1', 'guns/mag_clip_load_2'], dry: ['guns/dry_fire'],
  casing: ['impacts/impactMetal_light_000', 'impacts/impactMetal_light_001', 'impacts/impactMetal_light_002', 'impacts/impactMetal_light_003', 'impacts/impactMetal_light_004'],
  shell: ['impacts/impactGeneric_light_000', 'impacts/impactGeneric_light_001', 'impacts/impactGeneric_light_002'],
  wood: ['impacts/impactWood_light_000', 'impacts/impactWood_light_001', 'impacts/impactWood_light_002', 'impacts/impactPlank_medium_000', 'impacts/impactPlank_medium_001'],
  stone: ['impacts/impactMining_000', 'impacts/impactMining_001', 'impacts/impactMining_002'],
  metal: ['impacts/impactMetal_medium_000', 'impacts/impactMetal_medium_001', 'impacts/impactMetal_medium_002'],
  sheet: ['impacts/impactTin_medium_000', 'impacts/impactTin_medium_001', 'impacts/impactTin_medium_002', 'impacts/impactPlate_light_000'],
  glass: ['impacts/impactGlass_light_000', 'impacts/impactGlass_light_001', 'impacts/impactGlass_light_002'],
  chain: ['impacts/impactPlate_light_000', 'impacts/impactPlate_light_001', 'impacts/impactPlate_light_002'],
  flesh: ['impacts/impactSoft_medium_000', 'impacts/impactSoft_medium_001', 'impacts/impactSoft_medium_002'], punch: ['impacts/impactPunch_medium_000', 'impacts/impactPunch_medium_001'],
  boomS: ['world/explosion_small'], boomL: ['world/explosion_huge_1'], breakGlass: ['world/glass_break'], breakStone: ['world/concrete_break'], breakWood: ['world/wood_break']
};
const BUF = {};
function loadSamples() {
  const all = new Set(Object.values(FILES).flat());
  for (const f of all) fetch(AU + f + '.ogg').then(r => r.ok ? r.arrayBuffer() : Promise.reject(r.status)).then(b => A.decodeAudioData(b)).then(d => { BUF[f] = d; }).catch(() => { });
}
const lastPick = {};
function pickBuf(k) { const L = (FILES[k] || []).filter(f => BUF[f]); if (!L.length) return null; let i = Math.random() * L.length | 0; if (L.length > 1 && L[i] === lastPick[k]) i = (i + 1) % L.length; lastPick[k] = L[i]; return BUF[L[i]]; }
function play(k, vol, dist, pan, { rate = 1, wet = .6, at = 0, fall = 60 } = {}) {
  const b = pickBuf(k); if (!b) return false; const v = vol * Math.max(0, 1 - dist / fall); if (v < .015) return true;
  const s = A.createBufferSource(); s.buffer = b; s.playbackRate.value = rate; s.connect(bus(v, dist, pan, wet)); s.start(A.currentTime + at); return true;
}
const RIFLE = { rifle: 1, lmg: 1, sniper: 1, enemy: 1, ally: 1, shotgun: 1, smg: 1 };
export function gunSfx(w, dist = 0, pan = 0) {
  if (!A) return; const k = FILES[w] ? w : 'enemy', rate = R(.96, 1.04);
  const big = w === 'sniper' || w === 'shotgun' ? 1.1 : w === 'smg' ? .75 : w === 'pistol' ? .8 : .9;
  if (!play(k, big, dist, pan, { rate, wet: .5, fall: 75 })) return gunSynth(w, dist, pan);
  if (dist > 22 && RIFLE[w]) play('distant', .5 * Math.min(1, (dist - 22) / 20), 0, pan, { rate, wet: 1, fall: 120 });   // estampido longe
  if (w === 'shotgun') play('pump', .7, dist, pan, { at: .38, wet: .2, fall: 25 });
  if (w === 'sniper') play('reloadPistol', .45, dist, pan, { at: .5, rate: .8, wet: .2, fall: 20 });                        // ferrolho
  if (w === 'rpg') play('boomS', .3, dist, pan, { rate: 1.6, wet: .4 });
}
export function casingSfx(shell, vol, dist, pan) { if (!A) return; if (!play(shell ? 'shell' : 'casing', (shell ? .35 : .22) * vol, dist, pan, { rate: shell ? R(1.1, 1.4) : R(2.1, 2.9), wet: .15, fall: 18 })) casingSynth(shell, vol, dist, pan); }
const IMP = { wood: 'wood', brick: 'stone', concrete: 'stone', solid: 'stone', metal: 'metal', sheet: 'sheet', glass: 'glass', chain: 'chain' };
export function impactSfx(m, dist, pan) {
  if (!A) return; const k = IMP[m] || 'stone';
  if (!play(k, k === 'stone' ? .55 : .45, dist, pan, { rate: R(.9, 1.15) * (k === 'stone' ? 1.25 : 1), wet: .4, fall: 40 })) return impactSynth(m, dist, pan);
  if ((k === 'metal' || k === 'stone') && Math.random() < .18) { const o = bus(.6 * Math.max(0, 1 - dist / 40), dist, pan, .5); ricochet(o, A.currentTime); }
}
export function fleshSfx(dist, pan) { if (!A) return; if (!play('flesh', .7, dist, pan, { rate: R(.8, 1), wet: .2, fall: 35 })) fleshSynth(dist, pan); }
export function meleeSfx(hit, dist, pan) { if (!A) return; play(hit ? 'punch' : 'wood', hit ? .8 : .5, dist, pan, { rate: R(.85, 1.05), wet: .2, fall: 30 }); }
export function crumbleSfx(m, dist, pan) {
  if (!A) return; const k = m === 'glass' ? 'breakGlass' : m === 'wood' ? 'breakWood' : m === 'metal' || m === 'sheet' ? 'metal' : 'breakStone';
  if (!play(k, 1, dist, pan, { rate: k === 'metal' ? .55 : R(.9, 1.05), wet: 1, fall: 55 })) crumbleSynth(m, dist, pan);
}
export function explosionSfx(dist, big = 1) { if (!A) return false; return play(big > 1.2 ? 'boomL' : 'boomS', Math.min(1.3, .9 * big), dist, R(-.2, .2), { rate: R(.92, 1.05), wet: 1.3, fall: 90 }); }
export function reloadSfx(w = 'rifle', dist = 0, pan = 0) { if (!A) return; if (!play(w === 'pistol' ? 'reloadPistol' : 'reloadRifle', .6, dist, pan, { wet: .2, fall: 20 })) reloadSynth(dist, pan); }
export function dryFire() { if (!A) return; if (!play('dry', .7, 0, 0, { wet: .1 })) drySynth(); }

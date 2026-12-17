// Sons do jogo: só gravações (CC0, ver public/assets/audio/CREDITS.md), nada sintetizado.
// Toda execução varia um pouco de tom e volume para não ficar repetitivo. Arquivo que não carregou = silêncio.
let A = null, out = null;
const R = (a, b) => a + Math.random() * (b - a);

export function initSfx(ctx) {
  A = ctx; loadSamples();
  const comp = A.createDynamicsCompressor(); comp.threshold.value = -4; comp.knee.value = 2; comp.ratio.value = 12; comp.attack.value = .001; comp.release.value = .12; comp.connect(A.destination);
  out = A.createGain(); out.gain.value = .75; out.connect(comp);
}

/* ---------- gravações ---------- */
// Cada arma usa sempre a mesma gravação (com variações do mesmo disparo) e tem versão de longe.
const AU = '/assets/audio/', Z = (n, k) => Array.from({ length: k }, (_, i) => `z/${n}_${i}.ogg`), V = (n, k) => Array.from({ length: k }, (_, i) => `${n}_${i}.ogg`);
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
  rockMetal: ['world/rock_clang.mp3'], wood: Z('impact_wood', 4), stone: Z('impact_dirt', 3), metal: V('world/hit_metal', 4), sheet: V('world/hit_sheet', 4), chain: V('world/hit_chain', 3), metalThud: V('world/thud_metal', 3), ricochet: Z('impact_metal', 4).slice(2), glass: Z('impact_glass', 3), flesh: Z('impact_flesh', 6), helmet: Z('helmet', 2),
  punch: Z('land', 2), whoosh: Z('whoosh', 2), hurt: Z('hurt', 3),
  boom: Z('boom', 1), boomFar: Z('boom_far', 1), boomBig: Z('boom_big', 1), boomBigFar: Z('boom_big_far', 1),
  breakGlass: ['world/glass_break.ogg'], breakStone: ['world/concrete_break.ogg'], breakWood: ['world/wood_break.ogg'],
  carIdle: ['car/car_idle.ogg'], carDrive: ['car/car_drive.ogg'], dieselIdle: ['car/diesel_idle.ogg'], dieselDrive: ['car/diesel_drive.ogg'], carStart: ['car/start.ogg'],
  crash: V('car/crash', 3), bump: V('car/bump', 3), bodyHit: ['car/body_hit.ogg'], tirePop: ['car/tire_pop.ogg'], tireHiss: ['car/tire_hiss.ogg'],
  carOpen: V('car/door_open', 2), carClose: V('car/door_close', 2),
  doorOpen: V('doors/door_open', 2), doorClose: V('doors/door_close', 2), kick: V('doors/kick', 2), drawer: V('doors/drawer', 3), cabinet: V('doors/cabinet', 2), metalDoor: V('doors/metal', 2),
  glassOpen: ['doors/glass_open.ogg'], glassClose: ['doors/glass_close.ogg'], register: ['doors/register.ogg'],
  thunder: V('world/thunder', 3), splash: V('world/splash', 2), stroke: V('world/stroke', 4), land: V('world/land', 2), drag: ['world/drag.ogg'], rung: ['world/ladder_contact.mp3'], bandage: ['world/bandage.ogg'], gear: V('world/gear', 2), drop: ['world/drop.ogg'], key: ['world/unlock_key.ogg'], padlock: ['world/unlock.ogg'], breaker: ['world/breaker.ogg'], zap: ['world/zap.ogg'], whiz: ['world/whiz.ogg'],
  lampOn: ['ui/lamp_on.ogg'], lampOff: ['ui/lamp_off.ogg'],
  ui_ok: ['ui/ok.ogg'], ui_move: ['ui/move.ogg'], ui_key: ['ui/key.ogg'], ui_good: ['ui/good.ogg'], ui_bad: ['ui/bad.ogg'], ui_paper: ['ui/paper.ogg'], ui_note: ['ui/note.ogg'], radioEnd: ['ui/radio_end.ogg'],
  voiceLow: V('voice/low', 8), voiceMid: V('voice/mid', 6), voiceFem: V('voice/fem', 8)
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
function play(k, vol, dist, pan, { rate = 1, at = 0, fall = 60, i, cut, off = 0, fin = 0 } = {}) {
  const b = pickBuf(k, i); if (!b) return false; const v = vol * Math.max(0, 1 - dist / fall); if (v < .01) return true;
  const s = A.createBufferSource(); s.buffer = b; s.playbackRate.value = rate; const o = dry(v, dist, pan), t = A.currentTime + at;
  const g = A.createGain(); s.connect(g).connect(o); s.start(t, off);
  if (fin) { g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1, t + fin); }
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
  if (!a) return;
  if (k === 'shotgun') play('pump', .7, dist, pan, { at: .32, fall: 25, i: 0 });
  if (k === 'sniper') play('bolt', .7, dist, pan, { at: .45, fall: 25, i: 0 });
}
// cápsula caindo: um tilintar curto e baixo, com um quique mais fraco logo depois; some com a distância
export function casingSfx(shell, vol, dist, pan) {
  if (!A || dist > 14) return; const v = (shell ? .3 : .2) * vol, k = shell ? 'shell' : 'casing', r = R(.94, 1.1);
  play(k, v, dist, pan, { rate: r, fall: 10 });
  play(k, v * .35, dist, pan, { rate: r * R(1.02, 1.1), at: R(.07, .12), fall: 10 });
}
const IMP = { wood: 'wood', brick: 'stone', concrete: 'stone', solid: 'stone', metal: 'metal', sheet: 'sheet', glass: 'glass', chain: 'chain' }, IVOL = { metal: .5, sheet: .55, chain: .4 };
export function impactSfx(m, dist, pan) { if (!A) return; const k = IMP[m] || 'stone', met = IVOL[k]; play(k, (met || .5) * R(.85, 1), dist, pan, { rate: met ? R(.9, 1.1) : R(.95, 1.05), fall: 35 });
  if ((k === 'metal' || k === 'sheet') && Math.random() < .15) play('ricochet', .16, dist, pan, { rate: R(.9, 1.15), at: .02, fall: 35 }); }   // de vez em quando a bala espirra
// coisa caindo ou batendo (não bala): metal dá um baque cheio, o resto soa como o material
export function rockMetalSfx(dist, pan) { if (!A) return; play('rockMetal', .42, dist, pan, { rate: R(.94, 1.06), fall: 35 }); }
export function thudSfx(m, dist, pan) { if (!A) return; if (IVOL[IMP[m]]) play('metalThud', .5, dist, pan, { rate: R(.92, 1.08), fall: 40 }); else impactSfx(m, dist, pan); }
export function fleshSfx(dist, pan) { if (!A) return; play('flesh', .6, dist, pan, { fall: 35 }); }
// gemido de quem cai ferido; bala no colete (estalo metálico seco)
export function hurtSfx(dist, pan) { if (!A) return; play('hurt', .55, dist, pan, { rate: R(.92, 1.06), fall: 30 }); }
export function vestSfx(dist, pan) { if (!A) return; play('helmet', .6, dist, pan, { rate: R(.95, 1.08), fall: 35 }); }
export function meleeSfx(hit, dist, pan) { if (!A) return; play('whoosh', .5, dist, pan, { fall: 25 }); if (hit) play(hit === 2 ? 'wood' : 'punch', .7, dist, pan, { at: .05, fall: 30 }); }
export function crumbleSfx(m, dist, pan) { if (!A) return; const k = m === 'glass' ? 'breakGlass' : m === 'wood' ? 'breakWood' : m === 'metal' || m === 'sheet' ? 'metalThud' : 'breakStone'; play(k, .9, dist, pan, { rate: k === 'metalThud' ? .8 : 1, fall: 55 }); }
export function explosionSfx(dist, big = 1) { if (!A) return; const far = dist > 28, k = big > 1.2 ? (far ? 'boomBigFar' : 'boomBig') : (far ? 'boomFar' : 'boom'); play(k, Math.min(1.2, .95 * big), far ? 0 : dist * .5, 0, { fall: 140 }); }
// recarga: tira o pente, põe, puxa o ferrolho, espalhado pelo tempo de recarga
export function reloadSfx(w = 'rifle', dur = 1.6) {
  if (!A) return; const k = w === 'pistol' ? 'rl_pistol' : w === 'smg' ? 'rl_smg' : w === 'lmg' ? 'rl_ak' : 'rl_rifle';
  if (w === 'shotgun') { for (let i = 0; i < 3; i++) play('shellIn', .6, 0, 0, { at: .15 + i * dur / 3.5 }); play('pump', .7, 0, 0, { at: dur * .9 }); return; }
  if (w === 'sniper') { play('bolt', .6, 0, 0, { at: .1 }); play('rl_rifle', .6, 0, 0, { i: 1, at: dur * .5 }); play('bolt', .6, 0, 0, { at: dur * .85 }); return; }
  play(k, .6, 0, 0, { i: 0, at: .05 }); play(k, .6, 0, 0, { i: 1, at: dur * .5 }); play(k, .6, 0, 0, { i: 2, at: dur * .82 });
}
// saque: só o último estalo da recarga, baixinho
export function equipSfx(w = 'rifle') {
  if (!A) return; if (w === 'shotgun') { play('pump', .4, 0, 0, { at: .3 }); return; } if (w === 'sniper') { play('bolt', .4, 0, 0, { at: .3 }); return; }
  play('whoosh', .18, 0, 0, {}); play(w === 'pistol' ? 'rl_pistol' : w === 'smg' ? 'rl_smg' : w === 'lmg' ? 'rl_ak' : 'rl_rifle', .35, 0, 0, { i: 2, at: .26 });
}
// água: mergulho (k 0..1 pela velocidade) e braçada; pouso de uma queda
export function splashSfx(k, dist, pan) { if (!A) return; play('splash', .35 + .5 * k, dist, pan, { rate: R(1.1, 1.2) - .25 * k, fall: 40 }); }
// objeto caindo na água, k 0..1 pelo tamanho: do pingo da cápsula ao baque do caixote
export function plopSfx(k, dist, pan) { if (!A) return; if (k < .12) play('stroke', .16 + k, dist, pan, { rate: R(1.5, 1.8), fall: 16 }); else play('splash', .18 + .6 * k, dist, pan, { rate: R(1.5, 1.65) - .6 * k, fall: 25 + 25 * k }); }
// coluna de água de uma explosão: grave e ouvida de longe, e depois a água caindo de volta
export function blastSplashSfx(big, dist, pan) { if (!A) return; play('splash', Math.min(1.2, big), dist, pan, { rate: R(.62, .7), fall: 90 }); play('splash', .5, dist, pan, { rate: R(.85, .95), at: .75, fall: 60 }); }
export function strokeSfx(k, dist, pan) { if (!A) return; play('stroke', .3 * k, dist, pan, { rate: R(.92, 1.1), fall: 18 }); }
export function landSfx(k, dist, pan) { if (!A) return; play('land', .3 + .5 * k, dist, pan, { rate: R(1, 1.08) - .15 * k, fall: 30 }); }
// degrau da escada vertical; curativo (devolve como parar, se for interrompido); item passando para a mão
export function rungSfx(k, dist, pan) { if (!A) return; play('rung', .28 * k, dist, pan, { rate: R(.94, 1.08), fall: 22 }); }
export function healSfx(dist, pan) {
  if (!A) return null; const v = play('bandage', .55, dist, pan, { fall: 20 }); if (!v || v === true) return null;
  return { stop() { const t = A.currentTime; v.g.gain.setValueAtTime(1, t); v.g.gain.linearRampToValueAtTime(0, t + .08); v.s.stop(t + .1); } };
}
export function gearSfx() { if (!A) return; play('gear', .4, 0, 0, { rate: R(.95, 1.08) }); }
export function lampSfx(on) { if (!A) return; play(on ? 'lampOn' : 'lampOff', .35, 0, 0); }
export function dryFire() { if (!A) return; play('dry', .7, 0, 0); }
// interface: confirmar, mover, tecla, certo, errado, papel, aviso
const UIVOL = { ok: .5, move: .55, key: .25, good: .4, bad: .4, paper: .5, note: .35 };
export function uiSfx(k) { if (!A) return; if (!UIVOL[k]) k = 'note'; play('ui_' + k, UIVOL[k], 0, 0); }

/* ---------- mundo ---------- */
// bala passando perto da sua cabeça
export function whizSfx(pan) { if (!A) return; play('whiz', .5, 0, pan, { rate: R(1, 1.35) }); }
// pneu furado: estouro seco e o ar escapando
export function tireSfx(dist, pan) { if (!A) return; play('tirePop', .5, dist, pan, { rate: R(.6, .7), fall: 45 }); play('tireHiss', .35, dist, pan, { rate: R(.95, 1.1), at: .05, fall: 30 }); }
// batida do carro: v é a velocidade (m/s); fraca só amassa, forte estilhaça
export function crashSfx(v, dist, pan) { if (!A) return; if (v < 6) play('bump', Math.min(.7, .25 + v * .08), dist, pan, { rate: R(.85, 1), fall: 45 }); else play('crash', Math.min(1, .5 + v * .04), dist, pan, { rate: R(.92, 1.05), fall: 70 }); }
// atropelou alguém
export function runOverSfx(dist, pan) { if (!A) return; play('bodyHit', .9, dist, pan, { rate: R(.95, 1.1), fall: 45 }); }
// abrir e fechar, pelo snd da peça em shared/interactables.js: [som abrindo, som fechando, volume]
const OPEN = { porta: ['doorOpen', 'doorClose', .45], carro: ['carOpen', 'carClose', .55], gaveta: ['drawer', 'drawer', .4], madeira: ['cabinet', 'cabinet', .45], lata: ['metalDoor', 'metalDoor', .45], vidro: ['glassOpen', 'glassClose', .4], caixa: ['register', 'drawer', .45] };
export function openSfx(snd, open, dist, pan) { if (!A) return; const d = OPEN[snd] || OPEN.porta; play(d[open ? 0 : 1], d[2], dist, pan, { rate: R(.95, 1.05), fall: 30 }); }
export function kickSfx(dist, pan) { if (!A) return; play('kick', .9, dist, pan, { rate: R(.94, 1.04), fall: 45 }); }
// objeto arrastado: um pedaço curto da gravação a cada passo; os pedaços se sobrepõem e soam contínuos
export function dragSfx(dist, pan) { if (!A) return; play('drag', .35, dist, pan, { rate: R(.92, 1.05), off: R(0, 4.5), fin: .06, cut: .55, fall: 25 }); }
export function dropSfx(v, dist, pan) { if (!A) return; play('drop', Math.min(.9, .2 + v * .08), dist, pan, { rate: R(.9, 1.05), fall: 40 }); }
export function unlockSfx(dist, pan) { if (!A) return; play('key', .5, dist, pan, { fall: 25 }); play('padlock', .5, dist, pan, { at: .22, fall: 25 }); }
// a força voltou: disjuntor e faíscas
export function powerSfx(dist, pan) { if (!A) return; play('breaker', .8, dist, pan, { fall: 45 }); play('zap', .35, dist, pan, { at: .12, fall: 35 }); }
export function thunderSfx() { if (!A) return; play('thunder', R(.8, 1.15), 0, R(-.6, .6), { rate: R(.85, 1.05) }); }
export function throwSfx(dist, pan) { if (!A) return; play('whoosh', .4, dist, pan, { fall: 25 }); }

/* ---------- motor ---------- */
// O carro mais perto tem dois loops gravados, marcha lenta e rodando, que se misturam conforme o giro sobe.
// hz: explosões por segundo em que cada loop foi gravado; tocar em outro giro é só mudar a velocidade dele.
const ENG = {
  car: { idle: ['carIdle', 44.15], drive: ['carDrive', 73.06], hz: [42, 58, 6], keep: 0, vol: .24 },
  diesel: { idle: ['dieselIdle', 25.85], drive: ['dieselDrive', 66.6], hz: [26, 36, 4], keep: .5, vol: .28 }
};
const eng = {}; let engHold = 0;
export function carStartSfx(heavy, dist, pan) { if (!A) return; play('carStart', .4, dist, pan, { rate: heavy ? .8 : 1, fall: 40 }); engHold = A.currentTime + (heavy ? 1.1 : .8); }
function engineVoice(k) {
  if (eng[k]) return eng[k]; const E = ENG[k], bi = pickBuf(E.idle[0]), bd = pickBuf(E.drive[0]); if (!bi || !bd) return null;
  const o = dry(1, 0, 0), f = A.createBiquadFilter(), L = b => { const s = A.createBufferSource(), g = A.createGain(); s.buffer = b; s.loop = true; g.gain.value = 0; s.connect(g).connect(f); s.start(); return { s, g }; };
  f.type = 'lowpass'; f.frequency.value = 2500; f.connect(o); return eng[k] = { f, idle: L(bi), drive: L(bd) };
}
// vol 0 a 1 (distância); gas: pisando no acelerador; heavy: caminhão e furgão
export function engineSound(speed, vol, gas, heavy = false) {
  if (!A) return; const t = A.currentTime, on = vol > 0 ? heavy ? 'diesel' : 'car' : null;
  for (const k in ENG) {
    if (k !== on) { if (eng[k]) for (const l of [eng[k].idle, eng[k].drive]) l.g.gain.setTargetAtTime(0, t, .12); continue; }
    const e = engineVoice(k), E = ENG[k]; if (!e) continue;
    // marchas: o giro sobe e cai a cada troca
    const gear = speed < 5 ? speed / 5 : speed < 10 ? .45 + (speed - 5) / 9 : .5 + (speed - 10) / 10, hz = E.hz[0] + gear * E.hz[1] + gas * E.hz[2];
    const q = Math.min(1, Math.max(0, gear * 1.6 + gas * .2)), v = t < engHold ? 0 : vol * vol * E.vol * (.6 + .25 * q + .25 * gas);
    e.idle.s.playbackRate.setTargetAtTime(hz / E.idle[1], t, .07); e.drive.s.playbackRate.setTargetAtTime(hz / E.drive[1], t, .07);
    e.idle.g.gain.setTargetAtTime(v * Math.max(E.keep, Math.cos(q * Math.PI / 2)), t, .1); e.drive.g.gain.setTargetAtTime(v * Math.sin(q * Math.PI / 2), t, .1);
    e.f.frequency.setTargetAtTime((1400 + gear * 2200 + gas * 2500) * (.35 + .65 * vol), t, .1);
  }
}

/* ---------- voz dos NPCs ---------- */
// Murmúrio gravado, sem palavras: [gravações, tom]. Dura conforme o texto. Pelo rádio passa numa faixa estreita e termina com o bipe do aparelho.
const VOICE = { soldado: ['voiceLow', 1], policia: ['voiceLow', 1.13], rebelde: ['voiceMid', .95], mulher: ['voiceFem', 1] }, talking = {};
export function voiceSfx(text, radio, voice, id, dist, pan) {
  if (!A) return; hushSfx(id); const [k, tone] = VOICE[voice] || VOICE.soldado, vol = .36 * Math.max(0, 1 - dist / 32); if (vol < .02) return;
  const rate = tone * (.94 + (id * 37 % 10) / 80), want = Math.min(2.6, Math.max(.45, text.length * .055)), L = FILES[k].filter(f => BUF[f]); if (!L.length) return;
  const fit = L.filter(f => BUF[f].duration / rate >= want), f = fit.length ? fit[Math.random() * fit.length | 0] : L.reduce((a, b) => BUF[b].duration > BUF[a].duration ? b : a), dur = Math.min(want, BUF[f].duration / rate);
  const s = A.createBufferSource(), g = A.createGain(), t = A.currentTime + .02; s.buffer = BUF[f]; s.playbackRate.value = rate; s.connect(g); let last = g;
  if (radio) for (const [type, fr] of [['highpass', 550], ['lowpass', 2600]] as const) { const b = A.createBiquadFilter(); b.type = type; b.frequency.value = fr; last.connect(b); last = b; }
  last.connect(dry(vol * (radio ? 1.3 : 1), dist, pan)); g.gain.setValueAtTime(1, t + dur - .08); g.gain.linearRampToValueAtTime(0, t + dur); s.start(t); s.stop(t + dur + .02); talking[id] = { s, g };
  s.onended = () => { if (talking[id]?.s !== s) return; delete talking[id]; if (radio) play('radioEnd', .18, dist, pan, { fall: 32 }); };
}
// calou no meio da fala
export function hushSfx(id) { const v = talking[id]; if (!v) return; delete talking[id]; const t = A.currentTime; v.g.gain.cancelScheduledValues(t); v.g.gain.setValueAtTime(1, t); v.g.gain.linearRampToValueAtTime(0, t + .06); v.s.stop(t + .08); }

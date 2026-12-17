// Furtividade: quanta luz cai num ponto, mato alto, lanterna e quanto disso esconde (ou entrega) quem está ali.
// O servidor usa em server/ai/Senses.js; a fase e o cliente usam isGrass/ROCK. Postura (agachado, deitado) fica em Senses.
import { clamp } from './math.js';

// dark: quanto o escuro total encurta a visão do inimigo; nook: agachado num canto escuro, atrás de algo;
// grass: agachado ou deitado no mato; tall: de pé no mato; rustle: andando nele
export const HIDE = { dark: .55, nook: .75, grass: .35, tall: .85, rustle: 1.5, min: 1.1 };
// shine: quanto quem está de lanterna acesa aparece mais no escuro; see: de que distância a luz é notada por quem olha para ela;
// beam e half: alcance e meio ângulo do facho que, batendo no inimigo, chama a atenção mesmo de costas; every: s entre avisos
export const LAMP = { shine: .45, see: 26, beam: 15, half: .5, every: 2.5 };
// pedra: quantas cabem, alcance do barulho e intervalo entre arremessos
export const ROCK = { start: 3, max: 6, noise: 13, cd: .45 };
// bala batendo: até onde se ouve, conforme o material (o disparo tem o alcance dele, na arma). near: a esta distância, e sem parede no meio,
// não é só barulho: é perigo. every e merge: rajada e chumbo no mesmo lugar contam como uma batida só
export const IMPACT = { r: { metal: 13, sheet: 14, chain: 10, glass: 13, wood: 9, floor: 7, flesh: 6 }, def: 10, near: 5, every: .12, merge: 2 };
export const impactNoise = m => IMPACT.r[m] ?? IMPACT.def;

// o que dá para arremessar para distrair (nada aqui explode). A posição na lista vai pela rede.
//   bag: campo em PlayerSession; me: posição em S.me; m: material do som; dmg: em quem for atingido
//   smash: quebra na primeira batida e some; rings: quantas batidas fazem barulho (a lata vai quicando)
export const THROWS = [
  { id: 'rock', n: 'Pedra', ns: 'Pedras', bag: 'rocks', me: 33, max: ROCK.max, start: ROCK.start, noise: ROCK.noise, m: 'stone', dmg: 5, rings: 1, bounce: .35 },
  { id: 'bottle', n: 'Garrafa', ns: 'Garrafas', bag: 'bottles', me: 35, max: 4, start: 0, noise: 17, m: 'glass', dmg: 12, rings: 1, bounce: 0, smash: true },
  { id: 'can', n: 'Lata', ns: 'Latas', bag: 'cans', me: 36, max: 6, start: 0, noise: 11, m: 'metal', dmg: 3, rings: 3, bounce: .55 }
];
export const throwable = id => THROWS.find(t => t.id === id);

// claridade do céu (0 breu .. 1 dia claro), conforme a hora e o clima
const SKY = [[0, .12], [4.5, .12], [6.5, .7], [8, 1], [16.5, 1], [17.5, .85], [19.5, .4], [21, .12], [24, .12]], WX = { clear: 1, wet: 1, fog: .9, rain: .8, storm: .7 };
export function skyLight(hour, weather) {
  const i = Math.max(1, SKY.findIndex(([h]) => hour <= h)), [h0, v0] = SKY[i - 1], [h1, v1] = SKY[i]; return (v0 + (v1 - v0) * clamp((hour - h0) / (h1 - h0), 0, 1)) * (WX[weather] || 1);
}
const roomAt = (rooms, x, z, y) => (rooms || []).find(r => Math.abs(x - r.x) < r.w / 2 && Math.abs(z - r.z) < r.d / 2 && y >= (r.y || 0) - .3 && y < r.h);
// luz no ponto: céu (dentro de casa entra menos), postes de pé e fogo. A luz de fora não ilumina quem está dentro, nem o contrário
export function lightAt(W, x, y, z, env) {
  const rooms = W.level.rooms, room = roomAt(rooms, x, z, y); let v = skyLight(env[0], env[1]) * (room ? .5 : 1);
  const lit = (sx, sz, range, k) => { const d = Math.hypot(sx - x, sz - z); if (d < range && roomAt(rooms, sx, sz, y) === room) v = Math.max(v, k * (1 - (d / range) ** 2)); };
  for (const o of W.obs) if (o.t === 'lamp' && !o.dead) lit(o.x, o.z, 11, 1);
  for (const o of W.obs) if (o.light && !o.dead) { if (o.light.type === 'directional') v = Math.max(v, Math.min(1, o.light.intensity * .4)); else lit(o.x, o.z, o.light.range, Math.min(1, o.light.intensity)); }
  for (const f of W.fires) lit(f.x, f.z, 4 + 4 * Math.min(1, f.s || .5), .9);
  return clamp(v, 0, 1);
}
// mato: canteiro de mato alto (retângulo) ou arbusto da decoração (círculo)
export const isGrass = d => d.k === 'tall_grass' || d.k === 'bush';
export const inGrass = (list, x, y, z) => list.some(d => Math.abs((d.y || 0) - y) < .8 && (d.k === 'bush' ? Math.hypot(d.x - x, d.z - z) < .85 * (d.s || 1) : Math.abs(d.x - x) < d.w / 2 && Math.abs(d.z - z) < d.d / 2));
// fator no alcance de visão do inimigo: 1 normal, menor escondido, maior que 1 de lanterna acesa no escuro
export function exposure({ light, grass, low, nook, moving, lamp }) {
  const dark = 1 - light; if (lamp) return 1 + LAMP.shine * dark;
  let k = 1 - HIDE.dark * dark; if (low && nook) k *= 1 - (1 - HIDE.nook) * dark;
  if (grass) k *= low ? Math.min(1, HIDE.grass * (moving ? HIDE.rustle : 1)) : HIDE.tall; return k;
}

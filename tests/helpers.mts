// Utilitários dos testes: cria uma partida sem rede e um jogador falso que envia entradas.
import { Game } from '../server/Game.js';
import { objDefaults } from '../shared/props.js';
import { setupInteract } from '../shared/interactables.js';

// prop solto, como a fase criaria
export const buildObs0 = o => setupInteract(objDefaults(o));

export function makeGame(level) {
  const io = { emit() { }, to() { return this; } };
  if (level) process.env.LEVEL = level;
  const g = new Game(io), events = {};
  const sock = { id: 'test', emit(t, d) { if (t === 's') for (const e of d.e) events[e[0]] = (events[e[0]] || 0) + 1; } };
  const p = g.join(sock, 'Teste');
  let seq = 0;
  const step = (inp = {}, n = 1) => { for (let i = 0; i < n; i++) { p.pushInput({ s: ++seq, dt: 1 / 30, mx: 0, mz: 0, a: Math.PI, ...inp }); g.tick(1 / 30); } };
  return { g, p, events, step, get c() { return p.char; } };
}
let fails = 0;
export function check(name, ok, info = '') { console.log(`${ok ? 'ok  ' : 'FALHOU'} ${name} ${info}`); if (!ok) fails++; }
export function done() { if (fails) { console.log(`${fails} falha(s)`); process.exitCode = 1; } else console.log('tudo certo'); }

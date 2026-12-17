// Sessão de um jogador conectado: conexão, nome, cor, entradas pendentes, inventário e placar.
// O corpo no mundo é um Character (this.char), recriado a cada respawn.
import { Inventory } from './Inventory.js';
import { PI } from '../../shared/math.js';
import { BAG } from '../../shared/bag.js';

const clamp1 = v => Math.max(-1, Math.min(1, +v || 0));
const num = (v, lo, hi) => typeof v === 'number' && Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : undefined;

export class PlayerSession {
  constructor(id, sock, name, col) {
    this.id = id; this.sock = sock; this.col = col; this.seq = 0; this.kills = 0;
    this.name = String(name || 'Jogador').replace(/[^\p{L}\p{N} _-]/gu, '').slice(0, 16) || 'Jogador';
    this.char = null; this.resetLoadout();
  }
  // estado de quem acabou de nascer
  resetLoadout() {
    this.inventory = new Inventory(); this.grenCd = 0; for (const t of Object.values(BAG)) this[t.bag] = t.start;   // meds, gren, rocks, bottles, cans
    this.heal = 0;   // segundos de curativo já feitos (0: não está se curando)
    this.fireLock = false; this.melCd = 0;
    this.inputs = []; this.firing = false; this.respawn = 0; this.regenT = 0; this.aim = PI; this.bank = 0;
  }
  get alive() { return this.char && !this.char.dead; }
  toast(t) { this.sock.emit('toast', t); }
  // entrada do cliente (validada): fica na fila até o próximo tick
  pushInput(a) {
    if (!a || typeof a !== 'object' || this.inputs.length > 40) return;
    this.inputs.push({ s: a.s | 0, dt: Math.min(.1, Math.max(0, +a.dt || 0)), mx: clamp1(a.mx), mz: clamp1(a.mz), a: Number.isFinite(+a.a) ? +a.a : 0, f: !!a.f, r: !!a.r, c: !!a.c, pr: !!a.pr, l: !!a.l, sp: !!a.sp, sl: !!a.sl, th: clamp1(a.th), st: clamp1(a.st), hb: !!a.hb, h: num(a.h, .05, 1.9), ph: num(a.ph, -8, 4), pd: num(a.pd, .5, 60) });
  }
}

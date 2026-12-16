// Memória de um NPC (ou de um esquadrão): o que ele acha que sabe de cada personagem, que pode estar velho ou errado.
// Registro: { id, ch, x, y, z, t, src, conf, visible, checked, from }
//   src      'visao' | 'audicao' | 'comunicacao'     conf   confiança no instante t (cai com o tempo)
//   visible  está sendo visto agora                   checked  alguém foi lá e não achou ninguém
// "ch" só serve para mirar em quem está visível: fora disso, valem x e z do registro.
export const STALE = .35, FORGET = .06;

export class Memory {
  constructor(persist = 8) { this.persist = persist; this.map = new Map(); }
  get(id) { return this.map.get(id); }
  conf(r, now) { return r.visible ? 1 : r.conf * Math.exp(-Math.max(0, now - r.t) / this.persist); }
  // registra uma observação. Vence a mais confiável agora; o que se vê com os próprios olhos nunca é trocado por relato
  put(o, now) {
    const r = this.map.get(o.id);
    if (r && o.src !== 'visao' && (r.visible || o.t < r.t || o.conf * Math.exp(-(now - o.t) / this.persist) < this.conf(r, now) * .6)) return null;
    const n = { visible: false, checked: false, y: 0, from: 0, ...o }; n.vx = r && o.src === 'visao' && now - r.t < 1 ? (o.x - r.x) / Math.max(.05, now - r.t) : 0; n.vz = r && o.src === 'visao' && now - r.t < 1 ? (o.z - r.z) / Math.max(.05, now - r.t) : 0;
    this.map.set(o.id, n); return n;
  }
  // deixou de ver: a posição congela onde estava
  lose(id, now) { const r = this.map.get(id); if (r && r.visible) { r.visible = false; r.t = now; r.conf = 1; } return r; }
  forget(id) { this.map.delete(id); }
  // descarta o que já não vale nada e quem se sabe morto
  expire(now) { for (const [id, r] of this.map) if (this.conf(r, now) < FORGET || r.ch?.dead && r.visible) this.map.delete(id); }
  stale(r, now) { return this.conf(r, now) < STALE; }
  *[Symbol.iterator]() { yield* this.map.values(); }
  get size() { return this.map.size; }
}

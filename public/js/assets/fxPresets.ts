// Efeitos contínuos que um ponto do JSON pode ligar ("fx": "fumaca"). O jogo e o editor leem daqui.
//   rate: partículas por segundo; add: soma luz (fogo, faísca); v/r: velocidade média e variação [x, y, z]; s: tamanho inicial e final
export const FX_PRESETS = {
  fumaca: { rate: 7, life: [1.6, 2.8], v: [0, .9, 0], r: [.25, .3, .25], s: [.25, 1.1], c0: [.32, .32, .34], c1: [.12, .12, .13], a: .5, drag: .5, g: -.25 },
  vapor: { rate: 5, life: [1.2, 2], v: [0, .7, 0], r: [.15, .2, .15], s: [.15, .7], c0: [.8, .82, .86], c1: [.5, .52, .56], a: .3, drag: .6, g: -.1 },
  fogo: { rate: 24, add: true, life: [.3, .6], v: [0, 1.8, 0], r: [.25, .5, .25], s: [.4, .1], c0: [1, .75, .3], c1: [.9, .2, .05], a: .9, drag: 1, g: 0 },
  faiscas: { rate: 9, add: true, life: [.3, .7], v: [0, 1.2, 0], r: [1.2, 1, 1.2], s: [.07, .03], c0: [1, .95, .7], c1: [1, .5, .15], a: 1, drag: .3, g: 7 },
  goteira: { rate: 3, life: [.6, .8], v: [0, -.2, 0], r: [.03, .05, .03], s: [.06, .05], c0: [.5, .65, .8], c1: [.4, .55, .7], a: .8, drag: 0, g: 9 }
};
export const FX_NAMES = Object.keys(FX_PRESETS);
// emite as partículas do intervalo dt. emit(preset, pos, vel, vida)
const R = (a, b) => a + Math.random() * (b - a);
export function runFx(k, dt, emit) {
  const p = FX_PRESETS[k.fx]; if (!p) return; k.acc = (k.acc || 0) + dt * p.rate * (k.rate || 1); const z = k.size || 1;
  for (let n = 0; k.acc >= 1 && n < 8; n++) { k.acc -= 1; emit(p, p.v.map((v, i) => v + R(-p.r[i], p.r[i])), R(...p.life), z); } if (k.acc > 1) k.acc = 0;
}

// Encaixe magnético: aproxima a caixa que está sendo movida das bordas e dos centros das vizinhas, e devolve as guias a
// desenhar. Trabalha no plano do chão, com caixas { x0, x1, z0, z1, wall }, e não conhece nem a cena nem o documento.
// wall: peça de parede. Entre duas paredes o que vale é a linha central da espessura, para a quina fechar como no jogo.
export const snapTo = (v, step) => step > 0 ? Math.round(v / step) * step : v;
const THIN = .5, NEAR = 4;   // até que espessura a linha central de uma parede substitui as bordas; a que distância uma vizinha ainda atrai (m)
const linesOf = (b, a, joint) => { const p = b[a + '0'], q = b[a + '1'], c = (p + q) / 2; return joint && q - p <= THIN ? [[c, 'axis']] : [[p, 'lo'], [q, 'hi'], [c, 'mid']]; };
const gap = (a, b, k) => Math.max(0, b[k + '0'] - a[k + '1'], a[k + '0'] - b[k + '1']);

function best(box, others, axis, reach, only) {
  const cross = axis === 'x' ? 'z' : 'x'; let r = null;
  for (const o of others) {
    const far = gap(box, o, cross); if (far > NEAR || gap(box, o, axis) > reach) continue;
    const joint = !!(box.wall && o.wall);
    for (const [v, k] of linesOf(box, axis, joint && !only)) {
      if (only && k !== only) continue;
      for (const [t, j] of linesOf(o, axis, joint)) {
        if ((k === 'mid') !== (j === 'mid')) continue;
        const d = t - v; if (Math.abs(d) > reach) continue;
        // encostar lado com lado vale mais que alinhar, e vizinha próxima vale mais que distante
        const abut = k === 'axis' || j === 'axis' || k === 'lo' && j === 'hi' || k === 'hi' && j === 'lo', cost = Math.abs(d) + reach * (far * .08 + (abut ? 0 : .12) + (k === 'mid' ? .1 : 0));
        if (!r || cost < r.cost - 1e-9) r = { d, cost, at: t, o };
      }
    }
  }
  return r;
}
// reach: distância máxima em metros. axes: eixos que podem encaixar. edge: { x: 'lo' | 'hi' } = só essa borda se move (redimensionar)
export function magnet(box, others, reach, { axes = 'xz', edge = {} } = {}) {
  const out = { dx: 0, dz: 0, x: false, z: false, guides: [] }, hits = {};
  for (const a of axes) { const h = best(box, others, a, reach, edge[a]); if (h) { out['d' + a] = h.d; out[a] = true; hits[a] = h; } }
  const fixed = edge.x || edge.z, b = fixed ? box : { x0: box.x0 + out.dx, x1: box.x1 + out.dx, z0: box.z0 + out.dz, z1: box.z1 + out.dz };
  for (const a in hits) { const c = a === 'x' ? 'z' : 'x', { at, o } = hits[a]; out.guides.push({ axis: a, at, from: Math.min(b[c + '0'], o[c + '0']), to: Math.max(b[c + '1'], o[c + '1']) }); }
  return out;
}

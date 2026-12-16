// Visual de cada prop (obstáculo) do servidor, montado com modelos prontos.
import { S } from '../core/state.js';
import { rng } from '/shared/core.js';
import { buildProp } from './propModels.js';
import { buildGadget, padlock } from '../story/gadgets.js';

function buildObs(a) {
  const [id, x, z, w, d, h, t, vs, y0 = 0, ax = 0, dir = 0, open = 0, hinge = 0, m = 'solid', rot = 0, on = 0, use = 0, model = 0, lock = 0, label = 0, tint = 0] = a, r0 = rng(vs), L = [];
  const o = { id, x, z, w, d, h, t, y0, ax, dir, open: !!open, hinge, m, rot, on, use, model, lock, label, tint, meshes: L };
  if (t === 'gadget') buildGadget(o, L);   // peça da narrativa (public/js/story/gadgets.js)
  else buildProp(o, L, r0);
  if (lock) padlock(o);
  S.obsMap.set(id, o); S.obsList.push(o); return o;
}

export { buildObs };

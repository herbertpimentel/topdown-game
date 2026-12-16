// Tipos de objeto do cenário (props), descritos por COMPONENTES de dados.
// O comportamento não fica espalhado em "if (o.t === ...)": os sistemas leem estes componentes.
//
//   material, hp   -> Destructible: vida e material (ver materials.js)
//   noVault        -> não dá para escalar (paredes, portas, postes...)
//   seeThrough     -> deixa ver através (vidro, alambrado)
//   shootThrough   -> a bala atravessa (alambrado)
//   walkable       -> não bloqueia, é chão (escada)
//   cover: false   -> a IA não usa como abrigo
//   flammable      -> pega fogo com explosão ou fogo perto
//   ignitesBelow   -> começa a queimar quando a vida cai abaixo disso
//   burnDamage     -> dano por tique enquanto queima
//   explosive      -> explode ao ser destruído { r, dmg, scale, delay }
//   cookOff        -> dano que leva de fogo próximo (tambor esquenta e explode)
//   fireOnDestroy  -> deixa fogo no chão { t, s }
//   leavesWreck    -> vira carcaça (novo prop 'wreck')
//   interactable   -> o jogador usa com E: nome em INTERACTABLES (interactables.js); o prefab pode trocar com 'use'
export const PROPS = {
  crate: { material: 'wood', hp: 90, flammable: true },
  shelf: { material: 'metal', hp: 220, flammable: true },
  cooler: { material: 'metal', hp: 160, interactable: 'cooler' },
  furniture: { material: 'wood', hp: 90, flammable: true },
  barrier: { material: 'concrete', hp: 240 },
  car: { material: 'metal', hp: 320, flammable: true, ignitesBelow: 160, burnDamage: 12, explosive: { r: 5.5, dmg: 150, scale: 1.5, delay: .05 }, fireOnDestroy: { t: 8, s: 1.2 }, leavesWreck: true, interactable: 'car' },
  barrel: { material: 'sheet', hp: 18, cover: false, cookOff: 40, explosive: { r: 4.2, dmg: 120, scale: 1.1, delay: .06 } },
  pump: { material: 'metal', hp: 120, explosive: { r: 5.5, dmg: 150, scale: 1.5, delay: .08 }, fireOnDestroy: { t: 14, s: 1.3 } },
  door: { material: 'wood', hp: 140, noVault: true, cover: false, interactable: 'door' },
  pillar: { material: 'concrete', hp: 420, noVault: true },
  wall: { material: 'brick', hp: 260, noVault: true, cover: false },
  cwall: { material: 'concrete', hp: 420, noVault: true, cover: false },
  window: { material: 'glass', hp: 12, noVault: true, seeThrough: true, cover: false },
  fence: { material: 'chain', hp: 120, noVault: true, seeThrough: true, shootThrough: true },
  dump: { material: 'sheet', hp: 160, interactable: 'dump' },
  seat: { material: 'sheet', hp: 50 },
  lamp: { material: 'metal', hp: 160, noVault: true },
  bus: { material: 'metal', hp: 700, noVault: true },
  container: { material: 'metal', hp: 1400 },
  rail: { material: 'metal', hp: 90, noVault: true, cover: false },
  tree: { material: 'wood', hp: 260, noVault: true },
  roadblock: { material: 'sheet', hp: 70 },
  cache: { material: 'solid', cover: false, interactable: 'cache' },
  gadget: { material: 'solid', cover: false, noVault: true },   // peças da narrativa: teclado, alavanca, bilhete (o prefab diz qual com 'use')
  stairs: { material: 'solid', walkable: true, cover: false },
  plat: { material: 'solid', cover: false },
  bldg: { material: 'solid', noVault: true },
  awning: { material: 'solid' }, wreck: { material: 'solid' }, porch: { material: 'solid' }
};
export const propType = o => PROPS[o.t] || PROPS.awning;

// aplica material e vida padrão do tipo num prop novo (o prefab ou a fase podem sobrescrever)
export function objDefaults(o) {
  const T = PROPS[o.t] || { material: 'solid' };
  if (!o.m) o.m = T.material;
  if (o.hp === undefined) o.hp = o.m === 'solid' || !T.hp ? Infinity : T.hp;
  return o;
}
// parede longa vira segmentos nos tamanhos dos módulos (2 m e, no fim, 1 m); cada pedaço quebra sozinho. Comprimento
// quebrado (fora da grade) é diluído em todos
export function segments(x, z, w, d, len = 2) {
  const along = w >= d, L = along ? w : d, n = Math.max(1, Math.round(L)), k = L / n, out = []; let at = -L / 2;
  for (let left = n; left > 0;) { const u = Math.min(left, len), s = u * k, c = at + s / 2; out.push(along ? [x + c, z, s, d] : [x, z + c, w, s]); at += s; left -= u; }
  return out;
}

// Tipos de objeto do cenário (props), descritos por COMPONENTES de dados.
// O comportamento não fica espalhado em "if (o.t === ...)": os sistemas leem estes componentes.
//
//   material, hp   -> Destructible: vida e material (ver materials.js)
//   noVault        -> não dá para escalar (paredes, portas, postes...)
//   noStep         -> topo fino: não dá para passar de um caixote para cima dele
//   ledge          -> beirada suspensa que dá para alcançar por baixo e subir (sacada, mezanino)
//   density        -> kg/m³: dá para empurrar, e o peso define a velocidade (ver carry.js); sem isso é fixo
//   carry          -> se for leve, dá para pegar com E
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
//   ram            -> velocidade (m/s) com que um carro o derruba e segue em frente; sem isso o carro bate e para (com density
//                     e espaço para onde ir, ele é arremessado em vez de quebrar: shove, em vehicle.js)
//   falls          -> destruído, tomba em vez de sumir: 'post' cai inteiro, 'panel' deita para o lado fino (public/js/world/knocked.js)
//   drivable       -> dá para entrar e dirigir (parte com seat em interactables.js; física em vehicle.js)
//   ghost          -> não ocupa espaço nenhum: nem chão, nem obstáculo (cabo)
//   interactable   -> o jogador usa com E: nome em INTERACTABLES (interactables.js); o prefab pode trocar com 'use'
export const PROPS = {
  crate: { density: 45, carry: true, material: 'wood', hp: 90, ram: 6, flammable: true },
  shelf: { material: 'metal', hp: 220, ram: 9, flammable: true, falls: 'panel' },
  cooler: { density: 70, material: 'metal', hp: 160, ram: 8, interactable: 'cooler' },
  asset: { material: 'wood', hp: 120, ram: 6 },   // modelo próprio do projeto (ver defineAsset em prefabs.js)
  furniture: { density: 100, material: 'wood', hp: 90, ram: 5, flammable: true },
  barrier: { material: 'concrete', hp: 240 },
  car: { material: 'metal', hp: 320, flammable: true, ignitesBelow: 160, burnDamage: 12, explosive: { r: 5.5, dmg: 150, scale: 1.5, delay: .05 }, fireOnDestroy: { t: 8, s: 1.2 }, leavesWreck: true, drivable: true, interactable: 'car' },
  barrel: { density: 110, carry: true, material: 'sheet', hp: 18, ram: 4, cover: false, cookOff: 40, explosive: { r: 4.2, dmg: 120, scale: 1.1, delay: .06 } },
  pump: { material: 'metal', hp: 120, explosive: { r: 5.5, dmg: 150, scale: 1.5, delay: .08 }, fireOnDestroy: { t: 14, s: 1.3 } },
  door: { material: 'wood', hp: 140, ram: 6, noVault: true, cover: false, interactable: 'door' },
  pillar: { material: 'concrete', hp: 420, noVault: true },
  wall: { noStep: true, material: 'brick', hp: 260, noVault: true, cover: false },
  cwall: { noStep: true, material: 'concrete', hp: 420, noVault: true, cover: false },
  window: { noStep: true, material: 'glass', hp: 12, ram: 4, noVault: true, seeThrough: true, cover: false },
  fence: { noStep: true, material: 'chain', hp: 120, ram: 7, noVault: true, seeThrough: true, shootThrough: true, falls: 'panel' },
  dump: { density: 80, material: 'sheet', hp: 160, ram: 10, interactable: 'dump' },
  seat: { density: 40, carry: true, material: 'sheet', hp: 50, ram: 4 },
  lamp: { material: 'metal', hp: 160, ram: 6, noVault: true, falls: 'post' },
  bus: { material: 'metal', hp: 700, noVault: true },
  container: { material: 'metal', hp: 1400 },
  rail: { material: 'metal', hp: 90, ram: 7, noVault: true, cover: false, falls: 'panel' },
  tree: { material: 'wood', hp: 260, ram: 20, noVault: true, falls: 'post' },
  roadblock: { density: 30, material: 'sheet', hp: 70, ram: 3 },
  cache: { material: 'solid', cover: false, interactable: 'cache' },
  gadget: { material: 'solid', cover: false, noVault: true },   // peças da narrativa: teclado, alavanca, bilhete (o prefab diz qual com 'use')
  stairs: { material: 'solid', walkable: true, cover: false },
  plat: { material: 'solid', cover: false, ledge: true },
  beam: { material: 'solid', cover: false, ledge: true },        // viga, prancha: estreita, anda-se por cima equilibrando
  post: { material: 'solid', cover: false, noVault: true },      // mastro do cabo
  cable: { material: 'solid', cover: false, noVault: true, walkable: true, ghost: true },   // tirolesa: h é a ponta alta, y0 a baixa (ver cableEnds em traverse.js)
  ladder: { material: 'solid', cover: false, noVault: true, walkable: true, ghost: true },  // escada vertical: ax e dir dizem de que lado se sobe (ver LADDER em traverse.js)
  water: { material: 'solid', cover: false, noVault: true, walkable: true },                // piscina, canal: y0 é o fundo (negativo), h = 0 (ver WATER em physics.js)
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

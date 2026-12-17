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
// Classes de comportamento reutilizáveis. Um tipo combina estas classes e ajusta
// somente os valores em que difere. A ordem resolve conflitos entre classes.
export const OBJECT_TRAITS: Record<string, any> = {
  destrutivel: {"material": "wood", "hp": 90},
  indestrutivel: {"material": "solid"},
  arrastavel: {"density": 80},
  carregavel: {"density": 40, "carry": true},
  explosivo: {"explosive": {"r": 4.2, "dmg": 120, "scale": 1.1, "delay": 0.06}},
  inflamavel: {"flammable": true},
  escalavel: {"noVault": false},
  nao_escalavel: {"noVault": true},
  transparente: {"seeThrough": true},
  atravessavel: {"shootThrough": true},
  interagivel: {"interactable": "cache"},
  transitavel: {"walkable": true},
  fantasma: {"ghost": true},
  beirada: {"ledge": true},
  sem_cobertura: {"cover": false},
  topo_fino: {"noStep": true},
  dirigivel: {"drivable": true},
  tombavel: {"falls": "panel"},
 };

// Definições dos objetos existentes: modelo/tipo visual separado da composição.
export const OBJECT_PRESETS: Record<string, any> = {
  crate: { classes: ["destrutivel", "carregavel", "inflamavel"], components: {"density": 45, "ram": 6} },
  shelf: { classes: ["destrutivel", "inflamavel", "tombavel"], components: {"material": "metal", "hp": 220, "ram": 9} },
  cooler: { classes: ["destrutivel", "arrastavel", "interagivel"], components: {"density": 70, "material": "metal", "hp": 160, "ram": 8, "interactable": "cooler"} },
  asset: { classes: ["destrutivel"], components: {"hp": 120, "ram": 6} },
  furniture: { classes: ["destrutivel", "arrastavel", "inflamavel"], components: {"density": 100, "ram": 5} },
  barrier: { classes: ["destrutivel"], components: {"material": "concrete", "hp": 240} },
  car: { classes: ["destrutivel", "inflamavel", "explosivo", "dirigivel", "interagivel"], components: {"material": "metal", "hp": 320, "ignitesBelow": 160, "burnDamage": 12, "explosive": {"r": 5.5, "dmg": 150, "scale": 1.5, "delay": 0.05}, "fireOnDestroy": {"t": 8, "s": 1.2}, "leavesWreck": true, "interactable": "car"} },
  barrel: { classes: ["destrutivel", "carregavel", "explosivo", "sem_cobertura"], components: {"density": 110, "material": "sheet", "hp": 18, "ram": 4, "cookOff": 40} },
  pump: { classes: ["destrutivel", "explosivo"], components: {"material": "metal", "hp": 120, "explosive": {"r": 5.5, "dmg": 150, "scale": 1.5, "delay": 0.08}, "fireOnDestroy": {"t": 14, "s": 1.3}} },
  door: { classes: ["destrutivel", "nao_escalavel", "interagivel", "sem_cobertura"], components: {"hp": 140, "ram": 6, "interactable": "door"} },
  pillar: { classes: ["destrutivel", "nao_escalavel"], components: {"material": "concrete", "hp": 420} },
  wall: { classes: ["destrutivel", "nao_escalavel", "topo_fino", "sem_cobertura"], components: {"material": "brick", "hp": 260} },
  cwall: { classes: ["destrutivel", "nao_escalavel", "topo_fino", "sem_cobertura"], components: {"material": "concrete", "hp": 420} },
  window: { classes: ["destrutivel", "nao_escalavel", "topo_fino", "transparente", "sem_cobertura"], components: {"material": "glass", "hp": 12, "ram": 4} },
  fence: { classes: ["destrutivel", "nao_escalavel", "topo_fino", "transparente", "atravessavel", "tombavel"], components: {"material": "chain", "hp": 120, "ram": 7} },
  dump: { classes: ["destrutivel", "arrastavel", "interagivel"], components: {"material": "sheet", "hp": 160, "ram": 10, "interactable": "dump"} },
  seat: { classes: ["destrutivel", "carregavel"], components: {"material": "sheet", "hp": 50, "ram": 4} },
  lamp: { classes: ["destrutivel", "nao_escalavel", "tombavel"], components: {"material": "metal", "hp": 160, "ram": 6, "falls": "post"} },
  bus: { classes: ["destrutivel", "nao_escalavel"], components: {"material": "metal", "hp": 700} },
  container: { classes: ["destrutivel"], components: {"material": "metal", "hp": 1400} },
  rail: { classes: ["destrutivel", "nao_escalavel", "tombavel", "sem_cobertura"], components: {"material": "metal", "ram": 7} },
  tree: { classes: ["destrutivel", "nao_escalavel", "tombavel"], components: {"hp": 260, "ram": 20, "falls": "post"} },
  roadblock: { classes: ["destrutivel", "arrastavel"], components: {"density": 30, "material": "sheet", "hp": 70, "ram": 3} },
  cache: { classes: ["indestrutivel", "interagivel", "sem_cobertura"], components: {} },
  gadget: { classes: ["indestrutivel", "nao_escalavel", "sem_cobertura"], components: {} },
  stairs: { classes: ["indestrutivel", "transitavel", "sem_cobertura"], components: {} },
  plat: { classes: ["indestrutivel", "beirada", "sem_cobertura"], components: {} },
  beam: { classes: ["indestrutivel", "beirada", "sem_cobertura"], components: {} },
  post: { classes: ["indestrutivel", "nao_escalavel", "sem_cobertura"], components: {} },
  cable: { classes: ["indestrutivel", "nao_escalavel", "transitavel", "fantasma", "sem_cobertura"], components: {} },
  ladder: { classes: ["indestrutivel", "nao_escalavel", "transitavel", "fantasma", "sem_cobertura"], components: {} },
  water: { classes: ["indestrutivel", "nao_escalavel", "transitavel", "sem_cobertura"], components: {} },
  bldg: { classes: ["indestrutivel", "nao_escalavel"], components: {} },
  awning: { classes: ["indestrutivel"], components: {} },
  wreck: { classes: ["indestrutivel"], components: {} },
  porch: { classes: ["indestrutivel"], components: {} },
  light: { classes: ["indestrutivel", "transitavel", "fantasma", "sem_cobertura"], components: {} },
};
const compose = (classes, components = {}) => {
  const result: any = {};
  for (const id of classes) Object.assign(result, OBJECT_TRAITS[id]);
  return Object.assign(result, components);
};
// Compatibilidade: os sistemas existentes continuam lendo os componentes resolvidos.
export const PROPS = Object.fromEntries(Object.entries<any>(OBJECT_PRESETS).map(([id, p]) => [id, compose(p.classes, p.components)]));
export const OBJECT_CLASSES: Record<string, any> = { ...PROPS, ...OBJECT_TRAITS };
const COMPONENTS = ['material', 'hp', 'density', 'carry', 'noVault', 'noStep', 'ledge', 'seeThrough', 'shootThrough', 'walkable', 'cover', 'flammable', 'ignitesBelow', 'burnDamage', 'explosive', 'cookOff', 'fireOnDestroy', 'leavesWreck', 'ram', 'falls', 'drivable', 'ghost', 'interactable'];
export function objectType(t, classes = [], components = {}, disabled = []) {
  if (!Array.isArray(classes) || !Array.isArray(disabled) || !components || typeof components !== 'object' || Array.isArray(components)) throw new Error('Composição de objeto inválida.');
  const result: any = { ...(PROPS[t] || PROPS.awning) };
  for (const id of classes) {
    if (typeof id !== 'string' || !Object.hasOwn(OBJECT_CLASSES, id)) throw new Error(`Classe de objeto desconhecida: ${id}`);
    Object.assign(result, OBJECT_CLASSES[id]);
  }
  for (const [key, value] of Object.entries(components)) {
    if (!COMPONENTS.includes(key)) throw new Error(`Componente de objeto desconhecido: ${key}`);
    const base = result[key];
    result[key] = value && typeof value === 'object' && !Array.isArray(value) && base && typeof base === 'object' ? { ...base, ...value } : value;
  }
  const off: any = { destrutivel: { hp: Infinity }, indestrutivel: { material: 'wood', hp: 90 }, arrastavel: { density: 0 }, carregavel: { carry: false }, explosivo: { explosive: false }, inflamavel: { flammable: false }, escalavel: { noVault: true }, nao_escalavel: { noVault: false }, transparente: { seeThrough: false }, atravessavel: { shootThrough: false }, interagivel: { interactable: false }, transitavel: { walkable: false }, fantasma: { ghost: false }, beirada: { ledge: false }, sem_cobertura: { cover: true }, topo_fino: { noStep: false }, dirigivel: { drivable: false }, tombavel: { falls: false } };
  for (const id of disabled) { if (!Object.hasOwn(off, id)) throw new Error(`Classe de objeto desconhecida: ${id}`); Object.assign(result, off[id]); }
  return result;
}
export const propType = o => o.objectType || PROPS[o.t] || PROPS.awning;

// aplica material e vida padrão do tipo num prop novo (o prefab ou a fase podem sobrescrever)
export function objDefaults(o) {
  const T = propType(o);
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

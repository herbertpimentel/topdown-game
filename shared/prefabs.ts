// Prefabs: objetos reutilizáveis para montar fases (base do futuro editor de fases).
// Uma fase é só dados: uma lista de [nomeDoPrefab, x, z, opções]. O mesmo prefab serve em qualquer fase.
// Opções comuns: rot (0..3, giros de 90°), angle (graus além de rot), tilt ([x, z] em graus, ver tilt.js), y (altura da base), w/d/h (tamanho), m (material), hp (vida).
// Objetos que abrem com E (carros, móveis, caçamba; ver interactables.js) aceitam também:
//   loot   o que tem dentro: nome de uma tabela de CONTAINERS (items.js) para todas as partes, { parte: tabela } ou false (vazio)
//   open   partes que já começam abertas: ['porta_malas', 'porta_fe']
//   use    troca a definição do interagível; model: qual carro do kit; flip: false = frente fixa (senão o carro é sorteado)
// Para a narrativa (server/story), qualquer objeto aceita:
//   sid    nome do objeto na história ('porta_farmacia'); é por ele que o capítulo diz o que acontece
//   lock   trancado: { item: 'chave', take: true } ou { flag: 'nome' }, com msg (o que aparece para quem tenta). Não abre nem quebra
//   label, tint   nome na tela e cor da peça (alavanca vermelha)
// Prefabs compostos (loja, ônibus, delegacia...) são listas de peças com posição relativa ao centro deles.
// room: { x, z, w, d, h } num composto = ambiente fechado: ganha telhado, que some para quem está dentro (public/js/world/roofs.js).
import { rng } from './math.js';
import { objDefaults, objectType, segments } from './props.js';
import { VEHICLES, placeCar } from './vehicle.js';
import { apply, isTilted, tiltHalf, tiltMatrix, tiltProp } from './tilt.js';

const P = {};
const def = (name, cat, o) => { P[name] = { cat, ...o }; };

/* ---------- objetos simples (material e vida padrão vêm do tipo, ver OBJ em core.js) ---------- */
def('crate', 'Cobertura', { t: 'crate', w: 2.5, d: 2.2, h: 1.6 });
def('crate_small', 'Cobertura', { t: 'crate', w: 1.3, d: 1.3, h: 1 });
def('crate_tall', 'Cobertura', { t: 'crate', w: 2.2, d: 2, h: 2 });
def('barrier', 'Cobertura', { t: 'barrier', w: 3, d: .6, h: 1 });
def('planter', 'Cobertura', { t: 'barrier', w: 4, d: 4, h: 1 });
def('counter', 'Móveis', { t: 'barrier', w: 3, d: .8, h: 1, m: 'wood', hp: 160 });
def('shelf', 'Móveis', { t: 'shelf', w: 6, d: .8, h: 1.9 });
def('cooler', 'Móveis', { t: 'cooler', w: 2.2, d: 1, h: 2 });
// móveis que abrem (a frente é +z; rot gira)
def('wardrobe', 'Móveis', { t: 'furniture', use: 'wardrobe', w: 1.7, d: .65, h: 2.1, hp: 110 });
def('lockers', 'Móveis', { t: 'furniture', use: 'lockers', w: 1.8, d: .6, h: 2, m: 'sheet', hp: 140 });
def('dresser', 'Móveis', { t: 'furniture', use: 'dresser', w: 1.3, d: .65, h: 1.1 });
def('medicine', 'Móveis', { t: 'furniture', use: 'medicine', w: 1.6, d: .6, h: 2, m: 'sheet', hp: 140 });
def('filing', 'Móveis', { t: 'furniture', use: 'filing', w: .65, d: .7, h: 1.45, m: 'sheet', hp: 110 });
def('desk', 'Móveis', { t: 'furniture', use: 'desk', w: 2, d: .9, h: .9 });
def('safe', 'Móveis', { t: 'furniture', use: 'safe', w: .9, d: .8, h: 1, m: 'metal', hp: 600 });
def('register', 'Móveis', { t: 'furniture', use: 'register', w: .7, d: .6, h: .55, m: 'sheet', hp: 40 });
def('seat', 'Móveis', { t: 'seat', w: .7, d: .7, h: .9 });
def('barrel', 'Explosivos', { t: 'barrel', w: .68, d: .68, h: 1 });
def('pump', 'Explosivos', { t: 'pump', w: 1.1, d: .8, h: 1.5 });
def('car', 'Veículos', { t: 'car', w: 2, d: 4, h: 1.4 });
// o nome do prefab é o do modelo, o do interagível e o da dirigibilidade (VEHICLES, em vehicle.js)
for (const [n, w, d, h] of [['fusca', 2, 4, 1.4], ['kombi', 1.9, 4.3, 1.95], ['picape', 2, 4.6, 1.5], ['furgao', 2.1, 5, 2.3], ['caminhao_bau', 2.4, 7, 3], ['caminhao_carroceria', 2.4, 7, 2.4]]) def(n, 'Veículos', { t: 'car', w, d, h, model: n, use: n, hp: VEHICLES[n].hp });
def('wreck', 'Veículos', { t: 'wreck', w: 2, d: 4, h: .9, fire: 1.1 });
def('police_car', 'Veículos', { t: 'car', w: 2, d: 4, h: 1.4, model: 'car_police', loot: { porta_malas: 'policia' } });
def('wreck_cold', 'Veículos', { t: 'wreck', w: 2, d: 4, h: .9, use: 'wreck' });   // fria: dá para vasculhar
def('container', 'Veículos', { t: 'container', w: 6, d: 2.4, h: 2.6 });
def('dumpster', 'Rua', { t: 'dump', w: 1.8, d: 1, h: 1.3 });
def('burn_bin', 'Rua', { t: 'dump', w: .7, d: .7, h: .9, fire: .5, burnBin: 1 });
def('lamp', 'Rua', { t: 'lamp', w: .3, d: .3, h: 4.2, lamp: 1 });
def('fence', 'Rua', { t: 'fence', w: 4, d: .4, h: 2.3, seg: 4 });   // tomba em painéis de 4 m
def('pillar', 'Estrutura', { t: 'pillar', w: .7, d: .7, h: 4 });
def('wall', 'Estrutura', { t: 'wall', w: 4, d: .3, h: 3.2, seg: 2 });              // tijolo, quebra em pedaços de 2 m
def('wall_concrete', 'Estrutura', { t: 'cwall', w: 4, d: .3, h: 3.2, seg: 2 });   // concreto, bem mais resistente
def('window', 'Estrutura', { t: 'window', w: 2, d: .15, h: 2.6, seg: 2 });        // vidro: dá para ver através, quebra fácil
def('door', 'Estrutura', { t: 'door', w: 1, d: .2, h: 2.6, open: false, hinge: -1 });
def('building', 'Estrutura', { t: 'bldg', w: 10, d: 10, h: 6 });
def('stairs', 'Estrutura', { t: 'stairs', w: 1.2, d: 5, h: 3, ax: 'z', dir: -1 });
def('platform', 'Estrutura', { t: 'plat', w: 4, d: 5, h: 3, y0: 2.7 });
def('rail', 'Estrutura', { t: 'rail', w: 4, d: .2, h: 1, y0: 0 });
def('porch', 'Estrutura', { t: 'porch', w: 8, d: 2.5, h: .4 });
/* ---------- travessia ---------- */
def('beam', 'Travessia', { t: 'beam', w: 6, d: .35, h: 3, y0: 2.8 });                  // viga: h é onde se pisa
def('cable_post', 'Travessia', { t: 'post', w: .3, d: .3, h: 5.2 });
def('zipline', 'Travessia', { t: 'cable', w: 16, d: .2, h: 5.35, y0: 2.6, dir: -1 });   // h: altura da ponta alta; y0: da baixa; dir: de que lado fica a alta (-1 esquerda)
def('rope', 'Travessia', { t: 'cable', w: 8, d: .2, h: 4.6, y0: 4.6, dir: -1 });       // reto: atravessa pendurado, uma mão depois da outra
def('water', 'Travessia', { t: 'water', w: 10, d: 8, h: 0, depth: 2.2 });              // depth: com até 1,2 m dá pé
def('ladder', 'Travessia', { t: 'ladder', w: .6, d: .12, h: 3, ax: 'z', dir: 1 });     // escada vertical: encoste na parede ou na beirada; sobe-se pela frente (+z) até h
// torre com escada, cabo e mastros: a descida vai para +x
def('zipline_tower', 'Travessia', {
  parts: [['platform', 0, 0, { w: 3, d: 3 }], ['stairs', 0, 4, { w: 1.2, d: 5, dir: -1 }], ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, z]) => ['pillar', x * 1.2, z * 1.2, { w: .4, d: .4, h: 2.7 }]),
    ['cable_post', -.6, 0, { y: 3, h: 2.55 }], ['cable_post', 15.4, 0, { h: 2.8 }], ['zipline', 7.4, 0]]
});
def('cache', 'Itens', { t: 'cache', w: 1, d: .7, h: .7 });
// Fonte de luz sem volume físico; usada como nó filho em uma hierarquia.
def('light', 'Luzes', { t: 'light', w: .1, d: .1, h: .1 });
def('tree', 'Rua', { t: 'tree', w: .7, d: .7, h: 4.5 });
def('roadblock', 'Rua', { t: 'roadblock', w: 2.2, d: .45, h: 1 });
/* ---------- decoração (sem colisão): só visual ---------- */
for (const k of ['cone', 'work_light', 'bush', 'tall_grass', 'manhole', 'paper', 'sidewalk', 'awning', 'sign', 'neon', 'planter_box', 'bench', 'hydrant', 'trash_can', 'traffic_light', 'pole', 'road_sign', 'parasol', 'road', 'pavement'])
  def(k, 'Decoração', { ent: 'deco', k });
/* ---------- entidades ---------- */
def('infected', 'Personagens', { ent: 'inf' });     // opções: n (quantos), r (espalhamento)
// classe ou personagem do projeto. Opções: arch (id da classe ou '@id' do personagem; docs/HABILIDADES.md), ang, w, hp, sq
def('character', 'Personagens', { ent: 'gun', arch: 'militia' });
def('gunman', 'Personagens', { ent: 'gun' });       // opções: ang (para onde olha), w (arma; sem isso, é sorteada)
// NPCs por arquétipo (shared/npcs.js). Opções: ang, w (arma), hp, sq (etiqueta do esquadrão; sem ela, vizinhos se juntam)
def('police', 'Personagens', { ent: 'gun', arch: 'police' });
def('militia', 'Personagens', { ent: 'gun', arch: 'militia' });
def('rebel', 'Personagens', { ent: 'gun', arch: 'rebel' });
// esquadrão pronto, em cunha. Opções: arch, n, ang, sq, hp, w (lista de armas, na ordem), gap (espaço entre eles)
def('squad', 'Personagens', { ent: 'squad', arch: 'militia' });
def('rebel_squad', 'Personagens', { ent: 'squad', arch: 'rebel' });
// ponto de comportamento. Opções: uses (['patrulha', 'guarda', ...]), tag, ang, cap, prio, when, squad, anim ({ enter, stay, exit })
def('ai_point', 'IA', { ent: 'pt' });
// encontro coordenado (formato em server/ai/Encounters.js). Opções: id, w, d (região), squad, trigger, stages, cancel
def('encounter', 'IA', { ent: 'enc' });
def('civilian', 'Personagens', { ent: 'civ' });
/* ---------- narrativa (o que cada um faz está na história do projeto) ---------- */
def('npc', 'Narrativa', { ent: 'npc' });            // opções: id (personagem do capítulo), ang (para onde olha)
def('spot', 'Narrativa', { ent: 'spot' });          // lugar com nome: marca de objetivo, gatilho, ponto de volta. Opções: id, w, d
def('key_item', 'Narrativa', { ent: 'key' });       // item de história no chão. Opções: id
const gadget = (n, model, w, d, h, y0, o = {}) => def(n, 'Narrativa', { t: 'gadget', use: n, model, w, d, h, y0, ...o });
gadget('note', 'bilhete', .34, .26, .06, 0); gadget('clipboard', 'prancheta', .36, .12, 1.75, 1.15); gadget('photo_frame', 'retrato', .5, .1, 1.95, 1.35);
gadget('keypad', 'teclado', .3, .12, 1.6, 1.15); gadget('lever', 'alavanca', .34, .22, 1.7, 1); gadget('power_panel', 'quadro_forca', .9, .26, 2, .7);
for (const [n, model, w, d, h] of [['stretcher', 'maca', .85, 2, .85], ['iv_stand', 'soro', .5, .5, 1.9], ['workbench', 'bancada', 2.2, .8, 1], ['generator', 'gerador', 1.6, .9, 1.2]]) def(n, 'Narrativa', { t: 'gadget', model, w, d, h });
def('item', 'Itens', { ent: 'pk' });                // opções: k (shotgun, ammo, med, grenade...)
def('fire', 'Efeitos', { ent: 'fire' });            // opções: s (tamanho)
def('room', 'Piso', { ent: 'room' });              // ambiente com telhado feito peça por peça. Opções: w, d, h
def('floor', 'Piso', { ent: 'flat' });              // opções: w, d, c (cor)

/* ---------- compostos ---------- */
// loja de conveniência 16 x 14: vitrine de vidro, porta da frente (+z) e dos fundos (-z), prateleiras, geladeiras, balcão
def('store', 'Construções', {
  room: { w: 16, d: 14, h: 3.2 },
  parts: [
    ['wall', -7, 7, { w: 2 }], ['window', -3, 7, { w: 6 }], ['door', 1, 7, { w: 2, hinge: -1 }], ['window', 4, 7, { w: 4 }], ['wall', 7, 7, { w: 2 }],
    ['wall', 8, 0, { w: .3, d: 14 }], ['wall', -8, 0, { w: .3, d: 14 }],
    ['wall', -5.5, -7, { w: 5 }], ['door', -2, -7, { w: 2, hinge: 1 }], ['wall', 3.5, -7, { w: 9 }],
    ['shelf', -1, 3.5], ['shelf', -1, 0], ['shelf', -1, -3.5],
    ['cooler', -7.2, 4, { rot: 3 }], ['cooler', -7.2, .5, { rot: 3 }], ['cooler', -7.2, -3, { rot: 3 }],
    ['counter', 6.2, 4.6], ['register', 7.2, 4.6, { y: 1 }], ['civilian', 6, 5.8],
    ['wardrobe', 2, -6.45], ['dresser', 4.1, -6.45], ['desk', 7.3, 0, { rot: 1 }], ['filing', 7.45, -1.7, { rot: 1 }]
  ]
});
// ônibus atravessado 12 x 3 com duas portas (norte +z perto de x=+3, sul -z perto de x=-4) e bancos
def('bus', 'Veículos', {
  room: { w: 12.3, d: 3.3, h: 2.8, k: 'bus' },
  parts: (() => {
    const s = [
      ['bus_side', -2, 1.5, { w: 8 }], ['bus_side', 5, 1.5, { w: 2 }], ['bus_side', -5, -1.5, { w: 2 }], ['bus_side', 2, -1.5, { w: 8 }],
      ['bus_side', -6, 0, { w: .3, d: 3 }], ['bus_side', 6, 0, { w: .3, d: 3 }]];
    for (let x = -5.2; x < 5.5; x += 1.1) { if (x < 1.6 || x > 4.3) s.push(['seat', x, .9]); if (x < -4.4 || x > -1.6) s.push(['seat', x, -.9]); }
    return s;
  })()
});
def('bus_side', 'Veículos', { t: 'bus', w: 2, d: .3, h: 2.8, seg: 2 });
// escada de incêndio com sacada no alto (3 m)
def('fire_escape', 'Construções', {
  parts: [['stairs', .3, 5.25, { w: 1.2, d: 5, dir: -1 }], ['platform', 0, 0, { w: 2.2, d: 5.5 }],
    ['rail', -1.1, 0, { w: .2, d: 5.5, y: 3 }], ['rail', 0, -2.75, { w: 2.2, d: .2, y: 3 }]]
});
// delegacia: fachada de concreto com vitrines, porta dupla, degrau, balcão e corredor dos fundos
def('police_station', 'Construções', {
  room: { x: 0, z: -6, w: 24, d: 12, h: 3.2 },   // os lados e o fundo são os prédios vizinhos
  parts: [
    ['porch', 0, 1.25], ['wall_concrete', -10, 0], ['window', -6, 0, { w: 4 }], ['wall_concrete', -2.5, 0, { w: 3 }],
    ['wall_concrete', 2.5, 0, { w: 3 }], ['window', 6, 0, { w: 4 }], ['wall_concrete', 10, 0],
    ['door', -.5, 0, { hinge: -1 }], ['door', .5, 0, { hinge: 1 }],
    ['counter', -2.2, -5, { w: 8, h: 1.1 }],
    ['lockers', 7, -7.5, { loot: 'policia' }], ['lockers', 9, -7.5], ['safe', 11.2, -7.35], ['desk', 10.5, -3.5, { rot: 1 }],
    ['filing', -11.4, -7.3, { rot: 3 }], ['filing', -11.4, -6.5, { rot: 3 }], ['desk', -9, -5.6],
    ['wall', -8, -8, { w: 8 }], ['wall', 8, -8, { w: 8 }], ['wall', -4, -10, { w: .3, d: 4 }], ['wall', 4, -10, { w: .3, d: 4 }]
  ]
});
export const PREFABS = P;
// O editor carrega as definições do projeto antes de montar a cena.
let projectObjects = {};
export const setProjectObjects = objects => {
  projectObjects = objects || {};
  for (const key of Object.keys(P)) if (key.startsWith('object:')) delete P[key];
  for (const [id, def] of Object.entries<any>(projectObjects)) {
    const base = prefabOf(def.base); if (base && (!base.ent || base.ent === 'deco')) P['object:' + id] = { ...base, objectBase: def.base, objectChildren: !!def.children?.length, cat: def.group || 'Objetos do projeto' };
  }
};
// modelos do projeto viram prefabs "asset:<categoria>/<nome>", sem mexer no motor. O editor de níveis registra cada um com a caixa
// dele e grava as medidas na fase; para montar a fase, basta o nome
const ASSET = /^asset:([a-z0-9_]+(?:\/[a-z0-9_]+){1,3})$/, assetDef = (model, [w, h, d] = [1, 1, 1]) => ({ cat: 'Projeto', t: 'asset', model, w, d, h });
export const defineAsset = (model, size) => { P['asset:' + model] = assetDef(model, size); };
const prefabOf = name => { if (Object.hasOwn(P, name)) return P[name]; const m = ASSET.exec(name); return m ? assetDef(m[1]) : undefined; };
// Objetos de geometria própria podem receber giro livre; compostos, regiões e
// elementos que dependem de eixos fixos mantêm o comportamento existente.
export function supportsFreeRotation(name) { const p=prefabOf(name); return !!p && !p.objectChildren && !p.parts && !p.ent && !['door','stairs','bldg','water','ladder'].includes(p.t); }
// inclinar em X e Z: o que gira livre, menos o cabo (as pontas dele já têm altura própria), e os enfeites que são uma peça só
const FLAT_DECO = ['road', 'sidewalk', 'pavement', 'tall_grass', 'awning', 'paper', 'bush', 'manhole'];
export function supportsTilt(name) { const p = prefabOf(name); return !!p && !p.objectChildren && (p.ent === 'deco' ? !FLAT_DECO.includes(p.objectBase || name) : supportsFreeRotation(name) && p.t !== 'cable'); }
// alturas da parte de baixo e do topo em relação à base do objeto (viga: mudando só a altura, a grossura fica)
export function spanOf(name, o = {}) { const p = prefabOf(name); return [o.y0 ?? (p.t === 'beam' && o.h !== undefined ? Math.max(0, o.h - (p.h - p.y0)) : p.y0 ?? 0), o.h ?? p.h]; }
// lista para o editor: nome, categoria e se é composto
export const catalog = () => Object.entries(P).map(([n, p]) => ({ n, cat: p.cat, composite: !!p.parts, ent: p.ent || null }));

/* ---------- montagem da fase ---------- */
// gira (x,z) em passos de 90°
const rot = (x, z, r) => r === 1 ? [-z, x] : r === 2 ? [-x, -z] : r === 3 ? [z, -x] : [x, z];
// caixa por limites: bx(x0, x1, z0, z1, extra) -> [x, z, {w, d, ...extra}]
export const bx = (x0, x1, z0, z1, ex = {}) => [(x0 + x1) / 2, (z0 + z1) / 2, { w: Math.abs(x1 - x0), d: Math.abs(z1 - z0), ...ex }];

export function buildLevel(L, seed = 1, ids = null, objects = projectObjects) {
  const R0 = rng(seed), R = (a, b) => a + R0() * (b - a);
  const W = { decos: [], obs: [], pickups: [], enemies: [], neutrals: [], flats: [], lamps: [], rooms: [], fires: [], carpets: [], points: [], encounters: [], npcs: [], spots: {} };
  let oid = ids ? ids.prop : 1, pid = ids ? ids.pickup : 1;
  const place = (name, x, z, o = {}, T = { x: 0, z: 0, r: 0, y: 0 }, lineage = []) => {
    if (name.startsWith('object:')) {
      const id = name.slice(7), D = Object.hasOwn(objects, id) && objects[id];
      if (!D) throw new Error(`Objeto do projeto desconhecido: ${id}`);
      if (lineage.includes(id)) throw new Error(`Ciclo na hierarquia de objetos: ${[...lineage, id].join(' → ')}`);
      if (D.children?.length) {
        if (o.angle || o.tilt) throw new Error(`A hierarquia de ${id} aceita apenas rotações de 90 graus e sem inclinação.`);
        const next = [...lineage, id], [rx, rz] = rot(x, z, T.r), r = ((o.rot || 0) + T.r) & 3;
        const start = W.obs.length; place(D.base, x, z, { ...o, object: id }, T, next);
        if (W.obs.length !== start + 1) throw new Error(`O objeto ${id} precisa ter um único corpo para receber filhos.`);
        const parent = W.obs[start], root = parent.attachmentRoot || parent.id; parent.attachmentRoot = root;
        for (const child of D.children) {
          const at = W.obs.length, childOptions = { y: child.y || 0, rot: child.rot || 0, ...((child.light || child.lightOverride) ? { light: child.light || child.lightOverride } : {}) };
          place(child.light ? 'light' : 'object:' + child.object, child.x || 0, child.z || 0, childOptions, { x: T.x + rx, z: T.z + rz, r, y: (T.y || 0) + (o.y || 0) }, next);
          if (!W.obs[at] || W.obs.slice(at).filter(q => !q.parentId).length !== 1) throw new Error(`O filho de ${id} precisa ter um único corpo físico.`);
          for (const part of W.obs.slice(at)) part.attachmentRoot = root;
          const q = W.obs[at]; q.parentId = parent.id; q.attachment = { x: q.x - parent.x, y: (q.y0 || 0) - (parent.y0 || 0), z: q.z - parent.z, yaw: parent.yaw ?? (parent.t === 'car' ? -(parent.rot || 0) * Math.PI / 2 : 0), turn: parent.turn || 0, childTurn: q.turn || 0 };
        }
        return;
      }
      name = D.base; o = { ...o, object: id };
    }
    const p = prefabOf(name); if (!p) throw new Error('prefab desconhecido: ' + name);
    if (o.object) {
      const D = Object.hasOwn(objects, o.object) && objects[o.object];
      if (!D) throw new Error(`Objeto do projeto desconhecido: ${o.object}`);
      if (D.base !== name) throw new Error(`O objeto ${o.object} usa o modelo ${D.base}, não ${name}.`);
      const components = { ...(D.components || {}), ...(o.components || {}) };
      for (const k of ['explosive', 'fireOnDestroy']) if (D.components?.[k] && o.components?.[k]) components[k] = { ...D.components[k], ...o.components[k] };
      const classes = [...(D.classes || []), ...(o.classes || [])];
      const disabledClasses = [...(D.disabledClasses || []), ...(o.disabledClasses || [])];
      const unbreakable = classes.includes('indestrutivel') && !disabledClasses.includes('indestrutivel');
      const breakable = classes.includes('destrutivel') && !disabledClasses.includes('destrutivel');
      o = { ...o, light: o.light ?? D.light, visualModel: o.visualModel ?? D.visualModel, invisible: o.invisible ?? D.invisible, m: unbreakable ? 'solid' : disabledClasses.includes('indestrutivel') || breakable && p.m === 'solid' ? 'wood' : o.m ?? components.material, hp: unbreakable || disabledClasses.includes('destrutivel') ? Infinity : disabledClasses.includes('indestrutivel') ? 90 : o.hp ?? components.hp, ...(classes.length ? { classes } : {}), ...(disabledClasses.length ? { disabledClasses } : {}), ...(Object.keys(components).length ? { components } : {}) };
    }
    if (o.angle != null && (!Number.isFinite(o.angle) || (o.angle % 360 !== 0 && !supportsFreeRotation(name)))) throw new Error('Rotação livre não suportada para: ' + name);
    if (o.tilt != null && (!Array.isArray(o.tilt) || o.tilt.length !== 2 || !o.tilt.every(Number.isFinite) || (isTilted(o.tilt) && !supportsTilt(name)))) throw new Error('Inclinação não suportada para: ' + name);
    const r = ((o.rot || 0) + T.r) & 3, [rx, rz] = rot(x, z, T.r), wx = T.x + rx, wz = T.z + rz, base = (T.y || 0) + (o.y || 0);
    if (p.room) { const q = p.room, [qx, qz] = rot(q.x || 0, q.z || 0, r); W.rooms.push({ x: wx + qx, z: wz + qz, w: r & 1 ? q.d : q.w, d: r & 1 ? q.w : q.d, y: base, h: base + q.h, k: q.k || 'loja' }); }
    if (p.parts) { for (const [n, lx, lz, lo] of p.parts) place(n, lx, lz, lo || {}, { x: wx, z: wz, r, y: base }); return; }
    if (p.ent) {
      if (p.ent === 'inf') for (let i = 0; i < (o.n || 1); i++) { const k = o.r ?? 1.5; W.enemies.push({ x: wx + R(-k, k), z: wz + R(-k, k), y: base, hp: o.hp, ang: R(0, Math.PI * 2), inf: 1, arch: o.arch }); }
      else if (p.ent === 'gun') { const [vx, vz] = rot(Math.sin(o.ang || 0), Math.cos(o.ang || 0), r); W.enemies.push({ x: wx, z: wz, y: base, hp: o.hp, ang: Math.atan2(vx, vz), w: o.w, arch: o.arch || p.arch, sq: o.sq }); }
      else if (p.ent === 'squad') {
        const n = o.n || 4, g = o.gap || 1.5, a = o.ang || 0, sq = o.sq || `sq${seed}_${x}_${z}`, ws = [o.w].flat();
        for (let i = 0; i < n; i++) { const row = Math.ceil(i / 2), lx = (i % 2 ? 1 : -1) * row * g, lz = -row * g * .7, [sx, sz] = rot(lx * Math.cos(a) + lz * Math.sin(a), -lx * Math.sin(a) + lz * Math.cos(a), r), [vx, vz] = rot(Math.sin(a), Math.cos(a), r); W.enemies.push({ x: wx + sx, z: wz + sz, y: base, hp: o.hp, ang: Math.atan2(vx, vz), w: ws[i], arch: o.arch || p.arch, sq }); }
      }
      else if (p.ent === 'pt') { const [vx, vz] = rot(Math.sin(o.ang || 0), Math.cos(o.ang || 0), r); W.points.push({ ...o, x: wx, z: wz, y: base, ang: Math.atan2(vx, vz) }); }
      else if (p.ent === 'enc') { const [ew, ed] = r & 1 ? [o.d, o.w] : [o.w, o.d]; W.encounters.push({ ...o, x: wx, z: wz, w: ew || 6, d: ed || 6 }); }
      else if (p.ent === 'civ') W.neutrals.push({ x: wx, z: wz });
      else if (p.ent === 'npc') { const [vx, vz] = rot(Math.sin(o.ang || 0), Math.cos(o.ang || 0), r); W.npcs.push({ id: o.id, x: wx, z: wz, y: base, ang: Math.atan2(vx, vz) }); }
      else if (p.ent === 'spot') { const [sw, sd] = r & 1 ? [o.d, o.w] : [o.w, o.d]; W.spots[o.id] = { x: wx, z: wz, y: base, w: sw || 3, d: sd || 3 }; }
      else if (p.ent === 'key') W.pickups.push({ id: pid++, kind: 'q:' + o.id, x: wx, z: wz });
      else if (p.ent === 'pk') W.pickups.push({ id: pid++, kind: o.k, x: wx, z: wz });
      else if (p.ent === 'fire') W.fires.push({ x: wx, z: wz, s: o.s || .8, free: 1 });
      else if (p.ent === 'deco') { let [dw, dd] = [o.w, o.d]; if (r & 1) [dw, dd] = [dd, dw]; W.decos.push({ k: p.k, x: wx, z: wz, y: base, w: dw, d: dd, a: (o.ang || 0) - r * Math.PI / 2, t: o.t ?? o.text, c: o.c, s: o.s, ...(isTilted(o.tilt) ? { tilt: o.tilt } : {}) }); }
      else if (p.ent === 'room') { const [rw, rd] = r & 1 ? [o.d, o.w] : [o.w, o.d]; W.rooms.push({ x: wx, z: wz, w: rw, d: rd, y: base, h: base + (o.h || 3.2), k: o.k || 'loja' }); }
      else if (p.ent === 'flat') { const [fw, fd] = r & 1 ? [o.d, o.w] : [o.w, o.d]; W.flats.push({ x: wx, z: wz, w: fw, d: fd, c: o.c || '#444' }); }
      return;
    }
    let w = o.w ?? p.w, d = o.d ?? p.d; if (r & 1) [w, d] = [d, w];
    const pool = p.t === 'water', span = spanOf(name, o), h = pool ? 0 : base + span[1], y0 = pool ? -Math.max(.4, o.depth ?? p.depth) : base + span[0];
    const ex: any = {};
    if (p.t === 'light' && o.light) ex.light = o.light;
    if (o.visualModel) ex.visualModel = o.visualModel;
    if (o.invisible) ex.invisible = true;
    if (o.classes !== undefined || o.components !== undefined || o.disabledClasses !== undefined) ex.objectType = objectType(p.t, o.classes ?? [], o.components ?? {}, o.disabledClasses ?? []);
    if (p.t === 'cable') { const dir = o.dir ?? p.dir, [vx, vz] = rot(dir, 0, r); ex.dir = o.angle ? dir : Math.sign(Math.round(vx + vz)); }   // girado livre, o lado vale no eixo do próprio cabo
    if (p.t === 'stairs' || p.t === 'ladder') { const ax = o.ax || p.ax, dir = o.dir ?? p.dir, [vx, vz] = rot(ax === 'z' ? 0 : dir, ax === 'z' ? dir : 0, r); ex.ax = Math.abs(vx) > .5 ? 'x' : 'z'; ex.dir = Math.sign(vx + vz); }
    if (p.t === 'door') { const lw = o.w ?? p.w, ld = o.d ?? p.d, [vx, vz] = rot(lw >= ld ? 1 : 0, lw >= ld ? 0 : 1, r); ex.open = !!o.open; ex.hinge = (o.hinge ?? p.hinge) * Math.sign(vx + vz); }
    if (p.burnBin) ex.burnBin = 1;
    ex.rot = r; for (const k of ['use', 'loot', 'model', 'flip', 'sid', 'lock', 'label', 'tint']) { const v = o[k] ?? p[k]; if (v !== undefined) ex[k] = v; }
    if (o.disabledClasses?.includes('interagivel')) delete ex.use;
    if (Array.isArray(o.open)) ex.openParts = o.open;
    const mk = (cx, cz, cw, cd) => { const extra=(o.angle||0)*Math.PI/180, dx=cx-wx, dz=cz-wz, px=wx+dx*Math.cos(extra)-dz*Math.sin(extra), pz=wz+dx*Math.sin(extra)+dz*Math.cos(extra); const ob = objDefaults({ id: oid++, x: px, z: pz, w: cw, d: cd, h, t: p.t, vs: (R0() * 1e9) | 0, y0, ...ex, ...(o.m || p.m ? { m: o.m || p.m } : {}), ...(ex.lock ? { hp: Infinity } : o.hp ?? p.hp ? { hp: o.hp ?? p.hp } : {}) }); if(extra){ob.freeRot=o.angle;ob.baseW=cw;ob.baseD=cd;placeCar(ob,px,pz,-(r*Math.PI/2+extra));}
      if (isTilted(o.tilt)) {   // os pedaços de uma parede giram juntos, em volta do centro dela
        const yaw = -(r * Math.PI / 2 + extra), [lx, lz] = rot(dx, dz, (4 - r) & 3), [ux, uy, uz] = apply(tiltMatrix(o.tilt), [lx, 0, lz]), c = Math.cos(yaw), s = Math.sin(yaw), [lw, ld] = r & 1 ? [d, w] : [w, d];
        Object.assign(ob, { x: wx + ux * c + uz * s, z: wz - ux * s + uz * c, w: cw, d: cd, h, y0, hw: undefined }); ob.freeRot = o.angle || 0; tiltProp(ob, o.tilt, yaw);
        const low = y0 + tiltHalf(o.tilt, [lw / 2, (h - y0) / 2, ld / 2])[1] + uy - (ob.h - ob.y0) / 2; ob.h += low - ob.y0; ob.y0 = low;
      } W.obs.push(ob); return ob; };
    const seg = o.seg ?? p.seg;
    if (seg) segments(wx, wz, w, d, seg).forEach(s => mk(...s)); else mk(wx, wz, w, d);
    if (p.lamp) W.lamps.push({ x: wx, z: wz });
    const fire = o.fire ?? p.fire; if (fire) W.fires.push({ x: wx, z: wz, s: fire });
  };
  for (const [n, x, z, o] of L.place) place(n, x, z, o || {});
  return {
    seed, level: L.id, obs: W.obs, doors: [], exit: L.exit, pickups: W.pickups, enemies: W.enemies, neutrals: W.neutrals, carpets: W.carpets, points: W.points, encounters: W.encounters,
    flats: W.flats, decos: W.decos, lamps: W.lamps, rooms: W.rooms, fires: W.fires, zones: L.zones, zoneZ: L.zoneZ, bounds: L.bounds, npcs: W.npcs, spots: W.spots, look: L.look, autoHeal: L.autoHeal, start: L.start, floor: L.floor, env: L.env, atmosphere: L.atmosphere, nextObs: oid, nextPk: pid
  };
}

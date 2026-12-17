// O que o editor precisa saber sobre cada prefab além do que já está em shared/prefabs.js: nome na tela, como ele gira,
// que medidas aceita, valores iniciais e campos do inspetor. Aqui só há dados e funções puras.
import { PREFABS, setProjectObjects, spanOf, supportsFreeRotation } from '../../../shared/prefabs.js';
import { isTilted } from '../../../shared/tilt.js';
import { CONTAINERS } from '../../../shared/items.js';
import { WD } from '../../../shared/weapons.js';
import { PROPS, objectType } from '../../../shared/props.js';
import { VEHICLES } from '../../../shared/vehicle.js';
import { MATS } from '../../../shared/materials.js';

export const LABELS = {
  crate: 'Caixote', crate_small: 'Caixote pequeno', crate_tall: 'Caixote alto', barrier: 'Barreira', planter: 'Canteiro', counter: 'Balcão', shelf: 'Prateleira', cooler: 'Geladeira',
  wardrobe: 'Guarda-roupa', lockers: 'Armário de aço', dresser: 'Cômoda', medicine: 'Armário médico', filing: 'Arquivo', desk: 'Mesa', safe: 'Cofre', register: 'Caixa registradora', seat: 'Banco simples',
  barrel: 'Tambor', pump: 'Bomba de gasolina', car: 'Carro', fusca: 'Fusca', kombi: 'Kombi', picape: 'Picape', furgao: 'Furgão', caminhao_bau: 'Caminhão-baú', caminhao_carroceria: 'Caminhão carroceria',
  wreck: 'Carcaça em chamas', wreck_cold: 'Carcaça', police_car: 'Viatura', container: 'Contêiner', dumpster: 'Caçamba', burn_bin: 'Lixeira com fogo', lamp: 'Poste de luz', fence: 'Cerca', pillar: 'Pilar',
  wall: 'Parede', wall_concrete: 'Parede de concreto', window: 'Janela', door: 'Porta', building: 'Prédio', stairs: 'Escada', platform: 'Plataforma', rail: 'Guarda-corpo', porch: 'Degrau', cache: 'Baú', tree: 'Árvore', roadblock: 'Cavalete',
  cone: 'Cone', work_light: 'Luz de obra', bush: 'Arbusto', tall_grass: 'Mato alto', manhole: 'Bueiro', paper: 'Papéis', sidewalk: 'Calçada', awning: 'Toldo', sign: 'Letreiro', neon: 'Neon', planter_box: 'Floreira', bench: 'Banco de praça',
  hydrant: 'Hidrante', trash_can: 'Lixeira', traffic_light: 'Semáforo', pole: 'Poste elétrico', road_sign: 'Placa de trânsito', parasol: 'Guarda-sol', road: 'Asfalto', pavement: 'Piso',
  character: 'Classe ou personagem', infected: 'Infectados', gunman: 'Atirador', police: 'Policial', militia: 'Miliciano', rebel: 'Rebelde', squad: 'Esquadrão', rebel_squad: 'Esquadrão rebelde', civilian: 'Civil', ai_point: 'Ponto de IA', encounter: 'Encontro',
  npc: 'Personagem', spot: 'Lugar', key_item: 'Item de história', note: 'Bilhete', clipboard: 'Prancheta', photo_frame: 'Retrato', keypad: 'Teclado', lever: 'Alavanca', power_panel: 'Quadro de força', stretcher: 'Maca', iv_stand: 'Suporte de soro', workbench: 'Bancada', generator: 'Gerador',
  item: 'Item', fire: 'Fogo', room: 'Ambiente com telhado', floor: 'Piso colorido', store: 'Loja', bus: 'Ônibus', bus_side: 'Lateral de ônibus', fire_escape: 'Escada de incêndio', police_station: 'Delegacia',
  beam: 'Viga', cable_post: 'Mastro de cabo', zipline: 'Tirolesa', rope: 'Corda', water: 'Água', zipline_tower: 'Torre de tirolesa', ladder: 'Escada vertical'
};
// classes e personagens do projeto que podem ser postos no mapa; o store preenche ao abrir. { id, n, role, root, look }
export const CAST = { units: [{ id: 'militia', n: 'Miliciano', role: 'soldado', root: 'militia' }, { id: 'police', n: 'Policial', role: 'soldado', root: 'police' }, { id: 'rebel', n: 'Rebelde', role: 'soldado', root: 'rebel' }, { id: 'infected', n: 'Infectado', role: 'infectado', root: 'infected' }] as any[] };
export let PROJECT_OBJECTS: any[] = [];
export function setCast(P) {
  PROJECT_OBJECTS = P.objects || []; setProjectObjects(Object.fromEntries(PROJECT_OBJECTS.map(o => [o.id, o])));
  const npc = r => r.role && r.role !== 'player' && !r.problems?.length;
  CAST.units = [...P.classes.filter(npc).map(c => ({ id: c.id, n: c.name, role: c.role, root: c.root })), ...P.characters.filter(npc).map(c => ({ id: '@' + c.id, n: c.name + ' (personagem)', role: c.role, root: c.root, look: c.look }))];
}
export const unitInfo = id => CAST.units.find(u => u.id === id) || null;
export const labelOf = kind => kind.startsWith('object:') ? PROJECT_OBJECTS.find(o => o.id === kind.slice(7))?.name || kind.slice(7) : LABELS[kind] || kind.split('/').pop().replaceAll('_', ' ');

const GROUND = ['road', 'sidewalk', 'pavement', 'floor', 'room', 'spot', 'encounter', 'tall_grass', 'water'];
// ocupa o chão: clicar seleciona, mas arrastar por cima só move se já estiver selecionado (senão é seleção em área)
const baseKind = kind => kind.startsWith('object:') ? PROJECT_OBJECTS.find(o => o.id === kind.slice(7))?.base || kind : kind;
export const isGround = kind => GROUND.includes(baseKind(kind));
const AREA = [...GROUND, 'platform', 'porch', 'awning'], LINE = ['wall', 'wall_concrete', 'window', 'fence', 'barrier', 'rail', 'counter', 'shelf', 'bus_side', 'beam', 'zipline', 'rope'];
// como desenhar arrastando: linha (comprimento), área (retângulo) ou null (só posiciona)
export const drawMode = kind => LINE.includes(baseKind(kind)) ? 'line' : AREA.includes(baseKind(kind)) ? 'area' : null;

/* ---------- giro ---------- */
const FACING = ['deco', 'gun', 'squad', 'pt', 'npc'], QUARTER_DECO = ['road', 'sidewalk', 'pavement', 'tall_grass', 'awning'], NO_TURN = ['inf', 'civ', 'key', 'pk', 'fire'], LOOSE_DECO = ['paper', 'bush', 'manhole'];
// free: qualquer ângulo (rot + angle); ang: direção em radianos; quarter: só 90°; none: giro não muda nada
export function turnMode(kind) {
  if (PREFABS[kind]?.objectChildren) return 'quarter';
  kind = baseKind(kind);
  const p = PREFABS[kind]; if (!p) return 'quarter';
  if (p.ent) { if (NO_TURN.includes(p.ent) || LOOSE_DECO.includes(kind)) return 'none'; return FACING.includes(p.ent) && !QUARTER_DECO.includes(kind) ? 'ang' : 'quarter'; }
  return supportsFreeRotation(kind) ? 'free' : 'quarter';
}
const round = (v, n = 100) => Math.round(v * n) / n, mod = (a, n) => ((a % n) + n) % n;
// graus no sentido horário, visto de cima (o mesmo sentido de rot)
export function headingOf(kind, o = {}) {
  const r = (o.rot || 0) * 90, m = turnMode(kind);
  return round(mod(m === 'free' ? r + (o.angle || 0) : m === 'ang' ? r - (o.ang || 0) * 180 / Math.PI : r, 360));
}
export function withHeading(kind, o = {}, deg) {
  const out = { ...o }, m = turnMode(kind); deg = round(mod(deg, 360)); if (m === 'none') return out;
  if (m === 'ang') { const a = mod((out.rot || 0) * 90 - deg + 180, 360) - 180; out.ang = round(a * Math.PI / 180, 1e6); return out; }
  if (m === 'quarter') { out.rot = mod(Math.round(deg / 90), 4); return out; }
  let q = Math.floor(deg / 90), rest = round(deg - q * 90); if (rest >= 89.995) { q++; rest = 0; }
  out.rot = mod(q, 4); if (rest) out.angle = rest; else delete out.angle; return out;
}
// inclinação em X e Z, em graus no espaço do objeto (shared/tilt.js); de pé, a opção nem é gravada
export const tiltOf = (o = {}) => isTilted(o.tilt) ? o.tilt : [0, 0];
export function withTilt(o = {}, t) { const out = { ...o }, n = t.map(v => { const a = round(mod(v + 180, 360) - 180); return a === -180 ? 180 : a || 0; }); if (isTilted(n)) out.tilt = n; else delete out.tilt; return out; }
// meias medidas em pé e altura da base do prop em relação à posição dele; null se não é um prop
export function uprightOf(kind, o = {}) { const p = PREFABS[kind]; if (!p || p.ent || p.parts) return null; const z = sizeOf(kind, o), [y0, h] = spanOf(kind, o); return { half: [z.w / 2, (h - y0) / 2, z.d / 2], y0 }; }

/* ---------- medidas ---------- */
const FIXED = ['lamp'], DEFAULT_AREA = { spot: [3, 3], encounter: [6, 6], room: [6, 6, 3.2], floor: [6, 6] };
// eixos que podem mudar: w (largura, x local), h (altura), d (profundidade, z local)
export function sizeAxes(kind) {
  kind = baseKind(kind);
  const p = PREFABS[kind]; if (!p || p.parts) return [];
  if (p.ent) { if (kind === 'room') return ['w', 'h', 'd']; if (GROUND.includes(kind) || kind === 'awning') return ['w', 'd']; return ['sign', 'neon'].includes(kind) ? ['w'] : []; }
  if (p.t === 'tree') return ['h']; if (p.t === 'gadget' || FIXED.includes(p.t)) return [];
  if (p.t === 'cable') return ['w']; if (p.t === 'ladder') return ['h']; return p.t === 'car' || p.t === 'wreck' || p.t === 'water' ? ['w', 'd'] : ['w', 'h', 'd'];
}
export function sizeOf(kind, o = {}) {
  kind = baseKind(kind);
  const p = PREFABS[kind] || {}, a = DEFAULT_AREA[kind] || [];
  return { w: Number(o.w ?? p.w ?? a[0] ?? 1), h: Number(o.h ?? p.h ?? a[2] ?? 0), d: Number(o.d ?? p.d ?? a[1] ?? 1) };
}

/* ---------- valores iniciais ---------- */
const DEFAULTS = {
  road: { w: 8, d: 12 }, sidewalk: { w: 2, d: 8 }, pavement: { w: 6, d: 6 }, tall_grass: { w: 4, d: 4 }, awning: { w: 4, d: 1.1, y: 2.75, c: '#c8352a' }, sign: { w: 4, y: 3, t: 'LOJA', c: '#2a2420' }, neon: { w: 2.4, y: 2, t: 'ABERTO', c: '#ff4a8a' },
  spot: { w: 4, d: 4 }, encounter: { w: 8, d: 8 }, room: { w: 6, d: 6 }, floor: { w: 6, d: 6, c: '#8fa3a6' }, item: { k: 'ammo' }, infected: { n: 3, r: 2 }, squad: { n: 4 }, rebel_squad: { n: 4 }
};
// prefabs que a história encontra pelo id
export const NEEDS_ID = ['spot', 'npc', 'key_item', 'encounter'];
export function defaultOptions(kind, taken = new Set()) {
  kind = baseKind(kind);
  const a = PREFABS[kind]?.t === 'asset' ? PREFABS[kind] : null, o = a ? { w: a.w, h: a.h, d: a.d } : structuredClone(DEFAULTS[kind] || {});
  if (NEEDS_ID.includes(kind)) { const base = { spot: 'lugar', npc: 'personagem', key_item: 'item', encounter: 'encontro' }[kind]; let n = 1; while (taken.has(`${base}_${n}`)) n++; o.id = `${base}_${n}`; }
  return o;
}

/* ---------- campos do inspetor ---------- */
// { key, label, type: number|text|color|bool|select|lock|tags, options, step, min, hint, when }
const opt = L => L.map(v => Array.isArray(v) ? v : [v, v]);
const MATERIAL = { wood: 'Madeira', metal: 'Metal', sheet: 'Chapa', concrete: 'Concreto', brick: 'Tijolo', glass: 'Vidro', chain: 'Alambrado', solid: 'Indestrutível' };
const MATERIALS = opt([['wood', 'Madeira'], ['metal', 'Metal'], ['sheet', 'Chapa'], ['concrete', 'Concreto'], ['brick', 'Tijolo'], ['glass', 'Vidro'], ['solid', 'Indestrutível']]);
const WEAPONS = [['', 'Sorteada'], ...opt(Object.keys(WD).filter(k => !['ally', 'enemy'].includes(k)).map(k => [k, WD[k].n || k]))];
const LOOT = { bau: 'Baú', porta_malas: 'Porta-malas', cabine: 'Cabine', carga: 'Carga', capo: 'Capô', carcaca: 'Carcaça', lixo: 'Lixo', armario: 'Armário', gaveta: 'Gaveta', geladeira: 'Geladeira', caixa: 'Caixa', farmacia: 'Farmácia', policia: 'Polícia', cofre: 'Cofre' };
// vida e material de fábrica: do prefab, do modelo do veículo ou do tipo
const stock = p => ({ m: p.m || PROPS[p.t]?.material || 'solid', hp: p.hp ?? VEHICLES[p.model]?.hp ?? PROPS[p.t]?.hp });
const num = (key, label, x = {}) => ({ key, label, type: 'number', ...x }), text = (key, label, x = {}) => ({ key, label, type: 'text', ...x }), color = (key, label) => ({ key, label, type: 'color' }), sel = (key, label, options, x = {}) => ({ key, label, type: 'select', options, ...x });
const units = (role = '') => CAST.units.filter(u => !role || u.role === role).map(u => [u.id, u.n]), HP = num('hp', 'Vida', { min: 1, step: 10, hint: 'da classe' });
export function fieldsFor(kind) {
  const definition = kind.startsWith('object:') ? PROJECT_OBJECTS.find(o => o.id === kind.slice(7)) : null;
  kind = baseKind(kind);
  const p = PREFABS[kind] || {}, G = [], add = (title, fields) => fields.length && G.push({ title, fields });
  if (p.parts) return G;
  if (p.ent === 'deco') {
    const f = []; if (['sign', 'neon'].includes(kind)) f.push(text('t', 'Texto')); if (['sign', 'neon', 'awning'].includes(kind)) f.push(color('c', 'Cor'));
    if (kind === 'paper') f.push(num('s', 'Quantidade', { min: 1, step: 1, def: 3 })); else if (!['sign', 'neon', ...QUARTER_DECO].includes(kind)) f.push(num('s', 'Escala', { min: .1, step: .1, def: 1 }));
    add('Aparência', f); return G;
  }
  if (p.ent === 'flat') { add('Aparência', [color('c', 'Cor')]); return G; }
  if (p.ent === 'room') { add('Ambiente', [sel('k', 'Telhado', opt([['loja', 'Loja'], ['bus', 'Ônibus']]), { def: 'loja' })]); return G; }
  if (p.ent === 'inf') { add('Grupo', [num('n', 'Quantidade', { min: 1, step: 1, def: 1 }), num('r', 'Espalhamento (m)', { min: 0, step: .5, def: 1.5 }), sel('arch', 'Classe', units('infectado'), { def: 'infected' }), HP]); return G; }
  if (p.ent === 'gun') { add('Combate', [...(kind === 'character' ? [sel('arch', 'Quem é', units(), { def: p.arch })] : []), sel('w', 'Arma', WEAPONS), HP, text('sq', 'Esquadrão', { hint: 'Mesma etiqueta = mesmo grupo' })]); return G; }
  if (p.ent === 'squad') { add('Esquadrão', [num('n', 'Integrantes', { min: 1, step: 1, def: 4 }), num('gap', 'Distância (m)', { min: .5, step: .1, def: 1.5 }), sel('arch', 'Classe', units('soldado'), { def: p.arch }), HP, text('sq', 'Etiqueta')]); return G; }
  if (p.ent === 'pt') { add('Comportamento', [{ key: 'uses', label: 'Usos', type: 'tags', hint: 'patrulha, guarda, emboscada…' }, text('tag', 'Etiqueta'), num('cap', 'Vagas', { min: 1, step: 1 }), num('prio', 'Prioridade', { step: 1 })]); return G; }
  if (['npc', 'spot', 'key', 'enc'].includes(p.ent)) { add('História', [text('id', 'Identificador', { hint: 'Nome usado no capítulo' }), ...(p.ent === 'enc' ? [text('squad', 'Esquadrão')] : [])]); return G; }
  if (p.ent === 'pk') { add('Item', [sel('k', 'Conteúdo', opt([['ammo', 'Munição'], ['med', 'Kit médico'], ['grenade', 'Granada'], ['rock', 'Pedra'], ['bottle', 'Garrafa'], ['can', 'Lata'], ['knife', 'Faca'], ['bat', 'Taco'], ['pipe', 'Cano'], ...Object.keys(WD).filter(k => !['ally', 'enemy'].includes(k)).map(k => [k, WD[k].n || k])]))]); return G; }
  if (p.ent === 'fire') { add('Efeito', [num('s', 'Tamanho', { min: .1, step: .1, def: .8 })]); return G; }
  if (p.ent) return G;
  const own = [];
  if (p.t === 'door') own.push({ key: 'open', label: 'Começa aberta', type: 'bool' }, sel('hinge', 'Dobradiça', [[-1, 'Esquerda'], [1, 'Direita']], { def: p.hinge }));
  if (p.t === 'stairs') own.push(sel('dir', 'Sobe para', [[-1, 'Trás'], [1, 'Frente']], { def: p.dir }));
  if (p.t === 'water') { add('Água', [num('depth', 'Profundidade (m)', { min: .4, step: .1, def: p.depth })]); return G; }
  if (p.t === 'cable') { add(labelOf(kind), [num('h', 'Altura da ponta alta (m)', { min: .5, step: .1, def: p.h }), num('y0', 'Altura da ponta baixa (m)', { min: .5, step: .1, def: p.y0 }), sel('dir', 'Ponta alta', [[-1, 'Esquerda'], [1, 'Direita']], { def: p.dir })]); return G; }
  if (['beam', 'plat'].includes(p.t)) own.push(num('y0', 'Parte de baixo (m)', { min: 0, step: .1, ...(p.t === 'plat' ? { def: p.y0 } : {}) }));   // na viga, sem valor próprio, acompanha a altura
  const F = stock(p);
  if (definition) { const disabled = definition.disabledClasses || [], T = objectType(p.t, definition.classes || [], definition.components || {}, disabled); F.m = disabled.includes('indestrutivel') ? 'wood' : definition.classes?.includes('indestrutivel') && !disabled.includes('indestrutivel') ? 'solid' : definition.components?.material ?? p.m ?? T.material; F.hp = disabled.includes('destrutivel') ? Infinity : definition.components?.hp ?? p.hp ?? T.hp; }
  const fixed = F.m === 'solid'; if (p.t !== 'gadget' && !fixed) own.push(sel('m', 'Material (dano)', [['', `${MATERIAL[F.m]} (padrão)`], ...MATERIALS.filter(([m]) => m !== F.m)], { materialDefault: F.m }), num('hp', 'Vida', { min: 1, step: 10, def: F.hp, infinite: true }));
  add(labelOf(kind), own);
  const loot = p.use && p.t === 'furniture' || ['car', 'wreck', 'dump', 'cache', 'cooler'].includes(p.t);
  if (loot) add('Conteúdo', [sel('loot', 'Saque', [['', 'Padrão do objeto'], [false, 'Vazio'], ...opt(Object.keys(CONTAINERS).map(k => [k, LOOT[k] || k]))])]);
  add('História', [text('sid', 'Identificador', { hint: 'Nome usado no capítulo' }), text('label', 'Nome na tela'), ...(p.t === 'gadget' ? [color('tint', 'Cor')] : []), { key: 'lock', label: 'Tranca', type: 'lock' }]);
  return G;
}

/* ---------- o que o objeto faz na partida ---------- */
// [nome, valor] só do que vale para este objeto, já com as mudanças feitas nele
export function factsFor(kind, o = {}) {
  kind = baseKind(kind);
  const p = PREFABS[kind], F = []; if (!p) return F; const add = (k, v) => F.push([k, v]), n = (v, d = 1) => v.toLocaleString('pt-BR', { maximumFractionDigits: d });
  if (p.parts) { const C = {}; for (const [k] of p.parts) C[k] = (C[k] || 0) + 1; for (const [k, v] of Object.entries(C).sort((a, b) => b[1] - a[1]).slice(0, 10)) add(labelOf(k), `${v}×`); return F; }
  if (kind === 'gunman' && o.w && WD[o.w]) { const w = WD[o.w]; if (w.dmg) add('Dano por tiro', n(w.dmg * (w.pel || 1))); if (w.range) add('Alcance', `${n(w.range)} m`); add('Pente', `${w.mag}`); }
  if (p.ent === 'inf') add('Vida somada', o.hp ? n((o.n || 1) * o.hp) : 'a da classe');
  if (p.ent) return F;
  const T = PROPS[p.t] || {}, f = stock(p), m = o.m || f.m, hp = m === 'solid' || o.hp === 'Infinity' || o.lock ? Infinity : Number(o.hp ?? f.hp ?? Infinity), z = sizeOf(kind, o), car = p.t === 'car' && VEHICLES[p.model], bullet = MATS[m]?.bullet;
  if (p.t === 'water') { const d = Number(o.depth ?? p.depth); add('Dá pé', d <= 1.2 ? 'Sim' : 'Não: quem não sabe nadar boia, se afoga ou afunda, conforme a classe'); return F; }
  if (p.t === 'ladder') { add('Uso', 'Espaço agarra; andar contra ela sobe'); add('Sobe até', `${n(z.h + (Number(o.y) || 0))} m`); add('No alto', 'Precisa de piso atrás, sem guarda-corpo'); return F; }
  if (p.t === 'cable') { const a = Number(o.h ?? p.h), b = Number(o.y0 ?? p.y0); add('Uso', Math.abs(a - b) < .3 ? 'Atravessa pendurado' : 'Desce deslizando'); add('Desnível', `${n(Math.abs(a - b))} m`); return F; }
  if (Number.isFinite(hp) && bullet > 0) add('Tiros de pistola até quebrar', n(Math.ceil(hp / (WD.pistol.dmg * bullet)), 0)); else add('Resiste a tiros', Number.isFinite(hp) ? 'A bala atravessa' : 'Indestrutível');
  if (car) { add('Peso', `${n(car.mass, 0)} kg`); add('Velocidade máxima', `${n(car.max * 3.6, 0)} km/h`); }
  else if (T.density) { const kg = z.w * z.d * z.h * T.density; add('Peso', `${n(kg, 0)} kg`); }
  if (T.drivable) add('Dirigível', 'Sim'); if (T.explosive) add('Explode', `raio ${n(T.explosive.r)} m, dano ${T.explosive.dmg}`); if (T.flammable) add('Pega fogo', 'Sim');
  if (T.seeThrough) add('Visão', 'Dá para ver através'); add('Abrigo para a IA', T.cover === false ? 'Não' : 'Sim'); add('Dá para escalar', T.noVault ? 'Não' : 'Sim'); if (T.interactable || p.use) add('Interage com E', 'Sim');
  return F;
}

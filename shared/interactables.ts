// Interagíveis: tudo o que abre com E (porta, carro, armário, gaveta, caixa registradora, caçamba...).
// Um objeto é uma lista de PARTES, e cada parte abre sozinha. É só dados: o servidor lê o que a parte faz, o cliente lê
// como ela se mexe, e os dois usam o mesmo findPart() para saber o que está ao alcance.
//
// Objeto:  { n: nome, parts: [...], look: aparência (móvel montado por dados, ver public/js/world/furniture.js),
//            long: 'z' (o comprimento é o eixo frente-fundos, como nos carros), flip: true (sorteia para que lado fica a frente) }
// Parte:
//   id, n     identificador e nome na tela ("Abrir porta-malas")
//   at        [x0, x1, z0, z1]: onde fica, em fração da meia largura (x) e da meia profundidade (z); z = 1 é a frente
//   face      [x, z]: lado por onde se alcança (sem isso, qualquer lado)
//   reach     distância máxima em metros
//   toggle    abre e fecha; sem isso só abre (gaveta, armário)
//   again     usar não abre nada: só dispara o que a história ligou ao objeto, quantas vezes quiser (bilhete, teclado)
//   shut      o que aparece quando está trancado (sem isso, "<nome> (trancado)")
//   pass      aberta, deixa passar (porta de verdade)
//   seat      lugar do motorista: em vez de abrir, entra e dirige (server/systems/VehicleSystem.js)
//   snd       som de abrir (ver SND em public/js/world/openables.js)
//   does      o que acontece ao abrir: { efeito: parâmetro }, com os efeitos de EFFECTS (server/systems/InteractionSystem.js)
//             loot: tabela de CONTAINERS (items.js), só na primeira vez; noise: raio do barulho; event: gatilho de encontro
//   panels    peças que se mexem (só para quem tem look): { box: [x0, x1, y0, y1] na face da frente, t: 'leaf' | 'glass' | 'drawer' | 'lid', side }
//
// Para criar um objeto novo: uma entrada aqui e uma linha em prefabs.js (t: 'furniture', use: 'nome').
import { boxDist, toLocal, toWorld } from './math.js';
import { propType } from './props.js';
import { los } from './physics.js';
import { can } from './abilities.js';

const ALL = [-1, 1, -1, 1], FRONT = [-.95, .95, .8, 1], F = [0, 1];
// fábricas das partes mais comuns
const drawer = (id, y0, y1, loot = 'gaveta', x0 = -1, x1 = 1) => ({ id, n: 'gaveta', at: [x0, x1, .8, 1], face: F, does: { loot }, snd: 'gaveta', panels: [{ t: 'drawer', box: [x0, x1, y0, y1] }] });
const leaf = (id, x0, x1, side, o = {}) => ({ id, n: 'porta', at: [x0, x1, .8, 1], face: F, snd: 'madeira', ...o, panels: [{ t: o.glass ? 'glass' : 'leaf', box: [x0, x1, 0, 1], side }] });
const carDoor = (id, s, z0, z1) => ({ id, n: 'porta', at: s > 0 ? [.9, 1, z0, z1] : [-1, -.9, z0, z1], face: [s, 0], reach: 1.1, toggle: true, snd: 'carro', does: { loot: 'cabine' } });
const seatDoor = (...a) => ({ ...carDoor(...a), n: 'carro', verb: 'Dirigir', seat: true, does: null });
// veículos: porta do motorista e a do outro lado (n: nome do veículo), porta de correr e portas de trás
const cab = (n, z0, z1) => [{ ...seatDoor('porta_fe', 1, z0, z1), n }, { ...seatDoor('porta_fd', -1, z0, z1), n }];
const slide = (z0, z1) => ({ ...carDoor('porta_lateral', -1, z0, z1), n: 'porta lateral', does: { loot: 'porta_malas' } });
const back = (id, n, x0, x1, loot) => ({ id, n, at: [x0, x1, -1, -.9], face: [0, -1], reach: 1.4, toggle: true, snd: 'carro', does: { loot } });
const CAR_ENDS = loot => [
  { id: 'porta_malas', n: 'porta-malas', at: [-.8, .8, -1, -.85], face: [0, -1], reach: 1.3, toggle: true, snd: 'carro', does: { loot: loot || 'porta_malas' } },
  { id: 'capo', n: 'capô', at: [-.8, .8, .85, 1], face: [0, 1], reach: 1.3, toggle: true, snd: 'carro', does: { loot: 'capo' } }];

export const INTERACTABLES = {
  door: { n: 'porta', parts: [{ id: 'folha', n: 'porta', at: [-1, 1, -1, 1], reach: 1.6, toggle: true, pass: true, shut: 'Porta trancada' }] },
  cache: { n: 'baú', parts: [{ id: 'tampa', n: 'baú', at: [-1, 1, -1, 1], reach: 1.5, snd: 'madeira', does: { loot: 'bau' } }] },
  // a malha dos carros é recortada nas peças pelo id (CUTS em public/js/world/vehicles.js)
  car: { n: 'carro', long: 'z', flip: true, parts: [...CAR_ENDS(), seatDoor('porta_fe', 1, -.08, .3), seatDoor('porta_fd', -1, -.08, .3), carDoor('porta_te', 1, -.5, -.12), carDoor('porta_td', -1, -.5, -.12)] },
  fusca: { n: 'fusca', long: 'z', flip: true, parts: [{ ...CAR_ENDS()[0], at: [-.6, .6, .85, 1], face: [0, 1] }, { ...CAR_ENDS()[1], n: 'motor', at: [-.6, .6, -1, -.85], face: [0, -1] }, ...cab('fusca', -.13, .34)] },
  kombi: { n: 'kombi', long: 'z', flip: true, parts: [back('porta_malas', 'porta-malas', -.8, .8, 'porta_malas'), slide(-.22, .32), ...cab('kombi', .4, .84)] },
  picape: { n: 'picape', long: 'z', flip: true, parts: [back('tampa', 'caçamba', -.8, .8, 'carga'), CAR_ENDS()[1], ...cab('picape', -.14, .36)] },
  furgao: { n: 'furgão', long: 'z', flip: true, parts: [back('porta_traseira_e', 'porta traseira', 0, .9, 'carga'), back('porta_traseira_d', 'porta traseira', -.9, 0, 'cabine'), slide(-.2, .24), CAR_ENDS()[1], ...cab('furgão', .28, .64)] },
  caminhao_bau: { n: 'caminhão', long: 'z', flip: true, parts: [back('porta_traseira_e', 'baú', 0, .9, 'carga'), back('porta_traseira_d', 'baú', -.9, 0, 'carga'), ...cab('caminhão', .53, .89)] },
  caminhao_carroceria: { n: 'caminhão', long: 'z', flip: true, parts: [back('tampa', 'carroceria', -.9, .9, 'carga'), CAR_ENDS()[1], ...cab('caminhão', .42, .68)] },
  wreck: { n: 'carcaça', long: 'z', flip: true, parts: CAR_ENDS('carcaca') },
  dump: { n: 'caçamba', parts: [{ id: 'tampa', n: 'caçamba', at: [-1, 1, -1, 1], reach: 1.2, toggle: true, snd: 'lata', does: { loot: 'lixo' } }] },

  /* ---------- peças da narrativa: só têm o gesto; o que acontece está na história do projeto ---------- */
  note: { n: 'bilhete', parts: [{ id: 'ler', n: 'bilhete', verb: 'Ler', at: ALL, reach: 1.4, again: true }] },
  clipboard: { n: 'prancheta', parts: [{ id: 'ler', n: 'prancheta', verb: 'Ler', at: ALL, reach: 1.4, again: true }] },
  photo_frame: { n: 'quadro', parts: [{ id: 'ler', n: 'quadro', verb: 'Ver', at: ALL, reach: 1.5, again: true }] },
  keypad: { n: 'teclado', parts: [{ id: 'usar', n: 'teclado', verb: 'Usar', at: ALL, reach: 1.3, again: true }] },
  lever: { n: 'alavanca', parts: [{ id: 'puxar', n: 'alavanca', verb: 'Puxar', at: ALL, reach: 1.2, snd: 'lata' }] },
  power_panel: { n: 'quadro de força', parts: [{ id: 'fusivel', n: 'fusível', verb: 'Instalar', at: ALL, reach: 1.4, snd: 'lata', shut: 'Quadro de força: sem fusível' }] },

  /* ---------- móveis ---------- */
  cooler: { n: 'geladeira', look: { c: '#e4e9ee', trim: '#2f6fb8', inner: '#b9d6e6', shelves: 4, goods: true, head: .12 },
    parts: [leaf('porta_e', -1, 0, -1, { n: 'geladeira', glass: true, snd: 'vidro', does: { loot: 'geladeira' } }), leaf('porta_d', 0, 1, 1, { n: 'geladeira', glass: true, snd: 'vidro', does: { loot: 'geladeira' } })] },
  wardrobe: { n: 'armário', look: { c: '#8a5a34', trim: '#6b4427', inner: '#4a2f1c', shelves: 2 },
    parts: [{ id: 'portas', n: 'armário', at: FRONT, face: F, snd: 'madeira', does: { loot: 'armario' }, panels: [{ t: 'leaf', box: [-1, 0, 0, 1], side: -1 }, { t: 'leaf', box: [0, 1, 0, 1], side: 1 }] }] },
  lockers: { n: 'armário de aço', look: { c: '#5d7f93', trim: '#46616f', inner: '#2a3a43', shelves: 1, vents: true },
    parts: [-1, -1 / 3, 1 / 3].map((x, i) => leaf('porta_' + (i + 1), x, x + 2 / 3, -1, { n: 'armário', snd: 'lata', does: { loot: 'armario' } })) },
  dresser: { n: 'cômoda', look: { c: '#a9764a', trim: '#7d5231', inner: '#5a3b22' }, parts: [drawer('gaveta_1', .68, 1), drawer('gaveta_2', .36, .66), drawer('gaveta_3', .04, .34)] },
  medicine: { n: 'armário de remédios', look: { c: '#e6ebee', trim: '#c23a30', inner: '#b9c9d2', shelves: 2, goods: true },
    parts: [{ id: 'portas', n: 'armário de remédios', at: FRONT, face: F, snd: 'vidro', does: { loot: 'farmacia' }, panels: [{ t: 'glass', box: [-1, 0, 0, 1], side: -1 }, { t: 'glass', box: [0, 1, 0, 1], side: 1 }] }] },
  filing: { n: 'arquivo', look: { c: '#7d8790', trim: '#5b646c', inner: '#33393f' }, parts: [drawer('gaveta_1', .68, 1), drawer('gaveta_2', .36, .66), drawer('gaveta_3', .04, .34)] },
  desk: { n: 'mesa', look: { c: '#96683f', trim: '#6e4a2c', inner: '#4a311d', desk: .2 }, parts: [drawer('gaveta_1', .5, .9, 'gaveta', .2, .95), drawer('gaveta_2', .06, .46, 'gaveta', .2, .95)] },
  safe: { n: 'cofre', look: { c: '#3c4650', trim: '#c9a24a', inner: '#191d21', shelves: 1, wheel: true }, parts: [leaf('porta', -1, 1, -1, { n: 'cofre', snd: 'lata', does: { loot: 'cofre' } })] },
  register: { n: 'caixa registradora', look: { c: '#3a3f47', trim: '#23272d', inner: '#15181c', model: ['shop/cash-register', .34] },
    parts: [{ ...drawer('gaveta', 0, 1, 'caixa'), n: 'caixa registradora', at: [-1, 1, -1, 1], face: null, reach: 1.5, snd: 'caixa', does: { loot: 'caixa', noise: 5 } }] }
};

// definição do objeto: a do prefab (use) ou a do tipo do prop (interactable, em props.js)
export const defOf = o => INTERACTABLES[o.use || propType(o).interactable] || null;
// habilidade que o personagem precisa ter para mexer nesta parte
export const partAbility = p => p.seat ? 'dirigir' : p.pass ? 'abrir' : p.does?.loot ? 'saquear' : 'usar';
export const defId = o => o.use || propType(o).interactable;
export const isOpen = (o, i) => !!(o.on >> i & 1);
export const partIndex = (o, id) => defOf(o).parts.findIndex(p => p.id === id);

// estado inicial de um prop recém-criado: giro, partes já abertas (open: ['porta_malas'] no prefab) e o que já foi saqueado
export function setupInteract(o) {
  const D = defOf(o); if (!D) return o;
  if (o.rot === undefined) o.rot = D.long === 'z' ? (o.w > o.d ? 1 : 0) : (o.w >= o.d ? 0 : 3);
  if (D.flip && o.flip !== false) o.rot = (o.rot + (o.vs & 1) * 2) & 3;
  o.on = 0; o.got = 0; D.parts.forEach((p, i) => { if (p.pass ? o.open : [o.openParts || []].flat().includes(p.id)) o.on |= 1 << i; });
  return o;
}

// gira (x, z) em passos de 90°
export const quarter = (x, z, r) => r === 1 ? [-z, x] : r === 2 ? [-x, -z] : r === 3 ? [z, -x] : [x, z];
// caixa da parte no mundo { x, z, w, d }
export function partBox(o, p) {
  if (o.tilt) return o;   // tombado: as partes não têm mais lado certo, alcança-se por qualquer um
  if (o.yaw !== undefined) { const [x0, x1, z0, z1] = p.at, [x, z] = toWorld(o, (x0 + x1) / 2 * o.hw, (z0 + z1) / 2 * o.hd); return { x, z, yaw: o.yaw, hw: (x1 - x0) / 2 * o.hw, hd: (z1 - z0) / 2 * o.hd }; }
  const r = o.rot || 0, odd = r & 1, hw = (odd ? o.d : o.w) / 2, hd = (odd ? o.w : o.d) / 2, [x0, x1, z0, z1] = p.at;
  const [x, z] = quarter((x0 + x1) / 2 * hw, (z0 + z1) / 2 * hd, r), w = (x1 - x0) * hw, d = (z1 - z0) * hd;
  return { x: o.x + x, z: o.z + z, w: odd ? d : w, d: odd ? w : d };
}
const clampTo = (v, m) => Math.max(-m, Math.min(m, v));
const nearest = (q, c) => q.yaw !== undefined ? (([x, z]) => toWorld(q, clampTo(x, q.hw), clampTo(z, q.hd)))(toLocal(q, c.x, c.z)) : [Math.max(q.x - q.w / 2, Math.min(c.x, q.x + q.w / 2)), Math.max(q.z - q.d / 2, Math.min(c.z, q.z + q.d / 2))];

// parte ao alcance de c: { o, i, p (definição), x, z (ponto mais perto) } ou null. A fechada mais próxima ganha; a aberta só
// entra quando dá para fechar, e depois das fechadas (assim E vai abrindo uma a uma). Parede no meio bloqueia.
const REACH = 1.3;
export function findPart(c, obs) {
  const y = c.y || 0, cand = [];
  for (const o of obs) {
    if (o.dead || o.drv || o.held || Math.abs(c.x - o.x) > o.w / 2 + 2 || Math.abs(c.z - o.z) > o.d / 2 + 2) continue;
    const D = defOf(o); if (!D || y - (o.y0 || 0) > 1.1 || (o.y0 || 0) - y > 1.4) continue;   // mesmo andar (ou preso na parede, na altura da mão)
    D.parts.forEach((p, i) => {
      if (!can(c, partAbility(p)) || o.tilt && p.seat) return;   // veículo tombado não se dirige
      const open = isOpen(o, i); if (open && !p.toggle && !p.again) return;
      const q = partBox(o, p), d = boxDist(q, c.x, c.z); if (d > (p.reach || REACH)) return;
      if (o.tilt) { /* sem lado */ }
      else if (p.face && o.yaw !== undefined) { const [lx, lz] = toLocal(o, c.x, c.z), [fx, fz] = p.face; if (lx * fx + lz * fz < (fx ? o.hw : o.hd) - .45) return; }
      else if (p.face) { const [fx, fz] = quarter(...p.face, o.rot || 0), half = fx ? o.w / 2 : o.d / 2; if ((c.x - o.x) * fx + (c.z - o.z) * fz < half - .45) return; }
      const [x, z] = nearest(q, c); cand.push({ o, i, p, x, z, s: d + (open && !p.pass ? 2 : 0) + i * .001 });
    });
  }
  cand.sort((a, b) => a.s - b.s);
  return cand.find(k => los(c.x, c.z, k.x, k.z, obs.filter(q => q !== k.o), y, y)) || null;
}
// texto da ação na tela
export const partName = k => k.o.label || k.p.n;
export const partLabel = k => k.o.lock && !isOpen(k.o, k.i) ? k.p.shut || `${partName(k)} (trancado)` : `${isOpen(k.o, k.i) && !k.p.again && !k.p.seat ? 'Fechar' : k.p.verb || 'Abrir'} ${partName(k)}`;

import { buildLevel, bx } from '../../../shared/prefabs.js';
const wall = (x0, x1, z0, z1) => ['wall', ...bx(x0, x1, z0, z1, { hp: Infinity })];
const spot = (id, x, z, w = 10, d = 10) => ['spot', x, z, { id, w, d }];
const room = (x, z, w, d) => ['room', x, z, { w, d }];
// Salas fechadas com acesso pela frente; o interior pode ser dividido em outros ambientes.
const hall = (w = 30) => [room(0, -17, w, 20), wall(-w/2,w/2,-27,-26.7), wall(-w/2,-w/2+.3,-27,-7), wall(w/2-.3,w/2,-27,-7), wall(-w/2,-2,-7,-6.7), ['door',0,-7,{w:3}], wall(2,w/2,-7,-6.7)];
const markers = (gx, gz, cx, cz, ix, iz, item) => [
  ['npc',gx,gz,{id:'guia',ang:0}], ['npc',cx,cz,{id:'contato',ang:0}],
  spot('inicio',0,25,14,8), spot('destino',ix,iz), spot('area',0,3,38,26)
];
const maps = {
  capitulo2: { name:'Praça da caixa d’água', item:'bilhete', positions:[-5,24,18,-19,-17,-20], place:[
    ['building',-25,13,{w:9,d:30}], ['building',25,15,{w:9,d:26}], ['car',-9,19,{rot:1}], ['wreck_cold',8,13],
    ['planter',-9,5], ['planter',9,5], ['tree',-9,5], ['tree',9,5], ['bench',-5,1], ['bench',5,1],
    ['fence',0,-4,{w:12}], ['barrier',-13,-2], ['lamp',-15,11], ['lamp',15,11],
    room(-17,-18,12,10), wall(-23,-11,-23,-22.7), wall(-23,-22.7,-23,-13), wall(-11.3,-11,-23,-13),
    wall(-23,-19,-13,-12.7), ['door',-18,-13,{w:2}], wall(-17,-11,-13,-12.7),
    ['counter',-20,-21], ['shelf',-14,-21], ['desk',-21,-16,{sid:'mesa_banca',loot:false}], ['sign',-17,-12.5,{text:'BANCA DA PRAÇA',w:7}],
    ['burn_bin',20,-16], ['crate_small',21,-20], ['infected',-4,1,{n:3,r:3}], ['infected',-16,-9,{n:2,r:2}]
  ]},
  capitulo3: { name:'Estação de bombeamento', item:'registro', positions:[-5,24,19,8,-10,-21], place:[
    ['fence',-18,18,{w:15}], ['fence',18,18,{w:15}], ['roadblock',0,15], ['container',-17,8], ['container',-17,3],
    ['caminhao_carroceria',9,12], ['barrel',15,2], ['generator',17,5], ['infected',-1,2,{n:4,r:4}],
    ...hall(), wall(-3,-2.7,-27,-20), ['door',-2.85,-18.5,{rot:1,w:2,sid:'porta_controle',lock:{flag:'bomba_isolada',msg:'Isole a bomba sul antes de abrir a sala de controle.'}}], wall(-3,-2.7,-17.5,-7),
    ['generator',9,-23], ['generator',5,-23], ['workbench',9,-10], ['lever',4,-26.7,{sid:'valvula',label:'válvula da bomba sul'}], ['key_item',-10,-21,{id:'registro'}],
    ['clipboard',7,-26.7,{sid:'aviso'}], ['desk',-10,-23], ['filing',-13,-24], ['sign',0,-6.5,{text:'ESTAÇÃO DE BOMBEAMENTO',w:12}]
  ]},
  capitulo4: { name:'Escola Boa Vista', item:'amostra', positions:[-5,24,12,-20,-12,-21], place:[
    ['bus',-12,16], ['fence',14,17,{w:15}], ['roadblock',3,17], ['tree',-17,8], ['tree',17,8], ['bench',-10,5], ['bench',10,5],
    ['infected',2,10,{n:3,r:3}], ['infected',-12,-4,{n:2,r:2}], ...hall(38),
    wall(-1,-.7,-27,-21), ['door',-.85,-19.5,{rot:1,w:2}], wall(-1,-.7,-18.5,-12),
    ['desk',-14,-24], ['desk',-9,-24], ['desk',-14,-17], ['desk',-9,-17], ['shelf',-17,-25],
    ['medicine',-6,-25,{sid:'armario_amostra',loot:false}], ['stretcher',8,-23], ['iv_stand',10,-23], ['stretcher',15,-23], ['counter',8,-12], ['crate_small',16,-12],
    ['sign',0,-6.4,{text:'ESCOLA BOA VISTA - ABRIGO',w:14}]
  ]},
  capitulo5: { name:'Pátio de manutenção', item:'mapa', positions:[-5,24,18,-21,-18,-20], place:[
    ['wreck',0,16], ['police_car',8,15,{rot:1}], ['roadblock',-8,15], ['roadblock',11,7],
    ['container',-8,4], ['container',5,-3], ['container',-8,-10], ['container',9,-15], ['crate',-15,6], ['crate_tall',14,0], ['barrel',16,-8],
    ['fence',-20,3,{rot:1,w:20}], ['infected',-3,6,{n:4,r:3}], ['infected',5,-12,{n:3,r:3}],
    room(-18,-19,10,10), wall(-23,-13,-24,-23.7), wall(-23,-22.7,-24,-14), wall(-13.3,-13,-24,-14),
    wall(-23,-19,-14,-13.7), ['door',-18,-14,{w:2,sid:'porta_escritorio',lock:{flag:'escritorio_aberto',msg:'O escritório está trancado. O teclado pede o código.'}}], wall(-17,-13,-14,-13.7),
    ['keypad',-15,-13.7,{sid:'teclado'}], ['clipboard',-21,-13.7,{sid:'aviso'}], ['desk',-20,-22,{sid:'mesa_mapa',loot:false}], ['lockers',-14,-22], ['workbench',-15,-18],
    ['burn_bin',19,-17], ['car',22,-24], ['sign',-18,-13.5,{text:'MANUTENÇÃO',w:8}]
  ]},
  capitulo6: { name:'Clínica Boa Vista', item:'amostra', positions:[-5,24,0,-16,9,-20], place:[
    ['wreck_cold',-8,15], ['car',8,15,{rot:1}], ['barrier',-3,8], ['barrier',8,4], ['infected',0,5,{n:5,r:5}], ['infected',-12,-2,{n:2,r:2}],
    ['burn_bin',-19,-2], ['npc',-17,0,{id:'tiao',ang:0}], ...hall(), ['counter',-9,-13], ['seat',10,-10], ['seat',11,-10],
    ['stretcher',-7,-23], ['iv_stand',-5,-23], ['medicine',10,-25], ['generator',13,-23], ['desk',5,-18],
    ['sign',0,-6.5,{text:'CLÍNICA BOA VISTA',w:12}]
  ]}
};
export function chapterLevel(id) {
  const m = maps[id];
  return seed => buildLevel({ id, look:'cidade', floor:'asphalt', env:[id === 'capitulo5' ? 21 : 18,'wet'], zones:[m.name], zoneZ:[{n:m.name,z0:50,z1:-50}], bounds:{x0:-30,x1:30,z0:-32,z1:32}, start:{x:0,z:26}, exit:{x:0,z:-1e6}, place:[...markers(...m.positions,m.item),...m.place] }, seed);
}

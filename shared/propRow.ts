// Linha de rede de um prop. Fica em shared porque o servidor a envia e o editor de níveis a usa para montar o mesmo visual do jogo.
import { round2 as r2 } from './math.js';
// prop: [id, x, z, w, d, h, tipo, semente visual, y0, eixo, direção, aberto, dobradiça, material, giro, partes abertas, interagível, modelo, trancado (1 chave, 2 eletrônico), nome na tela, cor, ângulo livre (carro já dirigido; w e d são as medidas no eixo dele) ou null, peça do roteiro (não sai do lugar), quartos de volta (ver carry.js), graus além de rot, inclinação (ver tiltProp em tilt.js)]
const r3 = v => Math.round(v * 1000) / 1000;
const fixed = o => !!o.sid || !!o.burnBin;
export const propRow = o => {
  const free = o.freeRot != null;
  const row = [o.id, r2(o.x), r2(o.z), r2(free ? o.baseW : o.yaw === undefined ? o.w : o.hw * 2), r2(free ? o.baseD : o.yaw === undefined ? o.d : o.hd * 2), r2(o.h), o.t, o.vs, r2(o.y0 || 0), o.ax || 0, o.dir || 0, o.open ? 1 : 0, o.hinge || 0, o.m || 'solid', free ? o.rot || 0 : o.yaw === undefined ? o.rot || 0 : 0, o.on || 0, o.use || 0, o.model || 0, o.lock ? (o.lock.flag ? 2 : 1) : 0, o.label || 0, o.tint || 0, ...(o.yaw === undefined && !fixed(o) && !o.turn && !free ? [] : [o.yaw === undefined ? null : r3(o.yaw), fixed(o) ? 1 : 0, o.turn || 0, ...(free ? [o.freeRot, ...(o.tilt ? [o.tilt.map(r3)] : [])] : [])])];
  if (o.objectType) { while (row.length < 26) row.push(null); row.push(o.objectType); }
  if (o.invisible) { while (row.length < 27) row.push(null); row.push(1); }
  if (o.visualModel) { while (row.length < 28) row.push(null); row.push(o.visualModel); }
  if (o.attachmentRoot || o.parentId || o.light) { while (row.length < 29) row.push(null); row.push(o.attachmentRoot || o.id, o.parentId || 0, o.light || null); }
  return row;
};

// Inclinação de um objeto: giro em X e Z, além do giro vertical. Opção tilt: [x, z] em graus, no espaço do próprio objeto
// (a orientação completa é Ry(yaw) · Rx(x) · Rz(z), a ordem 'YXZ' do three.js).
// O objeto gira em volta do centro e se apoia: o ponto mais baixo continua na altura da base.
// A colisão é sempre uma caixa em pé com giro vertical: a menor que envolve o objeto inclinado.
import { PI } from './math.js';
import { placeCar } from './vehicle.js';

const RAD = PI / 180, mul = (A, B) => A.map(r => [0, 1, 2].map(j => r[0] * B[0][j] + r[1] * B[1][j] + r[2] * B[2][j]));
const deg = v => Math.round(v / RAD * 100) / 100 || 0, wrap = a => { a = ((a + 180) % 360 + 360) % 360 - 180; return a === -180 ? 180 : a; };
export const isTilted = t => !!t && (!!t[0] || !!t[1]);
export const tiltMatrix = ([x, z]) => { const C = Math.cos(x * RAD), S = Math.sin(x * RAD), c = Math.cos(z * RAD), s = Math.sin(z * RAD); return [[c, -s, 0], [C * s, C * c, -S], [S * s, S * c, C]]; };
export const apply = (M, v) => M.map(r => r[0] * v[0] + r[1] * v[1] + r[2] * v[2]);
// meias medidas da caixa que envolve o objeto inclinado, no eixo dele (antes do giro vertical)
export const tiltHalf = (t, h) => isTilted(t) ? tiltMatrix(t).map(r => Math.abs(r[0]) * h[0] + Math.abs(r[1]) * h[1] + Math.abs(r[2]) * h[2]) : h;

const aroundY = yaw => { const c = Math.cos(yaw), s = Math.sin(yaw); return [[c, 0, s], [0, 1, 0], [-s, 0, c]]; };
// gira em volta de um eixo horizontal do mundo { x, z }. yaw e amount em graus. Devolve { yaw, tilt }
export function tiltAround(yaw, tilt, axis, amount) {
  const { x, z } = axis, c = Math.cos(amount * RAD), s = Math.sin(amount * RAD), k = 1 - c;
  const R = mul([[c + x * x * k, -z * s, x * z * k], [z * s, c, -x * s], [x * z * k, x * s, c + z * z * k]], mul(aroundY(yaw * RAD), tiltMatrix(tilt)));
  // deitado a 90° em X, giro vertical e Z viram o mesmo movimento: o giro vertical fica como estava
  if (Math.abs(R[1][2]) > .9999999) { const Q = mul(aroundY(-yaw * RAD), R), up = R[1][2] < 0 ? 1 : -1; return { yaw, tilt: [90 * up, wrap(deg(Math.atan2(up * Q[2][0], Q[0][0])))] }; }
  const a = deg(Math.asin(-R[1][2])), y = deg(Math.atan2(R[0][2], R[2][2])), b = deg(Math.atan2(R[1][0], R[1][1]));
  // a mesma orientação tem duas escritas: vale a que menos mexe no giro vertical
  return Math.abs(wrap(y - yaw)) <= 90 ? { yaw: y, tilt: [a, wrap(b)] } : { yaw: wrap(y + 180), tilt: [wrap(180 - a), wrap(b + 180)] };
}

// Inclina um prop já criado em pé (w e d como estão no mundo, com os quartos de rot). Guarda o tamanho original para o visual:
// o.tilt = [x, z, quartos de volta, altura em pé]
export function tiltProp(o, tilt, yaw) {
  const r = (o.rot || 0) & 3, H = o.h - (o.y0 || 0), [lw, ld] = r & 1 ? [o.d, o.w] : [o.w, o.d], h = tiltHalf(tilt, [lw / 2, H / 2, ld / 2]);
  o.tilt = [tilt[0], tilt[1], r, H]; o.baseW = o.w; o.baseD = o.d; o.freeRot ??= 0; placeCar(o, o.x, o.z, yaw);
  o.hw = h[0]; o.hd = h[2]; o.h = (o.y0 || 0) + 2 * h[1]; return placeCar(o, o.x, o.z, yaw);
}

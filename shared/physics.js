// Física do mundo: colisão com props, chão (escadas, mezaninos, caixotes), linha de visão e linha de tiro.
// Props têm base (y0) e topo (h). Personagens têm altura (y): o que está abaixo do degrau não bloqueia e topos viram chão.
//
// Por que não usar uma engine de física pronta (Rapier, Cannon)? Porque o servidor e o cliente precisam rodar
// EXATAMENTE o mesmo código de movimento (o cliente prevê o próprio movimento; ver shared/movement.js) e o mundo é
// simples: caixas alinhadas aos eixos e personagens que são círculos. Com essas duas formas, toda colisão vira
// conta de "ponto mais próximo" e "raio contra caixa", que cabem em poucas linhas e são baratas para 100 personagens.
import { G } from './config.js';
import { rayBox, boxDist } from './math.js';
import { PROPS, propType } from './props.js';

export const STEP = .45, BODY = 1.55;   // altura do degrau e do corpo
// passable: porta aberta, prop destruído ou decoração pisável não bloqueiam ninguém
export const passable = o => o.open || o.dead || !!PROPS[o.t]?.walkable;
export const seeThrough = o => !!PROPS[o.t]?.seeThrough;
export const canVault = o => !propType(o).noVault;
// o prop bloqueia quem está na altura y? Só se ocupa a faixa entre o joelho (y + degrau) e a cabeça (y + corpo):
// abaixo disso dá para subir (vira chão), acima dá para passar por baixo (mezanino)
export const blocksAt = (o, y) => !passable(o) && (o.y0 || 0) < y + BODY && o.h > y + STEP;

// topo da superfície do prop em (x, z). A escada é uma rampa: k vai de 0 a 1 ao longo do eixo dela
// (posição relativa dentro da caixa) e a altura cresce linearmente com k (interpolação linear).
export function topAt(o, x, z) {
  if (o.t !== 'stairs') return o.h;
  const k = o.ax === 'z' ? (o.dir > 0 ? (z - (o.z - o.d / 2)) / o.d : ((o.z + o.d / 2) - z) / o.d) : (o.dir > 0 ? (x - (o.x - o.w / 2)) / o.w : ((o.x + o.w / 2) - x) / o.w);
  return Math.max(0, Math.min(1, k)) * o.h;
}
// Altura do chão embaixo de (x, z) para quem está na altura y: o topo mais alto que ainda dá para alcançar com um passo.
// m é uma folga na borda para o pé não "escorregar" do caixote ao pisar bem na quina.
export function groundAt(x, z, y, obs, m = .12) {
  let g = 0;
  for (const o of obs) {
    if (o.open || o.dead || o.t === 'door') continue;
    if (Math.abs(x - o.x) > o.w / 2 + m || Math.abs(z - o.z) > o.d / 2 + m) continue;
    const t = topAt(o, x, z); if (t <= y + STEP && t > g) g = t;
  }
  return g;
}
// Empurra um círculo (personagem) para fora dos props. É a "resolução por penetração": deixa o personagem andar
// livremente e, se ele entrou numa caixa, empurra de volta para fora pelo caminho mais curto.
//   1. Ponto da caixa mais próximo do centro do círculo: clamp das coordenadas do centro aos limites da caixa.
//   2. Se a distância até esse ponto é menor que o raio, há sobreposição de (r − d): empurra ao longo do vetor
//      (centro − ponto), que é a normal da superfície naquele lugar. Isso faz o personagem DESLIZAR na parede
//      quando anda na diagonal, em vez de grudar (só a componente que entra na parede é cancelada).
//   3. Se o centro está dentro da caixa (d = 0, sem direção), sai pelo lado mais perto.
export function collide(p, r, obs) {
  const y = p.y || 0;
  for (const o of obs) {
    if (!blocksAt(o, y)) continue;
    const hx = o.w / 2, hz = o.d / 2;
    const cx = Math.max(o.x - hx, Math.min(p.x, o.x + hx)), cz = Math.max(o.z - hz, Math.min(p.z, o.z + hz));
    const dx = p.x - cx, dz = p.z - cz, d2 = dx * dx + dz * dz; if (d2 >= r * r) continue;
    if (d2 > 1e-6) { const d = Math.sqrt(d2), k = (r - d) / d; p.x += dx * k; p.z += dz * k; }
    else {
      const l = p.x - (o.x - hx), rr = o.x + hx - p.x, t = p.z - (o.z - hz), b = o.z + hz - p.z, m = Math.min(l, rr, t, b);
      if (m === l) p.x -= l + r; else if (m === rr) p.x += rr + r; else if (m === t) p.z -= t + r; else p.z += b + r;
    }
  }
}
// Gravidade e degraus: sobe o que cabe no passo, cai do que não tem chão embaixo.
// Integração de Euler semi-implícita: primeiro a velocidade recebe a aceleração (v += g·dt), depois a posição
// recebe a velocidade nova (y += v·dt). É a forma mais simples de integrar e é estável para um passo pequeno (1/30 s).
// c.land guarda a velocidade do impacto, que o cliente usa para o som e o "amassar" da queda.
export function vstep(c, dt, obs) {
  const y = c.y || 0, g = groundAt(c.x, c.z, y, obs);
  if (y > g + .02) { c.vy = (c.vy || 0) - G * dt; c.y = y + c.vy * dt; if (c.y <= g) { c.land = -c.vy; c.y = g; c.vy = 0; } }
  else { c.y = g; c.vy = 0; }
}
// Movimento simples (NPCs): direção normalizada × velocidade × dt, com colisão e gravidade.
// Normalizar (dividir pelo comprimento) evita que andar na diagonal seja mais rápido: (1, 1) tem comprimento √2.
// Multiplicar por dt (segundos desde o último passo) torna a velocidade independente da taxa de atualização.
export function move(c, mx, mz, sp, dt, obs) {
  const m = Math.hypot(mx, mz); if (m > 1) { mx /= m; mz /= m; }
  c.x += mx * sp * dt; c.z += mz * sp * dt; collide(c, c.r || .42, obs); vstep(c, dt, obs);
}
// Linha de visão na altura dos olhos: um raio de A até B. Para cada caixa que o raio cruza antes de chegar em B,
// calcula a altura da linha naquele ponto (interpolação linear entre os olhos de A e de B, pela fração t/d do caminho)
// e vê se essa altura está dentro da caixa. Assim um caixote baixo não tapa a visão de quem está num mezanino.
export function los(ax, az, bx, bz, obs, ay = 0, by = ay) {
  const d = Math.hypot(bx - ax, bz - az); if (d < .01) return true;
  const dx = (bx - ax) / d, dz = (bz - az) / d, h0 = ay + 1.3, h1 = by + 1.3;
  for (const o of obs) { if (passable(o) || seeThrough(o)) continue; const t = rayBox(ax, az, dx, dz, o); if (t >= d) continue; const bh = h0 + (h1 - h0) * t / d; if (bh >= (o.y0 || 0) && bh <= o.h) return false; }
  return true;
}

/* ---------- cobertura e linha de tiro ---------- */
// Prop baixo: quem está de pé atira e é atingido por cima dele; agachado atrás, fica protegido.
export const isLow = (o, y = 0) => canVault(o) && o.h - y <= 1.7 && o.h > y && (o.y0 || 0) <= y + .1;
export const covered = c => !!c.crouch && !(c.peek > 0) && !(c.roll > 0);
// A bala sai do peito de A e vai até a altura mirada em B; o prop só bloqueia se a bala cruza a altura dele (bh).
// Regra de jogo para cobertura baixa: quem atira de perto de um caixote atira por cima dele (senão não dá para
// usar cobertura), e o caixote só protege o alvo se ele estiver agachado colado nele.
export function shotBlock(o, t, ax, az, ay, bh, target) {
  if (passable(o) || propType(o).shootThrough) return false;
  if (bh < (o.y0 || 0) || bh > o.h) return false;
  if (isLow(o, ay)) {
    if (t < 1.1 && boxDist(o, ax, az) < 1.1) return false;
    if (target && !(covered(target) && boxDist(o, target.x, target.z) < 1.4)) return false;
  }
  return true;
}
// a IA pode atirar em b daqui? (mesma regra da bala, usada para decidir sem disparar)
export function shotClear(a, b, obs) {
  const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz); if (d < 1e-3) return true;
  const ux = dx / d, uz = dz / d, h0 = (a.y || 0) + 1.2, h1 = (b.y || 0) + 1.1;
  for (const o of obs) { const t = rayBox(a.x, a.z, ux, uz, o); if (t >= d) continue; if (shotBlock(o, t, a.x, a.z, a.y || 0, h0 + (h1 - h0) * t / d, b)) return false; }
  return true;
}

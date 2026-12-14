// Matemática e geometria pura, sem estado: usada pelo servidor e pelo cliente.
//
// Convenção de eixos do jogo inteiro (a mesma do three.js):
//   x = direita/esquerda no chão, z = frente/trás no chão, y = altura.
// O jogo é "top-down": quase toda a lógica acontece no plano x-z (2D) e a altura (y) só entra
// em pontos específicos (pular caixote, mezanino, altura do tiro). Pensar em 2D deixa tudo mais simples e rápido.
//
// Ângulos: um ângulo `a` aponta para a direção (sin a, cos a) no plano x-z.
// Por isso a = 0 olha para +z e a = π/2 olha para +x. Para achar o ângulo de um vetor (dx, dz) usa-se atan2(dx, dz)
// (repare: x primeiro, ao contrário do atan2(y, x) da escola, porque o "zero" do jogo é o eixo z).
export const PI = Math.PI, TAU = Math.PI * 2;   // TAU = uma volta inteira (2π radianos = 360°)

// Gerador pseudoaleatório determinístico (algoritmo mulberry32).
// Math.random() dá números diferentes em cada máquina. Um gerador com "seed" (semente) dá SEMPRE a mesma sequência
// para a mesma semente: assim o servidor e o cliente podem gerar o mesmo detalhe visual (posição de um caixote,
// cor de uma placa) sem trocar esses dados pela rede. Os números mágicos e os XOR/shift só "embaralham bits" de um
// jeito barato e bem distribuído; o resultado final é dividido por 2^32 para cair entre 0 e 1.
export function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
// número aleatório entre a e b (interpolação linear de um sorteio entre 0 e 1)
export const rand = (a, b) => a + Math.random() * (b - a);
// item aleatório de uma lista (o "| 0" corta a parte decimal: vira índice inteiro)
export const pick = arr => arr[Math.random() * arr.length | 0];
export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
// arredonda para 2 casas: os números vão pela rede como texto (JSON); menos casas = pacotes menores
export const round2 = v => Math.round(v * 100) / 100;

// Diferença entre dois ângulos, sempre no intervalo (-π, π].
// Ângulos "dão a volta": 350° e 10° estão a 20° de distância, não 340°. Sem isso, um personagem que olha para 350°
// e quer olhar para 10° giraria quase uma volta inteira pelo lado errado. O truque: soma π, tira o resto da divisão
// por uma volta (o segundo "+ TAU) % TAU" corrige o resto negativo do JavaScript) e subtrai π de volta.
export const angDiff = (a, b) => ((a - b + PI) % TAU + TAU) % TAU - PI;
// Gira o ângulo a em direção a b, no máximo k radianos (k = velocidade de giro × dt).
// É o que faz um inimigo virar aos poucos em vez de "teleportar" a mira.
export const turn = (a, b, k) => { const d = angDiff(b, a); return a + Math.max(-k, Math.min(k, d)); };

// Distância de um ponto (x, z) até a borda de uma caixa alinhada aos eixos (centro o.x/o.z, largura o.w, profundidade o.d).
// Ideia: em cada eixo, quanto o ponto passa da metade da caixa (se não passa, 0). Depois Pitágoras (hypot) junta os dois.
// Dentro da caixa dá 0.
export const boxDist = (o, x, z) => Math.hypot(Math.max(Math.abs(x - o.x) - o.w / 2, 0), Math.max(Math.abs(z - o.z) - o.d / 2, 0));

// Raio contra caixa alinhada aos eixos (o método das "placas", slab method).
// Um raio é origem + t × direção (direção com comprimento 1, então t é a distância em metros).
// Em cada eixo, a caixa é uma faixa entre mn e mx. Resolvendo  oo + t·dd = mn  e  oo + t·dd = mx  achamos quando o raio
// entra (a) e sai (b) daquela faixa. O raio está dentro da caixa quando está dentro das DUAS faixas ao mesmo tempo:
// a entrada real é o maior dos "a" (t0) e a saída é o menor dos "b" (t1). Se t0 > t1, as faixas não se sobrepõem: errou.
// Usado para balas, linha de visão e "tem parede atrás?".
export function rayBox(ox, oz, dx, dz, o) {
  let t0 = 0, t1 = 1e9;
  const ax = [[ox, dx, o.x - o.w / 2, o.x + o.w / 2], [oz, dz, o.z - o.d / 2, o.z + o.d / 2]];
  for (const [oo, dd, mn, mx] of ax) {
    // raio paralelo a esse eixo: ou está dentro da faixa o tempo todo, ou nunca
    if (Math.abs(dd) < 1e-9) { if (oo < mn || oo > mx) return Infinity; continue; }
    let a = (mn - oo) / dd, b = (mx - oo) / dd; if (a > b) [a, b] = [b, a];   // direção negativa troca entrada e saída
    t0 = Math.max(t0, a); t1 = Math.min(t1, b); if (t0 > t1) return Infinity;
  }
  return t0;
}
// Raio contra círculo (o corpo de um personagem visto de cima é um círculo de raio ~0,42 m).
// Substituindo o raio  P = O + t·D  na equação do círculo  |P − C|² = r²  sai uma equação do 2º grau em t:
//   t² + 2(F·D)t + (|F|² − r²) = 0, com F = O − C. (Como |D| = 1, o termo de t² tem coeficiente 1.)
// O discriminante (disc) diz se o raio cruza o círculo; a raiz menor (−b − √disc) é o ponto de entrada.
// Se a origem já está dentro do círculo (c < 0), acerta na distância 0.
export function rayCircle(ox, oz, dx, dz, cx, cz, r) {
  const fx = ox - cx, fz = oz - cz, b = fx * dx + fz * dz, c = fx * fx + fz * fz - r * r, disc = b * b - c;
  if (disc < 0) return Infinity; const t = -b - Math.sqrt(disc); return t >= 0 ? t : (c < 0 ? 0 : Infinity);
}

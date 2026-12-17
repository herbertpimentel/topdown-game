# Fazendo um jogo do zero

Este tutorial é para quem já sabe programar, mas nunca fez um jogo. Vamos construir, passo a passo, um jogo de tiro visto de cima, parecido com o deste repositório. Cada passo resolve um problema que você acabou de ver acontecer. Nenhum conceito aparece antes da hora em que ele faz falta.

Você vai precisar só de um navegador e de um editor de texto. Até a Parte 5 tudo cabe num único arquivo HTML. Copie cada trecho, rode e veja o resultado antes de seguir.

---

# Parte 1. O coração de um jogo

## 1.1 Um programa que não espera

A maioria dos programas que você já escreveu fica parada esperando alguma coisa. Um site espera um clique. Um servidor espera uma requisição. Quando ela chega, o programa reage e volta a esperar.

Um jogo é diferente. Mesmo que você não toque em nada, o mundo continua: o inimigo anda, a fumaça sobe, a granada cai. Então o jogo não pode ficar parado esperando. Ele faz a mesma coisa várias vezes por segundo, sem parar:

1. vê o que o jogador está apertando;
2. atualiza o mundo (move as coisas, aplica as regras);
3. desenha o mundo na tela.

E volta ao passo 1. Isso se chama **game loop** (laço do jogo). Cada volta desse laço é um **quadro** (*frame*). Quando dizem que um jogo roda a "60 FPS" (*frames per second*), quer dizer que esse laço dá 60 voltas por segundo.

Por que tantas? Porque o olho humano vê uma sequência rápida de imagens paradas como movimento. É o mesmo truque do cinema. Com menos de uns 25 quadros por segundo, o movimento começa a parecer travado.

## 1.2 Uma tela para desenhar

O navegador tem um elemento chamado `canvas`: um retângulo onde você pode desenhar o que quiser com JavaScript. Crie um arquivo `jogo.html`:

```html
<!doctype html>
<canvas id="tela" width="800" height="600" style="background:#222"></canvas>
<script>
  const tela = document.getElementById('tela');
  const pincel = tela.getContext('2d');

  pincel.fillStyle = 'orange';
  pincel.fillRect(100, 50, 40, 40);   // x, y, largura, altura
</script>
```

Abra no navegador. Aparece um quadrado laranja. Ele está a 100 pixels da esquerda e 50 pixels do **topo**. Repare: no canvas, o y cresce **para baixo**. O ponto (0, 0) é o canto de cima à esquerda. Isso é comum em telas de computador e vai importar mais adiante.

Esse quadrado vai ser o nosso personagem.

## 1.3 O laço de verdade

Para o quadrado se mexer, precisamos redesenhar a tela várias vezes por segundo. O navegador tem uma função feita para isso: `requestAnimationFrame(funcao)`. Ela pede ao navegador: "chame esta função antes de desenhar a próxima imagem na tela". O navegador desenha a tela no ritmo do monitor (60 vezes por segundo num monitor comum), então nossa função vai ser chamada nesse ritmo.

```html
<script>
  const tela = document.getElementById('tela');
  const pincel = tela.getContext('2d');

  let x = 100;

  function quadro() {
    x = x + 2;                          // atualiza

    pincel.fillStyle = 'orange';        // desenha
    pincel.fillRect(x, 50, 40, 40);

    requestAnimationFrame(quadro);      // pede o próximo quadro
  }
  requestAnimationFrame(quadro);
</script>
```

Rode. O quadrado anda para a direita... deixando um rastro laranja. Por quê? Porque o canvas não apaga nada sozinho. Cada quadro pinta um quadrado novo por cima do desenho anterior.

A solução é simples: no começo de cada quadro, apagar tudo e desenhar o mundo inteiro de novo.

```js
function quadro() {
  x = x + 2;

  pincel.clearRect(0, 0, tela.width, tela.height);   // apaga tudo
  pincel.fillStyle = 'orange';
  pincel.fillRect(x, 50, 40, 40);

  requestAnimationFrame(quadro);
}
```

Agora o quadrado anda limpo. Pode parecer desperdício redesenhar tudo 60 vezes por segundo, mas é assim que praticamente todo jogo funciona. Calcular "só o que mudou" é mais complicado e quase nunca compensa.

## 1.4 Separando atualizar de desenhar

Antes de crescer, vamos organizar. O laço tem duas responsabilidades diferentes, então vamos dar uma função para cada:

```js
const jogador = { x: 100, y: 250 };

function atualizar() {
  jogador.x = jogador.x + 2;
}

function desenhar() {
  pincel.clearRect(0, 0, tela.width, tela.height);
  pincel.fillStyle = 'orange';
  pincel.fillRect(jogador.x, jogador.y, 40, 40);
}

function quadro() {
  atualizar();
  desenhar();
  requestAnimationFrame(quadro);
}
requestAnimationFrame(quadro);
```

Também colocamos a posição dentro de um objeto `jogador`. Isso é o **estado do jogo**: os números que descrevem o mundo naquele instante. `atualizar` muda o estado. `desenhar` só lê o estado e mostra. Essa separação vai ser muito útil: lá na frente, quando o jogo tiver um servidor, o servidor vai rodar só o `atualizar` e cada jogador vai rodar só o `desenhar`.

## 1.5 Lendo o teclado

Queremos mover o quadrado com as setas (ou WASD). O navegador avisa quando uma tecla é apertada (`keydown`) e solta (`keyup`). A primeira ideia costuma ser mover o personagem dentro do aviso:

```js
// primeira ideia (não faça assim)
addEventListener('keydown', e => {
  if (e.key === 'ArrowRight') jogador.x += 10;
});
```

Teste e segure a seta. O quadrado anda um pouco, para, e depois de meio segundo começa a andar aos trancos. Isso é a **repetição automática** do teclado, a mesma que acontece quando você segura uma letra num editor de texto. Além disso, se você segurar duas teclas, uma delas para de repetir. Não serve para jogo.

O jeito certo é separar as duas coisas. Os avisos do teclado só **anotam** quais teclas estão apertadas agora. O `atualizar`, que roda todo quadro, **consulta** essa anotação:

```js
const apertadas = {};
addEventListener('keydown', e => { apertadas[e.code] = true; });
addEventListener('keyup',   e => { apertadas[e.code] = false; });

function atualizar() {
  if (apertadas.ArrowRight || apertadas.KeyD) jogador.x += 3;
  if (apertadas.ArrowLeft  || apertadas.KeyA) jogador.x -= 3;
  if (apertadas.ArrowDown  || apertadas.KeyS) jogador.y += 3;
  if (apertadas.ArrowUp    || apertadas.KeyW) jogador.y -= 3;
}
```

(`e.code` é o nome da tecla física, como `KeyW`. Usamos ele em vez de `e.key` porque `e.key` muda com o layout do teclado e com o Shift.)

Agora o movimento é liso, começa na hora e funciona com várias teclas ao mesmo tempo. Repare que para subir na tela diminuímos o y, porque no canvas o y cresce para baixo.

Você tem um jogo mínimo: um personagem que anda. No código deste repositório, essa parte fica em `public/js/input/input.js` (teclado, mouse, toque e controle) e o laço principal em `public/js/main.js`.

## 1.6 O problema escondido: a velocidade depende do computador

Nosso personagem anda 3 pixels por quadro. Parece razoável. Mas quantos quadros acontecem por segundo? Depende do monitor de quem está jogando:

| Monitor | Quadros por segundo | Pixels andados em 1 segundo |
|---|---|---|
| comum | 60 | 3 × 60 = **180** |
| gamer | 144 | 3 × 144 = **432** |
| celular economizando bateria | 30 | 3 × 30 = **90** |

O mesmo jogo roda quase cinco vezes mais rápido num monitor do que no outro. Num jogo multiplayer, quem tem o monitor melhor corre mais. E mesmo no mesmo computador, se um quadro demorar mais (porque o navegador estava ocupado), o personagem anda menos naquele instante e o movimento fica irregular.

Você pode simular o problema: troque `requestAnimationFrame(quadro)` por `setTimeout(quadro, 1000 / 30)` (30 quadros por segundo) e depois por `setTimeout(quadro, 1000 / 120)`. O quadrado muda de velocidade.

### A causa

Escrevemos a velocidade em **pixels por quadro**. Mas o jogador não percebe quadros, ele percebe **tempo**. O que queremos dizer é "o personagem anda 180 pixels por segundo", não importa quantos quadros caibam nesse segundo.

### A solução: medir o tempo de cada quadro

Se a cada quadro soubermos quanto tempo passou desde o anterior, basta andar a velocidade multiplicada por esse tempo:

```
distância = velocidade × tempo
```

É a mesma conta de física da escola. Esse tempo entre um quadro e outro é tão usado em jogos que tem um nome curto: **dt** (delta tempo, "diferença de tempo"), sempre em segundos.

O `requestAnimationFrame` entrega para a nossa função o momento atual em milissegundos. Guardamos o momento do quadro anterior e subtraímos:

```js
let anterior = performance.now();

function quadro(agora) {
  const dt = (agora - anterior) / 1000;   // em segundos
  anterior = agora;

  atualizar(dt);
  desenhar();
  requestAnimationFrame(quadro);
}
requestAnimationFrame(quadro);

const VELOCIDADE = 180;   // pixels por SEGUNDO

function atualizar(dt) {
  if (apertadas.KeyD) jogador.x += VELOCIDADE * dt;
  if (apertadas.KeyA) jogador.x -= VELOCIDADE * dt;
  if (apertadas.KeyS) jogador.y += VELOCIDADE * dt;
  if (apertadas.KeyW) jogador.y -= VELOCIDADE * dt;
}
```

Vamos conferir a tabela de novo:

| Monitor | dt de cada quadro | Por quadro | Por segundo |
|---|---|---|---|
| 60 FPS | 1/60 = 0,0167 s | 180 × 0,0167 = 3 px | 3 × 60 = **180** |
| 144 FPS | 1/144 = 0,0069 s | 180 × 0,0069 = 1,25 px | 1,25 × 144 = **180** |
| 30 FPS | 1/30 = 0,0333 s | 180 × 0,0333 = 6 px | 6 × 30 = **180** |

Agora todo mundo anda 180 pixels por segundo. Quem tem mais quadros só vê o movimento mais liso, em passos menores.

Essa é a regra mais importante deste tutorial:

> Tudo que muda com o tempo é multiplicado por `dt`.

Você vai ver `* dt` em centenas de lugares no código do jogo.

### Um cuidado: quadros enormes

Se o jogador trocar de aba, o navegador pausa o `requestAnimationFrame`. Quando ele volta, o primeiro `dt` pode ser de 30 segundos, e o personagem atravessaria o mapa inteiro de uma vez. Por isso limitamos o dt:

```js
const dt = Math.min((agora - anterior) / 1000, 0.1);   // no máximo 0,1 s
```

O jogo fica um instante em câmera lenta em vez de dar um salto. É um bom acordo.

---

# Parte 2. Movimento que parece bom

## 2.1 A diagonal mais rápida

Teste segurar W e D ao mesmo tempo. O personagem anda na diagonal. Agora compare, com um cronômetro ou só no olho, quanto tempo ele leva para cruzar a tela na diagonal e na reta. Na diagonal ele é mais rápido. Por quê?

Num segundo, ele andou 180 pixels para a direita **e** 180 para cima. A distância de verdade que ele percorreu é a hipotenusa desse triângulo:

```
          180
     ┌──────────●
     │        ╱
 180 │      ╱   distância = √(180² + 180²) ≈ 255
     │    ╱
     │  ╱
     ●
```

Pelo teorema de Pitágoras, √(180² + 180²) ≈ 255. Ele anda 41% mais rápido na diagonal. Em muitos jogos antigos isso era um truque conhecido: correr na diagonal para fugir mais rápido.

### Pensando em direção e velocidade separadas

O erro foi tratar cada tecla como um movimento independente. O certo é pensar em duas coisas separadas:

1. **para onde** o jogador quer ir (a direção);
2. **quão rápido** ele anda (a velocidade, que é sempre 180).

Para guardar uma direção, usamos um par de números `(x, y)`: quanto ela aponta para a direita e quanto aponta para baixo. Um par assim é um **vetor**. Pense nele como uma seta: começa na origem e termina no ponto `(x, y)`.

```js
let dx = 0, dy = 0;
if (apertadas.KeyD) dx += 1;
if (apertadas.KeyA) dx -= 1;
if (apertadas.KeyS) dy += 1;
if (apertadas.KeyW) dy -= 1;
```

Só D apertado dá `(1, 0)`. W e D dão `(1, −1)`. O problema está aí: o **comprimento** da seta `(1, 0)` é 1, mas o da seta `(1, −1)` é √(1² + 1²) ≈ 1,41.

O comprimento de um vetor é calculado com Pitágoras: `√(x² + y²)`. Em JavaScript, `Math.hypot(x, y)` faz exatamente essa conta.

### Normalizar

Queremos só a direção, com comprimento sempre 1. Para isso dividimos cada parte pelo comprimento. Isso se chama **normalizar** o vetor:

```js
const comprimento = Math.hypot(dx, dy);
if (comprimento > 0) {        // sem tecla apertada, não divide por zero
  dx = dx / comprimento;
  dy = dy / comprimento;
}
jogador.x += dx * VELOCIDADE * dt;
jogador.y += dy * VELOCIDADE * dt;
```

`(1, −1)` vira `(0,707, −0,707)`, que tem comprimento 1. Agora a diagonal tem a mesma velocidade da reta.

Um vetor de comprimento 1 é chamado de **vetor unitário**. Ele é muito útil porque, multiplicado por um número, dá um deslocamento exatamente desse tamanho na direção certa.

No jogo, isso acontece em `move()` (`shared/physics.js`) e em `stepPlayer()` (`shared/movement.js`). Lá só dividimos quando o comprimento passa de 1: um analógico de controle empurrado até a metade deve andar devagar, e normalizar sempre estragaria isso.

## 2.2 Dando peso ao personagem

Solte as teclas. O personagem para instantaneamente. Aperte de novo e ele já sai na velocidade máxima. Parece um cursor de mouse, não uma pessoa. Corpos de verdade têm peso: levam um instante para acelerar e para frear.

Até agora, a velocidade era decidida do zero a cada quadro. Para ter peso, o personagem precisa **lembrar** a velocidade que tinha e mudar aos poucos. Vamos guardar a velocidade no estado:

```js
const jogador = { x: 100, y: 250, vx: 0, vy: 0 };
```

`vx` e `vy` formam o vetor velocidade. A velocidade que o jogador **quer** é a direção das teclas vezes 180. A velocidade **atual** vai se aproximando dela.

### Primeira tentativa: chegar um pouco mais perto a cada quadro

```js
// tentativa (tem um problema)
const queroX = dx * VELOCIDADE, queroY = dy * VELOCIDADE;
jogador.vx += (queroX - jogador.vx) * 0.2;   // anda 20% do que falta
jogador.vy += (queroY - jogador.vy) * 0.2;
jogador.x += jogador.vx * dt;
jogador.y += jogador.vy * dt;
```

`(queroX − vx)` é quanto falta. Andar 20% do que falta a cada quadro faz a velocidade se aproximar rápido no começo e devagar no fim, que parece natural.

Mas repare: o 0,2 é aplicado **por quadro**. É o mesmo problema da Parte 1 voltando. A 144 FPS, os 20% acontecem 144 vezes por segundo e o personagem responde muito mais rápido do que a 30 FPS. Precisamos de um número que dependa do dt.

### A versão correta

Quanto da distância **sobra** depois de um quadro? 80% (sobra 0,8). Depois de dois quadros, sobra 0,8 × 0,8 = 0,64. Depois de n quadros, 0,8ⁿ. Isso é uma curva exponencial. Para ela depender do tempo e não dos quadros, escrevemos a sobra assim:

```
sobra = e^(−taxa × dt)
```

O `e` é o número de Euler (2,718...), e `Math.exp(x)` calcula `e^x`. Por que essa forma funciona? Porque `e^(a + b) = e^a × e^b`. Dois quadros de meio dt deixam a mesma sobra que um quadro de dt inteiro:

```
e^(−taxa × dt/2) × e^(−taxa × dt/2) = e^(−taxa × dt)
```

Ou seja, não importa em quantos pedaços o segundo foi dividido: o resultado é o mesmo. O código fica:

```js
const ACELERACAO = 12;   // quanto maior, mais rápido chega na velocidade desejada
const k = 1 - Math.exp(-ACELERACAO * dt);   // fração do caminho percorrida neste quadro
jogador.vx += (queroX - jogador.vx) * k;
jogador.vy += (queroY - jogador.vy) * k;
jogador.x += jogador.vx * dt;
jogador.y += jogador.vy * dt;
```

Teste com taxas diferentes: 4 parece um carro pesado, 40 parece quase instantâneo. O jogo usa 30 para acelerar e 26 para frear: responde rápido, mas tem um fiozinho de peso.

Essa fórmula, `valor += (alvo − valor) × (1 − e^(−taxa × dt))`, é provavelmente a linha mais útil em jogos. Vamos usar de novo para a câmera, para o giro do corpo, para suavizar números na tela. Quando quiser que algo "chegue suavemente" em outro valor, é ela.

### O que acabamos de fazer tem nome

Guardamos posição e velocidade, e a cada quadro mudamos a velocidade e depois a posição:

```
velocidade += mudança × dt
posição    += velocidade × dt
```

Isso é uma **integração numérica**: a forma de simular física em passos pequenos. Essa versão (primeiro a velocidade, depois a posição usando a velocidade nova) se chama **Euler semi-implícito**. A gravidade vai funcionar exatamente assim mais adiante.

## 2.3 Metros em vez de pixels

Até agora, a posição do personagem está em pixels da tela. Isso vai dar problema: se a tela for maior, o mundo fica maior? Se quisermos aproximar a câmera, todo o jogo muda de tamanho?

Separe o **mundo** da **tela**. O mundo tem suas próprias unidades. Este jogo usa **metros**: o personagem tem 1,86 m de altura e anda a 4,3 m/s. Na hora de desenhar, convertemos metros em pixels com uma escala:

```js
const PIXELS_POR_METRO = 40;
const jogador = { x: 2, y: 3, vx: 0, vy: 0 };   // metros
const VELOCIDADE = 4.3;                         // metros por segundo

function desenhar() {
  pincel.clearRect(0, 0, tela.width, tela.height);
  const px = jogador.x * PIXELS_POR_METRO, py = jogador.y * PIXELS_POR_METRO;
  pincel.fillStyle = 'orange';
  pincel.beginPath();
  pincel.arc(px, py, 0.42 * PIXELS_POR_METRO, 0, Math.PI * 2);   // círculo de 42 cm de raio
  pincel.fill();
}
```

Trocamos o quadrado por um círculo de 42 cm de raio. É assim que o jogo enxerga cada personagem quando olha de cima: um círculo. Vai ser importante para a colisão.

### Uma câmera que segue o jogador

Se o mundo for maior que a tela, o personagem sai dela. Uma **câmera** é só um ponto do mundo que deve aparecer no centro da tela. Para desenhar, subtraímos a posição da câmera de tudo:

```js
const camera = { x: 0, y: 0 };

function paraTela(x, y) {
  return [
    (x - camera.x) * PIXELS_POR_METRO + tela.width / 2,
    (y - camera.y) * PIXELS_POR_METRO + tela.height / 2,
  ];
}
```

Se a câmera estiver exatamente no jogador, ele fica sempre no centro e o mundo desliza em volta. Para a câmera não ficar dura, usamos a fórmula da seção anterior:

```js
const k = 1 - Math.exp(-4 * dt);
camera.x += (jogador.x - camera.x) * k;
camera.y += (jogador.y - camera.y) * k;
```

A câmera agora persegue o jogador com um pequeno atraso elástico. No jogo, ela também se adianta na direção em que você mira, para mostrar mais do que está à sua frente (`main.js`).

---

# Parte 3. Mirar e atirar

## 3.1 De onde o mouse está para o mundo

O mouse entrega a posição em pixels da tela. Para saber onde ele aponta no mundo, fazemos a conta de `paraTela` ao contrário:

```js
const mouse = { x: 0, y: 0 };
addEventListener('mousemove', e => {
  const r = tela.getBoundingClientRect();
  mouse.x = e.clientX - r.left;
  mouse.y = e.clientY - r.top;
});

function paraMundo(px, py) {
  return [
    (px - tela.width / 2) / PIXELS_POR_METRO + camera.x,
    (py - tela.height / 2) / PIXELS_POR_METRO + camera.y,
  ];
}
```

## 3.2 Um ângulo para a mira

Queremos que o personagem olhe para o mouse. Precisamos guardar "para onde ele olha". Poderíamos guardar um vetor, mas um único número é mais prático: um **ângulo**.

### Ângulos em radianos

Jogos (e quase toda linguagem de programação) medem ângulos em **radianos**, não em graus. Uma volta inteira são 2π radianos (≈ 6,28). Meia volta, π. Um quarto de volta, π/2. Por que radianos? Porque as funções `Math.sin` e `Math.cos` usam radianos, e as contas ficam mais simples. Para converter: `radianos = graus × π / 180`.

### Seno e cosseno: de ângulo para direção

Imagine um círculo de raio 1 e uma seta saindo do centro, girada por um ângulo `a`. A ponta da seta fica em `(cos a, sin a)`. É só isso que seno e cosseno fazem: transformam um ângulo numa direção de comprimento 1.

```
            y
            │   ● (cos a, sin a)
            │  ╱
            │ ╱  a
     ───────●────────── x
```

Então, para andar 5 metros na direção do ângulo `a`:

```js
x += Math.cos(a) * 5;
y += Math.sin(a) * 5;
```

### Arco tangente: de direção para ângulo

O caminho de volta: dado um vetor `(dx, dy)`, qual é o ângulo dele? A função é o arco tangente. Use sempre `Math.atan2(dy, dx)`, nunca `Math.atan(dy / dx)`: a divisão perde o sinal (as direções `(1, 1)` e `(−1, −1)` dariam o mesmo resultado) e quebra quando `dx` é zero. O `atan2` olha os dois sinais e devolve o ângulo certo, entre −π e π.

```js
const [mx, my] = paraMundo(mouse.x, mouse.y);
jogador.ang = Math.atan2(my - jogador.y, mx - jogador.x);
```

`(mx − x, my − y)` é o vetor que vai do jogador até o mouse. O ângulo dele é para onde o jogador olha. Para desenhar, uma linha mostrando a mira:

```js
const [px, py] = paraTela(jogador.x, jogador.y);
pincel.strokeStyle = 'white';
pincel.beginPath();
pincel.moveTo(px, py);
pincel.lineTo(px + Math.cos(jogador.ang) * 30, py + Math.sin(jogador.ang) * 30);
pincel.stroke();
```

> No código do jogo, que é em 3D, o "zero" do ângulo aponta para outro eixo, então lá você vai ver `sin` no x e `cos` no outro eixo, e `atan2(dx, dz)`. A ideia é exatamente a mesma; só muda qual eixo é o zero. Explicamos isso na Parte 6.

## 3.3 A primeira bala

Vamos atirar com o clique. A ideia mais natural: criar um objeto bala que nasce no jogador e anda na direção da mira.

```js
const balas = [];
addEventListener('mousedown', () => {
  balas.push({ x: jogador.x, y: jogador.y, vx: Math.cos(jogador.ang) * 30, vy: Math.sin(jogador.ang) * 30, vida: 1 });
});

// dentro de atualizar(dt)
for (const b of balas) { b.x += b.vx * dt; b.y += b.vy * dt; b.vida -= dt; }
// remove as que acabaram (vida é um tempo máximo para a bala não voar para sempre)
for (let i = balas.length - 1; i >= 0; i--) if (balas[i].vida <= 0) balas.splice(i, 1);
```

Desenhe cada bala como um pontinho. Funciona, a 30 m/s. Guarde essa versão: vamos precisar dela para granadas e foguetes. Mas para tiros de verdade há um problema, e ele só aparece quando houver algo para acertar.

## 3.4 Um alvo

Um inimigo é outro círculo, com vida:

```js
const inimigos = [{ x: 10, y: 3, raio: 0.42, vida: 100 }];
```

Para saber se uma bala acertou, vemos se a distância entre o centro da bala e o centro do inimigo é menor que o raio:

```js
for (const b of balas) for (const e of inimigos) {
  if (Math.hypot(b.x - e.x, b.y - e.y) < e.raio) { e.vida -= 25; b.vida = 0; }
}
```

Agora faça a bala andar na velocidade de uma bala de verdade, 400 m/s. A 60 FPS, ela anda 400 × 0,0167 ≈ 6,7 metros por quadro. O inimigo tem 84 cm de largura. Num quadro a bala está 3 metros antes dele, no quadro seguinte está 3,7 metros depois. Ela **nunca** esteve dentro do círculo, então o teste nunca acerta. A bala atravessou o inimigo sem tocar.

Esse problema tem nome: **tunelamento** (*tunneling*). Tudo que é rápido e pequeno sofre com ele. Testar só onde a coisa está a cada quadro não basta; precisamos testar o **caminho inteiro** que ela percorreu.

## 3.5 Tiro como raio

Uma bala real é tão rápida que, para um jogo, ela chega no instante em que sai do cano. Então, em vez de simular a bala voando, perguntamos de uma vez só: "se eu traçar uma linha reta a partir do cano, nessa direção, qual é a primeira coisa que ela toca?".

Essa linha que começa num ponto e segue numa direção para sempre se chama **raio**. Todo ponto do raio pode ser escrito assim:

```
P(t) = origem + t × direção
```

Se a direção é um vetor unitário (comprimento 1), então `t` é a distância em metros desde a origem. `t = 0` é a própria origem, `t = 5` é o ponto a 5 metros.

Tiros resolvidos com raio são chamados de **hitscan**. Quase todos os jogos de tiro fazem assim. O projétil brilhante que você vê voando no jogo é só um efeito desenhado depois; o resultado já foi decidido pelo raio.

### Onde o raio encosta num círculo

Queremos o menor `t` em que o ponto do raio está na borda do círculo do inimigo. A borda é o conjunto de pontos a exatamente `r` do centro `C`:

```
|P(t) − C| = r
```

Elevando os dois lados ao quadrado e trocando `P(t)` pela fórmula do raio (chame `F = origem − C`, o vetor do centro até a origem):

```
|F + t × D|² = r²
```

Abrindo o quadrado (como em (a + b)² = a² + 2ab + b², só que com vetores):

```
t² (D·D) + 2t (F·D) + (F·F − r²) = 0
```

O `·` entre dois vetores é o **produto escalar**: `A·B = Ax×Bx + Ay×By`. Por enquanto, é só uma forma curta de escrever essa soma. Como `D` tem comprimento 1, `D·D = 1`.

Ficou uma equação do segundo grau em `t`, igual às da escola: `t² + 2bt + c = 0`, com `b = F·D` e `c = F·F − r²`. A fórmula de Bhaskara (simplificada porque o coeficiente de t² é 1) dá:

```
Δ = b² − c
t = −b − √Δ
```

- Se `Δ < 0`, não há solução: o raio passa ao lado do círculo.
- Pegamos a raiz com `−√Δ` porque é a menor, o ponto onde o raio **entra** no círculo (a outra é onde ele sai).
- Se `t` der negativo, o círculo está atrás da origem.

```js
function raioCirculo(ox, oy, dx, dy, cx, cy, r) {
  const fx = ox - cx, fy = oy - cy;
  const b = fx * dx + fy * dy;
  const c = fx * fx + fy * fy - r * r;
  const delta = b * b - c;
  if (delta < 0) return Infinity;          // errou
  const t = -b - Math.sqrt(delta);
  return t >= 0 ? t : Infinity;            // atrás de quem atirou não conta
}
```

O tiro agora testa todos os inimigos e fica com o mais próximo:

```js
function atirar() {
  const dx = Math.cos(jogador.ang), dy = Math.sin(jogador.ang);
  let maisPerto = Infinity, alvo = null;
  for (const e of inimigos) {
    const t = raioCirculo(jogador.x, jogador.y, dx, dy, e.x, e.y, e.raio);
    if (t < maisPerto) { maisPerto = t; alvo = e; }
  }
  if (alvo) alvo.vida -= 25;
  // para desenhar o rastro do tiro: do jogador até onde ele parou
  rastros.push({ x1: jogador.x, y1: jogador.y, x2: jogador.x + dx * Math.min(maisPerto, 40), y2: jogador.y + dy * Math.min(maisPerto, 40), vida: 0.05 });
}
```

Sem tunelamento, sem bala que atravessa. No jogo, isso está em `rayCircle` (`shared/math.js`) e em `CombatSystem.fire` (`server/systems/CombatSystem.js`).

### Nenhuma arma é perfeita

Armas de verdade não acertam sempre o mesmo ponto. Para isso basta desviar o ângulo um pouco, ao acaso:

```js
const desvio = (Math.random() - 0.5) * 2 * 0.05;   // até 0,05 rad (~3°) para cada lado
const a = jogador.ang + desvio;
```

Uma escopeta é a mesma coisa com 9 raios e um desvio bem maior. No jogo, cada arma é uma linha de dados com dano, cadência, desvio e alcance (`shared/weapons.js`). Mudar a sensação de uma arma é mudar números, não código.

---

# Parte 4. Um mundo com paredes

## 4.1 Paredes como caixas

Paredes, caixotes, carros: no jogo, todos são **retângulos alinhados aos eixos** (os lados são sempre paralelos a x e a y, nunca tortos). Isso tem um nome em inglês muito comum: **AABB** (*axis-aligned bounding box*). Cada um guarda o centro, a largura e a profundidade:

```js
const paredes = [
  { x: 6, y: 3, w: 0.4, d: 6 },    // parede vertical fina
  { x: 3, y: 7, w: 4, d: 1 },      // caixotes
];
```

Por que só retângulos retos? Porque as contas ficam muito simples e rápidas, e com eles dá para montar quase qualquer cenário. Mais tarde, um modelo 3D bonito de carro vai ser desenhado em cima do retângulo; a física continua vendo só o retângulo. Isso é o padrão em jogos: **a forma usada para colisão é separada e mais simples que a forma que você vê**.

## 4.2 O personagem encostou na parede?

O personagem é um círculo. Para saber se um círculo toca um retângulo, procuramos o **ponto do retângulo mais próximo** do centro do círculo. É mais fácil do que parece: em cada eixo, "prendemos" a coordenada do centro entre as bordas do retângulo.

```js
const prender = (v, min, max) => Math.max(min, Math.min(max, v));

const px = prender(jogador.x, p.x - p.w / 2, p.x + p.w / 2);
const py = prender(jogador.y, p.y - p.d / 2, p.y + p.d / 2);
```

Se o centro está à esquerda da caixa, `px` vira a borda esquerda. Se está entre as bordas, `px` é o próprio x do centro. Fazendo isso nos dois eixos, `(px, py)` é o ponto mais próximo.

```
        ┌──────────┐
        │  caixa   │
        │          ● (px, py)  ← ponto mais próximo
        └──────────┘    ╲
                          ● centro do personagem
```

Se a distância do centro até esse ponto for menor que o raio do personagem, eles estão encostando (na verdade, um entrou um pouco no outro).

## 4.3 Resolvendo a colisão

Detectar não basta: precisamos impedir que o personagem atravesse.

### Primeira tentativa: voltar para onde estava

```js
// tentativa (tem um problema)
const antesX = jogador.x, antesY = jogador.y;
jogador.x += jogador.vx * dt; jogador.y += jogador.vy * dt;
if (encostaEmAlgumaParede(jogador)) { jogador.x = antesX; jogador.y = antesY; }
```

Funciona contra parede de frente. Agora ande na diagonal contra uma parede. O personagem **gruda**: como o movimento inteiro é desfeito, ele não consegue deslizar ao longo da parede, que é o que qualquer jogador espera.

### Segunda tentativa: empurrar para fora

Em vez de desfazer o movimento, deixamos o personagem entrar um pouquinho na parede e depois o empurramos para fora pelo caminho mais curto.

O vetor que vai do ponto mais próximo até o centro do círculo aponta para fora da parede, perpendicular à superfície. Esse tipo de vetor tem um nome: **normal** da superfície. Se o personagem entrou `r − distância` na parede, empurramos ele exatamente isso ao longo da normal:

```js
function empurrarParaFora(c, r, p) {
  const px = prender(c.x, p.x - p.w / 2, p.x + p.w / 2);
  const py = prender(c.y, p.y - p.d / 2, p.y + p.d / 2);
  const nx = c.x - px, ny = c.y - py;
  const dist = Math.hypot(nx, ny);
  if (dist >= r || dist === 0) return;
  const entrou = r - dist;
  c.x += (nx / dist) * entrou;     // nx/dist: normal com comprimento 1
  c.y += (ny / dist) * entrou;
}
```

Ande na diagonal contra a parede agora. O personagem desliza. Por quê? O empurrão é só na direção da normal. A parte do movimento que vai **contra** a parede é desfeita; a parte que vai **ao longo** dela continua. Não precisamos escrever nenhuma regra de "deslizar": ela sai de graça da matemática.

Falta um caso: se o centro do personagem estiver **dentro** da caixa (por exemplo, nasceu ali), a distância é zero e não existe direção. Aí escolhemos o lado da caixa mais próximo e empurramos por ele. É o `else` de `collide()` em `shared/physics.js`.

## 4.4 Um problema velho conhecido

Faça o personagem correr bem rápido (uns 20 m/s) contra a parede fina de 40 cm. De vez em quando ele atravessa. É o tunelamento da Parte 3 de novo: num quadro ele está antes da parede, no seguinte já passou do meio dela, e o empurrão o joga para o **outro** lado.

E o problema piora quando o computador engasga. Lembra que limitamos o dt a 0,1 s? Um personagem a 20 m/s anda 2 metros nesse quadro.

A solução usada em praticamente todo jogo é **não deixar o passo da física variar**. Em vez de simular o tempo que passou de uma vez, simulamos em fatias pequenas e sempre iguais:

```js
const PASSO = 1 / 60;        // a física sempre anda 1/60 s por vez
let acumulado = 0;

function quadro(agora) {
  const dt = Math.min((agora - anterior) / 1000, 0.25);
  anterior = agora;

  acumulado += dt;
  while (acumulado >= PASSO) {     // gasta o tempo em fatias iguais
    atualizar(PASSO);
    acumulado -= PASSO;
  }
  desenhar();
  requestAnimationFrame(quadro);
}
```

Num quadro de 1/30 s, a física roda duas vezes. Num quadro de 1/144 s, às vezes não roda nenhuma (o tempo fica acumulado para o próximo). O resultado é:

- **estável**: o personagem nunca anda mais que `velocidade × PASSO` por vez, então paredes finas seguram;
- **previsível**: as mesmas teclas apertadas produzem exatamente o mesmo movimento em qualquer computador. Isso vai ser essencial no multiplayer.

Isso se chama **passo fixo** (*fixed timestep*). O teto de 0,25 s no dt evita a chamada "espiral da morte": se o jogo travar por 3 segundos, ele não tenta simular 180 passos atrasados de uma vez (o que travaria ainda mais).

O servidor deste jogo faz exatamente isso, a 30 passos por segundo (`server/index.js`).

## 4.5 A bala e as paredes

O tiro precisa parar na parede. Então precisamos saber onde um raio encosta num retângulo. A ideia é olhar um eixo de cada vez.

No eixo x, a caixa ocupa uma **faixa** entre a borda esquerda e a direita. O raio entra nessa faixa num `t` e sai em outro. Achamos os dois resolvendo uma equação simples: "em que `t` o x do raio chega na borda?":

```
origem.x + t × D.x = bordaEsquerda   →   t = (bordaEsquerda − origem.x) / D.x
origem.x + t × D.x = bordaDireita    →   t = (bordaDireita − origem.x) / D.x
```

O menor dos dois é quando ele entra na faixa de x; o maior, quando sai. Fazemos o mesmo para a faixa de y.

O raio só está **dentro da caixa** quando está dentro das duas faixas ao mesmo tempo. Então:

- ele entra na caixa no **maior** dos dois tempos de entrada (precisa já ter entrado nas duas);
- ele sai no **menor** dos dois tempos de saída (basta sair de uma);
- se a entrada for depois da saída, as duas faixas nunca se sobrepõem: o raio passou ao lado.

```
                 faixa de x
                 ├────────┤
        ┌────────┬────────┬──── ┐
        │        │ caixa  │     ├ faixa de y
        └────────┴────────┴──── ┘
   ●─────────────→ raio
```

```js
function raioCaixa(ox, oy, dx, dy, p) {
  let entra = 0, sai = Infinity;
  for (const [o, d, min, max] of [[ox, dx, p.x - p.w / 2, p.x + p.w / 2], [oy, dy, p.y - p.d / 2, p.y + p.d / 2]]) {
    if (Math.abs(d) < 1e-9) {                 // raio paralelo a este eixo
      if (o < min || o > max) return Infinity; // fora da faixa para sempre
      continue;                                // dentro da faixa para sempre
    }
    let t1 = (min - o) / d, t2 = (max - o) / d;
    if (t1 > t2) [t1, t2] = [t2, t1];          // indo para a esquerda, entra pela direita
    entra = Math.max(entra, t1);
    sai = Math.min(sai, t2);
    if (entra > sai) return Infinity;
  }
  return entra;
}
```

Esse método se chama **slab method** (método das placas). No tiro, calculamos a distância até o inimigo mais próximo e até a parede mais próxima; a menor ganha. No jogo: `rayBox` em `shared/math.js`.

O mesmo raio serve para outra coisa: **linha de visão**. "O inimigo me vê?" é a mesma pergunta que "um tiro dos olhos dele até os meus bate em alguma parede antes?". Vamos usar isso já, já.

---

# Parte 5. Inimigos que pensam

## 5.1 Olhar para o jogador

O inimigo deve virar para o jogador. Já sabemos calcular o ângulo até ele com `atan2`. Se atribuirmos direto, o inimigo vira instantaneamente, o que parece um robô e é injusto (ele mira em você no mesmo quadro em que você aparece). Queremos que ele **gire aos poucos**, com uma velocidade máxima de giro.

```js
// tentativa (tem um problema)
const alvo = Math.atan2(jogador.y - e.y, jogador.x - e.x);
const diferenca = alvo - e.ang;
e.ang += prender(diferenca, -3 * dt, 3 * dt);   // no máximo 3 rad/s
```

Teste andando em volta do inimigo. Em certo ponto, ele dá uma volta inteira pelo lado errado. O motivo: ângulos "dão a volta". Se o inimigo olha para 170° e você está em −170°, a diferença calculada é −340°, mas na verdade você está só 20° ao lado dele.

A correção é sempre trazer a diferença para o intervalo entre −π e π (−180° e 180°), que é o caminho mais curto:

```js
function difAngulo(a, b) {
  let d = (a - b) % (Math.PI * 2);         // tira as voltas inteiras
  if (d > Math.PI) d -= Math.PI * 2;       // passou de meia volta: é mais curto pelo outro lado
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}
```

No jogo, `angDiff` e `turn` (`shared/math.js`) fazem exatamente isso, numa linha só.

## 5.2 Ver ou não ver

Um inimigo que sabe onde você está o tempo todo, atrás de paredes, não é divertido. Ele só deveria reagir ao que vê. "Ver" tem três condições:

1. **Distância**: perto o bastante.
2. **Cone de visão**: você está na frente dele, não atrás. Calculamos o ângulo até você e comparamos com para onde ele olha: se `|difAngulo(anguloAteVoce, e.ang)| < 60°`, você está no cone.
3. **Linha de visão**: nenhuma parede no meio. É o raio da Parte 4.5: um raio do inimigo até você, e vemos se alguma parede está mais perto que você.

E há um detalhe que faz muita diferença na diversão: a percepção não precisa ser instantânea. O jogo usa uma **suspeita** de 0 a 1 que sobe enquanto o inimigo vê você e esfria quando não vê. Um vislumbre rápido mostra um "?" em cima dele; só quando a suspeita chega a 1 ele ataca. Isso dá ao jogador uma chance de se esconder, e é isso que torna a furtividade possível (`server/ai/Senses.js`).

## 5.3 Organizando o comportamento: estados

Comece escrevendo o comportamento com `if`s: se vê o jogador, atira; se está sem munição, recarrega; se está ferido, procura abrigo; se perdeu o jogador de vista, procura... Em pouco tempo vira uma árvore de `if`s em que cada mudança quebra outra coisa.

A forma clássica de organizar isso é uma **máquina de estados**. O inimigo está sempre em **um** estado, e cada estado sabe duas coisas: o que fazer agora e quando passar para outro.

```
  ┌──────────┐ viu o jogador ┌────────────┐ chegou ┌───────────┐
  │ parado   │──────────────→│ indo para  │───────→│ atrás do  │
  │ vigiando │               │ o abrigo   │        │ abrigo    │
  └──────────┘               └────────────┘        └─────┬─────┘
                                   ↑   abrigo inútil     │ alterna esconder
                                   └─────────────────────┘ e espiar atirando
```

```js
function pensar(e, dt) {
  switch (e.estado) {
    case 'vigiando': if (vejoJogador(e)) e.estado = 'buscarAbrigo'; break;
    case 'buscarAbrigo': e.abrigo = acharAbrigo(e); e.estado = e.abrigo ? 'indo' : 'avancando'; break;
    case 'indo': andarAte(e, e.abrigo); if (chegou(e, e.abrigo)) e.estado = 'abrigado'; break;
    // ...
  }
}
```

A grande vantagem é que, quando algo dá errado, a pergunta "em que estado ele estava?" quase sempre explica o problema. Os inimigos do jogo têm os estados `inativo`, `patrulhando`, `alerta`, `investigando`, `combate`, `procurando`, `reagrupando` e `incapacitado` (`server/ai/states.js`). O estado diz quais comportamentos são possíveis; qual deles usar é decidido por pontuação, como explica o `docs/IA.md`.

## 5.4 Achando um abrigo

Como o inimigo descobre onde se esconder? Para cada caixote perto, queremos o ponto **atrás** dele, do lado oposto ao jogador.

1. Vetor do jogador até o caixote: `(caixote − jogador)`. Normalizado, é a direção "do jogador para o caixote".
2. Continuando nessa direção, a partir do centro do caixote, até sair dele (mais um pouco de folga), chegamos no ponto de abrigo. Ele está do outro lado.
3. Conferimos com um raio: do jogador até esse ponto, a primeira coisa no caminho é o caixote? Então o abrigo funciona.

Normalmente há vários abrigos possíveis. O inimigo dá uma **nota** para cada um (perto dele é bom, nem perto nem longe demais do jogador é bom, caixote baixo é bom porque dá para espiar por cima) e escolhe a melhor. Dar notas às opções e escolher a maior é uma técnica simples e poderosa de IA (`server/ai/Tactics.js`).

### Dar a volta: o vetor perpendicular

Para flanquear, o inimigo vai para o **lado** do jogador. Dado um vetor `(dx, dy)`, o vetor perpendicular (girado 90°) é `(−dy, dx)`. Troca as coordenadas e inverte o sinal de uma. Faça um desenho e confira: `(1, 0)` (direita) vira `(0, 1)` (baixo, no canvas). Então o ponto de flanco é "a posição do jogador, mais 7 metros na direção perpendicular".

---

# Parte 6. Passando para 3D

Até aqui, tudo foi 2D: posições `(x, y)` no plano, desenhadas no canvas. O jogo deste repositório é 3D, mas a maior parte da lógica **continua 2D**: o mundo é visto de cima, os personagens andam no chão. Só a imagem é 3D. Por isso fizemos tudo em 2D até agora: nada disso precisa mudar.

## 6.1 Por que uma biblioteca

Desenhar em 3D do zero exige conversar com a placa de vídeo pelo WebGL, que é bem trabalhoso. Usamos o **three.js**, que cuida disso. Ele organiza tudo assim:

- uma **cena** (`Scene`): o mundo 3D;
- **malhas** (`Mesh`): objetos visíveis, feitos de uma **geometria** (os triângulos da forma) e um **material** (a cor e como a luz bate);
- uma **câmera**: de onde olhamos;
- um **renderizador**: transforma a cena vista pela câmera numa imagem.

O laço é o mesmo de sempre: `atualizar(dt)` e depois, em vez de pintar retângulos, `renderer.render(scene, camera)`.

## 6.2 O eixo que mudou de nome

No three.js, o eixo **y aponta para cima**. O chão é o plano formado por **x** e **z**. Então o "y" que usamos no 2D passa a se chamar **z**. A lógica é a mesma, só troca o nome:

| 2D (até aqui) | 3D (no jogo) |
|---|---|
| `(x, y)` no chão | `(x, z)` no chão |
| altura: não existia | `y` |

Outra pequena diferença: o jogo escolheu que o ângulo 0 aponta para +z (e não para +x). Por isso a direção de um ângulo `a` no código do jogo é `(sin a, cos a)` e o ângulo de um vetor é `atan2(dx, dz)`. É só uma rotação de 90° na convenção. As contas são as mesmas da Parte 3.

## 6.3 Objetos dentro de objetos

No three.js, um objeto pode ter filhos. A posição e a rotação de um filho são **relativas ao pai**. Se você move o pai, os filhos vão junto.

```js
const personagem = new THREE.Group();
const corpo = new THREE.Mesh(geometriaCorpo, material);
const arma = new THREE.Mesh(geometriaArma, material);
arma.position.set(0.2, 1.2, 0.4);   // 20 cm à direita, 1,2 m de altura, 40 cm à frente DO PERSONAGEM
personagem.add(corpo, arma);
scene.add(personagem);

// no atualizar:
personagem.position.set(jogador.x, 0, jogador.z);
personagem.rotation.y = jogador.ang;   // a arma gira junto, sempre na mão
```

Isso se chama **hierarquia** (ou grafo de cena). Ela é a base da animação de personagem que vem na Parte 7.

## 6.4 A câmera de cima

A câmera fica no alto e um pouco atrás do jogador, olhando para ele:

```js
camera.position.set(alvo.x, alvo.y + 15, alvo.z + 12);
camera.lookAt(alvo.x, alvo.y, alvo.z);
```

O `alvo` persegue o jogador com a mesma fórmula suave da Parte 2. A câmera é de **perspectiva**: coisas mais longe aparecem menores, como no olho humano.

### Como um ponto 3D vira um pixel

Vale entender a ideia, mesmo sem fazer a conta à mão. Para desenhar um ponto, a placa de vídeo faz três mudanças de "ponto de vista":

1. do objeto para o mundo: aplica a posição e rotação do objeto (e de todos os pais);
2. do mundo para a câmera: como se a câmera estivesse na origem, olhando para frente. Mover a câmera para a direita é o mesmo que mover o mundo para a esquerda;
3. da câmera para a tela: a **projeção em perspectiva**. Basicamente, divide x e y pela distância até a câmera. Por isso o que está longe fica pequeno.

Cada uma dessas etapas é guardada numa **matriz** 4×4, e o three.js cuida delas. O que importa saber: dá para fazer o caminho de ida (ponto 3D → pixel, usado para pôr o nome em cima de um personagem: `toScreen` em `public/js/ui/hud.js`) e o de volta (pixel → raio 3D, a seguir).

## 6.5 O mouse em 3D: um raio saindo da tela

No 2D, converter o mouse para o mundo era uma conta simples. Em 3D, um pixel da tela corresponde a uma **linha inteira** de pontos: tudo que está "atrás" daquele pixel, do mais perto ao mais longe. Essa linha é um raio que sai da câmera passando pelo pixel. O three.js calcula com `raycaster.setFromCamera(mouse, camera)`.

Para saber onde o mouse aponta no chão, cruzamos esse raio com um plano horizontal. Um plano horizontal é "todos os pontos com y = h". O raio é `origem + t × direção`. Basta achar o `t` em que o y do raio vale h:

```
origem.y + t × direção.y = h      →      t = (h − origem.y) / direção.y
```

E o ponto no chão é `origem + t × direção`. A partir dele, o ângulo de mira é o `atan2` de sempre. No jogo, usamos um plano na altura do peito para a mira e outro no chão para o cursor (`public/js/main.js`).

---

# Parte 7. Um personagem que se mexe como gente

## 7.1 Montado por peças

O personagem do jogo é uma hierarquia de grupos: raiz > corpo > quadril > coxa > canela, e corpo > peito > cabeça e ombro > cotovelo. Cada peça tem a origem na **junta**: a coxa gira em torno do quadril, a canela em torno do joelho. Girar a coxa leva a canela junto, como numa perna de verdade.

Em vez de animações gravadas, a pose é calculada a cada quadro a partir do estado (velocidade, mira, agachado). Isso se chama **animação procedural** (`public/js/characters/avatar.js`).

## 7.2 Andar: seno de novo

Andar é um movimento que se repete. O seno também. A primeira ideia:

```js
fase += dt * 8;
coxaEsquerda.rotation.x = Math.sin(fase) * 0.6;
coxaDireita.rotation.x  = -Math.sin(fase) * 0.6;   // ao contrário da esquerda
```

As pernas balançam alternadas. Mas ande devagar e depois rápido: as pernas balançam sempre no mesmo ritmo, e o pé parece **patinar** no chão. O passo tem que acompanhar o quanto o personagem andou de verdade.

A correção é avançar a fase pela **distância percorrida**, não pelo tempo:

```js
fase += (velocidade * dt / tamanhoDoPasso) * Math.PI;
```

Uma passada (meia volta do seno) acontece a cada `tamanhoDoPasso` metros. Andando devagar, o passo é lento; correndo, é rápido. O pé para de escorregar. O corpo também sobe e desce um pouco com `|cos(fase)|`, que tem dois picos por volta, um por passo.

Só com o seno na coxa, a corrida ainda fica dura: o joelho quase não dobra. No jogo, a conta é feita ao contrário. Dizemos **onde o pé está** em cada momento da passada (parado no chão enquanto o corpo passa por cima, depois subindo atrás e vindo para a frente) e a perna é calculada a partir disso, com a técnica da próxima seção. O joelho dobra sozinho porque o pé chega perto do quadril. Veja `footPath` e `solveLeg` em `avatar.js`.

## 7.3 As mãos na arma: cinemática inversa

Até agora dissemos quanto cada junta gira e vimos onde a mão foi parar. Isso se chama **cinemática direta**. Para segurar a arma, queremos o contrário: sabemos **onde a mão deve estar** e precisamos descobrir quanto girar o ombro e o cotovelo. Isso é **cinemática inversa** (IK, de *inverse kinematics*).

Com dois ossos, há uma solução exata. O braço mede `L1`, o antebraço `L2`, e a distância do ombro até onde a mão deve ir é `d`. Os três formam um triângulo:

```
  ombro ●
         ╲  L1
          ╲
           ● cotovelo
          ╱
         ╱  L2
  mão   ●
  (d = distância ombro → mão)
```

Conhecendo os três lados de um triângulo, a **lei dos cossenos** dá os ângulos:

```
c² = a² + b² − 2ab × cos(C)        →        cos(C) = (a² + b² − c²) / (2ab)
```

Aplicando ao nosso triângulo:

```
cos(ângulo no ombro)    = (L1² + d² − L2²) / (2 × L1 × d)
cos(ângulo no cotovelo) = (L1² + L2² − d²) / (2 × L1 × L2)
```

O `Math.acos` transforma o cosseno no ângulo. Dois cuidados:

- se a mão estiver mais longe que `L1 + L2`, o triângulo não existe e o `acos` recebe um número maior que 1 (dá erro). Limitamos `d` ao alcance máximo: o braço estica o quanto pode;
- o triângulo pode "girar" em volta da linha ombro→mão: o cotovelo pode apontar para baixo, para fora, para cima. Escolhemos com um vetor de referência chamado *pole* ("o cotovelo aponta mais ou menos para cá").

No jogo, é a função `reach` em `avatar.js`. Com ela, a mão direita vai no cabo e a esquerda na frente do cano, em qualquer arma e em qualquer pose.

---

# Parte 8. Jogando com outras pessoas

## 8.1 A ideia ingênua e por que ela falha

A forma mais simples de multiplayer: cada jogador simula o próprio personagem e manda a posição para os outros. Funciona... até alguém abrir o console do navegador e mandar "estou do lado da saída, com 1000 de vida". Quem simula, decide. Se cada um decide por si, qualquer um trapaceia.

## 8.2 Servidor autoritário

A solução usada pelos jogos competitivos: **só o servidor simula o jogo**. Os jogadores mandam apenas o que estão apertando (as **entradas**): "tecla W, mira em 1,2 rad, atirando". O servidor roda o `atualizar` de todo mundo e manda de volta o estado do mundo (um **snapshot**, uma "foto" do instante) 30 vezes por segundo. Cada navegador só desenha o que recebeu.

Lembra que separamos `atualizar` de `desenhar` na Parte 1? É por isso. O servidor (`server/`) roda o `atualizar` com passo fixo; o cliente (`public/`) roda o `desenhar`.

## 8.3 O primeiro problema: o atraso

Uma mensagem leva de 25 a 100 ms para ir até o servidor e o mesmo para voltar. Se o personagem só se mexer quando a resposta chegar, cada tecla tem um atraso de até 200 ms. Experimente: é como jogar debaixo d'água. Insuportável.

### Prever o próprio movimento

O navegador não precisa esperar: ele sabe o que você apertou e sabe como o personagem se move. Então ele **aplica a entrada na hora**, do mesmo jeito que o servidor vai aplicar. Isso é **predição**.

Para isso funcionar, o navegador precisa rodar **exatamente** a mesma função de movimento que o servidor, com o mesmo passo. Por isso o jogo tem uma pasta `shared/`: o código de movimento (`shared/movement.js`) é carregado pelos dois lados. E por isso o passo fixo da Parte 4 era importante: com ele, a mesma entrada dá o mesmo resultado nos dois.

### Corrigir quando a previsão errou

Às vezes a previsão erra: outro jogador te empurrou, uma porta fechou. O servidor sempre tem razão. Então:

1. cada entrada vai com um número (812, 813, 814...), e o navegador guarda as que mandou;
2. o snapshot diz: "depois da entrada 812, você estava em (x, z)";
3. o navegador volta para essa posição oficial, joga fora as entradas até a 812 e **reaplica** as que o servidor ainda não processou (813, 814...).

Se a previsão estava certa, o resultado é o mesmo lugar onde você já estava e nada muda na tela. Se estava errada, aparece a correção. Para não dar um salto, a diferença é escondida num pequeno deslocamento visual que some aos poucos (a fórmula suave de sempre). Isso se chama **reconciliação** (`public/js/net/net.js`).

## 8.4 O segundo problema: os outros andam aos trancos

O servidor manda 30 snapshots por segundo, mas a tela desenha 60 ou mais. Se desenharmos cada outro jogador na última posição recebida, ele fica parado por dois quadros e pula, fica parado e pula.

A solução é desenhar os outros **um pouquinho no passado**, uns 100 ms atrás. Nesse instante do passado, já recebemos o snapshot de antes e o de depois. Basta achar um ponto entre os dois:

```
k = (instante − tempoA) / (tempoB − tempoA)       (0 em A, 1 em B)
posição = A + (B − A) × k
```

Essa conta, "um valor entre dois outros, na proporção k", se chama **interpolação linear** (ou *lerp*). Os outros jogadores ficam 100 ms atrasados, mas se movem lisos, mesmo se um pacote chegar fora de hora (`public/js/characters/interpolation.js`).

Repare no acordo: **você** se vê no presente (predição) e vê **os outros** no passado (interpolação). É o que quase todo jogo online faz.

## 8.5 Pacotes pequenos

30 snapshots por segundo, para cada jogador, com dezenas de personagens dentro: o tamanho importa. Alguns truques (`server/net/Protocol.js`):

- listas em vez de objetos: `[3, 1.25, 7.5]` em vez de `{"id":3,"x":1.25,"z":7.5}`. Os nomes dos campos não viajam; os dois lados combinam a ordem;
- números com 2 casas decimais (centímetros bastam);
- vários sim/não num único número, um **bit** para cada: morto vale 1, saltando vale 2, agachado vale 32, caído vale 512... O navegador testa com `flags & 512` ("o bit do 512 está ligado?");
- acontecimentos (tiro, acerto, morte, explosão) vão numa lista à parte, só quando acontecem.

---

# Parte 9. Fazendo o jogo parecer bom

## 9.1 "Juice"

Compare dois tiros. No primeiro, o número de vida do inimigo diminui. No segundo, há um clarão no cano, a arma dá um coice, a tela treme de leve, a cápsula sai voando e quica no chão, o som ecoa, o inimigo dá um tranco, espirra sangue e fica um furo na parede. Os dois tiros fazem o mesmo dano. Só o segundo parece um tiro.

Esse conjunto de exageros que não muda as regras, mas muda a sensação, se chama **juice** entre quem faz jogos. Quase tudo em `public/js/fx/` e `public/js/audio/` é isso.

## 9.2 Muitas partículas sem travar

Uma explosão solta centenas de faíscas e fumaça. A primeira ideia é criar um objeto 3D para cada partícula. O jogo trava. Por quê? O gargalo não é o número de triângulos, é o número de **pedidos de desenho** (*draw calls*) que o navegador faz para a placa de vídeo, um por objeto.

A solução: todas as partículas de um tipo viram **pontos de uma única geometria**. Um pedido de desenho só. A cada quadro, o JavaScript atualiza uma lista de números (posição, cor, tamanho, transparência de cada ponto) e a placa de vídeo desenha todos de uma vez, com um pequeno programa (um *shader*) que transforma cada ponto num círculo suave (`public/js/render/particles.js`).

O mesmo raciocínio vale para o cenário: as peças paradas de um trecho da cidade são unidas numa malha só, e os personagens usam um único material com a cor guardada em cada vértice.

## 9.3 O tranco do tiro: uma mola

Quando um personagem leva um tiro, o tronco vai para trás e volta. Gravar uma animação para isso daria sempre o mesmo movimento. Em vez disso, cada parte do corpo tem uma **mola** invisível:

```
aceleração = −rigidez × desvio − amortecimento × velocidade
velocidade += aceleração × dt
desvio     += velocidade × dt
```

- `desvio` é quanto o tronco está inclinado além do normal;
- `−rigidez × desvio` puxa de volta (os músculos segurando);
- `−amortecimento × velocidade` freia (sem isso, ele balançaria para sempre);
- o tiro não muda o desvio diretamente: ele **soma velocidade**. É um empurrão, e a mola traz de volta.

Repare que é a mesma integração da Parte 2: muda a velocidade, depois a posição. Com rigidez 170 e amortecimento 13, o tronco volta em meio segundo com um leve balanço. Mais amortecimento deixa o movimento seco; menos, mole (`public/js/characters/reactions.js`).

## 9.4 Sem animação de morte: o ragdoll

Animações de morte gravadas são sempre iguais. Depois de ver a mesma queda dez vezes, o jogador percebe. Um **ragdoll** ("boneca de pano") deixa a física decidir como o corpo cai, conforme onde a bala pegou, a força dela e o que há em volta (`public/js/characters/ragdoll.js`).

### Pontos e varetas

O corpo vira 16 pontos (quadril, joelhos, pés, ombros, cotovelos, mãos, pescoço, cabeça...) ligados por "varetas" de tamanho fixo: o joelho está sempre a 38 cm do quadril. Cada ponto cai com a gravidade, e as varetas mantêm o corpo inteiro.

### Uma forma diferente de guardar velocidade

Até agora guardamos posição e velocidade. Aqui fazemos diferente: guardamos a posição **atual** e a **anterior**. A velocidade fica implícita, é a diferença entre as duas:

```
nova      = atual + (atual − anterior) + gravidade × dt²
anterior  = atual
atual     = nova
```

Isso se chama **integração de Verlet**. A vantagem aparece já: quando uma vareta está esticada demais, só precisamos **mover** os pontos para corrigir. A velocidade se ajusta sozinha, porque ela é a diferença de posições. Com o jeito anterior, teríamos que corrigir a velocidade também.

### Mantendo as varetas no tamanho

Para cada vareta: se a distância entre os dois pontos está maior (ou menor) que o tamanho certo, movemos cada ponto metade da diferença, um em direção ao outro (ou para longe).

Corrigir uma vareta estraga um pouco a vizinha. Então repetimos a volta por todas as varetas algumas vezes (6, no jogo). A cada volta, todas ficam mais perto do tamanho certo. Mais voltas, corpo mais rígido.

Os pontos também batem no chão (se ficou abaixo, sobe para o chão e perde velocidade horizontal: atrito) e nas caixas (o mesmo empurrão para fora da Parte 4).

### Músculos lutando

Um ragdoll puro cai como um saco de batatas, na hora. Gente de verdade tenta não cair. Então cada ponto é puxado, como por uma mola, para onde estaria se o personagem estivesse de pé. A força desses "músculos" começa forte e vai sumindo, tremendo, em pouco mais de um segundo. Ao mesmo tempo, a pose que eles tentam manter vai cedendo (os joelhos dobram). O tiro empurra, o corpo resiste, as pernas cedem e ele cai para o lado em que foi empurrado.

Com isso, cada ferimento vira uma queda diferente:

- **tiro na cabeça**: os músculos desligam na hora, o corpo desaba mole;
- **tiro na perna**: os músculos das pernas perdem força antes dos outros;
- **escopeta de perto**: quase sem músculo e um empurrão forte em todos os pontos, o corpo é arremessado;
- **quadril saiu de cima dos pés**: enquanto ainda há força, o pé de trás dá um passo rápido para recuperar o equilíbrio. É o cambalear;
- **parede perto**: uma mão é puxada até ela, fica presa e escorrega até o chão.

---

# Parte 10. Onde está cada coisa neste projeto

Agora que você conhece as ideias, este é o mapa para lê-las no código:

| Ideia | Onde |
|---|---|
| Laço com passo fixo (servidor) | `server/index.js` |
| Laço de desenho, câmera, mira com o mouse | `public/js/main.js` |
| Teclado, mouse, toque e controle | `public/js/input/input.js` |
| Vetores, ângulos, raios | `shared/math.js` |
| Colisão com paredes, chão, linha de visão | `shared/physics.js` |
| Movimento do jogador (servidor e navegador) | `shared/movement.js` |
| Armas como dados | `shared/weapons.js` |
| Tiro, ferimentos | `server/systems/CombatSystem.js`, `DamageSystem.js`, `shared/wounds.js` |
| Inimigos (estados, percepção, abrigo) | `server/ai/` |
| Rede: snapshots, predição, interpolação | `server/net/Protocol.js`, `public/js/net/net.js`, `public/js/characters/interpolation.js` |
| Personagem por peças, passo, IK | `public/js/characters/avatar.js` |
| Mola do tranco, ragdoll | `public/js/characters/reactions.js`, `ragdoll.js` |
| Partículas, marcas, efeitos | `public/js/render/particles.js`, `public/js/fx/` |

O mapa completo dos módulos está em [ARCHITECTURE.md](../ARCHITECTURE.md).

## Uma última dica

Faça funcionar feio primeiro. Círculos e retângulos coloridos mostram se uma mecânica é divertida em minutos. Modelos 3D, sons e efeitos vêm depois, quando você já sabe que vale a pena investir neles. Este jogo foi construído exatamente nessa ordem.

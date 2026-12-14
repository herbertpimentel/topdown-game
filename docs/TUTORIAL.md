# Como fazer este jogo do zero

Um tutorial para quem já programa mas nunca fez um jogo. Ele segue o código deste repositório (um shooter top-down cooperativo em three.js com servidor Node), mas a ideia é que você consiga refazer tudo à mão entendendo **por que** cada peça existe. O foco principal é a **matemática** dos jogos: vetores, ângulos, raios, interpolação, integração, rotação, molas e restrições.

Cada capítulo aponta o arquivo onde a ideia está implementada. Leia o capítulo, depois abra o arquivo: os comentários no código repetem a explicação no lugar exato.

## Sumário

1. [O que muda quando o programa é um jogo](#1-o-que-muda-quando-o-programa-é-um-jogo)
2. [Espaço, vetores e ângulos](#2-espaço-vetores-e-ângulos)
3. [Movimento: posição, velocidade e aceleração](#3-movimento-posição-velocidade-e-aceleração)
4. [Interpolação: o canivete suíço](#4-interpolação-o-canivete-suíço)
5. [Colisão](#5-colisão)
6. [Raios: tiro, visão e mira](#6-raios-tiro-visão-e-mira)
7. [Balística: granada com arco](#7-balística-granada-com-arco)
8. [Aleatoriedade controlada](#8-aleatoriedade-controlada)
9. [Armas, dano e ferimentos](#9-armas-dano-e-ferimentos)
10. [Inteligência artificial](#10-inteligência-artificial)
11. [Multiplayer: servidor autoritário, predição e interpolação](#11-multiplayer-servidor-autoritário-predição-e-interpolação)
12. [Gráficos 3D: câmera, matrizes e projeção](#12-gráficos-3d-câmera-matrizes-e-projeção)
13. [Rotação: Euler, matrizes de base e quaternions](#13-rotação-euler-matrizes-de-base-e-quaternions)
14. [Animação procedural e cinemática inversa](#14-animação-procedural-e-cinemática-inversa)
15. [Molas amortecidas: o tranco do tiro](#15-molas-amortecidas-o-tranco-do-tiro)
16. [Ragdoll: física de Verlet com músculos](#16-ragdoll-física-de-verlet-com-músculos)
17. [Efeitos, som e "juice"](#17-efeitos-som-e-juice)
18. [Fase procedural](#18-fase-procedural)
19. [Organizando o código como na indústria](#19-organizando-o-código-como-na-indústria)
20. [Roteiro: construindo em etapas](#20-roteiro-construindo-em-etapas)
21. [Glossário](#21-glossário)

---

## 1. O que muda quando o programa é um jogo

Um programa comum espera um evento (clique, requisição), reage e volta a esperar. Um jogo **não espera**: ele roda um laço dezenas de vezes por segundo, mesmo que ninguém aperte nada, porque o mundo continua andando (inimigos se mexem, granadas caem, a fumaça sobe).

```
enquanto o jogo roda:
    ler entradas (teclado, mouse, controle, rede)
    atualizar o mundo em dt segundos   ← "update" ou "tick"
    desenhar o mundo                   ← "render"
```

### O tempo entre quadros (dt)

Cada volta do laço leva um tempo diferente (um quadro pesado demora mais). Se você mover um personagem "2 unidades por quadro", ele anda mais rápido num computador rápido. A regra de ouro:

> Tudo que muda com o tempo é multiplicado por `dt` (segundos desde o último quadro).

`x += velocidade * dt` dá metros por segundo, não metros por quadro. Em todo o código você vai ver `* dt`.

### Passo fixo no servidor

O servidor (`server/index.js`) não usa `dt` variável. Ele usa **passo fixo** de 1/30 s:

```js
acc += tempoRealQuePassou;          // acumula
while (acc >= 1/30) {               // gasta em fatias iguais
  acc -= 1/30;
  game.tick(1/30);
}
```

Por quê? Física com passo variável dá resultados diferentes conforme a máquina. Com passo fixo, a mesma sequência de entradas dá sempre o mesmo resultado, e isso é essencial para o cliente conseguir prever o próprio movimento (capítulo 11). Passo grande demais também atravessa paredes (o personagem "pula" por cima da parede entre um passo e outro), então passo fixo e pequeno é mais seguro. O teto de 0,25 s no acumulador evita a **espiral da morte**: se o servidor travar 3 segundos, ele não tenta simular os 90 passos atrasados de uma vez.

O cliente desenha com `dt` variável (o `requestAnimationFrame` do navegador), porque desenhar não precisa ser determinístico.

### Unidades

Escolha uma unidade e seja fiel a ela. Aqui **1 unidade = 1 metro**, tempo em **segundos** e ângulos em **radianos**. O personagem tem 1,86 m de altura, anda a 4,3 m/s e a gravidade é 20 m/s² (mais forte que a real, 9,8, porque em jogo a queda real parece lenta e "flutuante").

---

## 2. Espaço, vetores e ângulos

Arquivo: `shared/math.js`.

### Eixos

O three.js usa **y para cima**. O chão é o plano **x-z**. Este jogo é top-down: quase tudo (movimento, colisão, tiros) é calculado em 2D no plano x-z, e a altura y só entra quando precisa (subir num caixote, altura do tiro no corpo). Pensar em 2D deixa tudo mais simples e mais rápido.

### Vetores

Um vetor é um par (ou trio) de números com dois usos:

- **posição**: onde algo está, `(x, z)`;
- **direção/deslocamento**: para onde e quanto, `(dx, dz)`.

As operações que você vai usar o tempo todo:

| Operação | Fórmula | Para que serve |
|---|---|---|
| Soma | `(ax+bx, az+bz)` | mover: posição + deslocamento |
| Diferença | `(bx−ax, bz−az)` | vetor que vai de A até B |
| Escala | `(k·x, k·z)` | aumentar ou diminuir |
| Comprimento | `√(x² + z²)` = `Math.hypot(x, z)` | distância |
| Normalizar | `(x/L, z/L)` | só a direção, comprimento 1 |
| Produto escalar | `ax·bx + az·bz` | "quanto A aponta na direção de B" |
| Perpendicular | `(−z, x)` | girar 90°, "para o lado" |

#### Normalizar

Se o jogador aperta W e D ao mesmo tempo, a entrada é `(1, 1)`, que tem comprimento √2 ≈ 1,41. Sem normalizar, andar na diagonal seria 41% mais rápido. Por isso `move()` em `shared/physics.js` divide pelo comprimento quando ele passa de 1.

#### Produto escalar (dot product)

`a · b = |a| |b| cos θ`, onde θ é o ângulo entre eles. Com vetores de comprimento 1, o produto escalar **é** o cosseno do ângulo:

- 1: mesma direção;
- 0: perpendiculares;
- −1: opostos.

Ele também **projeta**: `(P − A) · d` (com `d` unitário) diz quanto o ponto P está "à frente" de A ao longo de `d`. A supressão (`CombatSystem.suppress`) usa isso para saber se um inimigo está ao longo do caminho da bala:

```js
const t = (e.x - mx) * dx + (e.z - mz) * dz;          // quanto ao longo da bala
const lado = Math.abs((e.x - mx) * dz - (e.z - mz) * dx); // distância até a linha da bala
```

A segunda linha é o "produto vetorial 2D" (`ax·bz − az·bx`), que dá a distância perpendicular até a linha (com sinal: esquerda ou direita).

#### Perpendicular

Girar `(x, z)` 90° é trocar as coordenadas e inverter uma: `(−z, x)` ou `(z, −x)`. O flanco da IA (`server/ai/Tactics.js`) pega a direção até o alvo e anda para o lado assim. O "strafe" (andar de lado enquanto atira) também.

### Ângulos

O jogo guarda para onde cada personagem olha como **um ângulo** `ang`. A direção correspondente é:

```
dx = sin(ang),  dz = cos(ang)
```

(O "zero" é o eixo +z. Por isso é `sin` no x e `cos` no z, ao contrário do que se aprende na escola.)

Para ir do vetor ao ângulo, use `Math.atan2(dx, dz)`. O `atan2` resolve a ambiguidade do `atan` comum: ele olha o sinal dos dois argumentos e devolve o ângulo no quadrante certo, de −π a π.

```js
// para onde o inimigo deve olhar para mirar no jogador
const alvo = Math.atan2(jogador.x - e.x, jogador.z - e.z);
```

#### A volta do ângulo

Ângulos dão a volta: 350° e 10° estão a 20° de distância. Se você fizer `alvo − atual` direto, um personagem olhando para 350° que quer olhar para 10° giraria 340° pelo lado errado. `angDiff` resolve isso devolvendo sempre a menor diferença, entre −π e π:

```js
angDiff = (a, b) => ((a - b + π) % 2π + 2π) % 2π - π
```

O `+ 2π) % 2π` existe porque o `%` do JavaScript devolve resto negativo para números negativos.

#### Girar aos poucos

`turn(a, b, k)` gira `a` em direção a `b`, mas no máximo `k` radianos. Com `k = velocidadeDeGiro * dt`, o inimigo vira a mira numa velocidade realista em vez de "teleportar" a mira no jogador. É o que deixa a IA justa.

---

## 3. Movimento: posição, velocidade e aceleração

Arquivos: `shared/movement.js`, `shared/physics.js`.

### Integração de Euler

O mundo do jogo é uma simulação de física bem simplificada. A cada passo:

```
velocidade += aceleração * dt
posição    += velocidade * dt
```

Isso se chama **integração de Euler semi-implícita** (atualiza a velocidade primeiro e usa a velocidade nova na posição). É a forma mais simples e estável o bastante para passos pequenos. A gravidade em `vstep()` é exatamente isso: `vy -= G * dt; y += vy * dt`.

### Inércia sem perder resposta: o lerp exponencial

Um personagem que para e arranca instantaneamente parece um cursor de mouse. Um que acelera devagar demais parece um sabonete. A solução é aproximar a velocidade atual da velocidade desejada a cada passo:

```js
k = 1 - Math.exp(-ACC * dt);
v += (alvo - v) * k;
```

Isso é um **lerp exponencial**: a cada passo a velocidade percorre uma fração `k` do caminho que falta. Por que `1 − e^(−taxa·dt)` e não uma fração fixa como 0,2? Porque com fração fixa o resultado depende da taxa de quadros: a 144 FPS a fração é aplicada 144 vezes por segundo, a 30 FPS só 30. Com a exponencial, dois passos de `dt/2` dão exatamente o mesmo resultado que um passo de `dt` (propriedade `e^(a+b) = e^a · e^b`). A "taxa" (`ACC = 30`, `DEC = 26`) é a rigidez: quanto maior, mais rápido chega ao alvo.

Você vai encontrar essa mesma fórmula na câmera, na inclinação do corpo, na suavização da velocidade das animações e no `damp()` de `avatar.js`. É provavelmente a linha de código mais útil em jogos.

### Estados de movimento

O movimento do jogador é uma pequena **máquina de estados**: normal, correndo, agachado, rolando, escalando, deslizando, caído. Cada estado muda a velocidade-alvo ou toma o controle (rolar e escalar ignoram a entrada por alguns décimos de segundo). Estamina é um número de 0 a 1 que a corrida gasta e o descanso recupera.

### Escalar com smoothstep

Ao escalar um caixote, o personagem vai do ponto A ao ponto B em 0,42 s. Andar com velocidade constante (interpolação linear) parece robótico. Usa-se a curva **smoothstep**:

```
e = k² (3 − 2k)       (k de 0 a 1)
```

Ela começa e termina com velocidade zero (a derivada é 0 em k = 0 e k = 1), como um movimento humano. A altura ainda soma `sin(k·π) · 0,35`, que é meia onda: sobe e desce, o "pulinho" por cima do obstáculo.

---

## 4. Interpolação: o canivete suíço

Interpolar é achar um valor entre dois. A **interpolação linear** (lerp) é:

```
lerp(a, b, t) = a + (b − a) · t       (t = 0 dá a, t = 1 dá b)
```

E o caminho inverso, descobrir o `t` de um valor `v` entre `a` e `b`:

```
t = (v − a) / (b − a)
```

Onde o lerp aparece neste jogo:

- **altura de uma escada** (`topAt`): t é a posição dentro da caixa ao longo do eixo da escada, altura = t × altura total;
- **altura da bala** ao cruzar um obstáculo: t é a fração do caminho, altura = peito do atirador + (altura mirada − peito) × t;
- **queda de dano** com a distância (`falloff` em `shared/weapons.js`): 100% até `r0`, cai linearmente até `fall` em `r1`, e fica ali. Isso é uma **interpolação linear por partes**;
- **outros jogadores na tela** (capítulo 11): posição entre dois pacotes da rede;
- **mistura de poses** (capítulo 16): do ragdoll para a pose de caído.

As variações com curva (smoothstep, `1 − (1−k)³` em `deadPose`, exponencial) mudam só **como** t avança, para dar peso e naturalidade.

---

## 5. Colisão

Arquivo: `shared/physics.js`.

### Escolha formas simples

Detectar colisão entre formas arbitrárias é caro e complicado. Este jogo usa só duas formas:

- **personagem = círculo** (raio 0,42 m) visto de cima;
- **cenário = caixa alinhada aos eixos** (AABB, *axis-aligned bounding box*): centro `(x, z)`, largura `w`, profundidade `d`, base `y0`, topo `h`.

Um carro, uma parede, um caixote e um prédio são todos caixas. O modelo 3D bonito é só a aparência; a colisão é a caixa. Isso é o padrão da indústria: **a forma de colisão é separada e mais simples que a forma visual**.

### Ponto mais próximo de uma caixa

Para saber se um círculo encosta numa caixa, ache o ponto da caixa mais próximo do centro do círculo. Basta "prender" (clamp) cada coordenada aos limites da caixa:

```js
cx = clamp(p.x, o.x - w/2, o.x + w/2);
cz = clamp(p.z, o.z - d/2, o.z + d/2);
```

Se a distância de `p` até `(cx, cz)` é menor que o raio, há colisão.

### Resolução por penetração (e por que você desliza na parede)

Detectar não basta: é preciso corrigir. A técnica usada é deixar o personagem se mover livremente e, se ele entrou numa caixa, empurrá-lo para fora pelo caminho mais curto:

```js
d = distância(p, pontoMaisProximo)
empurrão = (r − d) na direção (p − pontoMaisProximo)
```

O vetor `(p − pontoMaisProximo)` é a **normal** da superfície naquele ponto (aponta para fora da parede). Empurrar só ao longo da normal cancela apenas a parte do movimento que entra na parede; a parte paralela continua. Resultado: andar na diagonal contra uma parede faz o personagem **deslizar** ao longo dela, como em qualquer jogo bom. Se você zerasse a velocidade inteira, ele "grudaria".

O caso especial: se o centro está **dentro** da caixa, a distância é 0 e não há direção. Aí ele sai pelo lado mais próximo (o menor dos quatro recuos).

### Personagem contra personagem

Dois círculos se sobrepõem se a distância entre os centros é menor que a soma dos raios. `Game.separate()` empurra cada um metade da sobreposição na direção que os separa. É O(n²) (cada par), aceitável para poucas centenas de personagens; para milhares você dividiria o mapa em células (*spatial hashing*).

### Altura: degraus, caixotes e mezaninos

Para o top-down ter verticalidade, cada caixa tem base e topo, e o personagem tem altura `y`:

- uma caixa só bloqueia quem está na faixa entre o joelho e a cabeça (`blocksAt`);
- o que está abaixo do joelho vira **chão** (`groundAt` devolve o topo mais alto alcançável com um passo);
- quem está mais alto que o chão cai com gravidade (`vstep`).

Com três funções curtas você ganha escadas, mezaninos, cima de carro e caixotes escaláveis.

---

## 6. Raios: tiro, visão e mira

Um **raio** é uma semirreta: origem + t × direção. Com direção de comprimento 1, `t` é a distância em metros. Raios respondem "o que eu acerto se for reto daqui?", e isso serve para bala, linha de visão, "tem parede atrás?" e mira do mouse.

### Raio contra caixa: o método das placas

Arquivo: `shared/math.js`, `rayBox`.

Em cada eixo, a caixa é uma faixa entre `mn` e `mx`. O raio cruza essa faixa entre dois valores de t, que saem de resolver uma equação de 1º grau:

```
origem + t · dir = mn   →   t = (mn − origem) / dir
origem + t · dir = mx   →   t = (mx − origem) / dir
```

O raio está dentro da caixa quando está dentro das faixas de **todos** os eixos ao mesmo tempo. Então:

- entrada = o **maior** dos tempos de entrada;
- saída = o **menor** dos tempos de saída;
- se entrada > saída, as faixas não se sobrepõem: o raio passou ao lado.

```
      z
      │      ┌───────┐
      │      │ caixa │
  ────┼──────┼───────┼──── faixa em z
      │   ●──┼───────┼──→ raio
      │      └───────┘
           faixa em x
```

### Raio contra círculo: equação do 2º grau

Arquivo: `shared/math.js`, `rayCircle`.

Substitua o ponto do raio `P = O + t·D` na equação do círculo `|P − C|² = r²`:

```
|O + tD − C|² = r²
t² (D·D) + 2t (F·D) + (F·F − r²) = 0       com F = O − C
```

Como `|D| = 1`, `D·D = 1`. É Bhaskara com `a = 1`, `b' = F·D` e `c = F·F − r²`:

```
Δ = b'² − c
t = −b' − √Δ      (a raiz menor: o ponto onde o raio ENTRA no círculo)
```

Se `Δ < 0`, não há raiz real: o raio não encosta no círculo. Se `c < 0`, a origem já está dentro.

### A bala

Arquivo: `server/systems/CombatSystem.js`.

Um tiro é um raio. O servidor:

1. sorteia um pequeno desvio no ângulo (dispersão da arma);
2. testa o raio contra todos os personagens que podem ser atingidos (círculos) e guarda o mais perto;
3. testa contra os props (caixas) só até aquela distância; se um prop bloqueia antes, a bala para nele;
4. a altura importa: a bala sai do peito de quem atira e vai até a altura mirada no alvo; um caixote só bloqueia se a altura da bala naquele ponto (interpolação, capítulo 4) está dentro da altura do caixote.

Balas "instantâneas" assim chamam-se **hitscan**. O cliente ainda desenha um projétil viajando (`gunFx.js`), mas o resultado já foi decidido. Armas que perfuram repetem o raio a partir do ponto atingido, ignorando quem já foi acertado. A escopeta são 9 raios com dispersão grande.

### Linha de visão

Mesma ideia (`los` em `physics.js`): raio dos olhos de A até os olhos de B; se alguma caixa opaca cruza a linha na altura certa, A não vê B. O cliente usa isso para esconder inimigos atrás de paredes (`world/visibility.js`), o que cria tensão e furtividade.

### Mira com o mouse: raio contra plano

Arquivo: `public/js/main.js`.

O mouse está num ponto 2D da tela. Para saber para onde no mundo ele aponta, crie um raio que sai da câmera passando por esse pixel (o three.js faz isso com `Raycaster.setFromCamera`) e intersecte com um plano horizontal na altura do peito:

```
plano: y = h      raio: P = O + t·D
O.y + t·D.y = h   →   t = (h − O.y) / D.y
```

O ponto `O + t·D` é onde o jogador mira. O ângulo de mira é `atan2(ponto.x − jogador.x, ponto.z − jogador.z)`.

Para mirar numa **parte do corpo**, o jogo também procura o personagem sob o cursor (`aimBody`). Ele acha o ponto do raio do mouse mais próximo do eixo vertical do personagem (projeção, de novo um produto escalar) e lê a altura do raio ali. Essa altura vira perna, barriga, peito ou cabeça (`shared/wounds.js`) e vai junto com a entrada para o servidor.

---

## 7. Balística: granada com arco

Arquivo: `shared/weapons.js`, `grenadeVel`; `server/systems/ExplosionSystem.js`.

O jogador clica onde quer que a granada caia. Precisamos da velocidade inicial que leva até lá. A posição de um objeto lançado sob gravidade é:

```
x(t) = x0 + vx · t
y(t) = y0 + vy · t − ½ G t²
```

Escolhemos o tempo de voo `T` (mais longe, mais tempo: `T = 0,35 + 0,05·distância`). Então:

```
vx = (alvoX − x0) / T                     (horizontal: velocidade constante)
y(T) = chão  →  vy = (chão − y0 + ½ G T²) / T
```

Pronto: com o tempo fixado, o problema vira duas equações de 1º grau. A prévia pontilhada (`input/grenadeArc.js`) desenha a mesma curva amostrando t.

**Quique**: quando a granada toca o chão, a velocidade vertical inverte e perde energia (`vy = −vy × 0,35`) e a horizontal diminui (atrito). Esse fator é o **coeficiente de restituição**: 1 seria uma bola perfeita, 0 seria uma bola de massinha.

**Explosão**: o dano cai com a distância. Usa-se `dano × (1 − d/r)^0,6`: o expoente menor que 1 deixa o dano alto por mais tempo antes de cair perto da borda. Uma linha de visão impede que a explosão atravesse paredes.

---

## 8. Aleatoriedade controlada

### Semente (seed)

`Math.random()` dá números diferentes a cada execução. Para gerar mundo, quase sempre você quer o contrário: a **mesma** sequência a partir de um número inicial (semente), para que servidor e cliente gerem o mesmo detalhe sem trocar dados, ou para reproduzir um bug. `rng(seed)` em `math.js` implementa o mulberry32: um contador somado a uma constante e embaralhado com multiplicações e XOR. Não é criptográfico, mas é rápido e bem distribuído.

### Variação que não parece aleatória demais

- **Dispersão da arma**: o ângulo do tiro varia uniformemente em `±sp`. Algumas armas têm **bloom**: a dispersão cresce enquanto você segura o gatilho e volta quando solta. Isso recompensa rajadas curtas.
- **Pitch do som**: cada tiro toca a **mesma** gravação com velocidade ±5%. Variar demais (ou trocar a gravação) faz parecer outra arma.
- **Sorteio com histórico**: os setores da fase procedural não repetem o anterior. Aleatoriedade pura produz repetições que o jogador percebe como "bug".

---

## 9. Armas, dano e ferimentos

Arquivos: `shared/weapons.js`, `shared/wounds.js`, `server/systems/DamageSystem.js`.

### Armas como dados

Cada arma é um objeto com números: dano, cadência, pente, alcance, dispersão, queda de dano, força do empurrão. O código de tiro é um só; o que muda a sensação é **a tabela**. Isso permite ajustar o jogo (o chamado *balanceamento*) sem tocar em lógica.

### Regiões do corpo

A altura do acerto escolhe a região (`hitZone`):

| Altura (em pé) | Região | Dano |
|---|---|---|
| < 0,84 m | perna | ×0,7, faz mancar |
| 0,84 a 1,0 m | barriga | ×1,05 |
| 1,0 a 1,36 m | peito | ×1, colete absorve 90% |
| > 1,36 m | cabeça | ×2,4, mata na hora |

Agachado, as alturas são multiplicadas por 0,72 (o corpo encolhe). É uma tabela simples, mas cria escolhas: o policial de colete obriga a mirar mais abaixo.

### Estados do corpo

Em vez de "vivo ou morto", cada personagem tem um pequeno conjunto de estados que se combinam: mancando (`leg` de 0 a 1, que reduz a velocidade e cura devagar), cambaleando (`stag`, alguns décimos de segundo sem agir), **caído** (`down`: ainda vivo, sangra `bleed` pontos de vida por segundo, pode atirar e se arrastar, pode ser levantado) e morto. Regras curtas, quando combinadas, produzem situações que parecem roteirizadas sem ser.

---

## 10. Inteligência artificial

Arquivos: `server/ai/*.js`.

### Brain: um comportamento trocável

Cada personagem controlado pelo computador tem um **brain**: um objeto com `update(personagem, dt)` que devolve para onde andar. Atirador, infectado, aliado e civil são brains diferentes. Recrutar um civil é só trocar o brain dele pelo de aliado. Isso é o padrão *Strategy*.

### Máquina de estados

O atirador (`GunmanBrain.js`) é uma **máquina de estados finitos**: `seek` (escolhe abrigo ou flanco), `move` (corre até o abrigo), `hold` (alterna esconder e espiar atirando), `flank` (contorna), `push` (avança sem abrigo), `downed` (caído). Cada estado sabe o que fazer e quando passar para outro. É a técnica mais usada para IA de jogo de ação por ser simples de entender e de depurar: sempre dá para perguntar "em que estado ele está?".

### Percepção

`Perception.js`. Um inimigo desatento só nota o jogador se:

1. a distância é menor que o alcance (que depende de estar agachado, andando ou correndo);
2. o jogador está no **cone de visão**: `|angDiff(ânguloAtéJogador, ânguloQueOlha)| < 60°`;
3. há linha de visão (raio).

E a percepção não é instantânea: uma **suspeita** de 0 a 1 sobe enquanto ele vê e esfria quando não vê. Só ao chegar em 1 ele entra em combate. Isso dá ao jogador uma janela para se esconder, que é o que torna a furtividade divertida. A percepção roda 5 vezes por segundo, não 30, porque é cara e ninguém nota a diferença.

### Achando cobertura com vetores

`Tactics.js`, `findCover`. Para cada prop perto:

1. vetor do alvo até o prop, normalizado: `a = (prop − alvo) / |prop − alvo|`;
2. o ponto de abrigo fica **atrás** do prop, andando do centro na direção `a` até sair da caixa (mais uma folga);
3. o abrigo é válido se o raio do alvo até esse ponto bate no prop antes (`coverValid`);
4. cada abrigo válido ganha uma **nota** (perto de mim, a ~9 m do alvo, cobertura baixa é melhor) e fica o de menor nota.

Dar notas a opções e escolher a melhor (*utility scoring*) é uma forma poderosa e simples de IA.

### Desatolar sem pathfinding

O jogo não usa pathfinding completo (A*). Os personagens andam em linha reta até o objetivo e, se perceberem que não saíram do lugar em meio segundo, andam para um lado aleatório por um instante (`Brain.unstick`). Funciona bem num mapa aberto. Num labirinto você precisaria de A* sobre uma grade ou uma malha de navegação.

### Diretor

`DirectorSystem.js` não controla nenhum personagem: controla o **ritmo**. Ele manda hordas fora da vista dos jogadores, com intervalo menor e horda maior conforme o grupo avança. É a ideia de "diretor de IA": tensão e alívio alternados.

---

## 11. Multiplayer: servidor autoritário, predição e interpolação

Arquivos: `server/Game.js`, `server/net/Protocol.js`, `public/js/net/net.js`, `public/js/characters/interpolation.js`, `shared/movement.js`.

### Servidor autoritário

Se cada cliente decidisse o próprio dano e a própria posição, trapacear seria trivial. Então **só o servidor simula o jogo**. Os clientes mandam **entradas** ("apertei W, mirei a 1,2 rad, estou atirando") e recebem o **estado** (snapshot) 30 vezes por segundo. O cliente é, na prática, um desenhista com teclado.

### O problema: latência

A internet leva 50 a 200 ms para ir e voltar. Se o cliente esperasse o servidor para mover o próprio personagem, cada tecla teria esse atraso. Insuportável. Há duas técnicas complementares:

#### Predição com reconciliação (para você)

O cliente aplica a própria entrada **na hora**, usando exatamente a mesma função `stepPlayer` que o servidor usa, e guarda cada entrada numerada numa lista de pendentes. Quando chega o snapshot, ele diz: "esta é a sua posição oficial depois da entrada número 812". O cliente então:

1. volta para a posição oficial;
2. joga fora as entradas até a 812;
3. reaplica as pendentes (813, 814...).

Se a previsão estava certa, nada muda na tela. Se não (alguém te empurrou), a correção aparece. Para não dar um "salto", a diferença vira um deslocamento visual (`vOff`) que some aos poucos com o lerp exponencial. **Isso só funciona porque a função de movimento é compartilhada e determinística**: é o motivo de `shared/` existir.

#### Interpolação (para os outros)

Os outros personagens chegam a 30 Hz e a tela desenha a 60 ou mais. Em vez de mostrar a última posição recebida (que pularia), o cliente mostra o mundo **100 ms no passado**. Nesse instante ele já tem o snapshot de antes e o de depois, e faz um lerp entre eles. Você vê os outros com 100 ms de atraso, mas movendo-se lisos, mesmo se um pacote atrasar.

Para isso o cliente precisa saber "que horas são no servidor". Cada snapshot traz o tempo do servidor; a diferença para o relógio local é suavizada com uma média móvel exponencial.

### Pacotes compactos

30 snapshots por segundo, para cada jogador, com dezenas de personagens: o tamanho importa. Por isso (`Protocol.js`):

- arrays em vez de objetos (`[id, x, z, ...]` em vez de `{"id":..,"x":..}`): o nome dos campos não viaja;
- números arredondados a 2 casas (centímetros);
- booleanos agrupados num inteiro, **um bit cada** (`flags`). O cliente testa com o E bit a bit: `flags & 512` é "está caído";
- **eventos** (tiro, acerto, morte, explosão) vão numa lista à parte, só quando acontecem.

O mundo procedural também é mandado por partes (`chunk`), só quando um setor novo é criado.

### Efeitos locais imediatos

O som e o clarão do **seu** tiro tocam na hora, no cliente, sem esperar o servidor. O dano, porém, é decidido lá. É a mesma filosofia: o que é só sensação pode ser previsto; o que muda regras é do servidor.

---

## 12. Gráficos 3D: câmera, matrizes e projeção

Arquivos: `public/js/render/*`, `public/js/main.js`, `public/js/ui/hud.js`.

### A cena

O three.js organiza tudo numa **árvore**: a cena contém grupos, que contêm malhas (*meshes*). Uma malha é geometria (triângulos) + material (como a luz reage). Cada nó tem posição, rotação e escala **relativas ao pai**. Mover o grupo do personagem move tudo que está dentro: corpo, arma, anel no chão.

### Matrizes, a intuição

Cada transformação (mover, girar, escalar) é uma matriz 4×4. Multiplicar matrizes **combina** transformações. Para desenhar um vértice, a GPU calcula:

```
posição na tela = Projeção × Visão × Modelo × vértice
```

- **Modelo**: do espaço do objeto para o mundo (onde o objeto está);
- **Visão**: do mundo para o espaço da câmera (o inverso da posição da câmera: mover a câmera para a direita é o mesmo que mover o mundo para a esquerda);
- **Projeção**: da câmera para a tela, com **perspectiva** (dividir x e y pela profundidade: coisas longe ficam menores).

Você raramente monta essas matrizes à mão, mas entender a ordem explica muita coisa. Por exemplo, `toScreen` em `hud.js` faz o caminho inteiro (`vector.project(camera)`) para pôr um rótulo HTML em cima de um personagem, e o raio do mouse faz o caminho **inverso** (tela → mundo).

### A câmera top-down

`main.js`: a câmera fica a uma altura `H` e recuada `0,82·H` do ponto que olha, sempre olhando para ele. O ângulo fica fixo em ~50°: vê-se o chão bem e ainda há noção de altura. O ponto olhado:

- segue o jogador com lerp (câmera "elástica");
- adianta na direção do cursor (você vê mais para onde mira);
- recebe **tremor** (*screen shake*) em explosões e tiros, com intensidade ao quadrado: fraco fica bem fraco, forte fica forte.

### Luz e estilo cartunesco

O material **toon** (`MeshToonMaterial`) usa um mapa de gradiente com poucos tons: em vez de a luz variar suavemente, ela "pula" de tom em tom, como num desenho. Sombras vêm de um mapa de sombras (a cena é desenhada do ponto de vista da luz para saber o que está escondido dela).

### Performance: draw calls

O gargalo típico não é o número de triângulos, é o número de **pedidos de desenho** por quadro. Cada malha com material próprio é um pedido. Técnicas usadas:

- **juntar geometrias** (`bake` em `world/kit.js`): o cenário estático de um trecho vira uma malha só por material;
- **cores nos vértices**: cada personagem usa um único material para todas as partes; a cor vai em cada vértice;
- **partículas como pontos** numa só geometria (`render/particles.js`): centenas de faíscas num pedido;
- **pools**: efeitos de tiro reaproveitam malhas em vez de criar e destruir (criar objetos no meio do tiroteio causa engasgos do coletor de lixo).

---

## 13. Rotação: Euler, matrizes de base e quaternions

Girar em 3D é o assunto que mais confunde quem chega aos jogos. Há três representações, e este código usa as três.

### Ângulos de Euler

Três ângulos, um por eixo (`rotation.set(x, y, z)`). Intuitivos para uma rotação simples ("vira 30° para a esquerda"), mas a **ordem** importa (girar em x e depois em y é diferente de y e depois x) e eles sofrem de *gimbal lock* (em certas posições dois eixos se alinham e você perde um grau de liberdade). O grupo do personagem usa a ordem `'YXZ'`: primeiro vira para a mira (y), depois inclina (x, z), que é o que se espera de um corpo.

### Matriz de base

Uma rotação também pode ser descrita pelos três eixos já girados: para onde apontam o "direita" (X), o "cima" (Y) e o "frente" (Z) do objeto. Se você sabe para onde um osso deve apontar, monte esses três vetores e use `makeBasis(X, Y, Z)`:

1. Y = direção do osso (normalizada);
2. X = um vetor de referência, menos a parte dele que está na direção de Y (`X − Y·(X·Y)`), normalizado. Isso é **ortogonalização de Gram-Schmidt**: garante X perpendicular a Y;
3. Z = X × Y (produto vetorial: o vetor perpendicular aos dois, pela regra da mão direita).

É assim que o ragdoll (`boneQuat` em `ragdoll.js`) e o braço com IK (`reach` em `avatar.js`) giram os ossos.

### Produto vetorial (3D)

`a × b` dá um vetor perpendicular a `a` e `b`, com comprimento `|a||b| sin θ`. Usos: achar o terceiro eixo de uma base, achar a "frente" de um tronco a partir de "ombro a ombro" e "quadril ao pescoço", e o eixo de dobra de uma junta.

### Quaternions

Internamente o three.js guarda rotações como **quaternions** (4 números). Não precisa entender a álgebra para usá-los. O que importa:

- multiplicar quaternions combina rotações (`q1 × q2`), e o inverso desfaz;
- **slerp** (interpolação esférica) mistura duas rotações pelo caminho mais curto e com velocidade constante. Interpolar ângulos de Euler número a número produz giros tortos; slerp não;
- não sofrem de gimbal lock.

Para converter uma rotação "no mundo" para "relativa ao pai": `local = inverso(rotaçãoDoPai) × mundo`. O ragdoll faz isso para cada osso.

---

## 14. Animação procedural e cinemática inversa

Arquivo: `public/js/characters/avatar.js`.

### Personagem por peças

Em vez de um modelo com esqueleto e animações gravadas, o personagem é uma hierarquia de grupos: raiz > corpo > quadril > coxa > canela; corpo > peito > cabeça e ombro > cotovelo. Cada peça gira em torno da junta (a origem do grupo fica na junta). As poses são **calculadas** a cada quadro a partir do estado (velocidade, mira, agachado, recuo da arma). Isso se chama **animação procedural**.

### O ciclo do passo com seno

Andar é periódico, então usa-se uma fase `ph` que avança com a **distância percorrida** (não com o tempo):

```
ph += velocidade · dt / comprimentoDoPasso · π
coxaEsquerda = −sin(ph) · amplitude
coxaDireita  = +sin(ph) · amplitude
```

Avançar pela distância faz o pé não "patinar" no chão: andando devagar, o passo é lento; correndo, rápido. Seno e cosseno defasados criam o movimento alternado das pernas e o balanço oposto dos braços. O corpo sobe e desce com `|cos(ph)|`, duas vezes por ciclo, uma por passo.

### Cinemática inversa (IK) com a lei dos cossenos

Para as mãos segurarem a arma, sabemos **onde** a mão deve estar e precisamos dos **ângulos** do ombro e do cotovelo. Isso é cinemática inversa.

Com dois ossos (braço `L1`, antebraço `L2`) e distância `d` do ombro até o alvo, o triângulo ombro-cotovelo-mão tem os três lados conhecidos. A **lei dos cossenos** (`c² = a² + b² − 2ab cos C`) dá os ângulos:

```
cos(ângulo no ombro)    = (L1² + d² − L2²) / (2 · L1 · d)
cos(ângulo no cotovelo) = (L1² + L2² − d²) / (2 · L1 · L2)
```

Falta escolher **para que lado** o cotovelo aponta (o triângulo pode girar em volta da linha ombro→mão). Um vetor *pole* decide: o produto vetorial entre a direção do alvo e o pole dá o eixo da dobra. Antes de tudo, `d` é limitado ao alcance máximo (`L1 + L2`): se o alvo está longe demais, o braço estica o máximo possível em vez de quebrar a conta (`acos` de número maior que 1).

---

## 15. Molas amortecidas: o tranco do tiro

Arquivo: `public/js/characters/reactions.js`.

Quando um personagem vivo leva um tiro, o tronco é jogado para trás e volta, a cabeça balança, a perna dobra. Isso não é uma animação gravada: é uma **mola amortecida** por região do corpo.

```
aceleração = −K · x − C · v
v += aceleração · dt
x += v · dt
```

- `x` é o desvio (ex.: quanto o tronco está inclinado além da pose normal);
- `−K·x` puxa de volta para zero (a mola: os músculos segurando o corpo);
- `−C·v` freia (o amortecimento: sem ele, o corpo balançaria para sempre);
- o tiro **soma velocidade** (`v += impulso`), não posição. É o que dá a sensação de impacto: o corpo é empurrado e a mola o traz de volta.

Com K = 170 e C = 13 o sistema volta em cerca de meio segundo com um leve balanço. Mudando a razão entre C e K você escolhe entre "duro e seco" (C alto: **criticamente amortecido**) e "mole e balançante" (C baixo: **subamortecido**).

A direção do tiro é convertida para o espaço do personagem (girando o vetor pelo ângulo dele: `local = (dx·cos a − dz·sin a, dx·sin a + dz·cos a)`), para saber se o tiro veio da frente, de trás ou do lado e inclinar para o lado certo.

---

## 16. Ragdoll: física de Verlet com músculos

Arquivo: `public/js/characters/ragdoll.js`.

Uma animação de morte gravada é sempre igual. Um **ragdoll** ("boneca de pano") deixa a física decidir como o corpo cai: depende de onde a bala pegou, de quanta força tinha, de ter uma parede atrás.

### Pontos e ossos

O corpo vira 16 **pontos** (quadril, joelhos, pés, ombros, cotovelos, mãos, pescoço, cabeça...) ligados por **restrições de distância** ("o joelho fica sempre a 38 cm do quadril"). O tronco é rígido: seus pontos são todos ligados entre si.

### Integração de Verlet

Em vez de guardar velocidade, guarda-se a posição atual `p` e a anterior `pp`. A velocidade é implícita: `p − pp`.

```
novo = p + (p − pp) · amortecimento + gravidade · dt²
pp = p
p = novo
```

Por que Verlet? Porque para corrigir uma restrição basta **mover o ponto**; a velocidade se ajusta sozinha (ela é a diferença de posições). Com Euler, cada correção de posição exigiria corrigir a velocidade também. Verlet é a técnica clássica de cordas, panos e ragdolls justamente por isso.

### Resolvendo as restrições

Para cada osso, se a distância atual entre os dois pontos é diferente da de repouso, mova cada ponto metade da diferença, um para cada lado:

```
diferença = (distânciaAtual − distânciaDeRepouso) / distânciaAtual
a += (b − a) · diferença · 0,5
b −= (b − a) · diferença · 0,5
```

Corrigir um osso estraga um pouco o vizinho, então repete-se o laço algumas vezes (aqui 6 iterações). Cada iteração aproxima todas as restrições ao mesmo tempo (método de **Gauss-Seidel**/relaxação). Mais iterações, ossos mais rígidos.

O passo da simulação é fixo e pequeno (1/90 s, várias vezes por quadro), pelo mesmo motivo do servidor: estabilidade.

### Colisão e atrito

Cada ponto tem um raio. Se ficou abaixo do chão, sobe para o chão; se entrou numa caixa, sai pelo lado mais perto (a mesma resolução por penetração do capítulo 5, agora em 3D). **Atrito** em Verlet é aproximar `pp` de `p` na horizontal: reduz a velocidade implícita.

### Músculos: lutando para ficar de pé

Um ragdoll puro cai como um saco. Para parecer que os músculos lutam, cada ponto é puxado para onde estaria na **pose de pé** (em volta dos pés, virada para onde o personagem olhava). A força `s` começa em 1 e cai, tremendo, ao longo de 0,7 a 1,5 s. Ao mesmo tempo a pose-alvo vai mudando da pose de pé para uma pose "cedendo" (joelhos dobrando). O resultado: o tiro empurra, o corpo resiste, os joelhos cedem, e ele cai na direção em que foi empurrado.

Cada puxão de músculo move o ponto e também parte do `pp`, de modo que só 30% vira velocidade: isso é uma mola amortecida (capítulo 15) escrita no estilo Verlet.

Variações por ferimento:

- **cabeça**: força quase zero na hora. O corpo desaba mole;
- **perna**: os pontos das pernas usam força elevada a um expoente maior, então elas cedem antes;
- **escopeta colada**: quase sem músculo e um empurrão em todos os pontos, inclusive para cima. O corpo é arremessado.

### Equilíbrio: dar um passo

Enquanto há força, o corpo verifica se o quadril saiu de cima dos pés (distância horizontal entre o quadril e o ponto médio dos pés). Se saiu, o pé que está "atrás" dá um passo rápido (uma curva de 0,2 s com meia onda de seno para levantar) em direção ao quadril. É o cambalear de quem foi atingido e tenta não cair, e é a mesma ideia do controle de equilíbrio de robôs bípedes (o centro de massa precisa ficar sobre a base de apoio).

### A mão na parede

Se há uma parede perto, uma mão é puxada até ela. Quando encosta, fica presa ali e escorrega para baixo, enquanto o resto do corpo desaba: o personagem se agarra na parede e cai.

### Do ragdoll para uma pose

Quem cai ferido (vivo) primeiro desaba no ragdoll, depois precisa ir para a pose deitada atirando. Para não pular de uma para outra:

1. guarda a posição e a rotação (quaternion) de cada osso no fim do ragdoll;
2. a cada quadro calcula a pose-alvo normalmente;
3. mistura as duas: `lerp` nas posições e `slerp` nas rotações, com o peso indo de 0 a 1 em meio segundo (com smoothstep).

Essa mistura de poses (*blending*) é como as engines passam de uma animação para outra.

### Só visual

O ragdoll roda **em cada cliente**, não no servidor. O servidor continua dono da posição do corpo (para itens que caem e regras). Física visual não precisa ser idêntica para todos; regras precisam.

---

## 17. Efeitos, som e "juice"

Arquivos: `public/js/fx/*`, `public/js/audio/*`.

"Juice" é o nome que os desenvolvedores dão ao conjunto de pequenos exageros que fazem uma ação parecer boa: um tiro que só tira vida é sem graça; um tiro com clarão, coice, tremor da câmera, faísca, som com eco, cápsula quicando e marca na parede parece poderoso. Quase nada disso muda regras; tudo muda a sensação.

- **Partículas** (capítulo 12): cada uma tem posição, velocidade, vida, tamanho inicial e final, cor inicial e final. A cada quadro integra-se o movimento (Euler) e interpola-se tamanho e cor pela fração da vida que passou;
- **Decalques** (*decals*): imagens planas coladas numa superfície (sangue no chão, furo na parede). O furo é posicionado achando a **face** da caixa mais próxima do ponto de impacto e girando o plano para a normal dela (`fx/marks.js`). Ficam presos ao prop e somem com ele;
- **Hitstop**: congelar o jogo por 50 ms num abate. Parece um defeito, mas dá peso ao golpe (truque clássico dos jogos de luta);
- **Som espacial**: volume cai com a distância, um filtro passa-baixa tira os agudos de quem está longe (o ar absorve mais as frequências altas) e o pan estéreo usa a posição x relativa à câmera;
- **Limpeza**: cápsulas e entulho somem depois de alguns segundos e há limites de quantidade. Efeitos que nunca somem matam o desempenho aos poucos.

---

## 18. Fase procedural

Arquivos: `shared/prefabs.js`, `shared/levels/procedural.js`, `shared/levels/sectors.js`.

### Prefabs

Um **prefab** é um pedaço de cenário reutilizável descrito como dados: "loja" é uma lista de paredes, vitrine, porta e balcão com posições relativas. Uma fase é uma lista de `[prefab, x, z, opções]`. Isso é exatamente o que um editor de fases geraria.

### Setores que se encaixam

A cidade é uma sequência de **setores** (posto, comércio, becos, avenida, praça, delegacia). Cada setor é um molde de comprimento fixo com faixas livres na entrada e na saída, então qualquer um encaixa depois de qualquer outro. O molde recebe um gerador com semente e varia carros, itens e inimigos.

O **plano** (ordem dos setores e semente de cada um) é sorteado no começo; o **conteúdo** é gerado só quando o grupo chega a 110 m do fim do que existe. Gerar sob demanda mantém o servidor leve e permite fases longas.

### Dificuldade crescente

Vida dos inimigos e tamanho dos grupos crescem por setor. Uma curva de dificuldade simples (multiplicador por índice do setor) já dá sensação de progresso.

---

## 19. Organizando o código como na indústria

```
shared/   regras e dados usados pelos dois lados (física, movimento, armas, ferimentos, fases)
server/   simulação: Game (ordem do tick), World (estado), entities, ai (brains), systems (regras)
public/   cliente: render, assets, world, characters, fx, audio, net, input, ui
tests/    partidas simuladas sem rede
```

Princípios que você vê no código:

- **Dados separados de comportamento.** Um prop é só dados (posição, tamanho, tipo). O tipo é descrito por **componentes** em `shared/props.js` (`explosive`, `flammable`, `interactable`...). Os **sistemas** leem os componentes e aplicam as regras (`DamageSystem`, `FireSystem`). Criar um tambor explosivo novo é adicionar uma linha de dados, não uma classe. Essa é a ideia do padrão **Entity-Component-System** (ECS), aqui numa versão leve.
- **Um sistema, um assunto.** Combate, dano, explosão, fogo, interação, itens, percepção coletiva: cada um num arquivo. A ordem em que o `Game.tick` os chama é explícita.
- **Estado em um lugar.** No cliente, o estado compartilhado fica em `S` (`core/state.js`), o resto são funções.
- **Interfaces pequenas para extensão.** Uma interação nova é um objeto `{ name, find, use }` numa lista. Um item novo é uma entrada em `ITEMS` e um efeito em `COLLECT`.
- **Testes de simulação.** Como o servidor não depende de rede para simular, os testes criam uma partida, injetam entradas e verificam resultados ("tiro na cabeça mata", "civil rasteja para longe"). Em jogos, testes assim pegam regressões de regra que seriam difíceis de achar jogando.
- **Ferramentas de depuração.** `DEV=1` libera teleporte, modo deus, dar arma e criar boneco de teste; `__fxSlow` deixa os efeitos em câmera lenta.

---

## 20. Roteiro: construindo em etapas

Se você for refazer à mão, siga esta ordem. Cada etapa termina com algo jogável, o que é a forma mais saudável de fazer jogo.

1. **Laço e quadrado.** Página com canvas e three.js, um cubo no chão, câmera de cima. Laço com `requestAnimationFrame` e `dt`. WASD move o cubo com `x += v·dt`.
2. **Mira.** Raio do mouse contra o plano do chão; o cubo gira para o ponto com `atan2`.
3. **Paredes.** Lista de caixas. Colisão círculo-caixa com ponto mais próximo e resolução por penetração. Teste deslizar na parede.
4. **Inércia.** Lerp exponencial na velocidade. Corrida e agachar como multiplicadores.
5. **Tiro hitscan.** Raio contra caixas. Desenhe uma linha do cano ao ponto atingido.
6. **Inimigos.** Círculos com vida. Raio contra círculo. Brain simples: olha para você com `turn`, atira com dispersão.
7. **Percepção e estados.** Cone de visão, linha de visão, suspeita. Máquina de estados com abrigo usando o capítulo 10.
8. **Servidor.** Mova a simulação para o Node com passo fixo; o cliente só manda entradas e desenha snapshots. Vai ficar travado: adicione interpolação para os outros e predição com reconciliação para você. Ponha o código de movimento em `shared/`.
9. **Personagem por peças.** Troque o cubo por grupos (quadril, peito, cabeça, braços, pernas). Ciclo de passo com seno. IK nos braços para segurar a arma.
10. **Juice.** Partículas na GPU, decalques, tremor, coice, sons com variação de pitch.
11. **Ferimentos.** Altura do tiro, regiões, mancar, cair ferido.
12. **Ragdoll.** Pontos, ossos, Verlet, colisão com o chão. Depois os músculos e o equilíbrio.
13. **Conteúdo.** Prefabs, setores, fase procedural com semente.

Uma dica que vale para todas as etapas: **faça funcionar feio primeiro**. Caixas cinzas e linhas retas mostram se a mecânica é divertida. Arte e efeitos vêm depois, quando você sabe que vale a pena.

---

## 21. Glossário

| Termo | Significado |
|---|---|
| AABB | caixa alinhada aos eixos; a forma de colisão mais barata |
| atan2 | ângulo de um vetor, no quadrante certo |
| autoritário (servidor) | só ele decide o estado do jogo |
| bloom | dispersão que cresce segurando o gatilho |
| decal | imagem plana colada numa superfície |
| draw call | um pedido de desenho à GPU; o gargalo comum |
| dt | segundos desde o último passo |
| Euler (integração) | `v += a·dt; x += v·dt` |
| Euler (ângulos) | rotação como três ângulos, um por eixo |
| hitscan | tiro resolvido como raio instantâneo |
| IK | cinemática inversa: ângulos a partir da posição desejada |
| interpolação | valor intermediário entre dois (lerp, slerp) |
| juice | exageros que dão sensação de impacto |
| lerp exponencial | `v += (alvo − v)·(1 − e^(−k·dt))`, independente da taxa de quadros |
| normal | vetor perpendicular a uma superfície, apontando para fora |
| passo fixo | simular sempre em fatias iguais de tempo |
| pool | reaproveitar objetos em vez de criar e destruir |
| predição | o cliente aplica a própria entrada antes da resposta do servidor |
| prefab | pedaço de cenário reutilizável descrito como dados |
| produto escalar | `a·b`; cosseno do ângulo e projeção |
| produto vetorial | `a×b`; vetor perpendicular aos dois |
| quaternion | representação de rotação sem gimbal lock, boa para slerp |
| ragdoll | corpo simulado por física em vez de animação |
| raycast | testar o que uma semirreta acerta |
| reconciliação | corrigir a predição quando chega o estado oficial |
| restrição | regra que a física corrige a cada passo (distância fixa entre pontos) |
| seed | semente de um gerador pseudoaleatório |
| slerp | interpolação esférica entre rotações |
| smoothstep | `k²(3 − 2k)`: interpolação que começa e termina devagar |
| snapshot | estado do mundo num instante, mandado pela rede |
| tick | um passo da simulação |
| Verlet | integração que guarda a posição anterior em vez da velocidade |

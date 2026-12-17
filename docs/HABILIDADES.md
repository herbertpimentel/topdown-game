# Habilidades e classes

Tudo o que um personagem pode fazer é uma **habilidade**, que se liga, desliga e configura. Uma **classe** é um conjunto delas. Um **personagem** é de uma classe e pode mudar detalhes só dele.

```
classe do motor  →  classe do projeto  →  personagem
```

Cada camada guarda só o que muda em relação à de cima. Mudou a de cima, quem não mexeu naquele valor acompanha.

## Na IDE

- **Classes** lista as do motor (Jogador, Aliado, Civil, Policial, Miliciano, Rebelde, Infectado) e as do projeto.
  - *Criar classe a partir desta* deriva uma nova. A original fica como está.
  - *Personalizar neste projeto* muda a própria classe do motor, só neste projeto, inclusive em quem já está nos levels. O botão de voltar desfaz.
- **Personagens**: o campo *Classe* e a aba *Habilidades* (o que muda só neste personagem).
- **Editor de níveis**: o objeto *Classe ou personagem* põe no mapa qualquer classe de NPC ou personagem do projeto.
- Quem entra no jogo escolhe entre os personagens jogáveis. Só personagem de classe de jogador pode ser jogável.

O selo **pendente de implementação** marca o que ainda não foi programado para aquele tipo de personagem. Pode ficar ligado na classe: passa a valer no dia em que existir.

"Precisa de X" quer dizer que a habilidade está ligada, mas depende de outra que está desligada. Deslizar, por exemplo, precisa de Correr.

## Arquivos

`projects/<id>/classes/corredora.json`:

```json
{ "name": "Corredora", "base": "player", "abilities": { "correr": { "fator": 2.2 }, "saltar": { "on": false } } }
```

Um arquivo com o nome de uma classe do motor (`police.json`) personaliza essa classe e não tem `base`.

`projects/<id>/characters/ana.json`:

```json
{ "name": "Ana", "class": "corredora", "playable": true, "look": { }, "abilities": { "nadar": { "on": false } } }
```

No level, `arch` aceita o nome de uma classe ou `@` e o de um personagem: `["character", 4, -8, { "arch": "@ana" }]`.

## Como o código pergunta

O servidor junta as camadas num **kit** (`c.kit`), só com o que está ligado, pronto e com o que precisa. O cliente recebe o mesmo kit, para a predição dar igual.

```ts
import { can, val } from '../shared/abilities.js';
if (can(c, 'saltar')) c.vy = val(c, 'saltar', 'impulso', JUMP.up);
```

Um parâmetro com `off: true` vale para quem **não** tem a habilidade e aparece na IDE com ela desligada. É lido com `lack(c, 'nadar', 'agua', 'boia')`. Com `when: st => ...`, o campo só aparece quando faz sentido.

O último argumento de `val` vale para corpo sem kit (testes e bonecos), que pode tudo.

## Adicionar uma habilidade

1. Declare em `shared/abilityCatalog.ts`. Só isso já a faz aparecer na IDE, com os campos dos parâmetros.

   ```ts
   A('grito', { n: 'Grito', cat: 'combate', d: 'Empurra quem estiver perto.', player: true, off: true, key: 'KeyU', params: {
     raio: { n: 'Raio', v: 4, min: 1, max: 20, step: .5, unit: 'm' }, espera: { n: 'Espera', v: 8, min: 0, max: 120, unit: 's' }
   } });
   ```

   `off: true` a deixa desligada nas classes do motor, para não mudar quem já existe. Confira se a tecla está livre em `public/js/input/input.ts`. A lista de campos está no topo de `defineAbility`, em `shared/abilities.ts`.

2. Escreva o comportamento. O lugar depende do que ela faz:

   | O que faz | Onde |
   |---|---|
   | Ação, efeito contínuo, aura | `defineMechanic` num arquivo de `server/mechanics/`, importado no `index.ts` de lá |
   | Movimento | `shared/movement.ts` ou `shared/traverse.ts`, porque o cliente prevê |
   | Decisão de NPC | uma agenda em `server/ai/schedules`, citada em `agendas` na declaração ([IA.md](IA.md)) |

   ```ts
   // server/mechanics/grito.ts
   import { defineMechanic } from '../mechanics.js';
   defineMechanic('grito', {
     cooldown: 'espera',                      // parâmetro que diz a espera, ou um número
     use(g, c, kit) {                         // o jogador apertou a tecla
       for (const o of g.world.chars) if (o !== c && Math.hypot(o.x - c.x, o.z - c.z) < kit.raio) g.damage.knockdown(o, o.x - c.x, o.z - c.z, c, 3);
     }
   });
   ```

   Também há `spawn(g, c, kit)`, ao nascer, e `tick(g, c, kit, dt)`, enquanto vive. `use` só é chamado pela tecla do jogador; um NPC age pelo `tick` ou por uma agenda.

## Terminar uma pendente

Programe o comportamento e troque `'pendente'` na declaração por `true` (jogador) ou pela lista de tipos (`npc: ['soldado']`). Nas classes do motor ela já nasce ligada; ponha `off: true` se não quiser isso.

Os testes estão em `tests/habilidades.test.mts`. Ele confere, entre outras coisas, que as classes do motor se comportam como os arquétipos de `shared/npcs.ts` e que ligar ou desligar qualquer habilidade não derruba a partida.

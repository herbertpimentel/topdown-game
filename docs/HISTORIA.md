# Modo história: como escrever um capítulo

O jogo tem dois modos, e a fase escolhe qual usa (`mode` na fase; sem nada, é ação):

| Modo | Arquivo | O que é |
|---|---|---|
| `acao` | `server/modes/ActionMode.js` | a cidade gerada na hora, com setores, recrutas e extração. É a fase de teste |
| `historia` | `server/modes/StoryMode.js` | capítulos com diálogo, missões, portas trancadas, itens e enigmas |

Tiro, dano, física, IA e rede são os mesmos nos dois. Para um terceiro modo, herde de `server/modes/Mode.js`, que lista os ganchos.

A história de exemplo é `projects/topdown/stories/piloto.json` ("A clínica") e usa tudo o que existe. Duplicá-la na IDE é o jeito mais rápido de começar.

## Um capítulo

Cada história é um JSON em `projects/<projeto>/stories/`, editado na seção **Histórias** da IDE:

| Campo | O que é |
|---|---|
| `name`, `ending` | nome e texto do final |
| `level` | o mapa em que acontece, de `levels/` |
| `next` | a história seguinte; sem ela, o capítulo recomeça |
| `npcs` | elenco: `{ lucia: { "character": "dona_lucia", "down": false } }`. A chave é o identificador usado no mapa e no roteiro; `character` é um personagem do projeto |
| `quests`, `talks` | missões e diálogos |
| `items`, `docs` | itens (`n`, `d`, `m`) e textos para ler (`n`, `t`) |
| `props`, `puzzles`, `triggers` | o que cada objeto faz, enigmas e gatilhos |
| `start` | efeitos do começo, em ordem |

1. Crie o level e os personagens no projeto, depois a história.
2. Monte o elenco e preencha as partes. Cada aba tem um exemplo pronto para inserir.
3. Salve. O painel **Conferência** aponta item, missão, lugar ou personagem com nome errado. Com o roteiro pela metade a partida roda assim mesmo: o que cita algo inexistente é pulado e aparece uma vez no console do servidor.

O navegador de quem joga recebe só o que já aconteceu; a solução dos enigmas fica no servidor. Os exemplos abaixo usam a escrita curta do JavaScript; no arquivo, as chaves e os textos levam aspas duplas.

## Condições e efeitos

Diálogo, missão, objeto, gatilho e enigma usam a mesma linguagem (`server/story/rules.js`).

**Condição** (`when`, `until`): um texto, uma lista (todas precisam valer) ou `{ any: [...] }` (basta uma). `!` na frente nega.

| Condição | Vale quando |
|---|---|
| `'energia'` | a marca `energia` foi ligada |
| `'item:chave'` | o grupo está com o item |
| `'had:chave'` | o grupo já teve o item alguma vez |
| `'quest:remedio'` | a missão está em andamento |
| `'stage:remedio.quadro'` | a missão está nessa etapa |
| `'done:remedio'` | a missão foi concluída |
| `'clear:rua'` | não há inimigo vivo no lugar |
| `'solved:codigo'` | o enigma foi resolvido |

**Efeito** (`do`, `else`, `fail`): uma lista de `[nome, ...parâmetros]`, executada em ordem.

| Efeito | O que faz |
|---|---|
| `['flag', k]`, `['unflag', k]` | liga ou desliga uma marca |
| `['give', item]`, `['take', item]` | dá ou tira um item de história |
| `['quest', id]`, `['stage', id, etapa]`, `['done', id]` | começa, muda de etapa ou conclui uma missão |
| `['open', sid]`, `['close', sid]`, `['unlock', sid]` | abre, fecha ou destranca um objeto |
| `['read', texto]`, `['puzzle', id]` | abre um texto ou um enigma na tela de quem usou |
| `['toast', texto]`, `['say', npc, texto]` | aviso na tela; fala solta em cima de um personagem |
| `['drop', ...itens]` | solta itens comuns (munição, kit médico, arma) |
| `['spawn', lugar, arquétipo, n, caça]` | cria inimigos (`caça: false` para não virem atrás) |
| `['noise', lugar, raio]` | faz barulho, que a IA escuta |
| `['env', hora, clima]` | muda a hora e o clima |
| `['checkpoint', lugar]` | onde o grupo volta se todos caírem |
| `['effect', lugar]` | faíscas |
| `['end']` | termina o capítulo |

Condição ou efeito novo é uma função a mais em `rules.js`. Se o parâmetro for o nome de alguma coisa, diga o tipo em `validate.js`.

## Diálogo

```js
tiao: {
  start: [{ when: 'item:foto', go: 'foto' }, { go: 'ola' }],     // a primeira que valer; a última sem condição
  nodes: {
    ola:  { t: ['Uma fala.', 'Outra fala.'], opts: [{ t: 'Resposta', go: 'fim' }, { t: 'Só com a chave', when: 'item:chave' }] },
    foto: { t: 'Obrigado!', do: [['take', 'foto']], go: 'fim' },
    fim:  { t: 'Se cuida.' }                                      // sem go nem opts: a conversa acaba
  }
}
```

`who` num nó troca quem fala. Se o jogador se afasta, apanha ou morre, a conversa é cortada. Por isso, ponha o efeito importante (entregar um item, encerrar a missão) na última resposta, junto com o `take`: assim um corte no meio não prende o jogador.

## Missão

Cada etapa tem o texto do objetivo (`t`), o marcador (`at`: `'npc:lucia'`, `'prop:quadro'` ou um lugar) e a condição que a encerra (`until`). Etapa que já está cumprida é pulada, então quem explora fora de ordem não trava. `side: true` é missão secundária.

## Objetos da fase

- `sid` dá nome ao objeto. Em `props`, diga o que cada parte dele faz: `{ quadro: { fusivel: { do: [...] } } }`. As partes estão em `shared/interactables.js`.
- `lock: { item: 'chave', msg: '...' }` tranca com item (`take: true` gasta o item). `lock: { flag: 'farmacia', msg: '...' }` espera uma marca. Porta trancada não cede a chute nem a tiro.
- `['spot', x, z, { id, w, d }]` é um lugar invisível, usado por marcador, gatilho, `spawn` e `clear`.
- `['key_item', x, z, { id }]` deixa um item de história no chão.
- `['npc', x, z, { id, ang }]` é um personagem do elenco.

Prefabs de narrativa: `npc`, `spot`, `key_item`, `note`, `clipboard`, `photo_frame`, `keypad`, `lever`, `power_panel`, `stretcher`, `iv_stand`, `workbench`, `generator`, `medicine`.

## Enigmas

| Tipo | Dados |
|---|---|
| `codigo` | `code: '7891'`, `hint`; abre o teclado numérico |
| `sequencia` | `props: [sids]` e `order: [sids]`; errou, todas as alavancas voltam |

`do` roda ao resolver e `fail` ao errar. Tipo novo: uma entrada em `TYPES` (`server/story/Puzzles.js`) e, se tiver tela própria, um painel em `public/js/story/panels.js`.

## No cliente

```
public/js/story/
  story.js      recebe o estado, mostra objetivo, itens, marcadores e avisos
  panels.js     conversa, texto, teclado numérico e diário
  portrait.js   retrato de quem fala, tirado do próprio boneco
  gadgets.js    partes móveis (alavanca, quadro de força, teclado, cadeado)
  models.js     modelos da narrativa e ícones dos itens
public/css/story.css
```

Um painel aberto fica em `S.ui = { key, ok, move, close }`. Enquanto ele existe, as entradas vão para o painel e o personagem fica parado. A partida continua: no cooperativo, os outros seguem jogando.

Os modelos saem de `tools/placeholders/historia.mjs` (`node tools/story-assets.mjs` gera os arquivos em `public/assets/historia`).

## Limites de hoje

- O progresso é do grupo e fica na memória do servidor. Com a partida vazia, espera 3 minutos por quem volta; depois o capítulo recomeça. `StoryState` já é serializável, o que falta é onde gravar.
- Só dados gerais e elenco têm formulário; as outras partes são editadas em JSON.

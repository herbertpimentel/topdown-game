# Modelos do jogo: FBX + JSON

Cada objeto do jogo é uma pasta em `assets-src/<categoria>/<nome>/` com dois arquivos:

- `<nome>.fbx`: o modelo. É a fonte, o arquivo que você edita no seu programa 3D.
- `<nome>.json`: o que o jogo precisa saber sobre ele (tamanho, pontos de luz e partícula, peças que abrem).

Estes são os modelos do motor, comuns a todos os jogos. Cada projeto pode ter os seus em `projects/<id>/assets/<categoria>/<nome>/`, no mesmo formato:

- com o nome de um modelo do motor, ele entra no lugar daquele, só neste jogo;
- com um nome novo, vira um objeto da categoria **Projeto** na biblioteca do editor de níveis; a colisão é a caixa (`size`) do JSON.

Pela seção **Assets** do projeto, o editor grava sempre no projeto: salvar uma mudança num modelo do motor cria a cópia. A Biblioteca do motor, na tela inicial, edita os originais. Os modelos de projeto são lidos do FBX também no `npm start`; o build só converte os do motor.

O jogo nunca usa GLB como fonte. O build converte tudo para GLB só para carregar rápido.

| Comando | O que faz |
| --- | --- |
| `npm run dev` | servidor que lê os FBX direto. Editor em `http://localhost:3000/editor.html` |
| `npm run build` | confere tudo e gera `dist/models` (GLB e lista). Para com erro se um JSON não combinar com o FBX |
| `npm start` | jogo com os GLB de `dist` (sem build, usa os FBX e avisa) |
| `npm run placeholders` | cria os placeholders que faltarem. Nunca mexe em um FBX seu |
| `npm test` | inclui `tests/modelos.test.mjs`, que confere nomes, partes e módulos |

## Trocar um placeholder pelo seu modelo

1. Importe o FBX no programa 3D para usar de referência de tamanho e de nomes.
2. Modele por cima. Mantenha os **nomes dos objetos** que se mexem (tabela abaixo) e o ponto de origem deles.
3. Exporte em FBX **binário**.
4. No editor, abra o objeto e clique em **Importar FBX** (ou salve por cima do arquivo). O anterior fica ao lado, com final `.fbx.bak`.
5. Ajuste escala, posição e pontos no editor e clique em **Salvar**.

Medidas em metros, +y para cima, frente para +z, origem no centro da base. Unidade em centímetros e Z para cima (Blender, 3ds Max) são convertidos pelo cabeçalho do arquivo.

## Nomes que o jogo entende

| Nome do objeto no FBX | Uso |
| --- | --- |
| `vidro_*` | vidro de carro: trinca e estoura |
| `farol_*`, `lanterna_*` | farol e lanterna traseira de carro: acendem à noite e quebram (`_e` e `_d`: um de cada lado) |
| `roda_*` | roda: murcha quando leva tiro |
| `texto` | área da placa onde o jogo escreve |
| qualquer nome citado em `parts` | peça que abre (porta, gaveta, capô, tampa). A origem do objeto é a dobradiça |
| um objeto vazio (empty, locator) | vira um ponto com o nome dele. O prefixo `ponto_` é ignorado |

| Nome do material | Cor |
| --- | --- |
| `cor1`, `cor2` | cor sorteada ou pedida pelo jogo (`colors` no JSON) |
| `pele`, `cabelo` | cor do personagem |
| `cor1_85` | a mesma cor, 85% do brilho |
| outro nome | a cor do próprio arquivo, com textura se houver |

Final do nome da pasta: `_1m`, `_2m`, `_4m` são módulos que o jogo enfileira; `_a`, `_b`, `_c` são variações sorteadas. Para ter mais uma árvore, crie `rua/arvore_d`.

## JSON

```json
{
  "size": [2, 1.4, 4],
  "scale": 1,
  "offset": [0, 0, 0],
  "rotation": [0, 0, 0],
  "sockets": {
    "luz": { "pos": [1.45, 5.1, 0], "light": { "color": "#ffc27a", "range": 14, "intensity": 1 }, "glow": { "color": "#ffc070", "size": 2.2 }, "pool": true },
    "motor": { "pos": [0, 0.95, 1.3], "fx": "fumaca", "rate": 1, "size": 1 }
  },
  "parts": { "capo": { "axis": "x", "move": "rotate", "value": -55 } },
  "colors": { "cor1": ["#c23b2a", "#3a6fb0"] }
}
```

- `size`: caixa (largura, altura, profundidade) para a qual o modelo foi feito. Se a fase usar o objeto em outro tamanho, ele é esticado na proporção. A colisão de verdade fica em `shared/prefabs.js`.
- `sockets`: pontos. `fx` é um efeito contínuo: `fumaca`, `vapor`, `fogo`, `faiscas` ou `goteira` (`public/js/assets/fxPresets.js`). Armas usam os pontos `cano` e `ejecao`.
- `parts`: peças que abrem. O id precisa ser o mesmo de `shared/interactables.js`; `value` é em graus (`rotate`) ou metros (`slide`). Se o objeto do FBX tiver outro nome, use `node`.
- Chapéus do personagem aceitam ainda `hides`, `adjust`, `loose` e `seat`; peças em par usam `mirror`.

## Estrutura modular

Paredes ficam numa grade de 1 m e são montadas com pedaços de 2 m e 1 m. As ligações são automáticas (`public/js/world/walls.js`): onde duas paredes se encontram entra a peça `_quina`, `_t` ou `_cruz`, a parede solta ganha `_ponta`, e a que perdeu a vizinha ganha `_quebrada`. Portas e janelas têm módulos de 1 m e 2 m. Prédios são módulos de fachada de 2 m por andar de 3 m (`predios/`).

## Personagem

`assets-src/personagem/` tem uma pasta por tipo de peça (cabeça, cabelo, chapéu, tronco, braço...) e cada opção é um modelo. Uma opção nova aparece sozinha no jogo e na aba **Personagem** do editor.

## Onde está no código

- `public/js/assets/model.js`: lê FBX e GLB e devolve o mesmo formato. `library.js`: carrega, junta as malhas e entrega cópias (`spawn`).
- `public/js/world/propModels.js`: que modelo representa cada objeto da fase. Só muda quando aparece um tipo novo.
- `public/js/world/place.js`: fileiras, pisos e união de malhas. `sockets.js`: luzes e efeitos dos pontos.
- `tools/build.mjs`, `tools/models.mjs`, `tools/glb.mjs`: build e conferência. `tools/placeholders/`: gerador dos placeholders.

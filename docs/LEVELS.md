# Levels em JSON

Os mapas ficam em `projects/<projeto>/levels/*.json`. Cada arquivo contém as configurações do mapa e `place`, uma lista de `[prefab, x, z, opções]` processada por `buildLevel` em `shared/prefabs.js`. Para paredes ou outros objetos indestrutíveis, use `"hp": "Infinity"`: o carregador converte esse valor para `Infinity` antes de construir a fase.

A cidade procedural (`cidade`) e o galpão (`galpao`) continuam sendo gerados por código a partir de uma seed. Seus geradores não são mapas fixos e ainda não usam esse formato.

## Editor de level

Abra o projeto, vá em **Levels** e crie ou edite um. Arraste com a ferramenta Edificação para criar um volume; selecione-o e use **Editar interior** para desenhar paredes e encaixar portas, janelas e objetos. A roda do mouse controla o zoom e o botão do meio move a câmera. Salvar grava no projeto aberto e Abrir lista os mapas dele. O level salvo já pode ser jogado, sem reiniciar o servidor. Os modelos próprios do projeto aparecem na biblioteca, na categoria **Projeto**; no JSON, são o prefab `asset:<categoria>/<nome>`. O nome do arquivo acompanha o identificador do mapa ao salvar pela primeira vez; ao abrir um arquivo existente, Salvar atualiza esse mesmo arquivo.

O arquivo contém `place`, compatível com o jogo, e `editor`, com os dados das edificações e a quantidade de entradas originais de `place`. Não edite manualmente as entradas geradas em `place`: elas são reconstruídas a partir de `editor` ao salvar novamente. Mapas anteriores podem ser abertos e preservados, mas seus prefabs não são convertidos automaticamente em edificações editáveis.

Esta versão usa edificações retangulares, paredes em ângulos retos e rotações de 90 graus, conforme os prefabs atuais. Ela não implementa contornos poligonais, edição posterior do tamanho de um interior construído, pintura por cômodo, visualização 3D no editor ou edição individual dos prefabs importados. O piso do prefab atual é desenhado no chão, independentemente da elevação configurada para a edificação.

### Girar objetos

Com a ferramenta Girar (E), um objeto mostra três anéis: X (vermelho), Y (verde) e Z (azul). Os mesmos valores estão no inspetor, em **Giro**, com botões de +90° por eixo. No JSON, Y é `rot` (quartos de volta) mais `angle` (graus), e os outros dois são `tilt: [x, z]`, em graus, no espaço do próprio objeto.

O objeto inclinado gira em volta do centro e se apoia: o ponto mais baixo fica na altura `y`. Na partida, a colisão é a menor caixa em pé que o envolve, então uma tábua a 45° bloqueia como um bloco e não serve de rampa. Veículo tombado não se dirige.

Não inclinam: edificações, portas, escadas, água, cabos, objetos compostos (loja, ônibus), personagens e pisos. Esses continuam com o giro vertical que já tinham. Com vários selecionados, X e Z inclinam cada um no próprio lugar.

A partida ? compartilhada: se houver jogadores conectados, quem entrar participa do level em andamento. Altera??es salvas em uma fase em uso passam a valer quando uma nova partida daquela fase for iniciada.

## Vida que volta sozinha

`"autoHeal": false` no JSON da fase desliga a recuperação automática: só o kit médico cura, e a perna ferida também não melhora sozinha. `true` liga. Sem o campo vale o padrão do servidor (variável `AUTO_HEAL`, ligada se não for definida). No editor: sem nada selecionado, seção **Partida**, campo "Vida volta sozinha".

## Travessias

Categoria **Travessia** do editor. O level `travessia` mostra quase todas em uso; as escadas verticais estão em `escadas`.

| Prefab | Opções | Observação |
|---|---|---|
| `water` | `w`, `d`, `depth` (fundo, em metros) | com até 1,2 m dá pé; mais fundo, nada-se. Não cubra com `road` ou `sidewalk`: eles não são recortados |
| `zipline` | `w` (comprimento), `h` (ponta alta), `y0` (ponta baixa), `dir` (-1: alta à esquerda) | para agarrar, o cabo fica de 1,35 a 2,45 m acima dos pés |
| `rope` | `w`, `h` e `y0` iguais | travessia reta, na mão |
| `cable_post` | `h` | mastro; o cabo não precisa dele para funcionar |
| `beam` | `w`, `d`, `h` (onde se pisa), `y0` (parte de baixo) | equilibra-se se tiver até 0,7 m de largura e 1,2 m de vazio dos dois lados |
| `zipline_tower` | nenhuma | torre com escada e tirolesa de 16 m |
| `ladder` | `h` (até onde vai), `rot` | escada vertical. Encoste as costas dela na parede ou na beirada; sobe-se pela frente. No alto precisa de piso na mesma altura e sem grade. Só aceita giros de 90° |

Um vão de até 3,5 m entre plataformas da mesma altura passa com um salto correndo. Queda de 2,8 m machuca e de 6,5 m mata.

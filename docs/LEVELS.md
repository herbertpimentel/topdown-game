# Levels em JSON

Os mapas fixos ficam em `levels/*.json`. Cada arquivo contém as configurações do mapa e `place`, uma lista de `[prefab, x, z, opções]` processada por `buildLevel` em `shared/prefabs.js`. Para paredes ou outros objetos indestrutíveis, use `"hp": "Infinity"`: o carregador converte esse valor para `Infinity` antes de construir a fase.

A cidade procedural (`cidade`) e o galpão (`galpao`) continuam sendo gerados por código a partir de uma seed. Seus geradores não são mapas fixos e ainda não usam esse formato.

## Editor de level

Acesse a tela inicial e escolha **Editor de level**. Arraste com a ferramenta Edificação para criar um volume; selecione-o e use **Editar interior** para desenhar paredes e encaixar portas, janelas e objetos. A roda do mouse controla o zoom e o botão do meio move a câmera. Salvar JSON grava o arquivo diretamente em `levels/`; Abrir JSON lista os arquivos dessa pasta para continuar editando. Os levels salvos aparecem automaticamente na tela inicial e podem ser escolhidos para jogar sem reiniciar o servidor. O nome do arquivo acompanha o identificador do mapa ao salvar pela primeira vez; ao abrir um arquivo existente, Salvar atualiza esse mesmo arquivo.

O arquivo contém `place`, compatível com o jogo, e `editor`, com os dados das edificações e a quantidade de entradas originais de `place`. Não edite manualmente as entradas geradas em `place`: elas são reconstruídas a partir de `editor` ao salvar novamente. Mapas anteriores podem ser abertos e preservados, mas seus prefabs não são convertidos automaticamente em edificações editáveis.

Esta versão usa edificações retangulares, paredes em ângulos retos e rotações de 90 graus, conforme os prefabs atuais. Ela não implementa contornos poligonais, edição posterior do tamanho de um interior construído, pintura por cômodo, visualização 3D no editor ou edição individual dos prefabs importados. O piso do prefab atual é desenhado no chão, independentemente da elevação configurada para a edificação.

A partida ? compartilhada: se houver jogadores conectados, quem entrar participa do level em andamento. Altera??es salvas em uma fase em uso passam a valer quando uma nova partida daquela fase for iniciada.

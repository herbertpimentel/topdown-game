# Composição de objetos físicos

Os objetos físicos já existentes podem receber classes adicionais nas opções de uma entrada de `place` e ajustes próprios em `components`:

```json
["crate_small", 4, 8, {
  "classes": ["transparente", "explosivo", "carregavel"],
  "components": { "density": 12, "explosive": { "r": 3, "dmg": 80 } }
}]
```

Os tipos físicos do motor são definidos em `OBJECT_PRESETS`, cada um como uma lista de classes reutilizáveis e seus ajustes. Por exemplo, `barrel` combina `destrutivel`, `carregavel`, `explosivo` e `sem_cobertura`. `PROPS` é gerado a partir dessas definições para os sistemas existentes.

O tipo visual fornece os valores iniciais. As classes adicionais são aplicadas na ordem informada e os componentes do objeto por último. Parâmetros de componentes compostos, como `explosive`, alteram apenas as chaves informadas. As classes conhecidas incluem os tipos em `PROPS` e as classes em `OBJECT_TRAITS`. Seus valores e a lista de componentes aceitos estão em `shared/props.ts`.

Material e vida também podem ser configurados pelas opções existentes `m` e `hp`, que têm precedência. Posição, tamanho e rotação continuam nas opções já usadas pelo editor. A composição é transmitida ao cliente para que colisão e predição usem os mesmos valores.

No projeto, o menu **Objetos** permite criar uma definição, escolher um modelo, torná-lo invisível no jogo, acrescentar classes e ajustar características. As definições ficam em `projects/<projeto>/objects/*.json`. Os grupos são definidos no projeto e cada objeto indica seu grupo; eles aparecem como categorias na biblioteca do editor de levels. Objetos sem grupo ficam em **Objetos do projeto**. O modelo invisível continua visível no editor para facilitar o posicionamento. Cada instância também pode acrescentar `classes` e `components` nas opções avançadas; seus ajustes prevalecem sobre a definição.

O editor mostra as classes efetivamente ativas, inclusive as que o modelo já possui. Ao desligar uma classe, a definição guarda seu identificador em `disabledClasses`; essa desativação prevalece sobre as classes e propriedades herdadas. Por exemplo, desligar `explosivo` impede a explosão, e desligar `destrutivel` impede que o objeto seja destruído por dano.

O asset visual pode ser substituído sem mudar a classe física; a troca usa `visualModel` e mantém o volume de colisão do modelo base. A hierarquia usa `children: [{ object, x, y, z, rot }]`, com posições locais em metros e `rot` em quartos de volta. Filhos podem ter filhos, mas ciclos são proibidos. A hierarquia é expandida quando o level é montado: os filhos passam a ser objetos independentes e não acompanham o movimento ou a destruição do pai. Objetos com filhos aceitam apenas rotação em quartos de volta e sem inclinação.

As classes disponíveis são as do motor. A edição de classes próprias, itens coletáveis e travessias específicas como escadas e cabos ainda não estão integrados à composição. Alguns componentes dependem de geometria ou modelos próprios; adicionar um componente não cria essa geometria.

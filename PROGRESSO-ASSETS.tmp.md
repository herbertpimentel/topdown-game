# Progresso: assets FBX + JSON (TEMPORÁRIO, apagar no fim)
## Decisões
- Fonte em assets-src/<categoria>/<nome>/<nome>.fbx + .json. Dev lê FBX; `npm run build` gera dist/models (GLB + manifest).
- FBX binário 7.4 (o Blender não importa ASCII). Metros, Y para cima, frente +z. Normalização tira escala e rotação dos nós.
- Cores por nome de material: pele, cabelo, cor1, cor2 (sufixo _85 = 85% da cor). Cor do material vai para o vértice: 1 malha por objeto.
- Variação = sufixo _a, _b... Peças móveis = nós nomeados + parts no JSON. Servidor continua dono de vida e colisão.
- Gerador nunca sobrescreve FBX sem a marca de placeholder.
- Grade: módulos 1 m e 2 m; quina/T/cruz/ponta escolhidos pelos vizinhos.
## Etapas
- [ ] 1 gerador FBX + placeholders  - [ ] 2 loader + manifest + endpoints dev  - [ ] 3 build GLB
- [ ] 4 grade nas fases  - [ ] 5 cenário/veículos/móveis/prédios/deco  - [ ] 6 armas/itens  - [ ] 7 personagem
- [ ] 8 editor  - [ ] 9 testes, navegador, Blender (bpy)  - [ ] 10 docs, limpeza, apagar este arquivo
## Descobertas
- Outra sessão (interagíveis) editou public/js/world/*, net.js, effects.js até 16:30; aguardando confirmação.
- 22h: FEITO gerador (tools/placeholders), model.js, library.js (biblioteca nova), build (tools/build.mjs, glb.mjs, models.mjs).
- assets.js antigo fica: a outra sessão usa ASSETS.kit[nome] (userData.size/min) e toonify.
- DIVISÃO com a outra sessão (narrativa). Dela: server/Game.js, World.js, modes, story, Protocol, InteractionSystem, shared/interactables, items, js/story, net.js, main.js, input/*, index.html.
  Esperar aviso antes de mexer em: shared/prefabs.js, shared/props.js, propViews.js, effects.js.
- Backup da árvore em scratchpad/backup.
- FEITO: server/models.js, editor (editor.html, js/editor), personagem em peças (avatar.js), ida e volta no Blender 4.2 com desvio 0 (scratchpad/rt.py + cmp.mjs).
- FEITO: corte completo do mundo, armas, itens, grade, testes (modelos.test), docs/ASSETS.md.
- FALTA: aviso da outra sessão para: look/panels em interactables, clarão no cano (main.js, net.js), import de kit.js, historia em FBX.

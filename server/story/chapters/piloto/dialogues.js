// Conversas do piloto. Formato em server/story/Dialogue.js, condições e efeitos em server/story/rules.js.
export default {
  lucia: {
    start: [
      { when: 'item:antibiotico', go: 'entrega' },
      { when: 'energia', go: 'codigo' },
      { when: 'fusivel_ok', go: 'disjuntores' },
      { when: 'item:fusivel', go: 'quadro' },
      { when: 'ouviu_lucia', go: 'lembrete' },
      { go: 'ola' }
    ],
    nodes: {
      ola: { t: ['Graças a Deus, alguém vivo. Fecha essa porta!', 'O Davi está com febre há dois dias. A ferida infeccionou.'], opts: [{ t: 'Do que ele precisa?', go: 'remedio' }, { t: 'E você, está bem?', go: 'ela' }] },
      ela: { t: 'Cansada. Mas eu me viro, ele não.', go: 'remedio' },
      remedio: { t: ['Antibiótico. Tem na farmácia, ali atrás, mas a porta é eletrônica e estamos sem força.', 'Queimou um fusível do quadro. O Tião tem um monte na oficina, do outro lado da rua.'], do: [['flag', 'ouviu_lucia']], opts: [{ t: 'Eu busco.', go: 'vai' }, { t: 'Qual é o código da farmácia?', go: 'codigo_cedo' }] },
      codigo_cedo: { t: 'O Dr. Ramos vivia trocando. Deve ter deixado recado no mural, ele não confiava nem na própria memória.', go: 'vai' },
      vai: { t: 'O Tião fica perto do fogo, na calçada. Fala que fui eu que mandei.' },
      lembrete: { t: 'O fusível, por favor. O Tião tem a chave da oficina.', opts: [{ t: 'Estou indo.' }, { t: 'Qual é o código da farmácia?', go: 'codigo_cedo' }] },
      quadro: { t: 'Achou! O quadro fica na sala de força, a porta da direita lá no fundo.' },
      disjuntores: { t: 'Agora os disjuntores. Tem uma ordem certa, o procedimento está numa prancheta na parede.' },
      codigo: { t: 'Voltou a luz! Falta o código da farmácia. Olha o mural e as paredes, o Dr. Ramos adorava uma charada.' },
      entrega: { t: ['Esse mesmo! Segura o braço dele, Davi, é só uma picadinha.', 'Obrigada. De verdade.'], opts: [{ t: 'Cuida dele.', go: 'fim' }, { t: 'Ainda tenho uma coisa para resolver.' }] },
      fim: { t: 'Vou cuidar. E quando precisarem de um lugar seguro, esta porta abre para vocês.', opts: [{ t: 'Até logo, Dona Lúcia.', do: [['take', 'antibiotico'], ['flag', 'entregue']] }] }
    }
  },

  davi: {
    start: [{ when: 'energia', go: 'luz' }, { go: 'mal' }],
    nodes: {
      mal: { t: 'Tá frio... tá muito frio aqui...', opts: [{ t: 'Aguenta firme, já volto.' }] },
      luz: { t: 'A luz... vocês conseguiram...' }
    }
  },

  tiao: {
    start: [
      { when: 'foto_devolvida', go: 'amigo' },
      { when: ['item:foto', 'quest:foto'], go: 'foto' },
      { when: ['item:foto'], go: 'foto' },
      { when: 'had:chave_oficina', go: 'depois' },
      { when: 'ouviu_lucia', go: 'ola' },
      { go: 'estranho' }
    ],
    nodes: {
      estranho: { t: 'Não te conheço. Se quer ajudar alguém, a Dona Lúcia está na clínica aí na frente.' },
      ola: { t: 'Opa, devagar com essa arma. O que foi?', opts: [{ t: 'A Dona Lúcia precisa de um fusível.', go: 'fusivel' }, { t: 'Você está sozinho aqui?', go: 'sozinho', once: true }] },
      sozinho: { t: 'Sozinho, sim. Minha filha, a Bia, saiu para buscar água faz uma semana.', go: 'ola' },
      fusivel: {
        t: ['Se é para ela, pode pegar. Toma a chave da oficina.', 'Só uma coisa: deixei a foto da minha filha na gaveta da mesa. Se der...'], do: [['give', 'chave_oficina']],
        opts: [{ t: 'Eu trago a foto.', go: 'sim', do: [['quest', 'foto']] }, { t: 'Não prometo nada.', go: 'nao' }]
      },
      sim: { t: 'Você é gente boa. Cuidado, tem infectado rondando a porta.' },
      nao: { t: 'Entendo. Se mudar de ideia, a mesa fica no fundo da oficina.' },
      depois: { t: 'E a foto, conseguiu?', opts: [{ t: 'Ainda não.', do: [['quest', 'foto']] }, { t: 'Estou sem tempo.' }] },
      foto: { t: ['É ela...', 'Fica com isto. Eu guardava para quando a Bia voltasse, mas você vai precisar mais.'], do: [['take', 'foto'], ['flag', 'foto_devolvida'], ['drop', 'shotgun', 'ammo', 'med']], opts: [{ t: 'A gente vai achar a Bia.' }] },
      amigo: { t: 'Se cruzar com a Bia por aí, fala que o pai está esperando.' }
    }
  }
};

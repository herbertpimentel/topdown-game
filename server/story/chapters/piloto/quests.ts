export default {
  remedio: {
    n: 'Remédio para o Davi',
    stages: [
      { id: 'conversar', t: 'Fale com a Dona Lúcia na clínica', at: 'npc:lucia', until: 'ouviu_lucia' },
      { id: 'chave', t: 'Peça ao Tião a chave da oficina', at: 'npc:tiao', until: { any: ['had:chave_oficina', 'had:fusivel'] } },
      { id: 'fusivel', t: 'Pegue um fusível na oficina', at: 'oficina', until: 'had:fusivel' },
      { id: 'quadro', t: 'Instale o fusível no quadro de força da clínica', at: 'prop:quadro', until: 'fusivel_ok' },
      { id: 'disjuntores', t: 'Ligue os disjuntores na ordem certa', at: 'disjuntores', until: 'energia' },
      { id: 'defesa', t: 'O barulho atraiu infectados: limpe a rua', at: 'rua', until: 'clear:arredores', do: [['say', 'lucia', 'Acho que acabou. O teclado da farmácia acendeu!']] },
      { id: 'codigo', t: 'Descubra o código da farmácia', at: 'prop:teclado', until: 'farmacia' },
      { id: 'armario', t: 'Pegue o antibiótico na farmácia', at: 'prop:armario_farmacia', until: 'had:antibiotico' },
      { id: 'entregar', t: 'Leve o antibiótico para a Dona Lúcia', at: 'npc:lucia', until: 'entregue' }
    ],
    do: [['end']]
  },
  foto: {
    n: 'A foto da Bia', side: true,
    stages: [
      { id: 'achar', t: 'Procure a foto na mesa da oficina', at: 'prop:mesa_oficina', until: 'had:foto' },
      { id: 'devolver', t: 'Devolva a foto ao Tião', at: 'npc:tiao', until: 'foto_devolvida' }
    ]
  }
};

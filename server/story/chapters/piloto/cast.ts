// Personagens, itens de história e textos do piloto. look: ficha do boneco (opções em public/js/characters/avatar.js).
export const npcs = {
  lucia: { n: 'Dona Lúcia', voice: 'policia', look: { skin: 3, hair: 'bun', hairC: 4, hat: 'none', top: 'tee', topC: '#e9f1f2', pants: 'jeans', pantsC: '#4f8f95', shoeC: '#f0f0f0', mouth: 'flat' } },
  davi: { n: 'Davi', voice: 'rebelde', down: true, look: { skin: 2, hair: 'mop', hairC: 0, hat: 'none', top: 'hoodie', topC: '#c8763a', pants: 'jeans', pantsC: '#34507a', shoeC: '#2a2a2a', eyes: 'sleepy', mouth: 'flat' } },
  tiao: { n: 'Tião', voice: 'soldado', look: { skin: 4, hair: 'buzz', hairC: 4, hat: 'cap', hatC: '#c84a3a', top: 'tank', topC: '#d8d0c0', pants: 'cargo', pantsC: '#3a4a6a', shoeC: '#2a2622', mouth: 'teeth' } }
};

// n: nome, d: descrição no diário, m: modelo em public/assets/historia (sem isso, o próprio id)
export const items = {
  chave_oficina: { n: 'Chave da oficina', d: 'Abre a oficina do Tião, do outro lado da rua.', m: 'chave' },
  fusivel: { n: 'Fusível', d: 'Serve no quadro de força da clínica.' },
  foto: { n: 'Foto da Bia', d: 'A filha do Tião, num balanço. Atrás está escrito: "volto logo, pai".' },
  antibiotico: { n: 'Antibiótico', d: 'Para o Davi. Dona Lúcia está esperando na recepção.', m: 'remedio' }
};

export const docs = {
  manual: { n: 'Procedimento: religar a força', t: 'Depois de trocar o fusível, ligue os disjuntores NESTA ordem, senão desarma tudo:\n\n1. Bomba d\'água (a cor da água)\n2. Luzes (a cor do sol)\n3. Farmácia (o que sobrar)' },
  retrato: { n: 'Quadro na parede', t: 'Foto antiga, gente de jaleco na calçada.\n\n"Clínica Boa Vista. Inauguração, 1987."' },
  recado: { n: 'Recado no mural', t: 'Lúcia, troquei o código da farmácia de novo. É o ano da inauguração, só que de trás para a frente. Não anota em lugar nenhum!\n\nDr. Ramos' }
};

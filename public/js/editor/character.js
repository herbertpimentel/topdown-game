// Aba do personagem: monta o boneco com as peças de assets-src/personagem/ e testa as animações do jogo.
import { buildAvatar, poseAvatar, OPTIONS, SKINS, HAIR_COLS, resetAvatars } from '../characters/avatar.js';
import { spawn, names, socket } from '../assets/library.js';
const SLOTS = [['hair', 'Cabelo', 'cabelo'], ['hat', 'Chapéu', 'chapeu'], ['eyes', 'Olhos', 'olhos'], ['mouth', 'Boca', 'boca'], ['scar', 'Cicatriz', 'cicatriz'], ['top', 'Roupa de cima', 'tronco'], ['pants', 'Calça', 'coxa'], ['extra', 'Acessório', 'extra']];
const COLS = [['skin', 'Pele'], ['hairC', 'Cor do cabelo'], ['hatC', 'Cor do chapéu'], ['topC', 'Cor de cima'], ['pantsC', 'Cor da calça'], ['shoeC', 'Cor do calçado']];
const MODES = { idle: 'Parado', walk: 'Andando', run: 'Correndo', crouch: 'Agachado', punch: 'Soco', kick: 'Chute' };
export function characterTab({ st, el, panel, bar, open }) {
  const S = { skin: SKINS[1], hair: 'mop', hairC: HAIR_COLS[2], hat: 'cap', hatC: '#c83a2a', eyes: 'round', mouth: 'smile', scar: 'none', top: 'hoodie', topC: '#3a78c8', pants: 'cargo', pantsC: '#3d4a2c', shoeC: '#3a2c22', extra: 'none' }; let A = null, mode = 'idle', t = 0, gun = 'armas/rifle', on = false, armor = false;
  const make = () => { st.root.clear(); resetAvatars(); A = buildAvatar({ ...S, armor }); st.root.add(A.root); if (gun) A.gunHold.add(spawn(gun)); };
  st.hooks.push(dt => { if (!on || !A) return; t = (t + dt * 1.2) % 1; const v = { walk: 3, run: 6.8 }[mode] || 0; poseAvatar(A, { vx: 0, vz: v, aim: 0, gun: gun ? (socket(gun, 'cano')?.pos[2] ?? .6) + .12 : 0, hold: gun.split('/')[1], rl: -1, eq: 1, crouch: mode === 'crouch' ? 1 : 0, sprint: mode === 'run', act: mode === 'punch' || mode === 'kick' ? mode : null, actT: t }, dt); });
  const row = (l, e) => el('label', { className: 'r' }, el('span', { textContent: l }), e), sel = (L, v, f) => { const s = el('select', { onchange: () => f(s.value) }, ...L.map(([a, b]) => el('option', { value: a, textContent: b, selected: a === v }))); return s; };
  function draw() {
    panel.replaceChildren(el('section', {}, el('h2', { textContent: 'Peças' }), ...SLOTS.map(([k, l, dir]) => row(l, el('div', { style: 'display:flex;gap:4px' }, sel(OPTIONS[k].map(o => [o, o === 'none' ? 'nenhum' : o]), S[k], v => { S[k] = v; make(); draw(); }), S[k] !== 'none' ? el('button', { textContent: 'Editar', onclick: () => open(`personagem/${dir}/${S[k] === 'jeans' ? 'base' : S[k]}`) }) : null))),
      row('Blindagem', (() => { const i = el('input', { type: 'checkbox', checked: armor }); i.onchange = () => { armor = i.checked; make(); }; return i; })()), row('Arma', sel([['', 'nenhuma'], ...names('armas/').filter(n => socket(n, 'cano')).map(n => [n, n.split('/')[1]])], gun, v => { gun = v; make(); }))),
      el('section', {}, el('h2', { textContent: 'Cores' }), ...COLS.map(([k, l]) => { const i = el('input', { type: 'color', value: S[k] }); i.oninput = () => { S[k] = i.value; make(); }; return row(l, i); })),
      el('section', {}, el('h2', { textContent: 'Como criar uma peça' }), el('p', { className: 'hint', textContent: 'Use "Novo objeto" com o nome personagem/chapeu/cartola, por exemplo. A origem do FBX é a articulação do osso. Materiais chamados pele, cabelo, cor1 e cor2 recebem as cores acima.' })));
    bar.replaceChildren(...Object.entries(MODES).map(([k, n]) => el('button', { textContent: n, className: k === mode ? 'on' : '', onclick: () => { mode = k; draw(); } })));
  }
  return { show() { on = true; make(); draw(); st.frame(st.root, 1.3); st.man.visible = false; }, hide() { on = false; bar.replaceChildren(); } };
}

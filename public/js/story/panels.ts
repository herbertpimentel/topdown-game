// Painéis da narrativa: conversa, leitura, teclado de código e diário. Um por vez, em S.ui; enquanto há um aberto, o teclado,
// o mouse e o controle mexem nele e o personagem fica parado (input.js e main.js olham S.ui).
//   S.ui = { key(e), ok(), move(±1), close() }
import { S } from '../core/state.js';
import { $ } from '../core/util.js';
import { sock } from '../net/net.js';
import { voiceSfx, uiSfx } from '../audio/sfx.js';
import { dv, pv } from '../audio/audio.js';
import { face, icon } from './portrait.js';

const send = a => sock.emit('act', a);
// el('div.classe', { attrs }, ...filhos); texto entra sempre como texto
export function el(tag, o = {}, ...kids) { const [t, ...c] = tag.split('.'), e = document.createElement(t); if (c.length) e.className = c.join(' '); for (const [k, v] of Object.entries(o)) k.startsWith('on') ? e.addEventListener(k.slice(2), v) : k in e ? e[k] = v : e.setAttribute(k, v); e.append(...kids.filter(k => k != null && k !== false)); return e; }

S.ui = null;
export function show(node, ui) {
  hide(); const root = $('story-ui'); root.replaceChildren(node); root.className = 'on'; document.body.classList.add('ui'); S.ui = { key() { }, ok() { }, move() { }, close: hide, ...ui };
}
export function hide() { if (!S.ui) return; S.ui = null; $('story-ui').replaceChildren(); $('story-ui').className = ''; document.body.classList.remove('ui'); }
const isOk = e => ['KeyE', 'Enter', 'NumpadEnter', 'Space'].includes(e.code), foot = (...t) => el('p.hint', {}, ...t);
// lista em que se anda com setas, W/S ou direcional
function chooser(btns) { let at = 0; const mark = () => btns.forEach((b, i) => b.classList.toggle('sel', i === at)); mark(); return { move(d) { if (!btns.length) return; at = (at + d + btns.length) % btns.length; mark(); uiSfx('move'); }, hit() { btns[at]?.click(); }, get n() { return btns.length; }, pick(i) { btns[i]?.click(); } }; }
const arrows = { ArrowUp: -1, KeyW: -1, ArrowDown: 1, KeyS: 1 };

/* ---------- conversa ---------- */
let talk = null;
export function dialogue(d) {
  if (!d) { if (talk) { talk = null; hide(); } return; }
  const npc = S.story?.npcs.get(d.npc), c = S.charMap.get(d.npc), pic = npc && face(npc.look); if (c && !talk) S.uiAng = Math.atan2(c.x - S.charMap.get(S.myChar)?.x, c.z - S.charMap.get(S.myChar)?.z);
  const txt = el('p.say'), opts = el('div.opts'), more = el('span.next', {}, '▾'), me = talk = { n: d.n }; let page = -1, shown = 0, full = '', list = chooser([]), timer = 0;
  const leave = () => send({ k: 'dlg', x: 1 }), reply = i => { uiSfx('ok'); opts.replaceChildren(); list = chooser([]); send({ k: 'dlg', n: d.n, i }); };
  const finish = () => {
    clearInterval(timer); shown = full.length; txt.textContent = full; const last = page === d.t.length - 1; more.style.visibility = last && d.o.length ? 'hidden' : 'visible';
    if (last && d.o.length) { const b = d.o.map((t, i) => el('button', { onclick: () => reply(i) }, el('b', {}, String(i + 1)), t)); opts.replaceChildren(...b); list = chooser(b); }
  };
  const turn = () => {
    full = d.t[++page]; shown = 0; more.style.visibility = 'hidden'; txt.textContent = ''; if (npc?.voice && c) voiceSfx(full, false, npc.voice, d.npc, Math.min(6, dv(c.x, c.z)), pv(c.x));
    clearInterval(timer); timer = setInterval(() => { if (talk !== me) return clearInterval(timer); shown += 2; if (shown >= full.length) finish(); else txt.textContent = full.slice(0, shown); }, 28);
  };
  const ok = () => { if (shown < full.length) return finish(); if (page < d.t.length - 1) return turn(); if (list.n) return list.hit(); if (me.sent) return; me.sent = true; uiSfx('ok'); send({ k: 'dlg', n: d.n }); };
  show(el('section.talk', { onclick: e => { if (!e.target.closest('button')) ok(); } }, pic && el('img.face', { src: pic, alt: '' }), el('div.body', {}, el('h2', {}, d.who), txt, opts, more)), {
    ok, move: i => list.move(i), close: leave,
    key(e) { if (e.code === 'Escape') leave(); else if (isOk(e)) ok(); else if (arrows[e.code]) list.move(arrows[e.code]); else if (+e.key >= 1 && +e.key <= list.n) list.pick(+e.key - 1); }
  });
  turn();
}

/* ---------- leitura ---------- */
export function reader([, title, text], back = null) {
  uiSfx('paper'); const close = () => { hide(); if (back) back(); };
  show(el('section.paper', {}, el('h2', {}, title), el('p', {}, text), el('button.x', { onclick: close }, 'Fechar')), { ok: close, close, key(e) { if (e.code === 'Escape' || isOk(e) || e.code === 'KeyJ') close(); } });
}

/* ---------- teclado de código ---------- */
let pad = null;
const PANELS = {
  codigo(d) {
    let v = ''; const slots = el('div.slots'), box = el('section.keypad', {}), leave = () => { pad = null; send({ k: 'pz', x: 1 }); hide(); };
    const draw = () => slots.replaceChildren(...Array.from({ length: d.len }, (_, i) => el('i', {}, v[i] || '·')));
    const type = n => { if (box.classList.contains('bad') || v.length >= d.len) return; v += n; uiSfx('key'); draw(); if (v.length === d.len) send({ k: 'pz', v }); }, del = () => { v = v.slice(0, -1); uiSfx('move'); draw(); };
    const nums = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '←', '0', '×'].map(n => el('button', { onclick: () => n === '←' ? del() : n === '×' ? leave() : type(n), title: n === '←' ? 'Apagar' : n === '×' ? 'Sair' : '' }, n)), list = chooser(nums);
    box.append(el('h2', {}, d.n), slots, el('div.nums', {}, ...nums), foot(d.hint)); draw();
    pad = ok => { if (ok) { uiSfx('good'); box.classList.add('good'); pad = null; setTimeout(hide, 500); } else { uiSfx('bad'); box.classList.add('bad'); setTimeout(() => { box.classList.remove('bad'); v = ''; draw(); }, 600); } };
    show(box, { ok: () => list.hit(), move: i => list.move(i), close: leave, key(e) { if (e.code === 'Escape') leave(); else if (/^\d$/.test(e.key)) type(e.key); else if (e.code === 'Backspace') del(); } });
  }
};
export const puzzle = d => PANELS[d.k]?.(d), puzzleResult = ok => { if (pad) pad(ok); };

/* ---------- diário ---------- */
export function journal() {
  const V = S.story; if (!V) return; uiSfx('paper'); let sure = false;
  const quest = q => el(q.done ? 'li.done' : 'li', {}, el('b', {}, q.n), q.side && el('small', {}, ' secundária'), el('span', {}, q.done ? 'Concluída' : q.t));
  const part = (t, empty, rows) => el('div', {}, el('h3', {}, t), rows.length ? el('ul', {}, ...rows) : el('p.empty', {}, empty));
  const again = el('button.restart', { onclick() { if (!sure) { sure = true; again.textContent = 'Recomeçar para o grupo todo? Clique de novo'; return; } hide(); send({ k: 'restart' }); } }, 'Recomeçar capítulo');
  show(el('section.journal', {}, el('h2', {}, V.chapter), el('div.cols', {},
    part('Missões', 'Nenhuma missão.', [...V.q].sort((a, b) => a.done - b.done).map(quest)),
    part('Itens', 'Nada por enquanto.', V.items.map(([, n, d, m]) => el('li.item', {}, el('img', { src: icon(m), alt: '' }), el('div', {}, el('b', {}, n), el('span', {}, d))))),
    part('Textos', 'Nada lido ainda.', V.docs.map(d => el('li', {}, el('button', { onclick: () => reader(d, journal) }, d[1]))))),
  el('footer', {}, again, el('button.x', { onclick: hide }, 'Fechar'))), { close: hide, key(e) { if (['Escape', 'KeyJ', 'Tab'].includes(e.code)) { e.preventDefault(); hide(); } } });
}
// partida reiniciada ou troca de fase: fecha tudo sem avisar o servidor
export function resetPanels() { talk = null; pad = null; hide(); }

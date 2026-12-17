// Menu radial (equipar) e mochila: o que o jogador carrega, em lugares fixos, iguais às teclas 1 a 0, mais o de guardar tudo (Z). Só se usa o que está na mão.
// O estado vem do servidor em S.me; aqui só se pede (sw: equipar, dp: largar).
import { S } from '../core/state.js';
import { HANDS, ORDER, WD, MIDS, BAG, GUNS_MAX, gearSlots, gearName, isToss, can as able, canUse } from '/shared/core.js';
import { $ } from '../core/util.js';
import { sock, pred } from '../net/net.js';
import { uiSfx } from '../audio/sfx.js';
import { gearIcon, icon } from '../story/portrait.js';
import { el, show, hide } from '../story/panels.js';
import { toast } from './hud.js';

const send = a => { if (S.me && !S.me[13]) sock.emit('act', a); };
export const handId = () => S.me ? HANDS[S.me[39]] || 'pistol' : 'pistol';
export const countOf = id => S.me && BAG[id] ? S.me[BAG[id].me] || 0 : 0;
const myMel = () => MIDS[S.charMap.get(S.myChar)?.mel] || 'fist';
export const slots = () => gearSlots(S.me[9].map(w => ORDER[w[0]]), myMel(), countOf).map(s => s.id && (!canUse(pred, s.id) || !able(pred, 'inventario') && s.id !== handId() && s.id !== 'fist') ? { ...s, id: null } : s);   // o que a classe não sabe usar não aparece
const gunOf = id => S.me[9].find(w => ORDER[w[0]] === id);
const amount = s => { if (s.kind === 'gun') { const w = gunOf(s.id); return w ? `${w[1]}/${w[2] < 0 ? '∞' : w[2]}` : ''; } return BAG[s.id] ? `${s.n}/${BAG[s.id].max}` : ''; };
const KEYS = '1234567890Z', NONE = { gun: 'Sem arma', melee: 'Sem arma branca', med: 'Sem kit médico', grenade: 'Sem granada', rock: 'Sem pedra', bottle: 'Sem garrafa', can: 'Sem lata' };

/* ---------- equipar ---------- */
export function equip(id) { if (!id || id === handId()) return; if (!able(pred, 'inventario')) toast('Sem inventário: só dá para levar um objeto'); else send({ k: 'sw', id }); }
export const swapBack = () => send({ k: 'sw' });
export function equipSlot(i) { if (!S.me) return; const s = slots()[i]; if (!s) return; if (s.id) equip(s.id); else toast(NONE[s.kind]); }
// guarda o que está na mão; de novo, volta a ele
export function emptyHands() { if (!S.me) return; if (handId() === 'fist') swapBack(); else equip('fist'); }
// tecla de um item: põe na mão; de novo, volta ao anterior
export function toggleItem(id) { if (!S.me) return; if (handId() === id) swapBack(); else if (countOf(id) > 0 && canUse(pred, id)) equip(id); else toast(NONE[id]); }
// coisas de distração: cada toque passa para a próxima que tiver
export function nextToss() { if (!S.me) return; const L = Object.keys(BAG).filter(k => isToss(k) && k !== 'grenade' && countOf(k) > 0 && canUse(pred, k)); if (!L.length) return toast('Nada para arremessar'); equip(L[(L.indexOf(handId()) + 1) % L.length]); }
// roda do mouse: tudo o que tem, na ordem do menu (mãos vazias só pelo menu ou Z)
export function cycle(d) { if (!S.me) return; const L = slots().filter(s => s.id && s.id !== 'fist').map(s => s.id), i = L.indexOf(handId()); equip(L[(i < 0 ? 0 : i + d + L.length) % L.length]); }

/* ---------- menu radial ---------- */
// S.wheel = { x, y (centro na tela), sel } enquanto aberto: main.js trava a mira e o tiro
S.wheel = null;
const N = KEYS.length, RO = 190, RI = 74, TAU = Math.PI * 2, root = $('wheel'), P = (a, r) => `${(Math.sin(a) * r).toFixed(1)} ${(-Math.cos(a) * r).toFixed(1)}`;
const NS = 'http://www.w3.org/2000/svg'; let secs = [], mid = null;
function draw() {
  const svg = document.createElementNS(NS, 'svg'); svg.setAttribute('viewBox', '-200 -200 400 400'); secs = []; const L = slots(), on = handId(); root.replaceChildren(svg);
  L.forEach((s, i) => {
    const a = i / N * TAU, h = TAU / N / 2 - .02, p = document.createElementNS(NS, 'path'); p.setAttribute('d', `M${P(a - h, RI)}L${P(a - h, RO)}A${RO} ${RO} 0 0 1 ${P(a + h, RO)}L${P(a + h, RI)}A${RI} ${RI} 0 0 0 ${P(a - h, RI)}Z`); svg.append(p);
    const c = el('div.sec', {}, s.id && el('img', { src: gearIcon(s.id), alt: '' }), el('span', {}, amount(s)), el('kbd', {}, KEYS[i])); c.style.left = 200 + Math.sin(a) * 137 + 'px'; c.style.top = 200 - Math.cos(a) * 137 + 'px'; root.append(c);
    if (!s.id) { p.classList.add('off'); c.classList.add('off'); } if (s.id === on) p.classList.add('on'); secs.push({ p, s });
  });
  mid = el('div.mid'); root.append(mid, el('div.drop-hint')); mark(-1);
}
function mark(i) {
  if (S.wheel) { if (S.wheel.sel === i && mid.firstChild) return; if (i >= 0 && S.wheel.sel !== i) uiSfx('move'); S.wheel.sel = i; }
  secs.forEach((q, k) => q.p.classList.toggle('sel', k === i)); const s = secs[i]?.s, id = s ? s.id : handId();
  mid.replaceChildren(el('b', {}, s && !s.id ? NONE[s.kind] : gearName(id)), el('small', {}, s ? s.id === handId() ? 'Na m?o' : s.id ? s.id === 'fist' ? 'Solte para guardar' : 'Solte para equipar' : '' : 'Na m?o'));
  const hint = root.querySelector('.drop-hint'); if (hint) { hint.textContent = id && id !== 'fist' && id !== 'pistol' ? 'F9 Largar Item' : ''; }
}
export function openWheel(x = innerWidth / 2, y = innerHeight / 2) {
  if (S.wheel || S.ui || !S.me || S.me[13] || S.drive || !able(pred, 'inventario')) return false; const k = Math.min(1, (Math.min(innerWidth, innerHeight) - 16) / 400), m = 200 * k + 8;
  S.wheel = { x: Math.max(m, Math.min(innerWidth - m, x)), y: Math.max(m, Math.min(innerHeight - m, y)), sel: -1, k, armed: false }; S.wheel.ox = x; S.wheel.oy = y;
  root.style.left = S.wheel.x + 'px'; root.style.top = S.wheel.y + 'px'; root.style.transform = `translate(-50%,-50%) scale(${k})`; draw(); root.className = 'on'; return true;
}
const aimAt = (dx, dy) => mark(Math.round(((Math.atan2(dx, -dy) + TAU) % TAU) / TAU * N) % N);
// cursor: só escolhe depois de se mexer, porque perto da borda da tela o centro não cai embaixo dele
export function wheelMove(x, y) { const w = S.wheel; if (!w) return; if (!w.armed && Math.hypot(x - w.ox, y - w.oy) < 14) return; w.armed = true; const dx = x - w.x, dy = y - w.y; if (Math.hypot(dx, dy) < 30 * w.k) mark(-1); else aimAt(dx, dy); }
// analógico: -1 a 1
export function wheelStick(x, y) { if (S.wheel && Math.hypot(x, y) > .5) aimAt(x, y); }
// toque: distância do arrasto
export function wheelDrag(dx, dy) { if (S.wheel) Math.hypot(dx, dy) < 22 ? mark(-1) : aimAt(dx, dy); }
export function dropEquipped() {
  if (!S.me || S.me[13]) return; const id = S.wheel && S.wheel.sel >= 0 ? secs[S.wheel.sel]?.s.id : handId();
  if (!id || id === 'fist' || id === 'pistol') return; send({ k: 'dp', id }); uiSfx('move'); if (S.wheel) closeWheel(false);
}
// fecha; pick: equipa o que estava marcado. Devolve true se havia algo marcado
export function closeWheel(pick = true) { const w = S.wheel; if (!w) return false; S.wheel = null; root.className = ''; if (!pick || w.sel < 0) return false; equipSlot(w.sel); return true; }

/* ---------- mochila ---------- */
let bagT = 0, at = 0;
export function backpack() {
  if (!S.me || S.me[13] || S.ui || S.drive) return; uiSfx('paper'); at = Math.max(0, slots().findIndex(s => s.id === handId())); const box = el('section.bag'); let sig = '', L = [];
  const close = () => { clearInterval(bagT); hide(); }, use = i => { const s = L[i]; if (!s.id) return; equip(s.id); uiSfx('ok'); };
  const card = (s, i) => el('div' + (s.id === handId() ? '.item.on' : s.id ? '.item' : '.item.off') + (i === at ? '.sel' : ''), { onpointerenter: () => { if (at !== i) { at = i; paint(true); } } },
    el('button.pick', { onclick: () => use(i), disabled: !s.id }, s.id ? el('img', { src: gearIcon(s.id), alt: '' }) : el('i'), el('b', {}, s.id ? gearName(s.id) : NONE[s.kind]), el('span', {}, amount(s) || (s.kind === 'gun' || s.kind === 'melee' && !s.id ? 'Lugar vazio' : ' ')), el('kbd', {}, KEYS[i])));
  function paint(force = false) {
    if (!S.me || S.me[13]) return close(); L = slots(); const now = JSON.stringify([L, S.me[9], handId()]); if (!force && now === sig) return; sig = now;
    const part = (t, a, b) => el('div', {}, el('h3', {}, t), el('div.grid', {}, ...L.slice(a, b).map((s, i) => card(s, a + i)))), story = S.story?.items || [];
    box.replaceChildren(el('h2', {}, 'Mochila'), part(`Armas (${S.me[9].length} de ${GUNS_MAX})`, 0, GUNS_MAX), part('Corpo a corpo e itens', GUNS_MAX, N),
      story.length ? el('div', {}, el('h3', {}, 'Da história'), el('ul', {}, ...story.map(([, n, d, m]) => el('li', {}, el('img', { src: icon(m), alt: '' }), el('div', {}, el('b', {}, n), el('span', {}, d)))))) : '',
      el('p.hint', {}, 'Clique equipa. X larga o que está marcado. O jogo não para enquanto a mochila está aberta.'), el('button.x', { onclick: close }, 'Fechar'));
  }
  const go = d => { at = (at + d + N) % N; uiSfx('move'); paint(true); };
  show(box, { close, ok: () => use(at), move: go, key(e) {
    if (['Escape', 'KeyI'].includes(e.code)) close(); else if (['KeyE', 'Enter'].includes(e.code)) use(at);
    else if (['ArrowRight', 'KeyD', 'ArrowDown', 'KeyS'].includes(e.code)) go(1); else if (['ArrowLeft', 'KeyA', 'ArrowUp', 'KeyW'].includes(e.code)) go(-1); else if (e.code === 'KeyZ') { at = N - 1; use(at); } else if (/^\d$/.test(e.key)) { at = (+e.key + 9) % 10; use(at); }
  } });
  paint(); clearInterval(bagT); bagT = setInterval(() => { if (!box.isConnected) return clearInterval(bagT); paint(); }, 150);
}
// resumo do que sobra, para a pílula de munição
export const summary = () => Object.values(BAG).filter(B => countOf(B.id) > 0 && B.id !== handId()).map(B => `${B.id === 'med' ? 'Kits' : B.ns} ${countOf(B.id)}`).join(' · ');
export { amount, gunOf, WD };

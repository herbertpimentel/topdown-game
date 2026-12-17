// Cliente da narrativa: guarda o que o servidor manda (missões, itens, textos, personagens) e mostra na tela: objetivo atual,
// marca no mapa, nomes e avisos. As regras e o roteiro ficam no servidor (server/modes/StoryMode.js, server/story).
import { S } from '../core/state.js';
import { $ } from '../core/util.js';
import { pred } from '../net/net.js';
import { toScreen } from '../ui/hud.js';
import { roofed } from '../world/roofs.js';
import { uiSfx } from '../audio/sfx.js';
import { el, dialogue, reader, puzzle, puzzleResult, resetPanels } from './panels.js';
import { icon } from './portrait.js';

S.story = null; S.looks = new Map(); S.itemModels = {};
const tags = new Map(), marks = [];   // nomes sobre os personagens e marcas de objetivo

// antes de montar o mundo: as fichas dos personagens precisam existir quando os bonecos forem criados. null = modo ação
export function initStory(d) {
  resetPanels(); for (const t of tags.values()) t.remove(); tags.clear(); S.looks.clear(); S.itemModels = d?.models || {}; S.story = d ? { ...d, npcs: new Map() } : null;
  document.body.classList.toggle('story', !!d); $('notes').replaceChildren(); queue.length = 0; if (!d) { draw(); return; }
  for (const [id, n, look, voice, talks] of d.npcs) { S.story.npcs.set(id, { n, look, voice, talks }); S.looks.set(id, look); }
  draw(); setTimeout(() => { if (S.story) notify(['chapter', S.story.chapter]); }, 500);
}
function draw() {
  const V = S.story, box = $('quest'); if (!V) { box.replaceChildren(); for (const m of marks) m.style.display = 'none'; return; }
  const live = V.q.filter(q => !q.done).sort((a, b) => a.side - b.side);
  box.replaceChildren(...live.map(q => el(q.side ? 'div.side' : 'div', {}, el('b', {}, q.n), el('span', {}, q.t))), V.items.length ? el('p', {}, ...V.items.map(([, n, , m]) => el('img', { src: icon(m), alt: n, title: n }))) : '', el('small', {}, 'J · Diário'));
}
// chamada por net.js logo depois de criar a conexão
export function bindStory(sock) {
  sock.on('story', v => { if (!S.story) return; Object.assign(S.story, v); draw(); });
  sock.on('dlg', dialogue); sock.on('doc', d => reader(d)); sock.on('pz', puzzle); sock.on('pzr', puzzleResult); sock.on('nt', notify);
}

/* ---------- avisos: um de cada vez, no alto da tela ---------- */
const KIND = { chapter: 'Capítulo', quest: 'Nova missão', done: 'Missão concluída', item: 'Item de história', save: 'Progresso' }, queue = []; let busy = false;
function notify(n) { queue.push(n); if (!busy) next(); }
function next() {
  const n = queue.shift(); if (!n) { busy = false; return; } busy = true; uiSfx(n[0] === 'done' ? 'good' : 'note');
  const e = el('div.note-' + n[0], {}, el('small', {}, KIND[n[0]] || ''), el('b', {}, n[1])); $('notes').replaceChildren(e); setTimeout(() => e.classList.add('out'), 2100); setTimeout(() => { e.remove(); next(); }, 2450);
}

/* ---------- por quadro: marca do objetivo (fica na borda quando está fora da tela) e nomes ---------- */
export function updateStory() {
  const V = S.story; if (!V) return; const live = V.q.filter(q => !q.done && q.at).sort((a, b) => a.side - b.side), M = 46;
  for (let i = 0; i < Math.max(live.length, marks.length); i++) {
    const q = live[i]; let m = marks[i]; if (!m) { m = marks[i] = el('div.mark', {}, el('i'), el('span')); $('marks').append(m); } if (!q || S.ui) { m.style.display = 'none'; continue; }
    const c = q.at[2] && S.charMap.get(q.at[2]), x = c ? c.x : q.at[0], z = c ? c.z : q.at[1], d = Math.hypot(x - pred.x, z - pred.z); let [sx, sy] = toScreen(x, 2.5, z);
    const cx = innerWidth / 2, cy = innerHeight / 2, out = Math.max(Math.abs(sx - cx) / (cx - M), Math.abs(sy - cy) / (cy - M * 1.6)); if (out > 1) { sx = cx + (sx - cx) / out; sy = cy + (sy - cy) / out; }
    m.className = 'mark' + (q.side ? ' side' : '') + (out > 1 ? ' far' : ''); m.style.display = d < 1.6 ? 'none' : 'block'; m.style.transform = `translate(${sx}px,${sy}px) translate(-50%,-100%)`; m.lastChild.textContent = Math.round(d) + ' m';
  }
  for (const [id, n] of V.npcs) {
    let t = tags.get(id); if (!t) { t = el('div.lbl.nm.npc', {}, n.n); document.body.append(t); tags.set(id, t); }
    const c = S.charMap.get(id), d = c ? Math.hypot(c.x - pred.x, c.z - pred.z) : 99, on = d > 2.1 && d < 9 && !S.ui && c.seen !== false && !roofed(c.x, 1, c.z); t.style.display = on ? 'block' : 'none'; if (on) { const p = toScreen(c.x, c.flags & 512 ? 1 : 2, c.z); t.style.transform = `translate(${p[0]}px,${p[1]}px) translate(-50%,-100%)`; }
  }
}

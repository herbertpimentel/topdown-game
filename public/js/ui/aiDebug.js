// Tela de depuração da IA (tecla J). Só recebe dados se o servidor rodar com DEV=1 ou AI_DEBUG=1.
// Desenha por cima do jogo: campo de visão, memória, caminhos, sons, pontos, reservas e encontros; o painel mostra a
// agenda, a tarefa, as pontuações e o histórico do NPC mais perto do cursor.
import { toScreen } from './hud.js';
import { sock } from '../net/net.js';
import { aimPt } from '../input/input.js';

let cv = null, g = null, panel = null, data = null;
const COL = { inativo: '#9aa4ad', patrulhando: '#7cc4ff', alerta: '#ffd24a', investigando: '#ffa63d', combate: '#ff5548', procurando: '#e58bff', reagrupando: '#62e6a7', incapacitado: '#777' };
const SRC = { visao: '#ff5548', audicao: '#ffd24a', comunicacao: '#56c8ff' };
const esc = s => String(s).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);
addEventListener('keydown', e => { if (e.code === 'KeyJ' && !e.repeat && e.target?.tagName !== 'INPUT') sock.emit('act', { k: 'aidbg' }); });
sock.on('ai', d => { data = d; if (d) { if (!cv) open(); } else close(); });
function open() {
  cv = document.createElement('canvas'); cv.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:8'; g = cv.getContext('2d');
  panel = document.createElement('pre'); panel.style.cssText = 'position:fixed;right:10px;top:80px;width:370px;max-height:78vh;overflow:hidden;margin:0;padding:10px 12px;background:rgba(10,12,16,.86);color:#dfe6ee;font:11.5px/1.45 ui-monospace,Menlo,monospace;white-space:pre-wrap;border-radius:6px;pointer-events:none;z-index:9';
  document.body.append(cv, panel); requestAnimationFrame(draw);
}
function close() { cv?.remove(); panel?.remove(); cv = panel = null; }
const line = (pts, col, w = 1.5, dash = []) => { g.beginPath(); pts.forEach(([x, z, y = .1], i) => { const p = toScreen(x, y, z); i ? g.lineTo(...p) : g.moveTo(...p); }); g.strokeStyle = col; g.lineWidth = w; g.setLineDash(dash); g.stroke(); g.setLineDash([]); };
const ring = (x, z, r, col, w = 1.5, dash) => line(Array.from({ length: 25 }, (_, i) => [x + Math.sin(i / 24 * 6.283) * r, z + Math.cos(i / 24 * 6.283) * r]), col, w, dash);
const text = (x, y, z, s, col, dy = 0) => { const p = toScreen(x, y, z); g.font = '11px ui-monospace,Menlo,monospace'; g.textAlign = 'center'; g.lineWidth = 3; g.strokeStyle = 'rgba(0,0,0,.8)'; g.strokeText(s, p[0], p[1] + dy); g.fillStyle = col; g.fillText(s, p[0], p[1] + dy); };
function draw() {
  if (!cv) return; requestAnimationFrame(draw); if (!data) return; if (cv.width !== innerWidth || cv.height !== innerHeight) { cv.width = innerWidth; cv.height = innerHeight; } g.clearRect(0, 0, cv.width, cv.height);
  for (const e of data.enc) { const w = e.w / 2, d = e.d / 2; line([[e.x - w, e.z - d], [e.x + w, e.z - d], [e.x + w, e.z + d], [e.x - w, e.z + d], [e.x - w, e.z - d]], '#62e6a7', 1.5, [8, 5]); text(e.x, .1, e.z, `${e.id}: ${e.state}${e.stage ? ' / ' + e.stage : ''}`, '#62e6a7'); }
  for (const [x, z, r, cat] of data.sounds) { ring(x, z, r, 'rgba(255,210,74,.35)'); text(x, .1, z, cat, '#ffd24a'); }
  for (const [x, z, a, uses, occ, cap] of data.points) { ring(x, z, .4, '#62e6a7', 2); line([[x, z], [x + Math.sin(a), z + Math.cos(a)]], '#62e6a7', 2); text(x, .1, z, `${uses} ${occ}/${cap}`, '#62e6a7', 16); }
  for (const [x, z] of data.spots) ring(x, z, .5, '#56c8ff', 1.5, [3, 3]);
  let pick = null, bd = 1e9;
  for (const n of data.npcs) {
    const col = COL[n.state] || '#fff', k = Math.min(n.range, 8), arc = []; for (let i = -6; i <= 6; i++) arc.push([n.x + Math.sin(n.ang + n.fov * i / 6) * k, n.z + Math.cos(n.ang + n.fov * i / 6) * k, n.y + .1]);
    line([[n.x, n.z, n.y + .1], ...arc, [n.x, n.z, n.y + .1]], col + '66', 1);
    for (const [id, x, z, conf, vis, src] of n.mem) { line([[n.x, n.z, n.y + 1], [x, z, .1]], (SRC[src] || '#fff') + (vis ? 'cc' : '55'), vis ? 2 : 1, vis ? [] : [4, 4]); if (!vis) { ring(x, z, .3 + (1 - conf) * .9, SRC[src], 1.5); text(x, .1, z, `#${id} ${Math.round(conf * 100)}%`, SRC[src]); } }
    if (n.place) { ring(n.place[0], n.place[1], .7, '#ffa63d', 2, [4, 3]); text(n.place[0], .1, n.place[1], n.place[2], '#ffa63d', -8); } if (n.path) line([[n.x, n.z, n.y + .1], ...n.path], '#7cff8a', 2);
    text(n.x, n.y + 2.1, n.z, `${n.lead ? '★ ' : ''}#${n.id} ${n.state}`, col, -24); text(n.x, n.y + 2.1, n.z, `${n.sched || '-'} › ${n.task || '-'}`, '#fff', -11); if (n.slots.length) text(n.x, n.y + 2.1, n.z, `[${n.slots.join(', ')}]`, '#ffd24a', 2);
    const d = Math.hypot(n.x - aimPt.x, n.z - aimPt.z); if (d < bd) { bd = d; pick = n; }
  }
  const s = pick && data.squads.find(q => q.id === pick.squad);
  panel.innerHTML = !pick ? `${data.npcs.length} NPCs por perto` : `<b style="color:${COL[pick.state]}">NPC ${esc(pick.arch)}-${pick.id}  ${pick.state}</b>
agenda  ${pick.sched || '-'}
tarefa  ${pick.task || '-'}
motivo  ${esc(pick.why || '-')}
reserva ${pick.slots.join(', ') || '-'}${pick.order ? '\nordem   ' + esc(pick.order) : ''}

<b>memória</b>
${pick.mem.map(r => `#${r[0]} ${r[4] ? 'visível' : Math.round(r[3] * 100) + '%'} (${r[5]})`).join('\n') || 'vazia'}

<b>candidatas</b>
${pick.scores.map(q => `${String(q[1]).padStart(4)}  ${q[0]}`).join('\n') || '-'}
<span style="opacity:.55">${pick.no.slice(0, 8).map(q => `   x  ${q[0]}: ${q[1]}`).join('\n')}</span>

<b>histórico</b>
${pick.log.map(esc).join('\n')}${s ? `\n\n<b>esquadrão ${s.id}</b> ${s.state}, ${s.n} integrantes\n${s.slots.map(q => `${q[0]} #${q[1]}`).join(', ') || 'sem reservas'}\n${s.ev.map(esc).join('\n')}` : ''}`;
}

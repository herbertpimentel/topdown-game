// História: o motor (condições, efeitos, diálogo, trancas, enigmas) e o piloto jogado do começo ao fim, sem rede.
import { makeGame, check, done } from './helpers.mjs';
import { CHAPTERS } from '../server/story/chapters/index.js';
import { validate } from '../server/story/validate.js';
import { StoryState } from '../server/story/State.js';
import { initPacket } from '../server/net/Protocol.js';
import { Nav } from '../server/ai/Nav.js';

for (const C of Object.values(CHAPTERS)) { const bad = validate(C, C.level(1)); check(`capítulo ${C.id}: todos os nomes existem`, !bad.length, bad.join('; ')); }
{ // o validador pega erro de digitação
  const C = CHAPTERS.piloto, bad = validate({ ...C, start: [['quest', 'remedioo'], ['abracadabra']], props: { ...C.props, porta_fantasma: { '*': { do: [['give', 'nada']] } } } }, C.level(1));
  check('validador acusa missão, efeito, objeto e item inexistentes', bad.length === 4, `(${bad.length})`);
}

const T = makeGame('piloto'), { g, p, step } = T, c = p.char, W = g.world, M = g.mode, out = [];
const emit = p.sock.emit; p.sock.emit = (t, d) => { out.push([t, d]); emit(t, d); };
const last = t => { for (let i = out.length - 1; i >= 0; i--) if (out[i][0] === t) return out[i][1]; }, stage = id => M.state.quests.get(id)?.stage, sid = s => W.obs.find(o => o.sid === s);
const go = (x, z) => { c.x = x; c.z = z; c.y = 0; step({}, 2); }, use = (x, z) => { go(x, z); const r = g.interaction.interact(p); step({}, 2); return r; };
const say = text => { const d = last('dlg'), i = d.o.findIndex(o => o.startsWith(text)); if (i < 0) throw new Error(`sem resposta "${text}" em ${JSON.stringify(d)}`); g.action(p, { k: 'dlg', n: d.n, i }); step({}, 2); };
const next = () => { g.action(p, { k: 'dlg', n: last('dlg').n }); step({}, 2); };
const killAll = () => { for (const e of W.chars) if (e.team === 'e') { e.hp = 0; e.dead = true; } step({}, 12); };

check('a fase escolhe o modo história', M.id === 'historia' && g.mode === g.modes.historia);
const ip = initPacket(g, p), wire = JSON.stringify([ip.story, ip.obs.map(o => o.slice(18))]);   // sem os números sorteados dos props
check('pacote inicial leva personagens e missão', ip.story.npcs.length === 3 && ip.story.q[0].id === 'remedio' && ip.mode === 'historia');
check('código e ordem dos disjuntores não vão para o cliente', !wire.includes('7891') && !wire.includes('order') && !wire.includes('de trás para a frente'));
check('a fase não muda com K', (g.action(p, { k: 'lvl' }), g.levelName === 'piloto'));
{ const nav = new Nav(W), ok = [[-2.6, -2.2], [15, 14.4], [5, -10], [-10, 12]].every(([x, z]) => nav.find({ x: 0, z: 22, y: 0 }, x, z, 0)); check('dá para chegar à clínica, à oficina, à sala de força e ao Tião', ok); }

c.god = true; killAll();
check('Tião não entrega a chave a um desconhecido', use(-10, 12) === 'talk' && !M.state.items.has('chave_oficina') && last('dlg').who === 'Tião');
check('personagem da história não é recrutado', M.npcs.get('tiao').team === 'n' && M.npcs.get('tiao').kind === 'civ');
go(0, 10); check('afastar encerra a conversa', last('dlg') === null);

check('porta trancada não abre sem a chave', use(15, 14) === 'door' && !sid('porta_oficina').open && last('toast').startsWith('Trancada'));
c.ang = Math.PI; p.melCd = 0; g.combat.melee(p, true); g.interaction.setDoor(sid('porta_oficina'), true); g.explosions.explode(15, 14, 4, 500, null, 1); step({}, 5);
check('nem com chute, nem com explosão', !sid('porta_oficina').open && W.obs.includes(sid('porta_oficina')));

use(-2.6, -2); check('Dona Lúcia começa pelo pedido de ajuda', last('dlg').n === 'ola' && last('dlg').o.length === 2);
step({}, 10); check('entrar na clínica marca o ponto de volta', M.state.checkpoint === 'recepcao');
g.action(p, { k: 'dlg', n: 'fim', i: 0 }); check('resposta a uma fala que não é a atual é ignorada', last('dlg').n === 'ola');
say('E você'); check('escolha leva ao nó certo', last('dlg').n === 'ela' && last('dlg').more); next(); say('Eu busco'); next();
check('a missão anda', stage('remedio') === 'chave' && last('dlg') === null);

use(-10, 12); say('Você está sozinho'); next(); check('resposta de uma vez só some', !last('dlg').o.some(o => o.startsWith('Você está sozinho')));
say('A Dona Lúcia'); check('a chave entra nos itens do grupo', M.state.items.has('chave_oficina')); say('Eu trago'); next();
check('missão secundária começa', stage('foto') === 'achar' && M.view().q.find(q => q.id === 'foto').side);

use(15, 14); check('com a chave a porta abre', sid('porta_oficina').open && !sid('porta_oficina').lock);
use(12.2, 6.4); step({}, 20); check('item de história é pego do chão', M.state.items.has('fusivel') && stage('remedio') === 'quadro');
use(17.6, 8.4); use(17.6, 8.4); check('a gaveta guarda a foto', M.state.items.has('foto') && stage('foto') === 'devolver');
use(-10, 12); check('devolver a foto dá a recompensa', M.state.quests.get('foto').done && !M.state.items.has('foto') && [...W.pickups.values()].some(k => k.kind === 'shotgun')); next();

use(-3, -6.8); check('teclado apagado sem energia', last('toast').includes('sem energia') && !last('pz'));
use(2, -16.6); check('fusível instalado some dos itens', sid('quadro').on === 1 && !M.state.items.has('fusivel') && stage('remedio') === 'disjuntores');
use(8, -12); check('procedimento vai para o diário', last('doc')[0] === 'manual' && M.state.docs.has('manual'));
use(3.6, -16.7); step({}, 30); check('ordem errada desarma', !M.state.flags.has('energia') && sid('disj_vermelho').on === 0);
use(6, -16.7); use(4.8, -16.7); use(3.6, -16.7); check('ordem certa liga a força', M.state.flags.has('energia') && W.chars.filter(e => e.team === 'e' && !e.dead).length === 5 && stage('remedio') === 'defesa');
killAll(); check('limpar a rua libera a etapa seguinte', stage('remedio') === 'codigo');

use(1.9, -6.8); check('recado lido', last('doc')[0] === 'recado');
use(-5, -7); check('porta da farmácia continua travada', !sid('porta_farmacia').open);
use(-3, -6.8); check('teclado abre na tela de quem usou', last('pz').len === 4 && last('pz').code === undefined);
g.action(p, { k: 'pz', v: '1234' }); check('código errado', last('pzr') === false && !sid('porta_farmacia').open);
g.action(p, { k: 'pz', v: '7891' }); step({}, 2); check('código certo abre a porta', last('pzr') === true && sid('porta_farmacia').open && stage('remedio') === 'armario');
use(-4.5, -16.2); check('antibiótico no armário', M.state.items.has('antibiotico') && stage('remedio') === 'entregar');

c.god = false; c.dead = true; p.respawn = .1; step({}, 10); check('morrer não reinicia: volta no ponto de volta', g.state === 'play' && p.alive && Math.abs(p.char.z + 3.5) < 3 && M.state.items.has('antibiotico'));
const S2 = new StoryState(JSON.parse(JSON.stringify(M.state))); check('estado sobrevive a virar texto (jogo salvo)', JSON.stringify(S2) === JSON.stringify(M.state) && S2.items.has('antibiotico'));
const c2 = p.char; c2.x = -2.6; c2.z = -2; step({}, 2); g.interaction.interact(p); step({}, 2); say('Cuida'); say('Até logo'); check('entregar termina o capítulo', g.state === 'win' && M.state.quests.get('remedio').done);

{ // servidor: quem volta logo continua; outra fase recomeça; com gente dentro, não troca
  const h = makeGame('piloto'), G = h.g; G.mode.state.flags.add('x'); G.leave(h.p); for (let i = 0; i < 60; i++) G.tick(1 / 30);
  const q = G.join({ emit() { } }, 'Volta', 'piloto'); check('quem cai e volta continua a história', G.mode.state.flags.has('x'));
  G.join({ emit() { } }, 'Outro', 'galpao'); check('com gente jogando a fase não muda', G.levelName === 'piloto'); for (const z of [...G.players.values()]) G.leave(z);
  G.join({ emit() { } }, 'Ação', 'galpao'); check('com a partida vazia a fase escolhida vale', G.levelName === 'galpao' && G.mode.id === 'acao');
}
done();

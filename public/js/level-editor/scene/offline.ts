// Rede, áudio e efeitos do jogo, desligados. No editor de níveis o import map aponta net.js, audio.js e effects.js para cá:
// os módulos de mundo importam essas funções, mas só as usam durante a partida.
const none = () => {};
export const view = { x: 0, z: 0 }, pred = { x: 0, z: 0 }, vOff = { x: 0, z: 0 }, sock = { on: none, emit: none }, joined = false, timeOff = 0, teamKills = 0, setRoster = none;
export const initAudio = none, boom = none, engineSound = none, dv = () => 1e9, pv = () => 0;
export const sparks = none, bloodFx = none, tracer = none, particle = none, decal = none, ICHOR = '#5a7a2a', puff = none, muzzleFx = none, ringFx = none, splashFx = none, plopFx = none, bubbleFx = none, waterFall = none, landFx = none, casingFx = none, label = none, impactFx = none, explodeFx = none, destroyFx = none, addPickup = none, throwMesh = none, rockFx = none;

// Constantes globais do jogo.
export const TICK = 30;                 // simulações por segundo no servidor
export const W = 36, D = 160;           // tamanho da área jogável do galpão
export const G = 20;                    // gravidade (m/s²)
export const GR = 4.5, GMAX = 13;       // raio da explosão da granada e alcance máximo do arremesso
export const START = { x: 0, z: 73 };   // ponto de entrada padrão
export const MAX_PLAYERS = 8;
export const ZONES = [
  { n: 'Depósito', z0: 80, z1: 40 }, { n: 'Mercado', z0: 40, z1: 0 },
  { n: 'Garagem', z0: 0, z1: -40 }, { n: 'Doca de carga', z0: -40, z1: -80 }];

// fogo amigo: quanto do dano da bala vale em quem é do mesmo lado (p = esquadrão, e = inimigos). 0 desliga.
export const FRIENDLY_FIRE = { p: .5, e: 1 };

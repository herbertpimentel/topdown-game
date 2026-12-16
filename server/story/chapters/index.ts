// Capítulos da história. Um capítulo novo: uma pasta com os dados (veja piloto/) e uma linha aqui.
// O roteiro fica no servidor de propósito: /shared é baixado pelo navegador e entregaria as respostas dos enigmas.
import piloto from './piloto/index.js';
import capitulo2 from './capitulo2/index.js';
import capitulo3 from './capitulo3/index.js';
import capitulo4 from './capitulo4/index.js';
import capitulo5 from './capitulo5/index.js';
import capitulo6 from './capitulo6/index.js';

export const CHAPTERS = { piloto, capitulo2, capitulo3, capitulo4, capitulo5, capitulo6 };
export const NEXT_CHAPTER = { piloto: 'capitulo2', capitulo2: 'capitulo3', capitulo3: 'capitulo4', capitulo4: 'capitulo5', capitulo5: 'capitulo6' };

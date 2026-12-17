// Projeto aberto nesta página (?project=<id>); vazio na biblioteca do motor. A IDE, os editores e o jogo leem daqui.
export const PROJECT = new URLSearchParams(globalThis.location?.search || '').get('project') || '';
// acrescenta o projeto a um endereço
export const withProject = url => PROJECT ? `${url}${url.includes('?') ? '&' : '?'}project=${encodeURIComponent(PROJECT)}` : url;
export const projectApi = (path = '') => `/api/projects/${encodeURIComponent(PROJECT)}${path}`;

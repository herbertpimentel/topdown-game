// Base da IDE: conversa com o servidor, avisos, confirmação e o documento em edição com proteção contra perder alterações.
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { CircleCheck, CircleX, X } from 'lucide-react';
import { projectApi } from '/js/core/project.js';
import { Modal } from '../components/modal';

export async function api(url: string, method = 'GET', body?: any) {
  const r = await fetch(url, { method, cache: 'no-store', headers: { 'X-Editor': '1', ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body && JSON.stringify(body) }), data = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(data.error || `O servidor respondeu ${r.status}.`), { status: r.status }); return data;
}
export const docUrl = (kind: string, id: string) => projectApi(`/${kind}/${encodeURIComponent(id)}`);

/* ---------- avisos e confirmação ---------- */
type Ask = { title: string; text: string; action: string; danger?: boolean; done: (ok: boolean) => void };
let ui: { toasts: { id: number; text: string; bad: boolean }[]; ask: Ask | null } = { toasts: [], ask: null }, n = 0; const subs = new Set<() => void>();
const put = (p: Partial<typeof ui>) => { ui = { ...ui, ...p }; subs.forEach(f => f()); };
const dismiss = (id: number) => put({ toasts: ui.toasts.filter(t => t.id !== id) });
export function toast(text: string, bad = false) { const id = ++n; put({ toasts: [...ui.toasts.slice(-3), { id, text, bad }] }); setTimeout(() => dismiss(id), bad ? 8000 : 3500); }
export const ask = (o: Omit<Ask, 'done'>) => new Promise<boolean>(ok => put({ ask: { ...o, done: v => { put({ ask: null }); ok(v); } } }));
// roda e avisa se falhar; devolve se deu certo
export const attempt = async (what: string, f: () => Promise<any>) => { try { await f(); return true; } catch (e) { toast(`${what}: ${(e as Error).message}`, true); return false; } };
export function Feedback() {
  const s = useSyncExternalStore(f => { subs.add(f); return () => subs.delete(f); }, () => ui), a = s.ask;
  return <>{a && <Modal title={a.title} close={() => a.done(false)}><p className="modal-text">{a.text}</p><footer><button type="button" className="btn" onClick={() => a.done(false)}>Cancelar</button><button type="button" className={'btn ' + (a.danger ? 'danger solid' : 'primary')} onClick={() => a.done(true)}>{a.action}</button></footer></Modal>}
    <div className="toasts" role="status" aria-live="polite">{s.toasts.map(t => <div key={t.id} className={'toast ' + (t.bad ? 'error' : 'ok')}>{t.bad ? <CircleX size={15}/> : <CircleCheck size={15}/>}<span>{t.text}</span><button type="button" className="mini" aria-label="Fechar" onClick={() => dismiss(t.id)}><X size={13}/></button></div>)}</div></>;
}

/* ---------- documento em edição ---------- */
let pending: { name: string; save: () => Promise<any> } | null = null;
// antes de trocar de tela ou de arquivo
export async function canLeave() { if (!pending) return true; const ok = await ask({ title: 'Descartar alterações?', text: `"${pending.name}" tem alterações que não foram salvas.`, action: 'Descartar', danger: true }); if (ok) pending = null; return ok; }
addEventListener('beforeunload', e => { if (pending) { e.preventDefault(); e.returnValue = ''; } });
addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); (document.activeElement as HTMLElement)?.blur(); setTimeout(() => pending?.save()); } });

// abre kind/id do projeto. block: parte com JSON pela metade, que conta como alteração e impede salvar
export function useDoc(kind: string, id: string, onSaved: (reply: any) => void) {
  const [doc, setDoc] = useState<any>(null), [saved, setSaved] = useState<any>(null), [error, setError] = useState(''), [busy, setBusy] = useState(false), now = useRef<any>(null), [blocked, setBlocked] = useState<string[]>([]); now.current = doc;
  useEffect(() => { let gone = false; api(docUrl(kind, id)).then(d => { if (!gone) { setDoc(d); setSaved(d); } }, e => { if (!gone) setError(e.message); }); return () => { gone = true; pending = null; }; }, [kind, id]);
  const save = useCallback(async () => {
    if (blocked.length) { toast(`JSON inválido em ${blocked.join(', ')}. Corrija para salvar.`, true); return; }
    const d = now.current; setBusy(true); await attempt('Não foi possível salvar', async () => { const r = await api(docUrl(kind, id) + '?overwrite=true', 'PUT', d); setSaved(d); toast('Salvo'); onSaved(r); }); setBusy(false);
  }, [kind, id, onSaved, blocked]);
  const dirty = !!doc && (doc !== saved || blocked.length > 0); pending = dirty ? { name: doc.name, save } : null;
  const patch = useCallback((p: any) => setDoc((d: any) => { const next = { ...d, ...p }; for (const k in next) if (next[k] === undefined) delete next[k]; return next; }), []);
  const block = useCallback((what: string, on: boolean) => setBlocked(b => b.includes(what) === on ? b : on ? [...b, what] : b.filter(x => x !== what)), []);
  return { doc, patch, dirty, busy, save, error, block };
}

export const ago = (ms: number) => {
  const s = (Date.now() - ms) / 1000, f = new Intl.RelativeTimeFormat('pt-BR', { numeric: 'auto' });
  return s < 60 ? 'agora há pouco' : s < 3600 ? f.format(-Math.round(s / 60), 'minute') : s < 86400 ? f.format(-Math.round(s / 3600), 'hour') : s < 2592000 ? f.format(-Math.round(s / 86400), 'day') : new Date(ms).toLocaleDateString('pt-BR');
};
export const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

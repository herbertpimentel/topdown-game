import { useEffect, useRef, useState } from 'react';

const show = (v: any) => v === undefined || v === null || v === '' ? '' : typeof v === 'number' ? String(Math.round(v * 1000) / 1000) : String(v);
// número: arrastar o rótulo muda o valor; setas somam um passo (Shift: dez)
export function NumberField({ label, value, onChange, step = .1, min = -Infinity, max = Infinity, unit, axis, placeholder, disabled }: { label: string; value: any; onChange: (v: number | undefined) => void; step?: number; min?: number; max?: number; unit?: string; axis?: string; placeholder?: string; disabled?: boolean }) {
  const [draft, setDraft] = useState<string | null>(null), drag = useRef<{ x: number; v: number } | null>(null), fix = (v: number) => Math.max(min, Math.min(max, Math.round(v / step) * step)), cancel = useRef(false);
  const commit = () => { if (draft === null || cancel.current) { cancel.current = false; setDraft(null); return; } const t = draft.trim().replace(',', '.'), v = Number(t); setDraft(null); if (t === '') { if (value !== undefined && placeholder !== undefined) onChange(undefined); } else if (Number.isFinite(v) && v !== value) onChange(Math.max(min, Math.min(max, v))); };
  const bump = (d: number) => { setDraft(null); onChange(fix((Number(value ?? placeholder) || 0) + d)); };
  return <label className={'num' + (axis ? ' axis-' + axis : '') + (disabled ? ' off' : '')}><span onPointerDown={e => { if (disabled) return; e.preventDefault(); drag.current = { x: e.clientX, v: Number(value ?? placeholder) || 0 }; e.currentTarget.setPointerCapture(e.pointerId); }} onPointerMove={e => { const d = drag.current; if (!d) return; const n = Math.round((e.clientX - d.x) / 4); if (n) { d.x += n * 4; d.v += n * step * (e.shiftKey ? 10 : 1); onChange(fix(d.v)); } }} onPointerUp={() => { drag.current = null; }} onClick={e => e.preventDefault()}>{label}</span>
    <input inputMode="decimal" disabled={disabled} value={draft ?? show(value)} placeholder={placeholder} onFocus={e => e.target.select()} onChange={e => setDraft(e.target.value)} onBlur={commit} onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') { cancel.current = true; e.currentTarget.blur(); } if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); bump((e.key === 'ArrowUp' ? 1 : -1) * step * (e.shiftKey ? 10 : 1)); } }}/>{unit && <em>{unit}</em>}</label>;
}
export function TextField({ label, value, onChange, hint, placeholder }: { label: string; value: any; onChange: (v: string) => void; hint?: string; placeholder?: string }) {
  const [draft, setDraft] = useState<string | null>(null), drop = useRef(false);
  return <label className="field"><span>{label}</span><input value={draft ?? show(value)} placeholder={placeholder || hint} title={hint} onChange={e => setDraft(e.target.value)} onBlur={() => { if (draft !== null && draft !== show(value) && !drop.current) onChange(draft.trim()); drop.current = false; setDraft(null); }} onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') { drop.current = true; e.currentTarget.blur(); } }}/></label>;
}
export function ColorField({ label, value, onChange }: { label: string; value: any; onChange: (v: string | undefined) => void }) {
  return <div className="field"><span>{label}</span><div className="color"><input type="color" aria-label={label} value={/^#[0-9a-f]{6}$/i.test(value) ? value : '#888888'} onChange={e => onChange(e.target.value)}/><code>{value || 'padrão'}</code>{value && <button type="button" className="mini" onClick={() => onChange(undefined)}>limpar</button>}</div></div>;
}
export function SelectField({ label, value, options, onChange }: { label: string; value: any; options: any[][]; onChange: (v: any) => void }) {
  const i = options.findIndex(([v]) => v === value || (v === '' && value === undefined)), odd = i < 0;
  return <label className="field"><span>{label}</span><select value={odd ? 'x' : i} onChange={e => { const v = options[Number(e.target.value)][0]; onChange(v === '' ? undefined : v); }}>{odd && <option value="x" disabled>{typeof value === 'object' ? 'personalizado' : String(value)}</option>}{options.map(([, n], j) => <option key={j} value={j}>{n}</option>)}</select></label>;
}
export const Toggle = ({ label, on, onChange }: { label: string; on: boolean; onChange: (v: boolean) => void }) => <label className="field toggle"><span>{label}</span><input type="checkbox" role="switch" checked={on} onChange={e => onChange(e.target.checked)}/></label>;
export function Section({ title, children, start = true }: { title: string; children: React.ReactNode; start?: boolean }) { return <details className="section" open={start}><summary>{title}</summary><div className="section-body">{children}</div></details>; }
// edição direta do JSON das opções: cobre o que não tem campo próprio
export function JsonField({ value, onChange }: { value: any; onChange: (v: any) => void }) {
  const text = JSON.stringify(value, null, 2), [draft, setDraft] = useState(text), [error, setError] = useState(''); useEffect(() => { setDraft(text); setError(''); }, [text]);
  const apply = () => { if (draft === text) return; try { const v = JSON.parse(draft); if (!v || typeof v !== 'object' || Array.isArray(v)) throw new Error('precisa ser um objeto { }'); setError(''); onChange(v); } catch (e) { setError((e as Error).message); } };
  return <div className="json"><textarea spellCheck={false} rows={Math.min(14, draft.split('\n').length + 1)} aria-label="Opções em JSON" value={draft} onChange={e => setDraft(e.target.value)} onBlur={apply}/>{error && <p className="error" role="alert">JSON inválido: {error}</p>}</div>;
}

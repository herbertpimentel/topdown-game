// Janela modal e nome de arquivo a partir de um título: servem ao editor de níveis e à IDE.
import { useEffect, useRef } from 'react';
import { X } from 'lucide-react';

export function Modal({ title, children, close, className = '' }: { title: string; children: React.ReactNode; close: () => void; className?: string }) {
  const ref = useRef<HTMLDialogElement>(null); // showModal foca o primeiro botão, que é o de fechar: o foco vai para o campo ou, sem campo, para a primeira ação
  useEffect(() => { const d = ref.current!; d.showModal(); d.querySelector<HTMLElement>('header ~ * :is(input, textarea, select), header ~ :is(input, textarea, select), footer button')?.focus(); }, []);
  return <dialog ref={ref} className={'modal ' + className} aria-label={title} onCancel={e => { e.preventDefault(); close(); }} onMouseDown={e => { if (e.target === ref.current) close(); }}><div className="modal-in"><header><h2>{title}</h2><button type="button" className="mini" aria-label="Fechar" onClick={close}><X size={16}/></button></header>{children}</div></dialog>;
}
export const slug = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 80);

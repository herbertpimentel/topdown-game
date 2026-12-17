import { useEffect, useRef } from 'react';
import { Maximize, RotateCcw, RotateCw } from 'lucide-react';
import { store } from '../editor';
import { Tool } from './toolbar';

// Navegador de eixos: mostra para onde a câmera olha. Arrastar gira o mundo; clicar num eixo olha a partir dele.
const AXES = [['X', 1, 0, 0, 90, 89], ['Y', 0, 1, 0, 0, 0], ['Z', 0, 0, 1, 0, 89], ['', -1, 0, 0, -90, 89], ['', 0, 0, -1, 180, 89]] as const, R = 33;
export function Navigator() {
  const svg = useRef<SVGSVGElement>(null), drag = useRef<{ x: number; y: number; moved: boolean; axis: number } | null>(null);
  useEffect(() => {
    const v = store.viewport; if (!v) return;
    v.onCamera = (m: any) => {
      const e = m.elements; if (!svg.current) return;
      const P = AXES.map(([, x, y, z], i) => ({ i, x: (e[0] * x + e[4] * y + e[8] * z) * R, y: -(e[1] * x + e[5] * y + e[9] * z) * R, z: e[2] * x + e[6] * y + e[10] * z })).sort((a, b) => a.z - b.z);
      for (const p of P) { const g = svg.current.querySelector(`[data-axis="${p.i}"]`)!; g.querySelector('line')?.setAttribute('x2', String(p.x)); g.querySelector('line')?.setAttribute('y2', String(p.y)); g.querySelector('.knob')!.setAttribute('transform', `translate(${p.x} ${p.y})`); (g as SVGElement).style.opacity = String(p.z < -.3 ? .55 : 1); svg.current.append(g); }
    };
    v.invalidate(); return () => { v.onCamera = null; };
  }, []);
  return <div className="navigator">
    <svg ref={svg} viewBox="-46 -46 92 92" role="img" aria-label="Orientação da câmera. Arraste para girar o mundo" onPointerDown={e => { const g = (e.target as Element).closest('.knob')?.parentElement; drag.current = { x: e.clientX, y: e.clientY, moved: false, axis: g ? Number(g.dataset.axis) : -1 }; e.currentTarget.setPointerCapture(e.pointerId); }}
      onPointerMove={e => { const d = drag.current; if (!d) return; const dx = e.clientX - d.x, dy = e.clientY - d.y; if (!d.moved && Math.hypot(dx, dy) < 3) return; d.moved = true; d.x = e.clientX; d.y = e.clientY; store.viewport?.orbitBy(dx, dy); }}
      onPointerUp={() => { const d = drag.current; drag.current = null; if (!d || d.moved || d.axis < 0) return; const [, , y, , yaw, tilt] = AXES[d.axis]; if (y) store.setView({ camera: 'top' }); else store.viewport?.lookFrom(yaw, tilt); }}>
      <circle r="44" className="nav-disc"/>
      {AXES.map(([n, x, y], i) => <g key={i} data-axis={i} className={'nav-' + (x ? 'x' : y ? 'y' : 'z') + (n ? '' : ' back')}>{n && <line x1="0" y1="0"/>}<g className="knob"><circle r={n ? 9.5 : 6}/>{n && <text dy="3.6">{n}</text>}</g></g>)}
    </svg>
    <div className="nav-tools"><Tool icon={RotateCcw} label="Girar o mundo à esquerda" hot="," onClick={() => store.viewport?.turnView(-45)}/><Tool icon={Maximize} label="Enquadrar tudo" onClick={() => store.viewport?.focus([])}/><Tool icon={RotateCw} label="Girar o mundo à direita" hot="." onClick={() => store.viewport?.turnView(45)}/></div>
  </div>;
}

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Download, LoaderCircle } from 'lucide-react';
import { ExcelIcon } from './ExcelIcon';
import { PdfIcon } from './PdfIcon';
import './excel-download-button.css';

type Phase = 'idle' | 'pending' | 'success';

export type DownloadButtonProps = { disabled?: boolean; onDownload: () => Promise<boolean>; variant?: 'compact' | 'tile' };

export function ReportDownloadButton({ disabled, onDownload, variant = 'compact', format }: DownloadButtonProps & { format: 'excel' | 'pdf' }) {
  const label = format === 'pdf' ? 'PDF' : 'Excel';
  const [phase, setPhase] = useState<Phase>('idle'), [message, setMessage] = useState('');
  const slot = useRef<HTMLSpanElement>(null), active = useRef(true), locked = useRef(false);
  const reset = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => {
    active.current = true;
    return () => { active.current = false; clearTimeout(reset.current); };
  }, []);
  useLayoutEffect(() => {
    const element = slot.current;
    if (!element || variant === 'tile') return;
    // Match a taller neighbouring send button without moving it during the morph.
    const fit = () => element.style.setProperty('--excel-compact-size', `${element.getBoundingClientRect().height}px`);
    fit(); const observer = new ResizeObserver(fit); observer.observe(element);
    return () => observer.disconnect();
  }, [variant]);
  async function download() {
    if (disabled || locked.current) return;
    locked.current = true; clearTimeout(reset.current); reset.current = undefined;
    setPhase('pending'); setMessage(`Generando ${label}…`);
    try {
      const completed = await onDownload();
      if (!active.current) return;
      if (!completed) { setPhase('idle'); setMessage(`No se completó la descarga de ${label}.`); return; }
      setPhase('success'); setMessage(`Descarga de ${label} iniciada.`);
      reset.current = setTimeout(() => {
        if (active.current) { setPhase('idle'); setMessage(''); }
        reset.current = undefined; locked.current = false;
      }, 1600);
    } catch {
      if (active.current) { setPhase('idle'); setMessage(`No se pudo preparar el ${label}. Inténtalo de nuevo.`); }
    } finally {
      if (!active.current || !reset.current) locked.current = false;
    }
  }
  return <span className={`excel-download-slot${variant === 'tile' ? ' excel-download-tile' : ''}${format === 'pdf' ? ' pdf-download-slot' : ''}`} data-download-format={format} ref={slot}>
    <button type="button" className="button button-outline excel-download-button excel-morph-button" data-download-phase={phase}
      aria-label={phase === 'pending' ? `Generando ${label}…` : phase === 'success' ? `Descarga de ${label} iniciada` : `Descargar ${label}`}
      aria-busy={phase === 'pending'}
      title={phase === 'pending' ? `Generando ${label}…` : phase === 'success' ? 'Descarga iniciada' : `Descargar ${label}`}
      disabled={disabled || phase !== 'idle'} onClick={() => void download()}>
      <span className="excel-morph-content" key={phase} aria-hidden="true">{phase === 'idle' ? <>{format === 'pdf' ? <PdfIcon size={variant === 'tile' ? 48 : 20}/> : <ExcelIcon/>}<span className="excel-download-glyph"><Download size={18}/></span></> : phase === 'pending' ? <LoaderCircle size={23} className="excel-morph-spinner"/> :
        <svg className="excel-morph-check" width="25" height="25" viewBox="0 0 24 24" fill="none"><path d="m5 12 4 4L19 6" pathLength="1" stroke="currentColor" strokeWidth="2.7" strokeLinecap="round" strokeLinejoin="round"/></svg>}
      </span>
    </button>
    <span className="sr-only" role="status" aria-live="polite" aria-atomic="true">{message}</span>
  </span>;
}

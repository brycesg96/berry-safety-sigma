import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Send } from 'lucide-react';
import './inspection-send-button.css';

export function InspectionSendButton({ disabled, onOpen, onPendingChange }: { disabled?: boolean; onOpen: () => void; onPendingChange: (pending: boolean) => void }) {
  const [origin, setOrigin] = useState<{ left: number; top: number; width: number; height: number } | null>(null);
  const plane = useRef<HTMLSpanElement>(null), button = useRef<HTMLButtonElement>(null), locked = useRef(false), active = useRef(true);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const open = useRef(onOpen), pending = useRef(onPendingChange); open.current = onOpen; pending.current = onPendingChange;
  const finish = useCallback(() => {
    if (!active.current || !locked.current) return;
    clearTimeout(timer.current); locked.current = false;
    setOrigin(null); pending.current(false); open.current();
  }, []);
  useEffect(() => {
    active.current = true;
    return () => { active.current = false; clearTimeout(timer.current); if (locked.current) pending.current(false); };
  }, []);
  function start() {
    if (disabled || locked.current) return;
    button.current?.focus({ preventScroll: true });
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || !plane.current) { open.current(); return; }
    const { left, top, width, height } = plane.current.getBoundingClientRect();
    locked.current = true; pending.current(true); setOrigin({ left, top, width, height });
    timer.current = setTimeout(finish, 620);
  }
  // aria-disabled retains the dialog return target; locked blocks repeat activation.
  return <>
    <button type="button" ref={button} className="button button-primary inspection-send-button" data-send-phase={origin ? 'flying' : 'idle'}
      disabled={disabled} aria-disabled={disabled || !!origin} aria-busy={!!origin} onClick={start}>
      Enviar inspección<span className="inspection-send-plane" ref={plane} aria-hidden="true" style={origin ? { opacity: 0 } : undefined}><Send size={17}/></span>
    </button>
    <span className="sr-only" role="status" aria-live="polite">{origin ? 'Abriendo opciones de envío…' : ''}</span>
    {origin && createPortal(<span className="inspection-send-flight" aria-hidden="true" style={origin} onAnimationEnd={event => { if (event.target === event.currentTarget) finish(); }}><Send size={17}/></span>, document.body)}
  </>;
}

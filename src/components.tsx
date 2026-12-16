import { useEffect, useId, useRef } from 'react';
import type { ReactNode } from 'react';
import { X, ShieldCheck, Check, ChevronDown, LockKeyhole } from 'lucide-react';

export function Brand({ dark = false }: { dark?: boolean }) {
  return <div className={`brand ${dark ? 'brand-dark' : ''}`}><div className="brand-symbol"><ShieldCheck size={25} strokeWidth={1.6} /></div><div><span>berry<span className="brand-dot">.</span></span><small>SAFETY WORKSPACE</small></div></div>;
}
export function Field({ label, labelAction, required, error, hint, children, className = '' }: { label: string; labelAction?: ReactNode; required?: boolean; error?: string; hint?: string; children: (props: { id: string; 'aria-invalid': boolean; 'aria-required'?: boolean; 'aria-describedby'?: string }) => ReactNode; className?: string }) {
  const id = useId();
  const title = <label id={`${id}-label`} htmlFor={id}>{label}{required && <span className="required" aria-hidden="true">*</span>}</label>;
  return <div className={`field ${className} ${error ? 'field-error' : ''}`}>{labelAction ? <div className="field-label-row">{title}{labelAction}</div> : title}{children({ id, 'aria-invalid': !!error, 'aria-required': required || undefined, 'aria-describedby': error || hint ? `${id}-hint` : undefined })}{(error || hint) && <span id={`${id}-hint`} className={error ? 'error-message' : 'field-hint'}>{error || hint}</span>}</div>;
}
export function LockedEmailField({ label, value, required, error }: { label: string; value: string; required?: boolean; error?: string }) {
  return <Field label={label} required={required} error={error}>{props => <div className="input-icon locked-email-control"><LockKeyhole size={16} aria-hidden="true"/><input {...props} type="email" value={value} readOnly aria-readonly="true" title="Correo del responsable. No se puede editar."/></div>}</Field>;
}
export function SectionTitle({ icon, title, subtitle }: { icon: ReactNode; title: string; subtitle?: string }) {
  return <div className="section-title"><div className="section-icon">{icon}</div><div><h3>{title}</h3>{subtitle && <p>{subtitle}</p>}</div></div>;
}
export function Badge({ severity }: { severity: 'alta' | 'media' | 'baja' }) {
  return <span className={`severity-badge severity-${severity}`}><span />{severity === 'alta' ? 'Alta' : severity === 'media' ? 'Media' : 'Baja'}</span>;
}
export function Modal({ title, titleIcon, children, onClose, wide = false, className = '' }: { title: string; titleIcon?: ReactNode; children: ReactNode; onClose: () => void; wide?: boolean; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const backdropPress = useRef(false);
  const closeRef = useRef(onClose); closeRef.current = onClose;
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const oldOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    ref.current?.focus({ preventScroll: true });
    function keydown(e: KeyboardEvent) {
      const dialogs = document.querySelectorAll('[role="dialog"][aria-modal="true"]');
      if (dialogs[dialogs.length - 1] !== ref.current) return;
      if (e.key === 'Escape') closeRef.current();
      if (e.key === 'Tab') {
        const focusable = [...(ref.current?.querySelectorAll<HTMLElement>('button, input, textarea, select, a[href], summary, [tabindex]') || [])].filter(element => {
          if (element.tabIndex < 0 || element.matches(':disabled') || element.closest('[inert]') || !element.getClientRects().length || getComputedStyle(element).visibility !== 'visible' || element.checkVisibility?.() === false) return false;
          for (let parent = element.parentElement; parent; parent = parent.parentElement) {
            if (parent.tagName === 'DETAILS' && !parent.hasAttribute('open') && element.closest('summary')?.parentElement !== parent) return false;
          }
          return true;
        });
        if (!focusable?.length) return;
        const first = focusable[0], last = focusable[focusable.length - 1];
        if (e.shiftKey && (document.activeElement === first || document.activeElement === ref.current)) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && (document.activeElement === last || document.activeElement === ref.current)) { e.preventDefault(); first.focus(); }
      }
    }
    document.addEventListener('keydown', keydown);
    return () => { document.body.style.overflow = oldOverflow; document.removeEventListener('keydown', keydown); previous?.focus({ preventScroll: true }); };
  }, []);
  return <div className="modal-backdrop" onPointerDown={e => { backdropPress.current = e.target === e.currentTarget; }} onClick={e => { if (e.target === e.currentTarget && backdropPress.current) onClose(); }}><div ref={ref} tabIndex={-1} className={['modal', wide && 'modal-wide', className].filter(Boolean).join(' ')} role="dialog" aria-modal="true" aria-labelledby={titleId}><div className="modal-header">{titleIcon}<h2 id={titleId}>{title}</h2><button className="icon-button" aria-label="Cerrar ventana" onClick={onClose}><X size={20} /></button></div>{children}</div></div>;
}
export function Stepper({ step, names, onStep }: { step: number; names: string[]; onStep: (index: number) => void }) {
  return <nav className="stepper" aria-label="Pasos de la inspección"><span className="stepper-progress" aria-hidden="true"><span style={{ transform: `scaleX(${(step + 1) / names.length})` }}/></span>{names.map((name, i) => <button type="button" key={name} title={name} onClick={() => onStep(i)} className={`step ${step === i ? 'step-active' : ''} ${i < step ? 'step-complete' : ''}`} aria-current={step === i ? 'step' : undefined}><span className="step-number">{i < step ? <Check size={15} strokeWidth={2.5} /> : `0${i + 1}`}</span><span className="step-label">{name}</span>{i === step && <ChevronDown className="step-chevron" size={13} />}</button>)}<div className="stepper-current" aria-hidden="true"><strong>{names[step]}</strong><span>Paso {step + 1} de {names.length}</span></div></nav>;
}

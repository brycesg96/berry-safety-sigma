import { Check, FileText, LoaderCircle, ShieldCheck } from 'lucide-react';
import { useLayoutEffect, useRef } from 'react';
import './operation-card.css';

/** Progress reflects the operation's real stages; animation never advances it. */
export function OperationCard({ title, description, steps, activeStep = 0, preview = false }: { title: string; description: string; steps: readonly string[]; activeStep?: number; preview?: boolean }) {
  return <div className="operation-card" role="status" aria-live="polite" aria-atomic="true">
    <span className="operation-announcement">{title}. {steps[activeStep]}</span>
    <div aria-hidden="true">
      <div className="operation-card-heading"><span className="operation-emblem"><ShieldCheck size={24} strokeWidth={1.6}/></span><div><span className="operation-eyebrow">Berry Safety</span><h3>{title}</h3></div></div>
      <ol className="operation-steps">{steps.map((step, index) => <li key={index} className={index < activeStep ? 'is-complete' : index === activeStep ? 'is-current' : 'is-waiting'}><span className="operation-step-icon">{index < activeStep ? <Check size={16}/> : index === activeStep ? <LoaderCircle size={18} className="operation-spinner"/> : <span>{index + 1}</span>}</span><span>{step}</span>{index < activeStep && <small>Listo</small>}</li>)}</ol>
      {preview && <div className="operation-preview"><FileText size={28} strokeWidth={1.3}/><div><span/><span/><span/></div></div>}
      <p className="operation-description">{description}</p>
    </div>
  </div>;
}

const sendingSteps = ['Preparando el informe', 'Solicitando el envío', 'Comprobando el resultado'] as const;
export function SendProgress({ stage }: { stage: number }) {
  const root = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => { root.current?.closest<HTMLElement>('[role="dialog"]')?.focus({ preventScroll: true }); }, []);
  return <div ref={root}><OperationCard title="Enviando tu inspección" description="La confirmación aparecerá al terminar. Puedes mantener esta ventana abierta." steps={sendingSteps} activeStep={stage}/></div>;
}

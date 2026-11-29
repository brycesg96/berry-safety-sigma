import { useEffect, useRef } from 'react';
import { ArrowDownRight, ArrowRight, ArrowUpRight, Check, CheckCheck, ClipboardCheck, FileCheck2, FireExtinguisher, HeartHandshake, Leaf, LogIn, ShieldCheck, Sparkles, Upload } from 'lucide-react';
import type { SafetyKind } from './safety-documents';
import { SAFETY_LABELS } from './safety-documents';
import { YO_SEGURO_FUNCTIONS } from './yo-seguro-functions';
import type { YoSeguroModule } from './yo-seguro-functions';
import './safety-home.css';

/** An illustration of the workflow, never a simulated record or dashboard. */
export function SafetyScene({ selected = ['ATS', 'PETAR', 'CHECKLIST'], ready = false }: { selected?: SafetyKind[]; ready?: boolean }) {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let cancelled = false, dispose: (() => void) | undefined;
    void import('./safety-scene-motion').then(({ installSafetySceneMotion }) => {
      if (!cancelled && root.current) dispose = installSafetySceneMotion(root.current);
    }).catch(() => { /* The complete illustration is visible without motion. */ });
    return () => { cancelled = true; dispose?.(); };
  }, []);
  return <div className="safety-scene" ref={root} aria-hidden="true">
    <div className="safety-scene-halo"/>
    <div className="safety-scene-frame">
      <div className="safety-scene-top"><span><ShieldCheck size={18}/>berry.</span><small>YO SEGURO</small><i/></div>
      <div className="safety-scene-caption"><span>Un buen día empieza</span><strong>con un trabajo seguro.</strong></div>
      <div className="safety-scene-papers">{(['ATS', 'PETAR', 'CHECKLIST'] as const).map((kind, index) => <div className={`safety-scene-paper safety-scene-paper-${index}${selected.includes(kind) ? ' is-selected' : ''}`} key={kind}>
        <span className="safety-scene-paper-icon">{kind === 'ATS' ? <ShieldCheck size={24}/> : kind === 'PETAR' ? <FileCheck2 size={24}/> : <ClipboardCheck size={24}/>}</span>
        <strong>{SAFETY_LABELS[kind]}</strong><span className="safety-scene-lines"><i/><i/><i/></span><span className="safety-scene-paper-check"><Check size={12}/></span>
      </div>)}</div>
      <div className="safety-scene-bottom"><span><ShieldCheck size={15}/>{ready ? 'Listo para enviar' : 'Cada tarea cuenta'}</span><span>Tu seguridad, primero<Leaf size={13}/></span></div>
    </div>
    <div className="safety-scene-note safety-scene-note-top"><span><HeartHandshake size={21}/></span><div><strong>Nos cuidamos juntos.</strong><small>En cada paso, en cada tarea.</small></div></div>
    <div className="safety-scene-note safety-scene-note-bottom"><span><CheckCheck size={24}/></span><div><strong>{ready ? 'Todo preparado.' : 'Lo que haces importa.'}</strong><small>{ready ? 'Revisa y envía tus documentos.' : 'La prevención empieza contigo.'}</small></div></div>
  </div>;
}

export function SafetyWelcome({ onGuestAccess, disabled }: { onGuestAccess?: (module?: YoSeguroModule) => void; disabled: boolean }) {
  return <section className="safety-welcome" aria-label="Bienvenido a Berry Safety">
    <div className="safety-home-topline"><span className="safety-welcome-eyebrow"><span/>Un equipo. Un mismo cuidado.</span><a className="safety-home-account" href="#inicio-sesion"><LogIn size={16} aria-hidden="true"/>Mi cuenta<ArrowDownRight size={15} aria-hidden="true"/></a></div>
    <p className="safety-welcome-title">La seguridad<br/>{' '}empieza <em>contigo.</em></p>
    <p className="safety-welcome-copy">Cada aporte cuenta. Comparte tus documentos, revisa un equipo y ayuda a cuidar a quienes trabajan contigo.</p>
    {onGuestAccess && <section className="safety-home-public" aria-labelledby="safety-home-public-title">
      <header className="safety-home-public-heading"><div><span className="safety-home-kicker">PARTICIPA SIN INICIAR SESIÓN</span><h2 id="safety-home-public-title">Yo Seguro<span aria-hidden="true">.</span></h2></div><button type="button" className="safety-home-hub" disabled={disabled} onClick={() => onGuestAccess()}>Ir a Yo Seguro<ArrowUpRight size={17} aria-hidden="true"/></button></header>
      <p className="safety-home-prompt">¿Cómo quieres aportar hoy?</p>
      <div className="safety-home-functions">{YO_SEGURO_FUNCTIONS.map(module => <button type="button" key={module.id} className={`safety-home-function safety-home-function-${module.id}`} disabled={disabled} aria-label={module.accessibleName} onClick={() => onGuestAccess(module.id)}>
        <span className="safety-home-function-icon" aria-hidden="true">{module.id === 'documents' ? <Upload size={25} strokeWidth={1.6}/> : <FireExtinguisher size={27} strokeWidth={1.6}/>}</span>
        <span className="safety-home-function-copy"><span className="safety-home-function-category">{module.category}</span><strong>{module.title}</strong><span className="safety-home-function-description">{module.description}</span></span>
        <span className="safety-home-function-action">{module.action}<ArrowRight size={17} aria-hidden="true"/></span>
      </button>)}</div>
    </section>}
    <div className="safety-welcome-signature"><ShieldCheck size={15} aria-hidden="true"/>Seguridad que se construye entre todos.<span>Berry Safety · Hortifrut</span></div>
  </section>;
}

export function SafetyDocumentHelp() {
  return <section className="safety-document-help" aria-labelledby="safety-document-help-title"><div><span className="safety-help-eyebrow"><Sparkles size={15}/>Te acompañamos</span><h2 id="safety-document-help-title">Todo claro, antes de enviar.</h2><p>Resolvamos esas pequeñas dudas.</p></div><div className="safety-help-questions">
    <details><summary>¿Necesito una cuenta?<ArrowRight size={17}/></summary><p>Puedes enviar tus documentos desde Yo Seguro con tu nombre, área y lugar de trabajo. La consulta de documentos se realiza con una cuenta autorizada.</p></details>
    <details><summary>¿Puedo adjuntar varios documentos?<ArrowRight size={17}/></summary><p>Sí. Marca ATS, PETAR o Checklist y añade uno o varios archivos en cada tipo. Todos compartirán la misma actividad, Sede y Lugar de Trabajo. Se admiten PDF, JPG, PNG y WebP de hasta 10 MB por archivo y 50 archivos por envío.</p></details>
    <details><summary>¿Cómo sé que se recibieron?<ArrowRight size={17}/></summary><p>Al terminar verás tu constancia con la cantidad de documentos y la fecha y hora de recepción. Espera esa confirmación antes de salir. Si hay un problema de conexión, puedes reintentar desde el mismo formulario.</p></details>
  </div></section>;
}

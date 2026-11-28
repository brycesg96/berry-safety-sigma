import { ArrowLeft, ArrowUpRight, Check, ClipboardCheck, Eye, FileCheck2, FolderOpen, FireExtinguisher, ShieldCheck, ShowerHead } from 'lucide-react';
import { LiquidGlassSurface } from './components/ui/liquid-glass';
import './yo-seguro-hub.css';

export type YoSeguroFunction = 'hub' | 'documents' | 'review';
export function YoSeguroHub({account=false,onChoose,onBack,resumeDocuments=false}:{account?:boolean;onChoose:(view:YoSeguroFunction)=>void;onBack?:()=>void;resumeDocuments?:boolean}){
 return <section className="yo-hub" aria-label="Yo Seguro">
  {onBack&&<button type="button" className="text-button yo-hub-back" onClick={onBack}><ArrowLeft size={17}/>Volver al inicio</button>}
  <header className="yo-hub-hero liquid-glass-card"><LiquidGlassSurface tone="forest"/><div className="yo-hub-copy"><span className="yo-hub-eyebrow"><ShieldCheck size={16}/>{account?'TU ESPACIO DE SEGURIDAD':'PARTICIPA SIN CREAR UNA CUENTA'}</span><h1>Yo Seguro</h1><p className="yo-hub-lead">Tu aporte ayuda a prevenir.</p><p>Comparte tus documentos o revisa un equipo de emergencia. Elige cómo quieres participar.</p></div><div className="yo-hub-symbol" aria-hidden="true"><ShieldCheck size={96} strokeWidth={1.15}/><span><Check size={18}/></span></div></header>
  <div className="yo-hub-section-heading"><span>¿Qué quieres hacer hoy?</span><p>Todo empieza con una acción.</p></div>
  <div className="yo-hub-functions">
   <button type="button" className="yo-function-card yo-function-documents" aria-label={account?'Consultar documentos de seguridad':'Enviar documentos de seguridad'} onClick={()=>onChoose('documents')}>
    <span className="yo-function-topline"><span className="yo-function-category"><FolderOpen size={18}/>DOCUMENTOS DE SEGURIDAD</span><ArrowUpRight size={23}/></span>
    <span className="yo-function-visual yo-document-visual" aria-hidden="true"><span><ShieldCheck size={30}/><small>ATS</small></span><span><FileCheck2 size={30}/><small>PETAR</small></span><span><ClipboardCheck size={30}/><small>Checklist</small></span></span>
    <span className="yo-function-title">{account?'Documentos de Seguridad':'Envía tus documentos'}</span>
    <span className="yo-function-description">{account?'Consulta los ATS, PETAR y checklists enviados por el equipo.':'Adjunta tus ATS, PETAR o checklists y deja constancia de su envío.'}</span>
    <span className="yo-function-footer"><span>{resumeDocuments?'Continuar mi envío':account?'Consultar documentos':'Enviar documentos'}</span><ArrowUpRight size={18}/></span>
   </button>
   <button type="button" className="yo-function-card yo-function-review" aria-label="¡Yo Reviso! Inspección de Equipos de Emergencia" onClick={()=>onChoose('review')}>
    <span className="yo-function-topline"><span className="yo-function-category"><ShieldCheck size={18}/>EQUIPOS DE EMERGENCIA</span><ArrowUpRight size={23}/></span>
    <span className="yo-function-visual yo-equipment-visual" aria-hidden="true"><span><FireExtinguisher size={42} strokeWidth={1.5}/></span><span><Eye size={31} strokeWidth={1.5}/></span><span><ShowerHead size={32} strokeWidth={1.5}/></span></span>
    <span className="yo-function-title">¡Yo Reviso!</span>
    <span className="yo-function-description">Inspección de Equipos de Emergencia. Busca el código, revisa el equipo y registra lo que encontraste.</span>
    <span className="yo-function-footer"><span>Revisar un equipo</span><ArrowUpRight size={18}/></span>
   </button>
  </div>
  <p className="yo-hub-note"><ShieldCheck size={17}/>{account?'Consulta, participa y da seguimiento desde tu cuenta.':'Puedes enviar documentos e inspeccionar equipos sin iniciar sesión.'}</p>
 </section>;
}
export function YoSeguroModuleHeader({title,onBack,disabled=false}:{title:string;onBack:()=>void;disabled?:boolean}){
 return <div className="yo-module-header"><button type="button" className="text-button" disabled={disabled} onClick={onBack}><ArrowLeft size={17}/>Yo Seguro</button><span aria-hidden="true">/</span><span>{title}</span></div>;
}

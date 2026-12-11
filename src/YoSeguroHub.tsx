import { ArrowLeft, ArrowUpRight, Check, FolderOpen, FireExtinguisher, ShieldCheck } from 'lucide-react';
import { LiquidGlassSurface } from './components/ui/liquid-glass';
import { YO_SEGURO_FUNCTIONS } from './yo-seguro-functions';
import type { YoSeguroModule } from './yo-seguro-functions';
import './yo-seguro-hub.css';

export type YoSeguroFunction = 'hub' | YoSeguroModule;
export function YoSeguroHub({account=false,onChoose,onBack,resumeDocuments=false}:{account?:boolean;onChoose:(view:YoSeguroFunction)=>void;onBack?:()=>void;resumeDocuments?:boolean}){
 return <section className="yo-hub" aria-label="Yo Seguro">
  {onBack&&<button type="button" className="text-button yo-hub-back" onClick={onBack}><ArrowLeft size={17}/>Volver al inicio</button>}
  <header className="yo-hub-hero liquid-glass-card"><LiquidGlassSurface tone="forest"/><div className="yo-hub-copy"><span className="yo-hub-eyebrow"><ShieldCheck size={16}/>{account?'TU ESPACIO DE SEGURIDAD':'PARTICIPA SIN CREAR UNA CUENTA'}</span><h1>Yo Seguro</h1><p className="yo-hub-lead">Tu aporte ayuda a prevenir.</p><p>Comparte tus documentos o revisa un equipo de emergencia. Elige cómo quieres participar.</p></div><div className="yo-hub-symbol" aria-hidden="true"><ShieldCheck size={96} strokeWidth={1.15}/><span><Check size={18}/></span></div></header>
  <h2 className="yo-hub-section-heading">¿Qué quieres hacer hoy?</h2>
  <div className="yo-hub-functions">{YO_SEGURO_FUNCTIONS.map(module => <button key={module.id} type="button" className={`yo-function-card yo-function-${module.id}`} aria-label={account ? module.accountAccessibleName : module.accessibleName} onClick={() => onChoose(module.id)}>
    <span className="yo-function-visual" aria-hidden="true">{module.id === 'documents' ? <FolderOpen size={31} strokeWidth={1.6}/> : <FireExtinguisher size={32} strokeWidth={1.6}/>}</span>
    <span className="yo-function-copy">
      {module.id === 'review' && <span className="yo-function-category">{module.category}</span>}
      <span className="yo-function-title">{account ? module.accountTitle : module.title}</span>
      <span className="yo-function-description">{account ? module.accountDescription : module.description}</span>
    </span>
    <span className="yo-function-footer"><span>{module.id === 'documents' && resumeDocuments ? 'Continuar mi envío' : account ? module.accountAction : module.action}</span><ArrowUpRight size={18} aria-hidden="true"/></span>
   </button>)}</div>
  <p className="yo-hub-note"><ShieldCheck size={17}/>{account?'Consulta, participa y da seguimiento desde tu cuenta.':'Puedes enviar documentos e inspeccionar equipos sin iniciar sesión.'}</p>
 </section>;
}
export function YoSeguroModuleHeader({title,onBack,disabled=false}:{title:string;onBack:()=>void;disabled?:boolean}){
 return <div className="yo-module-header"><button type="button" className="text-button" disabled={disabled} onClick={onBack}><ArrowLeft size={17}/>Yo Seguro</button><span aria-hidden="true">/</span><span>{title}</span></div>;
}

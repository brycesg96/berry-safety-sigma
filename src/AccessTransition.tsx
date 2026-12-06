import { Component, createContext, useCallback, useContext, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode, RefObject } from 'react';
import { LoadingState } from './LoadingState';
import './access-transition.css';

type Cancel=()=>void|Promise<void>;
type Phase={cancel?:Cancel;access:boolean};
const TransitionContext=createContext<((id:string,cancel:RefObject<Phase>|null)=>void)|null>(null);
export class AccessErrorBoundary extends Component<{children:ReactNode},{failed:boolean}>{
 state={failed:false};
 static getDerivedStateFromError(){return {failed:true};}
 render(){return this.state.failed?<main className="access-load-error"><h1>No pudimos abrir esta pantalla</h1><p>Revisa tu conexión a internet y vuelve a cargar la pantalla.</p><button type="button" className="button button-primary" onClick={()=>location.reload()}>Volver a cargar</button></main>:this.props.children;}
}
export function AccessTransition({children}:{children:ReactNode}){
 const [pending,setPending]=useState<Map<string,RefObject<Phase>>>(()=>new Map());
 const [leaving,setLeaving]=useState(false),[error,setError]=useState('');
 const report=useCallback((id:string,cancel:RefObject<Phase>|null)=>setPending(previous=>{const next=new Map(previous);if(cancel)next.set(id,cancel);else next.delete(id);return next;}),[]);
 const busy=pending.size>0;
 const phases=[...pending.values()].reverse();
 const cancel=phases.find(entry=>entry.current.cancel)?.current.cancel;
 const access=phases[0]?.current.access===true;
 return <TransitionContext.Provider value={report}><div className="access-transition-content" inert={busy} aria-hidden={busy||undefined}>{children}</div><div className="access-transition-overlay" hidden={!busy}>{busy&&<LoadingState label={access?'Preparando Berry Safety…':'Preparando tu espacio de trabajo…'} layout={access?'access':'inspections'} chrome={!access} fullPage/>}{cancel&&<button type="button" className="text-button access-transition-cancel" disabled={leaving} onClick={()=>{setLeaving(true);setError('');void Promise.resolve().then(cancel).catch(problem=>setError(problem instanceof Error?problem.message:'No pudimos cerrar la sesión.')).finally(()=>setLeaving(false));}}>{leaving?'Cerrando sesión…':'Cerrar sesión en este dispositivo'}</button>}{busy&&error&&<p role="alert" className="error-message access-transition-error">{error}</p>}</div></TransitionContext.Provider>;
}
export function AccessLoadingState({onCancel,access=false}:{onCancel?:Cancel;access?:boolean}){
 const report=useContext(TransitionContext),id=useId();
 const phase=useRef<Phase>({cancel:onCancel,access});phase.current={cancel:onCancel,access};
 const fallback=useMemo(()=><LoadingState label="Preparando tu espacio de trabajo…" chrome fullPage/>,[]);
 useLayoutEffect(()=>{report?.(id,phase);return()=>report?.(id,null);},[report,id,!!onCancel,access]);
 return report?null:fallback;
}

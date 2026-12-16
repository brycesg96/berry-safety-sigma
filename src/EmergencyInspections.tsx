import { EmergencyLatestPhotos } from './EmergencyLatestPhotos';
import { emergencyIdentifierKind } from './emergency-codes';
import { EmergencyCodePicker } from './EmergencyCodePicker';
import { completeEmergencyCode, defaultEmergencyPrefix, splitEmergencyCode } from './emergency-codes';
import type { EmergencyCodePrefix } from './emergency-codes';
import { useEmergencySelection } from './useEmergencySelection';
import { NOMENCLATURES_CHANGED } from './emergency-nomenclatures';
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { ArrowLeft, ClipboardPenLine, Eye, FireExtinguisher, History, LoaderCircle, PenLine, Plus, Search, ShieldCheck, ShowerHead } from 'lucide-react';
import { Brand, Field, Modal } from './components';
import { Select } from './Select';
import { HortifrutLogo } from './HortifrutLogo';
import type { DemoAccount } from './accounts';
import { formatDate } from './model';
import { yoSeguroCatalog } from './yo-seguro';
import type { YoManagement } from './yo-seguro';
import { organizationLabel } from './organization-label';
import { EMERGENCY_STATES, emergencyCodePrefixes, emergencyStatus, emergencyYearLabel, lookupEmergency } from './emergency-equipment';
import type { EmergencyEquipment, EmergencyKind, EmergencyLookup, EmergencyReceipt } from './emergency-equipment';
import { EmergencyReviewForm, EmergencyReviewReceipt } from './EmergencyReviewForm';
import { emergencyAgentLabel, normalizeEmergencyCapacity } from './emergency-catalog-values';
import { EmergencyCatalog } from './EmergencyCatalog';
import { EmergencyHistory } from './EmergencyHistory';
import { EmergencyMonthlyHistory } from './EmergencyMonthlyHistory';
import './emergency-equipment.css';

const kinds=[{id:'extinguisher',label:'Extintores',icon:FireExtinguisher},{id:'eyewash',label:'Lavaojos',icon:Eye},{id:'shower',label:'Duchas lavaojos',icon:ShowerHead}] as const;
const kindOptions=kinds.map(({id,label,icon:Icon})=>({
 value:id,label,description:id==='extinguisher'?'Disponible':'Formato pendiente',
 icon:<span className="er-kind-icon" data-kind={id} aria-hidden="true">{id==='extinguisher'?<span className="er-agent-emblem" data-agent="PQS"/>:<Icon size={23}/>}</span>,
}));
function scrollToSection(section: HTMLElement | null){
 section?.scrollIntoView({block:'start',behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
}
function scrollToHistory(section: HTMLElement | null){
 section?.querySelector('h2')?.focus({preventScroll:true});
 scrollToSection(section);
}
const kindKey=(actorId:string)=>`berry-emergency-kind:${actorId}`;
function lastKind(actorId?:string):EmergencyKind{
 if(actorId){
  try{
   const value=localStorage.getItem(kindKey(actorId));
   return kinds.find(item=>item.id===value)?.id||'extinguisher';
  }catch{/* Storage can be unavailable in private browsing. */}
 }
 return 'extinguisher';
}
export default function EmergencyInspections({actor,admin=false,onBack,onBusyChange=()=>{}}:{actor?:DemoAccount;admin?:boolean;onBack:()=>void;onBusyChange?:(busy:boolean)=>void}){
 const[kind,setKind]=useState<EmergencyKind>(()=>lastKind(actor?.id)),[code,setCode]=useState(''),[ready,setReady]=useState<boolean|null>(null),[retry,setRetry]=useState(0),[catalog,setCatalog]=useState<YoManagement[]>([]),[catalogError,setCatalogError]=useState('');
 const[inventoryEnabled,setInventoryEnabled]=useState(false),[catalogRetry,setCatalogRetry]=useState(0);
 const[enhanced,setEnhanced]=useState(false),[managed,setManaged]=useState(false),[isPlate,setIsPlate]=useState(false);
 const[prefixes,setPrefixes]=useState<EmergencyCodePrefix[]|null>(null),[prefixLoading,setPrefixLoading]=useState(true),[prefixError,setPrefixError]=useState(''),[prefixRetry,setPrefixRetry]=useState(0);
 const[result,setResult]=useState<EmergencyLookup|null|undefined>(),[loading,setLoading]=useState(false),[error,setError]=useState(''),[refresh,setRefresh]=useState(0),[hasEdits,setHasEdits]=useState(false),[busy,setBusy]=useState(false),[historyOpen,setHistoryOpen]=useState(false);
 const[editor,setEditor]=useState<{equipment:EmergencyEquipment|null}|null>(null),[navigation,setNavigation]=useState<'back'|'change'|EmergencyKind|null>(null);
 const [panel,setPanel]=useState<'card'|'new'>('card'),[turning,setTurning]=useState(false);
 const [receipt,setReceipt]=useState<EmergencyReceipt|null>(null),[reviewVersion,setReviewVersion]=useState(0);
 const historyId=useId(),latestTitleId=useId();
 const cardRef=useRef<HTMLDivElement>(null),reviewRef=useRef<HTMLDivElement>(null),receiptRef=useRef<HTMLDivElement>(null);
 const resultsRef=useRef<HTMLDivElement>(null),historyRef=useRef<HTMLDivElement>(null);
 const pendingFocus=useRef(false),pendingLookupScroll=useRef(false);
 const resetCard=()=>{setPanel('card');setTurning(false);setHistoryOpen(false);if(receipt)setReviewVersion(value=>value+1);setReceipt(null);pendingFocus.current=false;};
 const sequence=useRef(0),codeInput=useRef<HTMLInputElement>(null);
 const replaceCode=(value:string,plate=false,scroll=false)=>{
  sequence.current++;
  pendingLookupScroll.current=scroll;
  setCode(value);setIsPlate(plate);setResult(undefined);resetCard();setError('');
 };
 const rememberSelection=useEmergencySelection({actor:actor?.id,kind,prefixes,managed,blocked:busy||hasEdits||!!editor,onRestore:replaceCode});
 const changeCode=(value:string,plate=false)=>{
  if(value===code&&plate===isPlate)return;
  rememberSelection(value,plate);
  replaceCode(value,plate,true);
 };
 const canReadHistory=!!actor&&!!result?.canReview;
 const showHistory=()=>{
  if(historyOpen)scrollToHistory(historyRef.current);
  else setHistoryOpen(true);
 };
 useLayoutEffect(()=>{
  if(historyOpen)scrollToHistory(historyRef.current);
 },[historyOpen]);
 const switchPanel=(next:'card'|'new')=>{
  if(next==='new'&&receipt){setReceipt(null);setReviewVersion(value=>value+1);}
  pendingFocus.current=true;setTurning(!window.matchMedia('(prefers-reduced-motion: reduce)').matches);setPanel(next);
 };
 useEffect(()=>{
  if(!turning)return;
  const preference=window.matchMedia('(prefers-reduced-motion: reduce)');
  const stop=()=>{if(preference.matches)setTurning(false);};
  preference.addEventListener('change',stop);
  stop();
  return()=>preference.removeEventListener('change',stop);
 },[turning]);
 useLayoutEffect(()=>{
  if(turning||!pendingFocus.current)return;
  pendingFocus.current=false;
  const pane=panel==='new'?reviewRef.current:receipt?receiptRef.current:cardRef.current;
  const target=pane?.querySelector<HTMLElement>(panel==='new'||receipt?'h2':'[data-new-review]');
  target?.focus({preventScroll:true});
  if(pane){
   const {top}=pane.getBoundingClientRect();
   if(top<0||top>window.innerHeight-120)pane.scrollIntoView({block:'start'});
  }
 },[panel,receipt,turning]);
 const isAdmin=!!actor&&admin;
 useEffect(()=>{let active=true;setReady(null);setError('');void emergencyStatus().then(value=>{if(active){setReady(value.ready);setInventoryEnabled(value.inventory);}}).catch(problem=>{if(active){setReady(false);setError(problem instanceof Error?problem.message:'No pudimos abrir ¡Yo Reviso!.');}});return()=>{active=false;};},[retry]);
 useEffect(()=>{
  if(kind!=='extinguisher')return;let active=true;setPrefixLoading(true);setPrefixError('');
  void emergencyCodePrefixes(kind).then(rows=>{if(active){setPrefixes(rows?.prefixes||null);setEnhanced(!!rows?.enhanced);setManaged(!!rows?.managed);}}).catch(()=>{if(active){setPrefixes(null);setEnhanced(false);setManaged(false);setPrefixError('No pudimos cargar los prefijos. Puedes ingresar el código completo o reintentar la lista.');}}).finally(()=>{if(active)setPrefixLoading(false);});
  return()=>{active=false;};
 },[kind,prefixRetry]);
 useEffect(()=>{const refresh=()=>setPrefixRetry(value=>value+1);window.addEventListener(NOMENCLATURES_CHANGED,refresh);return()=>window.removeEventListener(NOMENCLATURES_CHANGED,refresh);},[]);
 useEffect(()=>{
  if(!prefixes||isPlate||busy||hasEdits)return;
  const parts=splitEmergencyCode(code);if(!parts)return;
  const active=prefixes.find(row=>row.prefix===parts.prefix||row.aliases?.includes(parts.prefix));
  if(active?.prefix===parts.prefix)return;
  replaceCode(active?`${active.prefix}-${parts.number}`:prefixes.length?`${defaultEmergencyPrefix(prefixes)}-`:'',false,pendingLookupScroll.current);
 },[prefixes,isPlate,busy,hasEdits]);
 const canSearch=!prefixLoading&&!!code.trim()&&(!prefixes||isPlate||completeEmergencyCode(code));
 const needsCatalog=isAdmin||!!result&&!result.equipment.area_id;
 useEffect(()=>{if(!needsCatalog)return;let active=true;setCatalogError('');void yoSeguroCatalog().then(rows=>{if(active)setCatalog(rows);}).catch(()=>{if(active)setCatalogError('No pudimos cargar las gerencias y áreas del equipo.');});return()=>{active=false;};},[needsCatalog,catalogRetry]);
 useEffect(()=>{if(actor)return;const previous=document.title;document.title='¡Yo Reviso! · Berry Safety';return()=>{document.title=previous;};},[actor]);
 useEffect(()=>{
  if(!ready||!canSearch||kind!=='extinguisher'){setLoading(false);return;}
  const controller=new AbortController(),request=++sequence.current;
  const current=()=>!controller.signal.aborted&&sequence.current===request;
  setLoading(true);setError('');
  const timer=setTimeout(()=>{
   if(!current())return;
   if(pendingLookupScroll.current){
    pendingLookupScroll.current=false;
    scrollToSection(resultsRef.current);
   }
   void lookupEmergency(code,kind,!!actor,controller.signal,enhanced).then(found=>{
    if(current())setResult(found);
   }).catch(problem=>{
    if(current()){setError(problem instanceof Error?problem.message:'No pudimos buscar el equipo.');setResult(undefined);}
   }).finally(()=>{if(current())setLoading(false);});
  },450);
  return()=>{clearTimeout(timer);controller.abort();};
 },[ready,code,canSearch,kind,refresh,actor?.id,enhanced]);
 useEffect(()=>{onBusyChange(busy);return()=>onBusyChange(false);},[busy,onBusyChange]);
 const applyNavigation=(target:NonNullable<typeof navigation>)=>{
  if(target==='back'){onBack();return;}
  const changingCode=target==='change';
  const keptPrefix=changingCode&&!isPlate&&prefixes?splitEmergencyCode(code)?.prefix:'';
  replaceCode(changingCode&&isPlate?code:keptPrefix?`${keptPrefix}-`:'',changingCode&&isPlate);
  setRefresh(value=>value+1);
  setHasEdits(false);
  if(changingCode){
   setTimeout(()=>codeInput.current?.focus({preventScroll:true}),0);
   return;
  }
  setKind(target);
  if(actor){
   try{localStorage.setItem(kindKey(actor.id),target);}catch{/* The current choice remains usable. */}
  }
 };
 const navigate=(target:NonNullable<typeof navigation>)=>{if(busy)return;if(hasEdits)setNavigation(target);else applyNavigation(target);};
 const current=kinds.find(item=>item.id===kind)!;
 const Content=actor?'section':'main';
 return <div className={`er-page${actor?'':' er-public-page'}`}>
  {!actor&&<header className="er-public-header"><Brand/><HortifrutLogo onDark/></header>}
  <Content className="er-workspace" aria-label="Inspección de equipos de emergencia">
   <button className="button button-back" disabled={busy} onClick={()=>navigate('back')}><ArrowLeft size={17}/>Volver a Yo Seguro</button>
   <div className="er-heading"><div><span className="er-eyebrow"><ShieldCheck size={15} aria-hidden="true"/>CUIDAR TAMBIÉN ES REVISAR</span><h1>¡Yo Reviso!</h1><p>Inspección de Equipos de Emergencia</p></div></div>
   {error&&!ready&&<p className="error-message" role="alert">{error}</p>}
   {ready===null?<p className="er-loading" role="status"><LoaderCircle size={20} className="spin"/>Preparando ¡Yo Reviso!…</p>:!ready?<div className="er-card er-unavailable"><FireExtinguisher size={34}/><h2>Estamos habilitando ¡Yo Reviso!</h2><p>La inspección de equipos estará disponible al terminar la preparación.</p><button className="button button-outline" onClick={()=>setRetry(value=>value+1)}>Comprobar disponibilidad</button></div>:<>
    <Select inline showDescription className="er-kind-selector" aria-label={`Equipo a inspeccionar: ${current.label}`}
     options={kindOptions} value={kind} disabled={busy} onChange={value=>{
      const target=kinds.find(item=>item.id===value);
      if(target)navigate(target.id);
     }}/>
    {kind!=='extinguisher'?<div className="er-card er-pending"><current.icon size={38} aria-hidden="true"/><h2>{current.label}</h2><p>Este formato todavía no está habilitado. Por ahora puedes revisar extintores.</p></div>:<>
     <section className="er-lookup er-card" aria-label="Buscar equipo por código"><div className="er-code-field" data-code-mode={prefixLoading?'loading':prefixes?'prefix':'legacy'}>{prefixes?<EmergencyCodePicker kind={kind} vehicleSearch={enhanced} isPlate={isPlate} value={code} prefixes={prefixes} disabled={busy||hasEdits||prefixLoading} inputRef={codeInput} onChange={changeCode}/>:<Field label="Código del equipo">{props=><div className="er-code-input"><Search size={19} aria-hidden="true"/><input {...props} ref={codeInput} type="text" autoComplete="off" autoCapitalize="characters" spellCheck={false} maxLength={80} disabled={prefixLoading} readOnly={busy||hasEdits} value={code} onChange={event=>changeCode(event.target.value)} placeholder={prefixLoading?'Cargando prefijos…':'Ej. HPF-100'}/></div>}</Field>}{prefixLoading&&<small className="field-hint" role="status">Consultando los prefijos del inventario…</small>}{(isPlate||completeEmergencyCode(code))&&<button type="button" className="text-button" disabled={busy} onClick={()=>navigate('change')}>Cambiar equipo</button>}</div>{isAdmin&&<button className="button button-outline" disabled={busy||hasEdits||!catalog.length} onClick={()=>setEditor({equipment:null})}><Plus size={17}/>Registrar equipo</button>}</section>
     {prefixError&&<div className="notice"><p>{prefixError}</p><button type="button" className="text-button" onClick={()=>setPrefixRetry(value=>value+1)}>Reintentar prefijos</button></div>}
     {catalogError&&<div className="notice"><p>{catalogError}</p><button className="text-button" onClick={()=>setCatalogRetry(value=>value+1)}>Reintentar áreas</button></div>}
     <div className="er-lookup-results" ref={resultsRef} data-pending={loading&&!result}>
     {loading&&<p className="er-loading" role="status"><LoaderCircle size={17} className="spin" aria-hidden="true"/>Buscando equipo…</p>}
     {loading&&!result&&<div className="er-lookup-skeleton er-context-grid" aria-hidden="true">
      <div className="er-card"><span/><span/><span/><span/></div>
      <div className="er-card"><span/><span/><span/></div>
     </div>}
     {error&&<div className="er-card"><p className="error-message" role="alert">{error}</p><button className="button button-outline" onClick={()=>setRefresh(value=>value+1)}>Reintentar búsqueda</button></div>}
     {!loading&&result===null&&<div className="er-card er-not-found"><h2>No encontramos ese código</h2><p>{prefixes?'Comprueba el prefijo, el número y sus ceros iniciales. Si aún no tiene ficha, la persona encargada debe registrarlo.':'Revisa la codificación del equipo. Si aún no tiene ficha, la persona encargada debe registrarlo.'}</p>{isAdmin&&<button className="button button-outline" disabled={!catalog.length} onClick={()=>setEditor({equipment:null})}>Registrar este extintor</button>}</div>}
     {result&&<>
      {(isAdmin||canReadHistory)&&<div className="er-review-actions">
       {isAdmin&&<button type="button" className="button button-outline er-review-action" disabled={busy||hasEdits||turning} onClick={()=>setEditor({equipment:result.equipment})}>
        <span className="er-action-icon"><ClipboardPenLine size={18} aria-hidden="true"/></span>Editar cartilla
       </button>}
       {canReadHistory&&<button type="button" className="button button-outline er-review-action er-history-action" disabled={busy||turning||panel!=='card'} aria-expanded={historyOpen} aria-controls={historyId} onClick={showHistory}>
        <span className="er-action-icon"><History size={18} aria-hidden="true"/></span>Historial del equipo
       </button>}
      </div>}
      {panel==='card'&&!turning&&receipt&&<div ref={receiptRef}><EmergencyReviewReceipt receipt={receipt}/></div>}
      <div className="er-context-grid">
       <div className="er-review-turn" data-turning={turning} data-panel={panel}>
        <div className="er-review-book" onAnimationEnd={event=>{if(event.target===event.currentTarget)setTurning(false);}}>
         <div className="er-review-face" data-face="card" data-active={panel==='card'} ref={cardRef} inert={panel!=='card'||turning} aria-hidden={panel!=='card'||turning||undefined}>
          <EquipmentFacts equipment={result.equipment} onReview={result.equipment.enabled?()=>switchPanel('new'):undefined} busy={busy}/>
         </div>
         <div className="er-review-face" data-face="new" data-active={panel==='new'} ref={reviewRef} inert={panel!=='new'||turning} aria-hidden={panel!=='new'||turning||undefined}>
          {result.equipment.enabled&&<EmergencyReviewForm key={`${result.equipment.id}-${reviewVersion}`} equipment={result.equipment} latestState={result.latest?.state} actor={actor} catalog={catalog} inventoryEnabled={inventoryEnabled} publicPhotosEnabled={enhanced} onDirtyChange={setHasEdits} onBusyChange={setBusy} refreshing={loading} onBack={()=>switchPanel('card')} onRegistered={saved=>{setReceipt(saved);switchPanel('card');setRefresh(value=>value+1);}} onRefresh={()=>setRefresh(value=>value+1)}/>}
         </div>
        </div>
       </div>
       <div hidden={panel!=='card'||turning}>
         <aside className="er-last-review er-card" aria-labelledby={latestTitleId}>
          <h2 id={latestTitleId} className="er-eyebrow">Última inspección</h2>
          {result.latest?<div className="er-last-summary">
           <time className="er-last-date" dateTime={result.latest.inspection_date}>{formatDate(result.latest.inspection_date)}</time>
           <span className={`er-state er-state-${result.latest.state||'unknown'}`}>{result.latest.state?EMERGENCY_STATES[result.latest.state]:result.latest.state_label||'Sin estado consignado'}</span>
          </div>:<p className="er-last-empty">Sin inspecciones registradas.</p>}
          {result.latest&&<EmergencyLatestPhotos active={panel==='card'} photos={result.latest.photos} onRefresh={()=>setRefresh(value=>value+1)}/>}
         </aside>
       </div>
      </div>
      {canReadHistory&&<div id={historyId} className="er-history-sections" ref={historyRef} hidden={!historyOpen||panel!=='card'||turning}>
       <EmergencyMonthlyHistory key={result.equipment.id} equipmentId={result.equipment.id} hasArchive={!!result.equipment.legacy_available} revision={refresh} active={historyOpen}/>
       <EmergencyHistory key={result.equipment.id} equipmentId={result.equipment.id} revision={refresh} active={historyOpen}/>
      </div>}
     </>}
     </div>
    </>}
   </>}
   {!actor&&<p className="er-footer">¡Yo Reviso! · Una revisión que ayuda a cuidar a todos.</p>}
  </Content>
  {editor&&<EmergencyCatalog equipment={editor.equipment} code={isPlate||completeEmergencyCode(code)?code:''} catalog={catalog} inventoryEnabled={inventoryEnabled} onClose={()=>setEditor(null)} onSaved={equipment=>{rememberSelection(equipment.code,enhanced&&emergencyIdentifierKind(equipment)==='plate');setEditor(null);resetCard();setIsPlate(enhanced&&emergencyIdentifierKind(equipment)==='plate');setCode(equipment.code);setPrefixRetry(value=>value+1);setRefresh(value=>value+1);}}/>}
  {navigation&&<Modal title="Tienes una inspección en curso" onClose={()=>setNavigation(null)}><p className="modal-description">Si continúas, descartarás los datos y archivos de esta revisión que todavía no tiene confirmación.</p><div className="modal-actions"><button className="button button-outline" onClick={()=>setNavigation(null)}>Seguir revisando</button><button className="button button-primary er-primary" onClick={()=>{const target=navigation;setNavigation(null);applyNavigation(target);}}>Descartar y continuar</button></div></Modal>}
 </div>;
}
function EquipmentFacts({equipment,onReview,busy}:{equipment:EmergencyEquipment;onReview?:()=>void;busy:boolean}){
 const month=equipment.expiry_month?new Intl.DateTimeFormat('es-PE',{month:'long',year:'numeric',timeZone:'America/Lima'}).format(new Date(`${equipment.expiry_month}-15T12:00:00Z`)):'';
 return <section className="er-equipment-facts er-card er-paper" aria-label="Ficha del equipo"><div className="er-facts-title"><span className="er-equipment-code"><FireExtinguisher size={21} aria-hidden="true"/>{equipment.code}</span>{onReview&&<button type="button" className="button button-outline er-new-review" data-new-review disabled={busy} onClick={onReview}><PenLine size={14} aria-hidden="true"/>Nueva inspección</button>}</div><p className="er-location">{equipment.location||'Ubicación pendiente de completar'}</p>{(equipment.classification||equipment.placement_kind)&&<p className="er-muted">{[equipment.classification,equipment.placement_kind].filter(Boolean).join(' · ')}</p>}
 {(equipment.legacy_available||equipment.owner_name)&&<dl className="er-equipment-organizations"><div><dt>Gerencia responsable</dt><dd>{organizationLabel(equipment.owner_management_name||equipment.owner_name||undefined)||'Pendiente de completar'}</dd></div><div><dt>Gerencia y área usuarias</dt><dd>{equipment.area_id?[organizationLabel(equipment.management_name),organizationLabel(equipment.area_name)].filter(Boolean).join(' · ')||'Área registrada':'Sin registrar'}</dd></div></dl>}
 {!equipment.legacy_available&&!equipment.owner_name&&equipment.area_name&&<p className="er-muted">{organizationLabel(equipment.area_name)} · {organizationLabel(equipment.management_name)}</p>}
 <dl>{[['N° de serie',equipment.serial_number],['Marca',equipment.brand],['Tipo / agente',emergencyAgentLabel(equipment.agent)],['Capacidad',normalizeEmergencyCapacity(equipment.capacity)],['Año de fabricación',emergencyYearLabel(equipment.manufacture_year)],['Vencimiento',month],['Última prueba hidrostática',equipment.last_hydro_date?formatDate(equipment.last_hydro_date):emergencyYearLabel(equipment.last_hydro_year)],['Próxima prueba hidrostática',equipment.next_hydro_date?formatDate(equipment.next_hydro_date):emergencyYearLabel(equipment.next_hydro_year,undefined,true)]].map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value||'Sin información'}</dd></div>)}</dl></section>;
}

import { EmergencyPhotoField } from './EmergencyPhotoField';
import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, BadgeCheck, Ban, Building2, CalendarDays, CircleAlert, Clock, Gauge, GaugeCircle, LoaderCircle, PenLine, ShieldCheck, ShieldQuestion, UserRound, Wind, Upload, X } from 'lucide-react';
import { Field } from './components';
import { Select } from './Select';
import { SignaturePad } from './SignaturePad';
import { prepareSignature } from './registration';
import { preparePhoto, formatDate } from './model';
import type { Evidence } from './model';
import type { DemoAccount } from './accounts';
import { usePendingChanges } from './manual-save';
import { inspectionListToday } from './inspection-list-filters';
import { formatWorkerName } from './yo-seguro';
import { EMERGENCY_STATES, EMERGENCY_NOTES_MAX_LENGTH, prepareEmergencyIntent, submitEmergency } from './emergency-equipment';
import type { EmergencyEquipment, EmergencyValues, EmergencyState, EmergencyReceipt, EmergencyIntent, EmergencyPhotos } from './emergency-equipment';
import type { YoManagement } from './yo-seguro';
import { organizationLabel } from './organization-label';

const stateIcons = {operational:ShieldCheck, attention:CircleAlert, out_of_service:Ban, expired:Clock, used:Wind, depressurized:GaugeCircle, overpressurized:Gauge, disabled:Ban};
const emptyPhotos=():EmergencyPhotos=>({equipment:null,card:null});

export function EmergencyReviewForm({equipment,latestState,actor,onDirtyChange,onBusyChange,onBack,onRegistered,onRefresh,refreshing=false,catalog=[],inventoryEnabled=false,publicPhotosEnabled=false}:{equipment:EmergencyEquipment;latestState?:EmergencyState|null;actor?:DemoAccount;onDirtyChange:(dirty:boolean)=>void;onBusyChange:(busy:boolean)=>void;onBack:()=>void;onRegistered:(receipt:EmergencyReceipt)=>void;onRefresh:()=>void;refreshing?:boolean;catalog?:YoManagement[];inventoryEnabled?:boolean;publicPhotosEnabled?:boolean}){
 const fresh=():EmergencyValues=>({worker_name:actor?.name||'',employee_code:'',inspection_date:inspectionListToday(),state:'',notes:'',...(!equipment.area_id?{area_id:''}:{}),...(!equipment.location.trim()?{location:''}:{})});
 const initial=useRef<EmergencyValues>(fresh());
 const requiresSignature=equipment.kind!=='extinguisher';
 const [values,setValues]=useState(initial.current),[signature,setSignature]=useState<Evidence|null>(null),[photos,setPhotos]=useState(emptyPhotos),[signing,setSigning]=useState(false);
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[phase,setPhase]=useState(''),[receipt,setReceipt]=useState<EmergencyReceipt|null>(null),[online,setOnline]=useState(navigator.onLine);
 const [started,setStarted]=useState(false);const intent=useRef<EmergencyIntent|null>(null),inFlight=useRef(false),live=useRef(true),signatureInput=useRef<HTMLInputElement>(null);
 const photoCount=Number(!!photos.equipment)+Number(!!photos.card);
 const dirty=!receipt&&(JSON.stringify(values)!==JSON.stringify(initial.current)||!!signature||photoCount>0||signing||busy);
 usePendingChanges(dirty);
 useEffect(()=>{onDirtyChange(dirty);return()=>onDirtyChange(false);},[dirty,onDirtyChange]);
 useEffect(()=>{onBusyChange(busy);return()=>onBusyChange(false);},[busy,onBusyChange]);
 useEffect(()=>{live.current=true;const update=()=>setOnline(navigator.onLine);window.addEventListener('online',update);window.addEventListener('offline',update);return()=>{live.current=false;window.removeEventListener('online',update);window.removeEventListener('offline',update);};},[]);
 const locked=busy||started;
 const update=(patch:Partial<EmergencyValues>)=>{setValues(value=>({...value,...patch}));setError('');};
 const valid=values.notes.length<=EMERGENCY_NOTES_MAX_LENGTH&&values.worker_name.trim().length>=3&&(!!actor||!!values.employee_code.trim())&&!!values.state&&(values.state==='operational'||!!values.notes.trim())&&(!requiresSignature||!!signature)&&photoCount===2&&equipment.enabled&&!refreshing&&(!!equipment.area_id||catalog.some(management=>management.areas.some(area=>area.id===values.area_id)))&&(!!equipment.location.trim()||!!values.location?.trim());
 async function run(action:()=>Promise<void>){if(inFlight.current)return;inFlight.current=true;setBusy(true);setError('');try{await action();}catch(problem){if(live.current)setError(problem instanceof Error?problem.message:'No pudimos confirmar la inspección.');}finally{inFlight.current=false;if(live.current){setBusy(false);setPhase('');setStarted(!!intent.current?.started);}}}
 const restart=()=>{intent.current=null;setStarted(false);setError('');onRefresh();};
 return <form className="er-inspection-form er-card er-paper" onSubmit={event=>{event.preventDefault();if(!valid)return;void run(async()=>{const current=intent.current||prepareEmergencyIntent(equipment,{...values,inspection_date:inspectionListToday()},requiresSignature?signature:null,photos,publicPhotosEnabled);intent.current=current;setStarted(true);const result=await submitEmergency(current,!!actor,setPhase);if(live.current){setReceipt(result);onDirtyChange(false);onRegistered(result);}});}}>
  <div className="er-section-heading">
   <span className="er-paper-icon"><PenLine size={18} aria-hidden="true"/></span>
   <div><h2 tabIndex={-1}>Nueva inspección</h2><p>{equipment.code}</p></div>
   <button type="button" className="er-paper-return text-button" aria-label="Cartilla de inspección" disabled={busy} onClick={onBack}><ArrowLeft size={16} aria-hidden="true"/>Cartilla</button>
  </div>
  {(!equipment.area_id||inventoryEnabled)&&(
   equipment.area_id
    ? <div className="field er-static-field"><span className="er-static-label">Área usuaria</span><div className="er-record-value"><Building2 size={19} aria-hidden="true"/><span>{organizationLabel(equipment.area_name)||'Sin información'}{equipment.management_name&&<small>{organizationLabel(equipment.management_name)}</small>}</span></div></div>
    : <Field label="Área usuaria" required>{props=><Select {...props} searchable showDescription disabled={locked||!catalog.length}
       value={values.area_id||''} onChange={area_id=>update({area_id})} placeholder="Selecciona el área"
       options={catalog.flatMap(management=>management.areas.map(area=>({value:area.id,label:organizationLabel(area.name),description:organizationLabel(management.name)})))}/>}</Field>
  )}
  {!equipment.location.trim()&&<Field label="Ubicación del equipo" required>{props=><input {...props} required maxLength={250} readOnly={locked} value={values.location||''} onChange={event=>update({location:event.target.value})} placeholder="Indica dónde se encuentra el extintor"/>}</Field>}
  <div className="er-form-grid" data-signed-in={!!actor}>
   {actor?<div className="field er-static-field er-inspector-name"><span className="er-static-label">Nombres y apellidos</span><div className="er-record-value"><UserRound size={19} aria-hidden="true"/><strong>{actor.name}</strong></div></div>:<>
    <Field label="Nombres y apellidos" required>{props=><input {...props} required minLength={3} maxLength={160} autoComplete="name" readOnly={locked} value={values.worker_name} onChange={event=>update({worker_name:event.target.value})} onBlur={()=>update({worker_name:formatWorkerName(values.worker_name).trim().replace(/\s+/g,' ')})} placeholder="Tu nombre"/>}</Field>
    <Field label="N° de legajo" required>{props=><input {...props} required maxLength={40} readOnly={locked} value={values.employee_code} onChange={event=>update({employee_code:event.target.value})} placeholder="Tu legajo"/>}</Field>
   </>}
   <div className="field er-static-field er-review-date"><span className="er-static-label">Fecha de inspección</span><div className="er-record-value"><CalendarDays size={20} aria-hidden="true"/><time dateTime={intent.current?.values.inspection_date||inspectionListToday()}>{formatDate(intent.current?.values.inspection_date||inspectionListToday())}</time></div></div>
   <Field label="Estado del equipo" className="er-equipment-state" required>{props=>{
    const InitialIcon=latestState?stateIcons[latestState]:ShieldQuestion;
    return <Select {...props} tiles disabled={locked} value={values.state} onChange={value=>update({state:value as EmergencyState})}
     icon={values.state?undefined:<InitialIcon size={23}/>} placeholder="Selecciona el estado"
     options={Object.entries(EMERGENCY_STATES).filter(([value])=>inventoryEnabled||['operational','attention','out_of_service'].includes(value)).map(([value,label])=>{
      const Icon=stateIcons[value as EmergencyState];return{value,label,icon:<Icon size={24}/>};
     })}/>;
   }}</Field>
  </div>
  <Field label="Observaciones" className="er-notes-field" hint={`${values.notes.length} / ${EMERGENCY_NOTES_MAX_LENGTH} caracteres`} required={!!values.state&&values.state!=='operational'}>{props=><textarea {...props} rows={2} maxLength={EMERGENCY_NOTES_MAX_LENGTH} required={!!values.state&&values.state!=='operational'} readOnly={locked} value={values.notes} onChange={event=>update({notes:event.target.value.slice(0,EMERGENCY_NOTES_MAX_LENGTH)})} placeholder="Describe las condiciones del equipo y cualquier hallazgo."/>}</Field>
  <div className="er-attachments" data-signature={requiresSignature}>{requiresSignature&&<div><div className="er-field-heading"><h3>Firma del responsable <span aria-hidden="true">*</span></h3>{signature&&!locked&&<button type="button" className="icon-button" aria-label="Quitar firma" onClick={()=>setSignature(null)}><X size={16}/></button>}</div>{signature?<div className="er-signature-preview"><img src={signature.data} alt="Firma que acompañará esta inspección"/></div>:<p className="er-muted">Firma en pantalla o adjunta una imagen de tu firma.</p>}<div className="er-small-actions"><button type="button" className="button button-outline" disabled={locked} onClick={()=>setSigning(true)}><PenLine size={16}/>Firmar en pantalla</button><button type="button" className="button button-outline" disabled={locked} onClick={()=>signatureInput.current?.click()}><Upload size={16}/>Subir firma</button><input className="sr-only" tabIndex={-1} ref={signatureInput} type="file" aria-label="Archivo de firma" accept="image/png,image/jpeg,image/webp" disabled={locked} onChange={event=>{const file=event.target.files?.[0];event.target.value='';if(file)void run(async()=>{const result=await prepareSignature(file);if(live.current)setSignature(result);});}}/></div></div>}
  <div className="er-required-evidence"><div className="er-field-heading"><h3>Evidencias fotográficas <span aria-hidden="true">*</span></h3><span>{photoCount} / 2</span></div><div className="er-required-photo-grid">{(['equipment','card'] as const).map(kind=><EmergencyPhotoField key={kind} kind={kind} photo={photos[kind]} disabled={locked} onRemove={()=>{setPhotos(previous=>({...previous,[kind]:null}));setError('');}} onFile={file=>void run(async()=>{const prepared=await preparePhoto(file);if(live.current)setPhotos(previous=>({...previous,[kind]:prepared}));})}/>)}</div></div></div>
  {!online&&<p className="notice" role="status">Necesitas conexión para enviar. Conservamos tus datos mientras mantengas esta pantalla abierta.</p>}
  {error&&<p className="error-message" role="alert">{error}</p>}
  {started&&!busy&&<div className="er-retry-note"><p>Reintenta para confirmar el mismo envío. Si la ficha cambió, prepara un nuevo envío conservando tus datos.</p><button type="button" className="text-button" onClick={restart}>Actualizar ficha y preparar nuevo envío</button></div>}
  <div className="er-submit-row"><button type="submit" className="button button-primary er-primary" disabled={busy||!online||!valid} aria-busy={busy}>{busy?<LoaderCircle size={18} className="spin"/>:<BadgeCheck size={18}/>} {busy?phase||'Preparando…':started?'Reintentar inspección':'Registrar inspección'}</button></div>
  {requiresSignature&&signing&&<SignaturePad onClose={()=>setSigning(false)} onConfirm={value=>{setSignature(value);setSigning(false);setError('');}}/>}
 </form>;
}

export function EmergencyReviewReceipt({receipt}:{receipt:EmergencyReceipt}){
 return <section className="er-receipt" aria-label="Inspección registrada"><BadgeCheck size={34} aria-hidden="true"/><h2 tabIndex={-1}>Inspección registrada</h2><p role="status">Recibimos la revisión del equipo <strong>{receipt.equipment_code}</strong>.</p><dl><div><dt>Responsable</dt><dd>{receipt.worker_name}</dd></div><div><dt>Fecha de inspección</dt><dd>{formatDate(receipt.inspection_date)}</dd></div><div><dt>Estado registrado</dt><dd>{EMERGENCY_STATES[receipt.state]}</dd></div><div><dt>Recibido</dt><dd>{new Intl.DateTimeFormat('es-PE',{timeZone:'America/Lima',dateStyle:'short',timeStyle:'short'}).format(new Date(receipt.received_at))}</dd></div><div><dt>Constancia</dt><dd>YR-{receipt.id.slice(0,8).toUpperCase()}-{receipt.id.slice(-8).toUpperCase()}</dd></div></dl><p>El equipo encargado podrá consultar el detalle en ¡Yo Reviso!.</p></section>;
}

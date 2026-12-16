import { DatePicker, MonthPicker } from './components/ui/apple-calendar-picker';
import { useEffect, useRef, useState } from 'react';
import { Check, ClipboardPenLine, FireExtinguisher, LoaderCircle, Scale } from 'lucide-react';
import { Field, Modal } from './components';
import { Select } from './Select';
import { usePendingChanges } from './manual-save';
import { organizationLabel } from './organization-label';
import { inspectionListToday } from './inspection-list-filters';
import type { YoManagement } from './yo-seguro';
import { emergencyCode, emergencyCodePrefixes, emergencyCatalogOptions, saveEmergencyEquipment } from './emergency-equipment';
import { emergencyIdentifierKind } from './emergency-codes';
import { emergencyAgentLabel, normalizeEmergencyAgent, normalizeEmergencyCapacity } from './emergency-catalog-values';
import type { EmergencyCatalogOptions, EmergencyEquipment } from './emergency-equipment';

const emptyOption={value:'',label:'Sin información'};
const yearOptions=(min:number,max:number,current:string,startAt?:number)=>{
 const years=Array.from({length:Math.max(0,max-min+1)},(_,index)=>String(max-index));
 if(startAt!==undefined)years.sort((a,b)=>{
  const left=Number(a)-startAt,right=Number(b)-startAt;
  return (left<0)===(right<0)?Math.abs(left)-Math.abs(right):left<0?1:-1;
 });
 if(current&&!years.includes(current))years.unshift(current);
 return [emptyOption,...years.map(value=>({value,label:value}))];
};
function agentIcon(value:string){
 const family=value.startsWith('PQS ')?'PQS':value;
 return ['PQS','CO2','H2O','K'].includes(family)
  ? <span className="er-agent-emblem" data-agent={family} aria-hidden="true"/>
  : <FireExtinguisher size={24}/>;
}

export function EmergencyCatalog({equipment,code,catalog,onClose,onSaved,inventoryEnabled=false}:{equipment:EmergencyEquipment|null;code:string;catalog:YoManagement[];onClose:()=>void;onSaved:(equipment:EmergencyEquipment)=>void;inventoryEnabled?:boolean}){
 const id=useRef(equipment?.id||crypto.randomUUID());
 const initial=useRef({code:equipment?.code||emergencyCode(code),kind:'extinguisher',area_id:equipment?.area_id||'',location:equipment?.location||'',serial_number:equipment?.serial_number||'',brand:equipment?.brand||'',agent:normalizeEmergencyAgent(equipment?.agent||''),capacity:normalizeEmergencyCapacity(equipment?.capacity||''),manufacture_year:equipment?.manufacture_year?.toString()||'',expiry_month:equipment?.expiry_month||'',last_hydro_date:equipment?.last_hydro_date||'',next_hydro_date:equipment?.next_hydro_date||'',enabled:equipment?.enabled??true,...(inventoryEnabled?{owner_management_id:equipment?.owner_management_id||'',last_hydro_year:equipment?.last_hydro_date?.slice(0,4)||equipment?.last_hydro_year?.toString()||'',next_hydro_year:equipment?.next_hydro_date?.slice(0,4)||equipment?.next_hydro_year?.toString()||''}:{})});
 const [identifierKind,setIdentifierKind]=useState<'code'|'plate'>(equipment?emergencyIdentifierKind(equipment):'code'),[identifierReady,setIdentifierReady]=useState(false),[identifierLoading,setIdentifierLoading]=useState(true);
 useEffect(()=>{let live=true;void emergencyCodePrefixes('extinguisher').then(result=>{if(live)setIdentifierReady(!!result?.enhanced);}).catch(()=>{}).finally(()=>{if(live)setIdentifierLoading(false);});return()=>{live=false;};},[]);
 const [values,setValues]=useState(initial.current),[busy,setBusy]=useState(false),[error,setError]=useState('');const flight=useRef(false);
 usePendingChanges(JSON.stringify(values)!==JSON.stringify(initial.current)||!!equipment&&identifierKind!==emergencyIdentifierKind(equipment)||!equipment&&identifierKind!=='code'||busy);
 const update=(key:keyof typeof values,value:string|boolean)=>{setValues(previous=>({...previous,[key]:value}));setError('');};
 const valid=!identifierLoading&&!!values.code.trim()&&(inventoryEnabled||!!values.area_id)&&!!values.location.trim();
 const [choices,setChoices]=useState<EmergencyCatalogOptions|null>(null),[choicesError,setChoicesError]=useState(false),[choicesRetry,setChoicesRetry]=useState(0);
 useEffect(()=>{
  let live=true;
  setChoicesError(false);
  void emergencyCatalogOptions().then(options=>{if(live)setChoices(options);}).catch(()=>{if(live)setChoicesError(true);});
  return()=>{live=false;};
 },[choicesRetry]);
 const currentYear=Number(inspectionListToday().slice(0,4));
 const catalogOptions=(key:keyof EmergencyCatalogOptions)=>{
  const available=choices?.[key]||[];
  const normalize=key==='agent'?normalizeEmergencyAgent:key==='capacity'?normalizeEmergencyCapacity:(value:string)=>value;
  const entries=available.includes(values[key])?available:[values[key],...available];
  const options=[...new Set(entries.map(normalize).filter(Boolean))];
  if(key==='capacity')options.sort((a,b)=>a.localeCompare(b,'es',{numeric:true}));
  return [emptyOption,...options.map(value=>({
   value,label:key==='agent'?emergencyAgentLabel(value):value,
   icon:key==='agent'?agentIcon(value):key==='capacity'?<Scale size={24}/>:undefined,
  }))];
 };
 const hydroYear=(key:'last_hydro_year'|'next_hydro_year',value:string)=>{
  const dateKey=key==='last_hydro_year'?'last_hydro_date':'next_hydro_date';
  setValues(previous=>({...previous,[key]:value,[dateKey]:previous[dateKey].startsWith(value)&&value?previous[dateKey]:''}));
  setError('');
 };
 return <Modal title={equipment?'Editar ficha del extintor':'Registrar extintor'} titleIcon={<span className="er-paper-icon"><ClipboardPenLine size={18} aria-hidden="true"/></span>} className="er-catalog-card er-paper" onClose={()=>!busy&&onClose()}>
  <form className="er-catalog-form" onSubmit={event=>{event.preventDefault();if(!valid||flight.current)return;flight.current=true;setBusy(true);setError('');void saveEmergencyEquipment(id.current,equipment?.revision||0,{...values,...(identifierReady?{identifier_kind:identifierKind}:{}),manufacture_year:values.manufacture_year?Number(values.manufacture_year):null,...(inventoryEnabled?{owner_management_id:values.owner_management_id||null,last_hydro_year:values.last_hydro_date?equipment?.last_hydro_year??null:values.last_hydro_year?Number(values.last_hydro_year):null,next_hydro_year:values.next_hydro_date?equipment?.next_hydro_year??null:values.next_hydro_year?Number(values.next_hydro_year):null}:{})}).then(onSaved).catch(problem=>setError(problem instanceof Error?problem.message:'No pudimos guardar la ficha.')).finally(()=>{flight.current=false;setBusy(false);});}}>
   {identifierReady&&<Field label="Identificación del equipo">{props=><Select {...props} disabled={busy} value={identifierKind} onChange={value=>setIdentifierKind(value as 'code'|'plate')} options={[{value:'code',label:'Código del equipo'},{value:'plate',label:'Placa de vehículo'}]}/>}</Field>}
   <div className="er-form-grid"><Field label={identifierKind==='plate'?'Placa':'Código'} required hint={equipment?'El código identifica este equipo y se conserva.':undefined}>{props=><input {...props} required maxLength={80} readOnly={busy||!!equipment} value={values.code} onChange={event=>update('code',event.target.value)} placeholder="Ej. EXT-001"/>}</Field><Field label={inventoryEnabled?'Área usuaria':'Área del equipo'} required={!inventoryEnabled} hint={inventoryEnabled&&!values.area_id?'Puede completarse al registrar la primera inspección en campo.':undefined}>{props=><Select {...props} searchable disabled={busy} value={values.area_id} onChange={value=>update('area_id',value)} placeholder={inventoryEnabled?'Pendiente de levantar en campo':'Selecciona el área'} options={catalog.flatMap(management=>management.areas.map(area=>({value:area.id,label:organizationLabel(area.name),group:organizationLabel(management.name)})))}/>}</Field></div>
   {inventoryEnabled&&<Field label="Gerencia responsable" hint={!values.owner_management_id&&equipment?.owner_name?`En la base anterior: ${equipment.owner_name}`:undefined}>{props=><Select {...props} searchable disabled={busy} value={values.owner_management_id||''} onChange={value=>update('owner_management_id',value)} placeholder="Selecciona la gerencia responsable" options={[{value:'',label:'Sin vincular'},...catalog.map(management=>({value:management.id,label:organizationLabel(management.name)}))]}/>}</Field>}
   <Field label="Ubicación (edificio, piso o área)" required>{props=><input {...props} required maxLength={250} readOnly={busy} value={values.location} onChange={event=>update('location',event.target.value)} placeholder="Ej. Taller de mantenimiento · Piso 1"/>}</Field>
   <div className="er-form-grid">
    <Field label="N° de serie">{props=><input {...props} maxLength={160} readOnly={busy} value={values.serial_number} onChange={event=>update('serial_number',event.target.value)}/>}</Field>
    <Field label="Marca">{props=><Select {...props} searchable disabled={busy||!choices} value={values.brand} onChange={value=>update('brand',value)} options={catalogOptions('brand')} placeholder={values.brand||'Sin información'}/>}</Field>
    <Field label="Tipo / agente extintor">{props=><Select {...props} tiles className="er-agent-select" disabled={busy||!choices} value={values.agent} onChange={value=>update('agent',value)} options={catalogOptions('agent')} placeholder={emergencyAgentLabel(values.agent)||'Sin información'}/>}</Field>
    <Field label="Capacidad">{props=><Select {...props} tiles disabled={busy||!choices} value={values.capacity} onChange={value=>update('capacity',value)} options={catalogOptions('capacity')} placeholder={values.capacity||'Sin información'}/>}</Field>
    {choicesError&&<div className="notice er-catalog-options-error"><p>No pudimos cargar las marcas, tipos y capacidades del inventario.</p><button type="button" className="text-button" onClick={()=>setChoicesRetry(value=>value+1)}>Reintentar opciones</button></div>}
    <Field label="Año de fabricación">{props=><Select {...props} tiles disabled={busy} value={values.manufacture_year} options={yearOptions(1900,currentYear,values.manufacture_year)} onChange={value=>update('manufacture_year',value)}/>}</Field>
    <Field label="Vencimiento (mes y año)">{props=><MonthPicker {...props} readOnly={busy} value={values.expiry_month} onChange={date=>update('expiry_month',date)}/>}</Field>
    {inventoryEnabled?<Field label="Última prueba hidrostática (año)">{props=><Select {...props} tiles disabled={busy} value={values.last_hydro_year||''} options={yearOptions(1900,Math.min(currentYear,Number(values.next_hydro_year)||currentYear),values.last_hydro_year||'')} onChange={value=>hydroYear('last_hydro_year',value)}/>}</Field>:<Field label="Última prueba hidrostática">{props=><DatePicker {...props} readOnly={busy} value={values.last_hydro_date} onChange={date =>update('last_hydro_date',date)}/>}</Field>}
    {inventoryEnabled?<Field label="Próxima prueba hidrostática (año)">{props=><Select {...props} tiles disabled={busy} value={values.next_hydro_year||''} options={yearOptions(Number(values.last_hydro_year)||1900,2100,values.next_hydro_year||'',currentYear)} onChange={value=>hydroYear('next_hydro_year',value)}/>}</Field>:<Field label="Próxima prueba hidrostática">{props=><DatePicker {...props} min={values.last_hydro_date||undefined} readOnly={busy} value={values.next_hydro_date} onChange={date =>update('next_hydro_date',date)}/>}</Field>}
   </div>
   <label className="er-enabled"><input type="checkbox" checked={values.enabled} disabled={busy} onChange={event=>update('enabled',event.target.checked)}/>Disponible para nuevas inspecciones</label>
   {error&&<p className="error-message" role="alert">{error}</p>}
   <div className="modal-actions"><button type="button" className="button button-outline" disabled={busy} onClick={onClose}>Cancelar</button><button type="submit" className="button button-primary er-primary" disabled={busy||!valid}>{busy?<LoaderCircle size={16} className="spin"/>:<Check size={16}/>}Guardar ficha</button></div>
  </form>
 </Modal>;
}

import { useEffect, useRef, useState } from 'react';
import type { RefObject } from 'react';
import { Minus } from 'lucide-react';
import { Field } from './components';
import { Select } from './Select';
import { splitEmergencyCode } from './emergency-codes';
import type { EmergencyCodePrefix, EmergencyVehicleIdentifier } from './emergency-codes';
import { emergencyVehicleIdentifiers } from './emergency-equipment';
import type { EmergencyKind } from './emergency-equipment';

export function EmergencyCodePicker({value,prefixes,disabled,inputRef,onChange,kind,vehicleSearch=false,isPlate=false}:{value:string;prefixes:EmergencyCodePrefix[];disabled:boolean;inputRef:RefObject<HTMLInputElement|null>;onChange:(value:string,plate?:boolean)=>void;kind:EmergencyKind;vehicleSearch?:boolean;isPlate?:boolean}){
 const [error,setError]=useState(''),[query,setQuery]=useState(''),[vehicles,setVehicles]=useState<EmergencyVehicleIdentifier[]>([]),[vehicleError,setVehicleError]=useState(''),[searching,setSearching]=useState(false),[retry,setRetry]=useState(0);
 const request=useRef(0);
 const parts=splitEmergencyCode(value),prefix=isPlate?'':parts?.prefix||'',number=isPlate?'':parts?.number||'';
 const selected=prefixes.find(item=>item.prefix===prefix);
 useEffect(()=>{
  const key=++request.current;if(!vehicleSearch||disabled||(query.replace(/[-\s]/g,'').length<2||query.length>80)){setSearching(false);return;}
  const controller=new AbortController();setSearching(true);
  const timer=setTimeout(()=>{void emergencyVehicleIdentifiers(kind,query,controller.signal).then(rows=>{if(!controller.signal.aborted&&key===request.current)setVehicles(rows);}).catch(()=>{if(!controller.signal.aborted&&key===request.current)setVehicleError('No pudimos buscar las placas. Reintenta la consulta.');}).finally(()=>{if(!controller.signal.aborted&&key===request.current)setSearching(false);});},300);
  return()=>{clearTimeout(timer);controller.abort();};
 },[kind,query,vehicleSearch,disabled,retry]);
 const search=(next:string)=>{request.current++;setQuery(next);setVehicles([]);setVehicleError('');};
 const write=(next:string)=>{
  const clean=next.replace(/\s+/g,'');
  if(!(selected?.allows_hyphen?/^(?:[0-9]+(?:-[0-9]+)*-?)?$/:/^[0-9]*$/).test(clean)){
   setError(selected?.allows_hyphen?'Escribe solo números y, si corresponde, un guion.':'Escribe solo la parte numérica del código.');return;
  }
  setError('');onChange(`${prefix}-${clean}`,false);
 };
 const options=[...prefixes.map(item=>({value:item.prefix,label:item.prefix,description:item.description})),...vehicles.map(item=>({value:'plate:'+item.code,label:item.code,description:item.description||'Vehículo con placa',group:'Vehículos con placa',searchResult:true})),...(isPlate&&!vehicles.some(item=>item.code===value)?[{value:'plate:'+value,label:value,searchOnly:true}]:[])];
 return <fieldset className="er-code-picker" disabled={disabled}>
  <legend>Código del equipo</legend>
  <div className={`er-code-parts${isPlate?' is-plate':''}`}>
   <Field label={vehicleSearch?'Prefijo o placa':'Prefijo'} error={vehicleError}>{props=><Select {...props} aria-label={vehicleSearch?'Prefijo o placa del equipo':'Prefijo del equipo'} searchable disabled={disabled} value={isPlate?'plate:'+value:prefix} onChange={next=>{setError('');if(next.startsWith('plate:'))onChange(next.slice(6),true);else onChange(`${next}-`,false);}} placeholder={vehicleSearch?'Selecciona o busca una placa':'Selecciona'} options={options} onSearchChange={vehicleSearch?search:undefined} loading={searching} emptyMessage={vehicleSearch?(query.replace(/[-\s]/g,'').length<2?'Escribe al menos 2 letras o números para buscar una placa.':undefined):undefined}/>}</Field>
   {!isPlate&&<><span className="er-code-separator" aria-hidden="true">−</span><Field label="Número" error={error} hint="Conserva los ceros iniciales: 04 y 004 son códigos distintos.">{props=><div className="er-code-input"><input {...props} ref={inputRef} aria-label="Número del equipo" type="text" inputMode="numeric" autoComplete="off" spellCheck={false} maxLength={Math.max(1,79-prefix.length)} disabled={!selected} readOnly={disabled} value={number} onChange={event=>write(event.target.value)} placeholder="Ej. 100"/>{selected?.allows_hyphen&&<button type="button" className="icon-button er-code-hyphen" aria-label="Añadir guion al número" title="Añadir guion" disabled={disabled||!number||number.endsWith('-')} onClick={()=>{write(number+'-');inputRef.current?.focus({preventScroll:true});}}><Minus size={16}/></button>}</div>}</Field></>}
  </div>
  {vehicleError&&<button type="button" className="text-button" disabled={disabled} onClick={()=>{setVehicleError('');setRetry(value=>value+1);}}>Reintentar placas</button>}
  {!prefixes.length&&!vehicleSearch&&<p className="field-hint">Todavía no hay prefijos de equipos disponibles.</p>}
 </fieldset>;
}

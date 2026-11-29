import { useState } from 'react';
import type { RefObject } from 'react';
import { Minus } from 'lucide-react';
import { Field } from './components';
import { Select } from './Select';
import { splitEmergencyCode } from './emergency-codes';
import type { EmergencyCodePrefix } from './emergency-codes';

export function EmergencyCodePicker({value,prefixes,disabled,inputRef,onChange}:{value:string;prefixes:EmergencyCodePrefix[];disabled:boolean;inputRef:RefObject<HTMLInputElement|null>;onChange:(value:string)=>void}){
 const [error,setError]=useState('');
 const parts=splitEmergencyCode(value),prefix=parts?.prefix||'',number=parts?.number||'';
 const selected=prefixes.find(item=>item.prefix===prefix);
 const write=(next:string)=>{
  const clean=next.replace(/\s+/g,'');
  if(!(selected?.allows_hyphen?/^(?:[0-9]+(?:-[0-9]*)*)?$/:/^[0-9]*$/).test(clean)){
   setError(selected?.allows_hyphen?'Escribe solo números y, si corresponde, un guion.':'Escribe solo la parte numérica del código.');return;
  }
  setError('');onChange(`${prefix}-${clean}`);
 };
 return <fieldset className="er-code-picker" disabled={disabled}>
  <legend>Código del equipo</legend>
  <div className="er-code-parts">
   <Field label="Prefijo">{props=><Select {...props} aria-label="Prefijo del equipo" searchable disabled={disabled} value={prefix} onChange={next=>{setError('');onChange(`${next}-`);}} placeholder="Selecciona" options={prefixes.map(item=>({value:item.prefix,label:item.prefix}))}/>}</Field>
   <span className="er-code-separator" aria-hidden="true">−</span>
   <Field label="Número" error={error} hint="Conserva los ceros iniciales: 04 y 004 son códigos distintos.">{props=><div className="er-code-input"><input {...props} ref={inputRef} aria-label="Número del equipo" type="text" inputMode="numeric" autoComplete="off" spellCheck={false} maxLength={Math.max(1,79-prefix.length)} disabled={!selected} readOnly={disabled} value={number} onChange={event=>write(event.target.value)} placeholder="Ej. 100"/>{selected?.allows_hyphen&&<button type="button" className="icon-button er-code-hyphen" aria-label="Añadir guion al número" title="Añadir guion" disabled={disabled||!number||number.endsWith('-')} onClick={()=>{write(number+'-');inputRef.current?.focus({preventScroll:true});}}><Minus size={16}/></button>}</div>}</Field>
  </div>
  {!prefixes.length&&<p className="field-hint">Todavía no hay prefijos de equipos disponibles.</p>}
 </fieldset>;
}

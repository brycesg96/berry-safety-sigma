import { useId, useRef } from 'react';
import type { ChangeEvent } from 'react';
import { Camera, Check, ClipboardCheck, FireExtinguisher, ImagePlus, X } from 'lucide-react';
import type { Evidence } from './model';
import { EMERGENCY_PHOTO_LABELS } from './emergency-equipment';
import type { EmergencyPhotoKind } from './emergency-equipment';

export function EmergencyPhotoField({kind,photo,disabled,onFile,onRemove}:{kind:EmergencyPhotoKind;photo:Evidence|null;disabled:boolean;onFile:(file:File)=>void;onRemove:()=>void}){
 const id=useId(),input=useRef<HTMLInputElement>(null),camera=useRef<HTMLInputElement>(null);
 const title=EMERGENCY_PHOTO_LABELS[kind],label=kind==='equipment'?'Foto del extintor completo':'Foto de la cartilla del extintor';
 const handleFile=(event:ChangeEvent<HTMLInputElement>)=>{
  const file=event.currentTarget.files?.[0];
  event.currentTarget.value='';
  if(file)onFile(file);
 };
 const Icon=kind==='equipment'?FireExtinguisher:ClipboardCheck;
 return <section className={`er-required-photo${photo?' has-photo':''}`} aria-label={title}>
  <div className="er-photo-heading"><Icon size={19} aria-hidden="true"/><h4>{title}<span className="required" aria-hidden="true">*</span></h4>{photo&&<Check size={17} aria-hidden="true"/>}</div>
  <p id={id}>{kind==='equipment'?'Incluye el extintor completo en la imagen.':'Procura que los datos de la cartilla se lean con claridad.'}</p>
  <div className="er-required-photo-preview">{photo?<><img src={photo.data} alt={label}/><button type="button" className="icon-button" disabled={disabled} aria-label={`Quitar ${label.toLocaleLowerCase('es')}`} onClick={onRemove}><X size={16}/></button></>:<Camera size={30} strokeWidth={1.4} aria-hidden="true"/>}</div>
  <input ref={input} type="file" className="sr-only" tabIndex={-1} aria-label={label} aria-describedby={id} accept="image/jpeg,image/png,image/webp" required={!photo} disabled={disabled} onChange={handleFile}/>
  <input ref={camera} type="file" className="sr-only" tabIndex={-1} aria-label={`Captura de ${label.toLocaleLowerCase('es')}`} aria-describedby={id} accept="image/*" capture="environment" disabled={disabled} onChange={handleFile}/>
  <div className="er-photo-actions">
   <button type="button" className="button button-outline" disabled={disabled} aria-label={`Tomar ${label.toLocaleLowerCase('es')}`} onClick={()=>camera.current?.click()}><Camera size={17}/>Tomar foto</button>
   <button type="button" className="button button-outline" disabled={disabled} aria-label={`${photo?'Cambiar':'Añadir'} ${label.toLocaleLowerCase('es')}`} onClick={()=>input.current?.click()}><ImagePlus size={17}/>{photo?'Cambiar archivo':'Elegir archivo'}</button>
  </div>
 </section>;
}
